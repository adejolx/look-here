import { drawCrop, cropRatio, isWhole, covers } from './picture.js'
import { plain } from './safe.js'

export const ready = r => r.notes.filter(n => !n.gone && !n.draft)
export const ordered = r => ready(r).sort((a, b) => !!b.first - !!a.first)
export const split = text => {
  const t = (text || '').trim() || 'See the marked spot'
  const head = t.match(/^.*?(?:[.!?。！？](?=\s|$)|\n|$)/s)[0].trim()
  if (head.length > 110) return [head.slice(0, 80).replace(/\s\S*$/, '') + '…', t]
  return [head, t.slice(head.length).trim()]
}
export const tally = L => {
  const names = [...new Set(L.map(n => n.kind).filter(Boolean))], o = L.filter(n => !n.kind).length
  const a = names.map(k => [L.filter(n => n.kind === k).length, /^[A-Z][a-z ]*$/.test(k) ? k.toLowerCase() : k]).sort((x, y) => y[0] - x[0])
  if (a.length && o) a.push([o, 'other'])
  return a.map(x => x.join(' ')).join(', ')
}
const readable = s => { try { return decodeURI(s).replace(/[\p{Cc}\p{Cf}]/gu, encodeURIComponent) } catch { return s } }
export const place = n => { try { const u = new URL(n.url); return u.host ? u.host + readable(u.pathname === '/' ? '' : u.pathname) + u.search : readable(u.pathname.split('/').pop()) } catch { return n.url } }
export const when = at => new Date(at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
// When something on the screen is covered, the words under the pointer could be the very thing that was hidden.
// A bare tag or class name says nothing to a reader, so only real words count.
const named = s => s && !/^[a-z][a-z0-9-]*$|^[a-z0-9-]*[.#[]\S*$/.test(s) ? s : ''
export const details = (n, notes) => {
  const shy = covers(notes, n.shot).length, hover = !shy && named(n.hover), focus = !shy && named(n.focus)
  return [
    `Window: ${[`${n.w} x ${n.h}`, n.theme, n.dpr !== 1 && `${+n.dpr.toFixed(2)}x screen`, n.zoom !== 1 && `zoomed to ${Math.round(n.zoom * 100)}%`, n.scroll > 0 && `scrolled ${n.scroll}px`].filter(Boolean).join(', ')}`,
    `Browser: ${n.browser} on ${n.os}`,
    hover && `Pointing at: "${hover}"`, focus && `Focused: "${focus}"`,
    `Taken: ${when(n.at)}`,
    n.sel && `Element: ${n.sel}`
  ].filter(Boolean).map(s => plain(s, 320)).join('. ')
}

const M = 48, INK = '#14181c', SOFT = '#4c545c', RULE = '#d5d9dd'
const words = new Intl.Segmenter(undefined, { granularity: 'word' }), letters = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

class Sheet {
  constructor(width, height, scale, tall) {
    Object.assign(this, { width, height, scale, tall, pages: [] })
    this.add()
  }
  seal() { const p = this.page; if (!p?.canvas || this.tall) return; p.jpg = p.canvas.convertToBlob({ type: 'image/jpeg', quality: .9 }); p.canvas = null }
  add() {
    this.seal()
    const canvas = new OffscreenCanvas(Math.round(this.width * this.scale), Math.round(this.height * this.scale))
    this.ctx = canvas.getContext('2d', { alpha: false })
    this.ctx.scale(this.scale, this.scale)
    this.ctx.fillStyle = '#fff'
    this.ctx.fillRect(0, 0, this.width, this.height)
    this.page = { canvas, width: this.width, height: this.height, texts: [], links: [] }
    this.pages.push(this.page)
    this.y = M
  }
  room(h) { if (!this.tall && this.y + h > this.height - M) { this.add(); return true } return false }
  font(size, weight) { this.ctx.font = `${weight} ${size}px Archivo, system-ui, sans-serif` }
  wrap(text, max) {
    const out = [], width = s => this.ctx.measureText(s).width
    for (const para of text.split('\n')) {
      let line = ''
      for (const { segment } of words.segment(para)) {
        if (width(line + segment.trimEnd()) <= max) { line += segment; continue }
        if (line.trim()) out.push(line.trimEnd())
        line = segment.trimStart()
        while (width(line) > max) {
          let fit = ''
          for (const { segment: c } of letters.segment(line)) { if (width(fit + c) > max && fit) break; fit += c }
          out.push(fit)
          line = line.slice(fit.length)
        }
      }
      out.push(line.trimEnd())
    }
    return out
  }
  text(text, { size = 12, weight = 400, color = INK, x = M, max = this.width - M - x, lead = 1.4, limit } = {}) {
    this.font(size, weight)
    let lines = this.wrap(text, max)
    if (limit && lines.length > limit) { lines = lines.slice(0, limit); lines[limit - 1] = lines[limit - 1].replace(/.{1,2}$/, '') + '…' }
    for (const s of lines) {
      if (this.room(size * lead)) this.font(size, weight)
      const rtl = /^[^A-Za-z]*[\u0590-\u08ff]/.test(s), w = this.ctx.measureText(s).width, left = rtl ? x + max - w : x, base = this.y + size * (lead / 2 + .35)
      this.ctx.fillStyle = color
      this.ctx.direction = rtl ? 'rtl' : 'ltr'
      this.ctx.textAlign = 'left'
      this.ctx.fillText(s, left, base)
      if (s) this.page.texts.push({ s, x: left, y: base, size, w })
      this.y += size * lead
    }
  }
  rule(x = M) { this.ctx.fillStyle = RULE; this.ctx.fillRect(x, this.y, this.width - x - M, .75) }
}

const noteBody = async (s, n, review) => {
  const [head, rest] = split(n.note), wide = s.width - 2 * M
  s.text(`${n.n}. ${head}`, { size: 19, weight: 600, lead: 1.28 })
  const tags = [n.first && 'Fix this first', n.kind].filter(Boolean).join('. ')
  if (tags) { s.y += 2; s.text(tags, { size: 12, weight: n.first ? 600 : 400, color: n.first ? INK : SOFT }) }
  s.y += 12
  const ratio = cropRatio(n, 'close'), w = Math.min(wide, 400 / ratio)
  s.room(w * ratio)
  s.y += await drawCrop(s.ctx, n, review.notes, 'close', M, s.y, w) + 14
  if (rest) { s.text(rest, { size: 13, lead: 1.5 }); s.y += 10 }
  const mini = isWhole(n) ? 0 : Math.min(165, 150 / cropRatio(n, 'full'))
  s.room(Math.max(mini * cropRatio(n, 'full'), 62))
  const top = s.y, h = mini ? await drawCrop(s.ctx, n, review.notes, 'full', M, top, mini) : 0, x = mini ? M + mini + 16 : M
  s.y += mini ? Math.max(0, h / 2 - 32) : 0
  s.text(mini ? 'The blue box shows where this is on the screen.' : 'This is the whole screen.', { size: 11, color: SOFT, x })
  if (n.title) s.text(plain(n.title, 120), { size: 12, weight: 600, x, limit: 2 })
  const at = s.y, on = s.page
  s.text(place(n), { size: 11, color: SOFT, x, limit: 2 })
  if (/^https?:/.test(n.url) && on === s.page) s.page.links.push({ x, y: at, w: s.width - M - x, h: s.y - at, url: n.url })
  s.y = Math.max(s.y, top + h) + 16
  s.room(40)
  s.rule()
  s.y += 8
  s.text(`For your developer: ${details(n, review.notes)}`, { size: 9, color: SOFT, lead: 1.45 })
}

export const reportPages = async (review, part = () => {}, scale = 2.5) => {
  const L = ordered(review), s = new Sheet(595, 842, scale), jumps = []
  s.text(review.title || 'Feedback', { size: 28, weight: 600, lead: 1.15 })
  s.y += 4
  s.text(`${L.length} thing${L.length === 1 ? '' : 's'} to look at${tally(L) ? ': ' + tally(L) : ''}`, { size: 13, color: SOFT })
  s.y += 18
  for (const n of L) {
    const w = Math.min(92, 70 / cropRatio(n, 'close')), h = w * cropRatio(n, 'close'), row = Math.max(h, 40) + 22
    s.room(row)
    s.rule()
    const top = s.y, page = s.page
    await drawCrop(s.ctx, n, review.notes, 'close', M, top + 11, w)
    s.y = top + 11
    s.text(`${n.n}. ${split(n.note)[0]}`, { size: 13, weight: 600, x: M + 108, lead: 1.35, limit: 2 })
    const tags = [n.first && 'Fix this first', n.kind].filter(Boolean).join('. ')
    if (tags) s.text(tags, { size: 11, color: SOFT, x: M + 108 })
    s.y = Math.max(s.y + 11, top + row)
    jumps.push({ page, x: M, y: top, w: s.width - 2 * M, h: s.y - top, n })
  }
  let sent = 0
  const flush = async n => { for (; sent < n; sent++) { const { width, height, texts, jpg } = s.pages[sent]; part({ width, height, texts, jpg: await jpg }) } }
  for (const n of L) {
    s.add()
    const target = s.pages.length - 1
    for (const j of jumps) if (j.n === n) j.page.links.push({ x: j.x, y: j.y, w: j.w, h: j.h, to: target })
    await noteBody(s, n, review)
    await flush(s.pages.length - 1)
  }
  s.seal()
  await flush(s.pages.length)
  return Promise.all(s.pages.map(async p => ({ ...p, jpg: await p.jpg, pixels: [Math.round(p.width * scale), Math.round(p.height * scale)] })))
}

export const notePNG = async (n, review) => {
  const s = new Sheet(620, Math.min(3000, 900 + (n.note || '').length * 2), 2, true)
  s.y = 32
  await noteBody(s, n, review)
  const h = Math.min(s.height, Math.ceil(s.y + 24)) * 2, c = new OffscreenCanvas(s.page.canvas.width, h)
  c.getContext('2d').drawImage(s.page.canvas, 0, 0)
  return c.convertToBlob({ type: 'image/png' })
}

const hex = s => [...Array(s.length).keys()].map(i => s.charCodeAt(i).toString(16).padStart(4, '0')).join('')
const uni = s => `<feff${hex(s)}>`
export const makePDF = async (pages, title) => {
  const enc = new TextEncoder(), parts = [], at = []
  let size = 0
  const put = d => { const b = typeof d === 'string' ? enc.encode(d) : d; parts.push(b); size += b.length }
  const obj = (id, body, stream) => {
    at[id] = size
    put(`${id} 0 obj\n${body}\n`)
    if (stream) { put('stream\n'); put(stream); put('\nendstream\n') }
    put('endobj\n')
  }
  const num = v => +v.toFixed(2)
  put('%PDF-1.7\n')
  put(new Uint8Array([37, 226, 227, 207, 211, 10]))
  const first = 7, id = i => first + i * 3
  const ranges = [...Array(256).keys()].map(i => { const b = i.toString(16).padStart(2, '0'); return `<${b}00> <${b}ff> <${b}00>` })
  const maps = [0, 100, 200].map(i => ranges.slice(i, i + 100)).map(r => `${r.length} beginbfrange\n${r.join('\n')}\nendbfrange`).join('\n')
  const cmap = enc.encode(`/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CMapName /Uni def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <ffff>\nendcodespacerange\n${maps}\nendcmap\nend\nend`)
  obj(1, '<</Type/Catalog/Pages 2 0 R/ViewerPreferences<</DisplayDocTitle true>>>>')
  obj(2, `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${id(i)} 0 R`).join(' ')}]>>`)
  obj(3, `<</Title ${uni(title)}/Creator ${uni('Look Here')}>>`)
  obj(4, '<</Type/Font/Subtype/Type0/BaseFont/Helvetica/Encoding/Identity-H/DescendantFonts[5 0 R]/ToUnicode 6 0 R>>')
  obj(5, '<</Type/Font/Subtype/CIDFontType2/BaseFont/Helvetica/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>/DW 1000/FontDescriptor<</Type/FontDescriptor/FontName/Helvetica/Flags 32/FontBBox[0 -200 1000 900]/ItalicAngle 0/Ascent 900/Descent -200/CapHeight 700/StemV 80>>>>')
  obj(6, `<</Length ${cmap.length}>>`, cmap)
  for (const [i, p] of pages.entries()) {
    const jpg = new Uint8Array(await p.jpg.arrayBuffer())
    const text = p.texts.map(t => `/F ${num(t.size)} Tf ${num(100 * t.w / (t.s.length * t.size))} Tz 1 0 0 1 ${num(t.x)} ${num(p.height - t.y)} Tm <${hex(t.s + ' ')}> Tj`).join('\n')
    const body = enc.encode(`q ${p.width} 0 0 ${p.height} 0 0 cm /I Do Q\nBT 3 Tr\n${text}\nET`)
    const links = p.links.map(l => `<</Type/Annot/Subtype/Link/Border[0 0 0]/Rect[${[l.x, p.height - l.y - l.h, l.x + l.w, p.height - l.y].map(num).join(' ')}]${l.url ? `/A<</S/URI/URI(${new URL(l.url).href.replace(/[^ -~]/g, encodeURIComponent).replace(/[()\\]/g, '\\$&')})>>` : `/Dest[${id(l.to)} 0 R/Fit]`}>>`).join('')
    obj(id(i), `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${p.width} ${p.height}]/Contents ${id(i) + 1} 0 R/Resources<</XObject<</I ${id(i) + 2} 0 R>>/Font<</F 4 0 R>>>>/Annots[${links}]>>`)
    obj(id(i) + 1, `<</Length ${body.length}>>`, body)
    obj(id(i) + 2, `<</Type/XObject/Subtype/Image/Width ${p.pixels[0]}/Height ${p.pixels[1]}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>`, jpg)
  }
  const start = size, n = id(pages.length)
  put(`xref\n0 ${n}\n0000000000 65535 f \n${[...Array(n - 1).keys()].map(i => `${String(at[i + 1]).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size ${n}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${start}\n%%EOF`)
  return new Blob(parts, { type: 'application/pdf' })
}
