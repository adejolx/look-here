import { ordered, split, place, details, tally } from './report.js'
import { paint } from './paint.js'

export const slug = (t, max = 48) => t.toLowerCase().replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, max).replace(/^-|-$/g, '') || 'feedback'
const wait = ms => new Promise(r => setTimeout(r, ms))
const find = async id => (await chrome.downloads.search({ id }))[0]

const save = async (blob, filename, patient = true) => {
  const url = URL.createObjectURL(blob)
  try {
    const id = await chrome.downloads.download({ url, filename, conflictAction: 'uniquify', saveAs: false })
    for (let i = 0; ; i++) {
      const d = await find(id)
      if (d?.state === 'complete') return { id, path: d.filename }
      if (!d || d.state === 'interrupted') return { failed: d?.error || 'CANCELED' }
      if (!patient && !d.filename && i > 8) { await chrome.downloads.cancel(id).catch(() => {}); return { failed: 'ASKS' } }
      await wait(i < 20 ? 60 : 300)
    }
  } catch (e) { return { failed: e.message } }
  finally { setTimeout(() => URL.revokeObjectURL(url), 5000) }
}

const table = [...Array(256).keys()].map(n => { for (let k = 0; k < 8; k++) n = n & 1 ? n >>> 1 ^ 0xedb88320 : n >>> 1; return n >>> 0 })
const crc = b => { let c = -1; for (const x of b) c = c >>> 8 ^ table[(c ^ x) & 255]; return ~c >>> 0 }
export const zip = async files => {
  const parts = [], list = [], d = new Date()
  const time = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, day = d.getFullYear() - 1980 << 9 | d.getMonth() + 1 << 5 | d.getDate()
  let offset = 0
  for (const f of files) {
    const data = new Uint8Array(await f.blob.arrayBuffer()), name = new TextEncoder().encode(f.name), head = new DataView(new ArrayBuffer(26))
    ;[[0, 20], [2, 0x800], [4, 0], [6, time], [8, day], [22, name.length], [24, 0]].forEach(([i, v]) => head.setUint16(i, v, true))
    ;[[10, crc(data)], [14, data.length], [18, data.length]].forEach(([i, v]) => head.setUint32(i, v, true))
    const h = new Uint8Array(head.buffer), tail = new DataView(new ArrayBuffer(14))
    tail.setUint32(10, offset, true)
    parts.push(new Uint8Array([80, 75, 3, 4]), h, name, data)
    list.push(new Uint8Array([80, 75, 1, 2, 20, 0]), h, new Uint8Array(tail.buffer), name)
    offset += 30 + name.length + data.length
  }
  const size = list.reduce((a, b) => a + b.length, 0), end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  ;[8, 10].forEach(i => end.setUint16(i, files.length, true))
  end.setUint32(12, size, true)
  end.setUint32(16, offset, true)
  return new Blob([...parts, ...list, new Uint8Array(end.buffer)], { type: 'application/zip' })
}

export const savePDF = async (review, pages) => save(await paint('pdf', { pages: await pages, title: review.title }), `${slug(review.title, 80)}.pdf`)

const tick = s => { const run = Math.max(0, ...[...s.matchAll(/`+/g)].map(m => m[0].length)), f = '`'.repeat(run + 1); return `${f}${run ? ' ' : ''}${s}${run ? ' ' : ''}${f}` }
// A page's name can become the report's name, so it must not ping people or close issues on GitHub.
const quiet = s => s.replace(/[\\`*_[\]<>!|]/g, '\\$&').replace(/@(?=\w)/g, '@<!-- -->').replace(/\b((?:clos|fix|resolv)\w*:?\s+)#/gi, '$1<!-- -->#')
export const reviewMD = (review, names) => {
  const L = ordered(review), pad = n => String(n).padStart(2, '0')
  return `# ${quiet(review.title)}\n\n${review.pr ? review.pr.url + '\n\n' : ''}${L.length} thing${L.length === 1 ? '' : 's'} to look at${tally(L) ? ': ' + tally(L) : ''}\n\n` + L.map(n => {
    const [head, rest] = split(n.note)
    return `## ${pad(n.n)}. ${head}\n\n${[n.first && '**Fix this first.**', n.kind && `*${n.kind.replace(/[*_`\\[\]<]/g, '\\$&')}*`].filter(Boolean).join(' ')}${n.first || n.kind ? '\n\n' : ''}${rest ? rest + '\n\n' : ''}![${pad(n.n)}](${encodeURIComponent(names.get(n.id))})\n\n- Page: ${tick(place(n))}\n${n.sel ? `- Element: ${tick(n.sel)}\n` : ''}- Details: ${tick(details({ ...n, sel: '' }, review.notes))}\n`
  }).join('\n')
}
export const summary = review => ordered(review).map(n => `${n.n}. ${n.kind ? n.kind + ': ' : ''}${(n.note || 'See the image').replace(/\s*\n\s*/g, ' ')} (${tick(place(n))})`).join('\n')

export const saveForPR = async review => {
  const L = ordered(review), names = new Map(L.map(n => [n.id, `${String(n.n).padStart(2, '0')}-${slug(split(n.note)[0], 40)}.png`]))
  const folder = `${slug(review.pr.repo)}-${review.pr.number}${review.exports ? `-r${review.exports + 1}` : ''}`
  const files = [{ name: 'review.md', blob: new Blob([reviewMD(review, names)], { type: 'text/markdown' }) }]
  for (const n of L) files.push({ name: names.get(n.id), blob: await paint('png', { note: n, review }) })
  const first = await save(files[0].blob, `pr-reviews/${folder}/${files[0].name}`, false)
  if (first.failed) {
    const r = await save(await zip(files.map(f => ({ ...f, name: `${folder}/${f.name}` }))), `${folder}.zip`)
    return r.failed ? r : { ...r, zipped: true, count: L.length, folder }
  }
  const missing = []
  for (const f of files.slice(1)) if ((await save(f.blob, `pr-reviews/${folder}/${f.name}`)).failed) missing.push(f.name)
  return { ...first, count: L.length - missing.length, folder, missing }
}
