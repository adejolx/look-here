import { loadAll, change, newReview, countNotes, getShot } from './store.js'
import { clamp, norm, outline, isWhole, bounds, ring, markPaths, toSVG, covers } from './picture.js'
import { paint as make, thumb } from './paint.js'
import { ready, ordered, split, place as pageOf } from './report.js'
import { icon, esc, btn, pic } from './icons.js'
import { prLink } from './safe.js'
import { keys, actions, does, hasMod, show, loadKeys, setKey, isMac, ENTER } from './keys.js'
import { themes, theme, loadColors, setColors, onColors } from './colors.js'
import { tags, loadTags, addTag, dropTag, returnTag } from './tags.js'

const $ = id => document.getElementById(id)
const clone = o => structuredClone(o)
const params = new URLSearchParams(location.search)
const ME = crypto.randomUUID()
const inTab = document.body.classList.contains('tab')
const TAB = inTab ? (await chrome.tabs.getCurrent()).id : (await chrome.runtime.sendMessage({ to: 'bg', op: 'enter', pass: params.get('pass') }))?.r
if (!TAB) await new Promise(() => {})
const CUR = `cur:${TAB}`, PAUSE = `pause:${TAB}`
const bg = async (op, data) => {
  const r = await chrome.runtime.sendMessage({ to: 'bg', op, ...data })
  if (r?.error) throw new Error(r.error)
  return r?.r
}

let R, others = [], V = null, now = null, cur = null
let drawerOn = inTab || params.has('drawer'), preview = inTab, linking = false, more = 0, say = '', loud = false, busy = '', wipe = ''
let F = null, tagging = false, bin = [], picking = null

const drafts = () => R.notes.filter(n => !n.gone && n.draft)
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`
const sig = () => JSON.stringify([R.title, ordered(R).map(n => [n.n, n.note, n.kind, !!n.first, n.marks, n.r, covers(R.notes, n.shot, n.id)])])
const talk = (m = '', l = false) => { say = m; loud = l }

/* saving */
const adoptAll = db => { R = db.reviews[db.current]; others = Object.values(db.reviews).filter(r => r.id !== R.id && (countNotes(r) || r.pr)).sort((a, b) => b.at - a.at) }
const failed = () => { talk("Couldn't save. Free some disk space, then press Save again. Your words are still here.", true); ui() }
let chain = Promise.resolve()
const keep = () => {
  const copy = clone(R)
  return chain = chain.then(() => change(ME, db => { db.reviews[copy.id] = copy; db.current = copy.id })).catch(failed)
}
let queued = null, writing = false
const keepCur = async () => {
  queued = cur && !V?.meta.practice ? { ...cur, review: R.id } : 0
  if (writing) return
  writing = true
  try {
    while (queued !== null) {
      const next = queued
      queued = null
      if (next) await chrome.storage.local.set({ [CUR]: next })
      else await chrome.storage.local.remove(CUR)
    }
  } catch { failed() } finally { writing = false }
}
chrome.storage.local.onChanged.addListener(async c => {
  if (c.tags && JSON.stringify(c.tags.newValue) !== JSON.stringify(tags)) { await loadTags(); ui() }
  if (!c.db || c.db.newValue?.by === ME) return
  adoptAll(await loadAll())
  ui()
})

onColors()

/* showing a picture */
const fresh = () => ({ mode: 'select', i: -1, tool: '', sel: -1, hist: [], redo: [], hints: null, area: null, k: 1, ox: 0, oy: 0, W: 0 })
const display = async (shot, live, motion) => {
  const row = await getShot(shot)
  if (!row) throw new Error('missing')
  const url = URL.createObjectURL(row.blob), img = $('snap')
  img.src = url
  await img.decode()
  if (V?.url) URL.revokeObjectURL(V.url)
  V = { shot, meta: row.meta, els: row.els, live, url }
  F = fresh()
  $('photo').style.width = V.meta.w + 'px'
  $('photo').style.height = V.meta.h + 'px'
  const g = $('glow')
  g.width = 192
  g.height = Math.round(192 * V.meta.h / V.meta.w)
  const ctx = g.getContext('2d')
  ctx.filter = getComputedStyle(g).getPropertyValue('--glow')
  ctx.drawImage(img, -14, -14, g.width + 28, g.height + 28)
  // The opening animation is for a new pause only. Left on, it would replay whenever the picture comes back.
  for (const id of ['lay', 'photo']) $(id).classList.remove('in')
  $('lay').hidden = false
  if (motion) { enter('lay'); enter('photo') }
}
let gliding = 0
const glide = () => { const c = $('over').classList; c.remove('glide'); void $('over').offsetWidth; c.add('glide'); clearTimeout(gliding); gliding = setTimeout(() => c.remove('glide'), 320) }
const enter = id => { const c = $(id).classList; c.remove('in'); void $(id).offsetWidth; c.add('in') }
// The picture stays until the preview has faded in over it.
const hidePicture = () => { if (V?.url) URL.revokeObjectURL(V.url); V = F = null; $('lay').hidden = true; setTimeout(() => { if (!V) $('snap').removeAttribute('src') }, 250) }
const leaveNote = async () => {
  if (V?.live) return false
  if (now) { await display(now, true); return true }
  hidePicture()
  preview = inTab
  return true
}

/* drawing the interface */
const size = () => [document.body.clientWidth, innerHeight]
function ui(motion) {
  const on = !!V, [W] = size(), was = $('drawer').hidden, wide = W >= 900
  if (inTab && !on && wide) drawerOn = preview = true
  if (preview && drawerOn && !wide) { if (inTab) preview = false; else drawerOn = false }
  const solo = inTab && !on && !ready(R).length
  $('over').classList.toggle('solo', solo)
  $('over').classList.toggle('previewing', preview)
  document.documentElement.classList.toggle('paused', on)
  $('drawer').hidden = !drawerOn
  $('prev').hidden = !preview || solo
  const total = countNotes(R)
  const notes = btn('notes', 'notes', `<span class="x">Notes</span><span class="num">${total}</span>`, { cls: 'w', attrs: `aria-expanded="${drawerOn}" aria-label="Notes, ${total}" title="Your notes"` })
  const key = k => `<kbd>${esc(show(keys[k]))}</kbd>`
  const mode = m => `aria-pressed="${F?.mode === m && (!cur || !!cur.re)}"`
  $('btns').hidden = !on && (!preview || drawerOn)
  if (!on && preview && !drawerOn) $('btns').innerHTML = btn('backnotes', 'notes', 'Back to notes', { cls: 'w' }) + btn(R.pr ? 'git' : 'pdf', '', R.pr ? 'Get files for GitHub' : 'Download report', { cls: 'w pri' })
  if (on) $('btns').innerHTML = btn('select', 'select', `<span class="x">Select</span>${key('select')}`, { attrs: `aria-label="Select" title="Click a thing" ${mode('select')}` })
    + btn('area', 'area', `<span class="x">Area</span>${key('area')}`, { attrs: `aria-label="Area" title="Drag around it" ${mode('area')}` })
    + btn('whole', 'screen', `<span class="x">Whole screen</span>${key('whole')}`, { attrs: 'aria-label="Whole screen" title="Whole screen"' })
    + '<i></i>' + (V.meta.practice ? '' : `${notes}${R.pr ? `<span class="chipname">${esc(`${R.pr.repo} #${R.pr.number}`)}</span>` : ''}<i></i>`)
    + btn('toggle', 'page', `<span class="x">${inTab ? 'Back to report' : 'Use page'}</span>`, { attrs: `aria-label="${inTab ? 'Back to report' : 'Use page'}" title="${inTab ? 'Close this note' : 'Go back to using the page'}"` })
    + btn('help', 'sliders', '', { cls: 'ico', attrs: 'aria-label="Settings: colors and shortcuts" title="Colors and shortcuts (?)"' })
  if (say && $('say').innerHTML !== say) $('say').innerHTML = say
  $('say').hidden = !say || (on && cur && !cur.re && !loud)
  if (drawerOn) drawDrawer()
  if (was === drawerOn && !motion) glide()
  const side = drawerOn && W >= 900 ? $('drawer').offsetWidth + 12 : 0
  $('prev').style.right = side + 'px'
  $('dock').style.left = side ? (W - side) / 2 + 'px' : ''
  if (on) { place(side); compose(motion === 'open'); paint() }
  else { $('pins').innerHTML = ''; $('comp').hidden = $('tools').hidden = true }
  if (preview && !solo) drawPreview()
  if (more) drawMenu()
}
function place(side) {
  const { w, h } = V.meta, [W0, H] = size(), W = W0 - side
  F.W = W
  F.k = Math.min((W - 24) / w, (H - 116) / h, 1)
  F.ox = (W - w * F.k) / 2
  F.oy = 12
  $('photo').style.transform = `translate(${F.ox}px,${F.oy}px) scale(${F.k})`
}
const scr = r => ({ x: F.ox + r.x * F.k, y: F.oy + r.y * F.k, w: r.w * F.k, h: r.h * F.k })
const at = (x, y) => {
  const find = (want, gap) => {
    let best = -1, area = Infinity
    V.els.forEach((r, i) => { if (!!r.box === want && x >= r.x - gap && x <= r.x + r.w + gap && y >= r.y - gap && y <= r.y + r.h + gap && r.w * r.h < area) { area = r.w * r.h; best = i } })
    return best
  }
  for (const [box, gap] of [[false, 0], [false, 7], [true, 0]]) { const i = find(box, gap); if (i >= 0) return i }
  return -1
}
function hover() {
  const q = V.meta, h = F.area || (!cur || cur.re ? V.els[F.i] : null)
  $('hover').innerHTML = h ? `<path d="${outline(h, 3)}" fill="#ffd400" fill-opacity=".14"/>${toSVG([{ d: outline(h, 3), stroke: '#14181c', width: 4 }, { d: outline(h, 3), stroke: '#ffd400', width: 2 }])}` : ''
  const t = $('tag')
  t.hidden = !h || !!F.area || !!F.hints
  if (t.hidden) return
  const s = scr(h)
  t.textContent = h.t
  t.style.left = clamp(s.x, F.ox, Math.max(F.ox, F.ox + q.w * F.k - t.offsetWidth)) + 'px'
  t.style.top = (s.y + s.h + 30 < F.oy + q.h * F.k ? s.y + s.h + 8 : Math.max(F.oy, s.y - 30)) + 'px'
}
const pinAt = (r, n, cls, attrs) => {
  const s = scr(r), q = V.meta, d = cls === 'now' ? 17 : 11
  return `<button type="button" class="pin ${cls}" ${attrs} style="z-index:14;left:${clamp(s.x - d, F.ox + 14, F.ox + q.w * F.k - 14)}px;top:${clamp(s.y - d, F.oy + 14, F.oy + q.h * F.k - 14)}px">${n}</button>`
}
let landed = 0
function paint() {
  const q = V.meta, c = cur && !cur.re ? cur : null
  let h = toSVG(markPaths(covers(R.notes, V.shot, cur?.id)))
  if (c) {
    if (!isWhole(c)) h += `<mask id="lit"><path fill="#fff" d="M0 0H${q.w}V${q.h}H0z"/><path d="${outline(c.r, 6)}${c.marks.filter(m => m.t !== 'arrow').map(m => outline(norm(m), m.t === 'hide' ? 1 : 4)).join('')}"/></mask><path mask="url(#lit)" fill="#0c0d0e" fill-opacity=".62" d="M0 0H${q.w}V${q.h}H0z"/>${toSVG(ring(c.r, .85))}`
    h += toSVG(markPaths(c.marks, F.sel))
  }
  $('ink').setAttribute('viewBox', `0 0 ${q.w} ${q.h}`)
  $('still').innerHTML = h
  hover()
  const used = {}
  const here = V.meta.practice ? [] : R.notes.filter(n => !n.gone && n.id !== cur?.id && n.w === q.w && (n.shot === V.shot || n.url === q.url)).map(n => {
    const r = { ...n.r, y: n.r.y + (n.shot === V.shot ? 0 : n.scroll - q.scroll) }, k = `${Math.round(r.x / 12)},${Math.round(r.y / 12)}`
    r.x += 22 / F.k * (used[k] = (used[k] ?? -1) + 1)
    return [r, n]
  })
  $('pins').innerHTML = here.filter(([r]) => r.y > -10 && r.y < q.h).map(([r, n]) => pinAt(r, n.n, n.draft ? 'draft' : n.id === landed ? 'new' : '', `data-a="open" data-id="${n.id}" aria-label="${n.draft ? 'Unfinished note' : 'Note'} ${n.n}: ${esc(split(n.note)[0])}" title="${esc(split(n.note)[0])}"`)).join('')
    + (c ? pinAt(c.r, c.n || (V.meta.practice ? 1 : R.seq + 1), 'now', 'tabindex="-1" aria-hidden="true"') : '')
  landed = 0
}

/* the note */
function compose(open) {
  const f = $('comp'), t = $('tools')
  if (!cur || cur.re) { f.hidden = t.hidden = true; return }
  if (f.hidden || f.dataset.id !== String(cur.id)) {
    f.dataset.id = cur.id
    tagging = false
    f.innerHTML = `<div class="hd"><label for="txt">What's wrong?</label>${btn('opts', 'dots', '', { cls: 'ico', attrs: 'aria-haspopup="menu" aria-expanded="false" aria-label="More for this note" title="More"' })}${btn('discard', 'x', '', { cls: 'ico', attrs: 'aria-label="Close this note" title="Close"' })}</div><span class="sr" id="what">About ${esc(cur.el)}</span><div class="well"><textarea id="txt" rows="3" aria-describedby="what" placeholder="What happened, and what did you expect?"></textarea><div id="tags" class="tags" role="group" aria-label="Tag"></div></div><p class="err" id="err" role="alert" hidden></p><div id="addrow" class="newtag" hidden><input type="text" id="newtag" maxlength="24" placeholder="New tag" aria-label="New tag name">${btn('addtag', '', 'Add', { cls: 'sec' })}</div><div class="ft" id="ft"></div>`
    $('txt').value = cur.note
    if (!f.hidden) enter('comp')
    f.hidden = false
    delete f.dataset.moved
  }
  const list = cur.kind && !tags.includes(cur.kind) ? [...tags, cur.kind] : tags
  f.classList.toggle('tagging', tagging)
  $('tags').innerHTML = tagging
    ? tags.map(k => btn('droptag', '', `${esc(k)}${icon.x}`, { cls: 'chip', k, attrs: `aria-label="Delete tag ${esc(k)}" title="Delete this tag"` })).join('')
    : list.map((k, i) => btn('kind', '', esc(k), { cls: 'chip', k, attrs: `aria-pressed="${cur.kind === k}"${i < 9 && tags[i] === k ? ` title="${show('Mod+' + (i + 1))}"` : ''}` })).join('')
  $('tags').hidden = !(tagging ? tags : list).length
  $('addrow').hidden = !tagging
  $('ft').innerHTML = tagging ? btn('tagging', '', 'Done', { cls: 'sec' }) : `<button class="b pri" title="Save (${ENTER})" aria-keyshortcuts="Enter">Save</button>`
  t.hidden = false
  t.innerHTML = [['box', 'Box'], ['arrow', 'Arrow'], ['hide', 'Hide']].map(([k, n]) => btn('tool', k, `<span class="x">${n}</span>`, { t: k, attrs: `aria-pressed="${F.tool === k}" aria-label="${n}" title="${k === 'hide' ? 'Cover something private' : n} (${esc(show(keys[k]))})"` })).join('')
    + (F.hist.length || F.redo.length ? '<i></i>' + btn('undo', 'undo', '', { cls: 'ico', attrs: `aria-label="Undo drawing" title="Undo" ${F.hist.length ? '' : 'disabled'}` }) + btn('redo', 'redo', '', { cls: 'ico', attrs: `aria-label="Redo drawing" title="Redo" ${F.redo.length ? '' : 'disabled'}` }) : '')
  const [view, H] = size(), W = F.W, narrow = view <= 560, s = scr(bounds(cur)), target = scr(cur.r)
  const w = f.offsetWidth, h = f.offsetHeight, gap = 20, bar = t.offsetHeight + 8, low = narrow ? H - 8 : H - $('dock').offsetHeight - 20
  const fits = a => a.x >= 6 && a.y >= 6 && a.x + w <= W - 6 && a.y + h + bar <= low
  let p
  if (narrow) p = { x: 8, y: s.y + s.h > H - h - bar - 20 && s.y > h + bar + 20 ? 8 : H - h - bar - 8 }
  else if (f.dataset.moved) p = { x: f.offsetLeft, y: f.offsetTop }
  else {
    const y = clamp(s.y - 8, 8, Math.max(8, low - h - bar)), x = clamp(s.x, 8, Math.max(8, W - w - 8))
    p = [{ x: s.x + s.w + gap, y }, { x: s.x - w - gap - 14, y }, { x, y: s.y + s.h + gap }, { x, y: s.y - h - bar - gap }].find(fits) || { x: W - w - 12, y: Math.max(8, low - h - bar) }
  }
  f.style.left = p.x + 'px'
  f.style.top = p.y + 'px'
  f.style.transformOrigin = `${target.x - p.x}px ${target.y - p.y}px`
  t.style.left = p.x + 'px'
  t.style.top = (p.y + h + bar > H ? p.y - bar : p.y + h + 8) + 'px'
}
async function pick(r, el, i = -1) {
  const q = V.meta, x = Math.max(2, r.x), y = Math.max(2, r.y)
  const box = { x, y, w: Math.min(q.w - 2, r.x + r.w) - x, h: Math.min(q.h - 2, r.y + r.h) - y }
  if (cur) {
    if (cur.marks.length && cur.shot === V.shot) hist()
    Object.assign(cur, { r: box, el, marks: [], re: false, sel: '' })
    $('comp').dataset.id = ''
  } else {
    const { shot, w, h, dpr, zoom, url, host, title, scroll, theme, browser, os, hover, focus } = q
    cur = { id: Date.now(), n: 0, shot, w, h, dpr, zoom, url, host, title, scroll, theme, browser, os, hover, focus, r: box, el, sel: '', marks: [], note: '', kind: '', draft: true, at: Date.now() }
    F.hist = []
    F.redo = []
  }
  clearAim()
  talk()
  ui('open')
  $('txt').focus()
  keepCur()
  const mine = cur, live = V.live, k = i >= 0 ? i : el === 'Whole screen' ? -1 : at(box.x + box.w / 2, box.y + box.h / 2)
  if (live && k >= 0) { mine.sel = await bg('describe', { i: k }).catch(() => '') || ''; if (cur === mine) keepCur(); else { const n = R.notes.find(n => n.id === mine.id); if (n && !n.sel) { n.sel = mine.sel; keep() } } }
}
const clearAim = () => { F.area = F.hints = null; F.mode = 'select'; $('hints').innerHTML = '' }
const dirty = () => cur && (cur.note.trim() || cur.marks.length)
function put(draft) {
  const i = R.notes.findIndex(n => n.id === cur.id)
  cur.note = cur.note.trim()
  cur.marks.forEach(m => delete m.pend)
  delete cur.re
  delete cur.review
  tagging = false
  cur.draft = draft
  cur.n ||= ++R.seq
  if (R.title === 'Feedback') R.title = nameFor(cur)
  if (!R.hosts.includes(cur.host)) R.hosts.push(cur.host)
  if (i < 0) R.notes.push(cur)
  else R.notes[i] = { ...R.notes[i], ...cur }
  landed = cur.id
  cur = null
  F.sel = -1
  F.tool = ''
  const done = keep()
  done.then(keepCur)
}
const nameFor = n => { const site = n.title.split(/\s[|·–—-]\s/).at(-1).trim(); return `${site && site.length < 32 ? site : n.host.replace(/^www\./, '')} feedback` }
async function save(blank) {
  if (!cur.note.trim() && !blank) {
    const e = $('err')
    e.hidden = false
    e.innerHTML = 'Add a few words so they know what to fix.' + btn('blank', '', 'Save without a note', { cls: 'sec' })
    compose()
    $('txt').focus()
    return
  }
  if (V.meta.practice) { cur = null; talk(`That's all there is to it. Now open the website you want to review.${btn('toggle', '', 'Done')}`); ui(); $('lay').focus(); return }
  const edit = R.notes.some(n => n.id === cur.id && !n.draft), n = cur
  put(false)
  const back = await leaveNote()
  talk(edit ? 'Changes saved.' : `Saved as note ${n.n}. ${V ? "Click the next problem." : ''}`)
  ui()
  ;(V ? $('lay') : $('stat'))?.focus()
  if (back && inTab) $('stat')?.focus()
}
function park() {
  if (!cur) return
  const old = R.notes.find(n => n.id === cur.id)
  if (V?.meta.practice || (!dirty() && !old)) { cur = null; talk(); keepCur(); return }
  if (old && !old.draft && !cur.note.trim()) cur.note = old.note
  const draft = !(old && !old.draft)
  put(draft)
  talk(draft ? `Kept note ${R.notes.find(n => n.id === landed).n} as unfinished. Click its pin to carry on.` : 'Changes saved.')
}
async function discard() {
  const old = R.notes.find(n => n.id === cur.id), same = old && old.note === cur.note && JSON.stringify(old.marks) === JSON.stringify(cur.marks) && old.kind === cur.kind
  const lost = dirty() && !same && !V.meta.practice ? { cur, shot: V.shot, live: V.live } : null
  cur = null
  F.sel = -1
  F.tool = ''
  keepCur()
  await leaveNote()
  if (lost) { bin.push(lost); talk((old ? 'Changes discarded.' : 'Note discarded.') + btn('unbin', '', 'Undo')) } else talk()
  ui()
  ;(V ? $('lay') : $('stat'))?.focus()
}
async function openNote(n) {
  if (cur && cur.id !== n.id) park()
  try { if (V?.shot !== n.shot) await display(n.shot, n.shot === now) }
  catch { talk("This note's picture is missing, so it can't be opened."); ui(); return }
  preview = false
  picking = null
  cur = clone(n)
  Object.assign(F, fresh())
  more = 0
  if (size()[0] < 900) drawerOn = false
  talk()
  ui('open')
  $('txt').focus()
  keepCur()
}
async function usePage() {
  const had = !!cur
  park()
  const kept = had && say.startsWith('Kept')
  if (inTab) { hidePicture(); preview = true; talk(kept ? say : ''); ui(); $('stat')?.focus(); return }
  $('over').classList.add('leaving')
  await chain
  await bg('live', { say: kept ? 'Kept your unfinished note.' : '' })
}

async function exit() {
  park()
  $('over').classList.add('leaving')
  await chain
  await bg('exit')
}

const SCROLL_HINT = 'One note covers one screen. To see more, press Use page, scroll, then pause again.'
const noScroll = () => { if (V?.live && !V.meta.practice && (!cur || cur.re) && say !== SCROLL_HINT) { talk(SCROLL_HINT); ui() } }

/* notes drawer */
const seenRows = new IntersectionObserver(list => {
  for (const { isIntersecting, target } of list) {
    if (!isIntersecting) continue
    seenRows.unobserve(target)
    const n = R.notes.find(n => n.id === +target.dataset.pic)
    if (n) thumb(n, R.notes).then(u => { target.src = u }, () => { target.alt = 'Picture missing' })
  }
}, { root: $('drawer'), rootMargin: '200px' })
const grip = '<span class="grip" title="Drag to reorder"><svg class="i" viewBox="0 0 12 20" aria-hidden="true"><path style="stroke-width:2.5" d="M3 4h.01M9 4h.01M3 10h.01M9 10h.01M3 16h.01M9 16h.01"/></svg></span>'
const row = n => {
  const id = n.id
  if (n.gone && n.batch) return ''
  if (n.gone) return `<li class="gone">Note ${n.n} deleted.${btn('restore', '', 'Undo', { cls: 'sec', id, attrs: `aria-label="Undo deleting note ${n.n}"` })}</li>`
  const u = thumb.ready(n, R.notes), meta = [n.draft && 'Unfinished', n.first && 'Fix first', n.kind, n.title || pageOf(n)].filter(Boolean).map(esc).join(' · ')
  if (picking) return `<li data-id="${id}"><label class="tick"><input type="checkbox" data-pick="${id}" ${picking.has(id) ? 'checked' : ''} aria-label="${esc(`${n.n}. ${n.note || 'No note written'}`)}"></label><img ${u ? `src="${u}"` : `data-pic="${id}"`} alt=""><div><h3>${n.n}. ${esc(n.note || 'No note written')}</h3><small>${meta}</small></div></li>`
  return `<li draggable="true" data-id="${id}">${grip}<img ${u ? `src="${u}"` : `data-pic="${id}"`} alt=""><div><h3><button class="open" data-a="open" data-id="${id}" aria-keyshortcuts="${isMac ? 'Meta' : 'Control'}+ArrowUp ${isMac ? 'Meta' : 'Control'}+ArrowDown">${n.n}. ${esc(n.note || 'No note written')}</button></h3><small>${meta}</small></div><div class="r">${btn('first', 'star', '', { cls: 'ico', id, attrs: `aria-pressed="${!!n.first}" aria-label="Fix note ${n.n} first" title="Fix this first"` })}${btn('more', 'dots', '', { cls: 'ico', id, attrs: `aria-haspopup="menu" aria-expanded="${more === id}" aria-label="More for note ${n.n}" title="More"` })}</div></li>`
}
const mail = () => `mailto:?subject=${encodeURIComponent(R.title)}&body=${encodeURIComponent(message())}`
const message = () => `Hi, I tried your site and wrote down ${plural(ready(R).length, 'thing')} to look at. The report is attached.`
const alive = () => R.notes.filter(n => !n.gone)
// Notes deleted together come back together, latest first.
const lastBatch = () => { const at = Math.max(0, ...R.notes.filter(n => n.gone && n.batch).map(n => n.batch)); return at ? R.notes.filter(n => n.gone && n.batch === at) : [] }
const pickText = live => {
  const k = picking.size
  const on = k === live ? 'true' : k ? 'mixed' : 'false'
  return [k ? `<b>${k} selected</b>` : 'Click the notes you want to delete.', btn('pickall', '', '<span class="box"></span>All', { attrs: `role="checkbox" aria-checked="${on}" aria-label="Select all"` }) + btn('bulk', 'trash', 'Delete', { cls: 'pri', attrs: `aria-label="Delete ${plural(k, 'note')}" ${k ? '' : 'disabled'}` })]
}
// Picking never rebuilds the rows. If they moved, a quick second click could land on the wrong note.
const drawPicked = () => {
  const [stat, picks] = pickText(alive().length)
  $('stat').innerHTML = stat
  document.querySelector('#drawer .picks').innerHTML = picks
  for (const b of document.querySelectorAll('[data-pick]')) b.checked = picking.has(+b.dataset.pick)
}
function drawDrawer() {
  if (picking) { const ids = new Set(alive().map(n => n.id)); picking = ids.size ? new Set([...picking].filter(id => ids.has(id))) : null }
  const n = ready(R).length, d = drafts().length, s = R.saved, current = s && s.sig === sig(), D = $('drawer'), y = D.scrollTop
  const seeable = !(inTab && !V && size()[0] >= 900), held = `aria-pressed="${preview}"`
  const pv = seeable ? btn('preview', 'eye', 'Preview', { cls: 'sec', attrs: held }) : '', see = seeable ? pic('preview', 'eye', preview ? 'Close preview' : 'Preview', { attrs: held }) : ''
  const dl = (k, label, cls) => btn(k, busy === k ? '' : 'download', busy === k ? 'Making it…' : label, { cls, attrs: busy ? 'aria-busy="true"' : '' })
  let stat, acts
  if (!n) { stat = d ? 'Finish a note to make a report.' : inTab ? 'No notes yet. Open a website and press the Look Here button.' : "No notes yet. Click what's wrong on the page."; acts = '' }
  else if (current && s.kind === 'git') {
    stat = s.zipped ? `<b>Saved one ZIP with ${plural(n, 'image')}</b> in Downloads. Unzip it, then drag the images into one comment on the pull request.` : `<b>${plural(s.count, 'image')} saved</b> in Downloads/pr-reviews/${esc(s.folder)}. Drag them into one comment on the pull request. Each one includes its note.`
    if (s.missing?.length) stat += `<br><b>Not saved:</b> ${esc(s.missing.join(', '))}. Get the files again.`
    acts = btn('folder', 'folder', 'Show in folder', { cls: 'pri' }) + pic('cps', 'copy', 'Copy review text') + dl('pdf', 'PDF', 'sec')
  } else if (current) {
    stat = `<b>Saved to Downloads:</b> ${esc(s.file)}. Now send that file.`
    acts = `<a class="b pri" href="${esc(mail())}" target="_blank" data-a="email">${icon.mail}Write the email</a>` + pic('folder', 'folder', 'Show in folder') + pic('cpm', 'copy', 'Copy message') + see + (R.pr ? dl('git', 'Files for GitHub', 'sec') : '')
  } else {
    stat = s ? '<b>Changed since you downloaded.</b> The saved file is out of date.' : `${n === 1 ? '1 note. Click it to edit.' : `${n} notes. Click one to edit it.`}`
    acts = (R.pr ? dl('git', s ? 'Get files again' : 'Files for GitHub', 'pri') + dl('pdf', 'PDF', 'sec') + see : dl('pdf', s ? 'Download again' : 'Download report', 'pri') + pv)
  }
  const live = alive().length, lost = lastBatch()
  let picks = '', extra = d ? `<br>${d} unfinished, not included.` : ''
  if (picking) {
    extra = ''
    ;[stat, picks] = pickText(live)
  }
  const form = R.pr || picking || !linking ? '' : `<div class="pr"><label for="link">GitHub pull request link</label><div class="in"><input type="text" id="link" placeholder="github.com/…/pull/…">${btn('unlink', 'x', '', { cls: 'ico', attrs: 'aria-label="Cancel" title="Cancel"' })}</div><p id="linkerr" role="status"></p></div>`
  const choose = picking ? btn('picking', '', 'Cancel') : live > 1 ? btn('picking', '', 'Select', { attrs: 'title="Select notes to delete"' }) : ''
  const ask = !R.pr && !linking ? `<div class="pr"${picking ? ' inert' : ''}>${btn('linking', 'link', 'GitHub pull request', { cls: 'link', attrs: 'aria-label="Link a GitHub pull request"' })}</div>` : ''
  const line = `<div class="over"><p id="stat" role="status" tabindex="-1">${stat}${extra}</p>${choose}</div>`
  const typed = $('link')?.value || '', typing = document.activeElement?.id === 'link'
  const past = others.length ? `<h3>Earlier reviews</h3>${others.map(r => `<div class="row">${btn('swap', '', `<span>${esc(r.title)}</span><small>${plural(countNotes(r), 'note')}</small>`, { id: r.id })}${btn('wipe', wipe === r.id ? '' : 'x', wipe === r.id ? 'Delete for good?' : '', { cls: wipe === r.id ? 'sec danger' : 'ico', id: r.id, attrs: `aria-label="Delete ${esc(r.title)} for good"` })}</div>`).join('')}` : ''
  seenRows.disconnect()
  D.innerHTML = `<div class="top"><div class="l"><label class="sr" for="title">Report name</label><input type="text" id="title" value="${esc(R.title)}">${inTab && !V ? '' : btn('notes', 'x', '', { cls: 'ico', attrs: 'aria-label="Close notes" title="Close"' })}</div>${live ? '' : line}<div class="acts"${picking ? ' inert' : ''}>${acts}</div>${form}${ask}${lost.length ? `<div class="undo"${picking ? ' inert' : ''}><span>${plural(lost.length, 'note')} deleted.</span>${btn('unbulk', '', 'Undo', { cls: 'sec' })}</div>` : ''}${live ? line : ''}${picking ? `<div class="picks">${picks}</div>` : ''}</div><ul id="list"${picking ? ' class="picking"' : ''}>${R.notes.map(row).join('')}</ul><div class="more">${picking ? '' : (R.notes.length ? btn('new', 'plus', 'New review', { cls: 'sec' }) : '') + past}${inTab && !picking ? `<p class="set">${btn('help', 'sliders', 'Colors and shortcuts')}</p>` : ''}</div>`
  D.querySelectorAll('[data-pic]').forEach(i => seenRows.observe(i))
  if ($('link')) { $('link').value = typed; if (typing) $('link').focus() }
  D.scrollTop = y
}
/* One menu serves the list and the note box. It sits in the browser's top layer, so nothing can cut it off. */
const menuButton = () => document.querySelector(more === 'note' ? '#comp:not([hidden]) [data-a=opts]' : `#drawer:not([hidden]) [data-a=more][data-id="${more}"]`)
function drawMenu() {
  const M = $('menu'), b = more ? menuButton() : null
  document.querySelector('#comp [data-a=opts]')?.setAttribute('aria-expanded', more === 'note' && !!b)
  if (!b) { more = 0; M.inert = true; if (M.matches(':popover-open')) M.hidePopover(); return }
  if (M.dataset.for !== String(more) || !M.matches(':popover-open')) {
    const id = more === 'note' ? cur.id : more, n = R.notes.find(n => n.id === id)
    const items = more === 'note' ? [['change', 'Point at something else', 'select'], ['tagging', tags.length ? 'Edit tags' : 'Add tags', 'tag'], ...(n ? [['drop', 'Delete note', 'trash']] : [])]
      : [['top', 'Move to top', 'top'], ['up', 'Move up', 'up'], ['down', 'Move down', 'down'], ['cpi', 'Copy image', 'copy'], ['del', `Delete note ${n.n}`, 'trash']]
    M.dataset.for = more
    M.innerHTML = items.map(([a, t, p]) => btn(a, p, t, { id, attrs: 'role="menuitem" tabindex="-1"' })).join('')
  }
  M.inert = false
  if (!M.matches(':popover-open')) M.showPopover()
  const r = b.getBoundingClientRect(), [W] = size(), w = M.offsetWidth, h = M.offsetHeight, up = r.bottom + 4 + h > innerHeight - 8 && r.top - 4 - h >= 8
  M.style.left = clamp(r.right - w, 8, Math.max(8, W - w - 8)) + 'px'
  M.style.top = (up ? r.top - 4 - h : clamp(r.bottom + 4, 8, Math.max(8, innerHeight - h - 8))) + 'px'
  M.classList.toggle('up', up)
}
const shutMenu = back => { const b = menuButton(); more = 0; drawMenu(); b?.setAttribute('aria-expanded', 'false'); if (back) b?.focus() }
const byId = b => R.notes.find(n => n.id === +b.dataset.id)
const focusOn = (a, id) => document.querySelector(`#drawer [data-a="${a}"][data-id="${id}"]`)?.focus()
function shift(n, to) {
  const L = R.notes
  L.splice(L.indexOf(n), 1)
  L.splice(clamp(to, 0, L.length), 0, n)
  more = 0
  keep()
  ui()
  focusOn('open', n.id)
  $('live').textContent = `Note ${n.n} is now ${L.indexOf(n) + 1} of ${L.length}`
}

/* report: preview and download share the same pages */
let made = { sig: '', pages: null, done: [], show: null }, urls = [], shownSig = ''
const pages = () => {
  const s = sig()
  if (made.sig !== s) {
    const m = made = { sig: s, done: [], show: null }
    m.pages = make('pages', { review: R }, p => { m.done.push(p); m.show?.(p, m.done.length - 1) })
  }
  return made.pages
}
async function drawPreview() {
  const s = sig(), box = $('prev')
  if (shownSig === s) return
  shownSig = s
  if (!ready(R).length) { box.innerHTML = ''; return }
  const job = pages(), old = urls
  urls = []
  box.innerHTML = '<div class="leaf blank"></div>'
  const leaf = (p, i) => {
    urls[i] = URL.createObjectURL(p.jpg)
    if (!i) box.innerHTML = ''
    box.insertAdjacentHTML('beforeend', `<div class="leaf" id="leaf${i}"><img loading="lazy" decoding="async" src="${urls[i]}" width="${p.width}" height="${p.height}" alt="${esc(p.texts.map(t => t.s).join(' '))}"></div>`)
  }
  made.done.forEach(leaf)
  made.show = (p, i) => { if (shownSig === s) leaf(p, i) }
  old.forEach(u => URL.revokeObjectURL(u))
  const P = await job.catch(() => null)
  if (shownSig !== s) return
  if (!P) { shownSig = made.sig = ''; box.textContent = "Couldn't make the preview. Close it and try again."; return }
  made.show = null
  P.forEach((p, i) => $(`leaf${i}`)?.insertAdjacentHTML('beforeend', p.links.filter(l => l.to).map(l => `<button class="jump" data-a="jump" data-to="${l.to}" aria-label="Go to page ${l.to + 1}" style="left:${l.x / 5.95}%;top:${l.y / 8.42}%;width:${l.w / 5.95}%;height:${l.h / 8.42}%"></button>`).join('')))
}
async function get(kind) {
  if (busy) return
  busy = kind
  if (cur) { park(); await leaveNote() }
  if (!drawerOn) { drawerOn = true; if (size()[0] < 900) { preview = false; if (now && !inTab) await display(now, true) } }
  ui()
  const s = sig(), files = await import('./files.js')
  let r
  try { r = kind === 'pdf' ? await files.savePDF(R, pages()) : await files.saveForPR(R) } catch (e) { r = { failed: e.message } }
  busy = ''
  if (r.failed) {
    ui()
    $('stat').innerHTML = `<b>Nothing was saved.</b> ${/CANCEL/.test(r.failed) ? 'The download was cancelled.' : 'Check there is free space in Downloads.'} Your notes are safe. Try again.`
  } else {
    R.saved = { ...R.saved, kind, sig: s, id: r.id, count: r.count, folder: r.folder, zipped: r.zipped, missing: r.missing }
    if (kind === 'pdf') R.saved.file = r.path.split(/[\\/]/).pop()
    else R.exports++
    R.notes = R.notes.filter(n => !n.gone)
    keep().then(() => bg('sweep')).catch(() => {})
    ui()
  }
  $('stat').focus()
  $('drawer').scrollTop = 0
}
const copied = (b, job) => {
  const tell = (p, t) => {
    b.innerHTML = icon[p] + (b.dataset.tip ? '' : t)
    if (b.dataset.tip) { b.dataset.tip = t; b.setAttribute('aria-label', t) }
    $('live').textContent = t
  }
  return job.then(() => tell('check', 'Copied'), () => tell('x', "Couldn't copy"))
}
const copyText = async t => {
  try { await navigator.clipboard.writeText(t) } catch {
    const a = document.createElement('textarea')
    a.value = t
    $('drawer').append(a)
    a.select()
    const ok = document.execCommand('copy')
    a.remove()
    if (!ok) throw new Error('copy')
  }
}

/* marks */
const hist = () => { F.hist.push(clone(cur.marks)); F.redo = [] }
const settle = () => { const m = cur?.marks[F.sel]; if (m) delete m.pend; F.sel = -1; talk(); ui(); $('txt')?.focus(); keepCur() }
function addMark(t) {
  const q = V.meta, r = cur.r, w = clamp(r.w, 60, 160), h = clamp(r.h, 30, 70), right = r.x + r.w + 16 + w < q.w
  hist()
  cur.marks.push(t === 'arrow' ? { t, x: clamp(r.x - 70, 10, q.w), y: clamp(r.y + r.h + 70, 0, q.h - 10), w: Math.max(20, Math.min(62, r.x - 18)), h: -60 } : { t, x: right ? r.x + r.w + 16 : Math.max(4, r.x - w - 16), y: r.y, w, h, pend: t === 'hide' || undefined })
  F.sel = cur.marks.length - 1
  F.tool = ''
  talk('Arrows move it, Shift+arrows resize, Delete removes, Enter when done.', true)
  ui()
  $('lay').focus()
  keepCur()
}
const step = (a, b) => { if (!a.length) return; b.push(clone(cur.marks)); cur.marks = a.pop(); F.sel = -1; ui(); keepCur() }

/* mouse and touch */
let mouse = null, drag = null, frame = 0
const into = e => { const r = $('photo').getBoundingClientRect(), k = r.width / V.meta.w; return { x: (e.clientX - r.x) / k, y: (e.clientY - r.y) / k } }
const inside = p => p.x >= 0 && p.y >= 0 && p.x <= V.meta.w && p.y <= V.meta.h
const aim = () => { const p = into(mouse); F.i = inside(p) ? at(p.x, p.y) : -1 }
const soon = fn => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; if (F) fn() }) }
const lay = $('lay')
lay.addEventListener('pointermove', e => {
  if (!F) return
  mouse = { clientX: e.clientX, clientY: e.clientY }
  if (drag) {
    const p = into(e), w = p.x - drag.x, h = p.y - drag.y
    if (Math.hypot(w, h) * F.k > 6) drag.on = true
    if (!drag.on) return
    if (F.tool) {
      if (!drag.mark) { hist(); cur.marks.push({}); drag.mark = true; $('comp').classList.add('fade') }
      cur.marks[cur.marks.length - 1] = { t: F.tool, x: drag.x, y: drag.y, w, h }
      soon(paint)
    } else if (!cur || cur.re) { F.area = norm({ x: drag.x, y: drag.y, w, h }); soon(hover) }
  } else if ((!cur || cur.re) && F.mode === 'select' && !F.hints) soon(() => { const was = F.i; aim(); if (F.i !== was) hover() })
}, { passive: true })
lay.addEventListener('pointerleave', () => { mouse = null; if (F && !drag && !cur && F.i >= 0 && !F.keys) { F.i = -1; hover() } })
lay.addEventListener('pointerdown', e => {
  if (e.button || !F) return
  e.preventDefault()
  lay.focus({ preventScroll: true })
  F.keys = false
  const p = into(e)
  if (inside(p)) { drag = p; lay.setPointerCapture(e.pointerId) }
})
lay.addEventListener('pointerup', async () => {
  if (!drag || !F) return
  const d = drag
  drag = null
  $('comp').classList.remove('fade')
  if (F.tool) { if (d.mark) { F.tool = ''; talk(); ui(); keepCur() } $('txt').focus(); return }
  if (cur && !cur.re) {
    if (dirty() || R.notes.some(n => n.id === cur.id)) { talk('Save this note first, or pick Point at something else from its menu.', true); ui(); $('txt').focus(); return }
    cur = null
    $('comp').hidden = true
  }
  if (F.area) { const r = F.area; if (r.w > 5 && r.h > 5) pick(r, 'Area'); else { F.area = null; hover() } return }
  if (F.mode === 'area') { talk('Drag to draw a box around it.'); ui(); return }
  const i = at(d.x, d.y)
  if (i >= 0) pick(V.els[i], V.els[i].t, i)
  else { talk('Nothing to pick there. Drag a box around it instead.'); ui() }
})
lay.addEventListener('pointercancel', () => { drag = null; $('comp').classList.remove('fade'); if (F) { F.area = null; ui() } })
$('over').addEventListener('wheel', e => {
  if (e.target.closest('#drawer, #prev, #tags, textarea')) return
  e.preventDefault()
  if (!e.ctrlKey) noScroll()
}, { passive: false })
$('drawer').addEventListener('wheel', () => { if (more) shutMenu() }, { passive: true })
addEventListener('resize', () => { if (more) shutMenu() })
$('comp').addEventListener('pointerdown', e => {
  if (e.target.closest('.well') && !e.target.closest('button, textarea')) { e.preventDefault(); $('txt').focus() }
  const h = e.target.closest('.hd'), f = $('comp')
  if (!h || e.target.closest('button') || size()[0] <= 560) return
  e.preventDefault()
  const x = e.clientX - f.offsetLeft, y = e.clientY - f.offsetTop
  h.setPointerCapture(e.pointerId)
  h.onpointermove = m => { f.dataset.moved = 1; f.style.left = clamp(m.clientX - x, 4, size()[0] - f.offsetWidth - 4) + 'px'; f.style.top = clamp(m.clientY - y, 4, size()[1] - f.offsetHeight - 4) + 'px'; compose() }
  h.onpointerup = h.onpointercancel = () => { h.onpointermove = null }
})
let moving = 0
$('drawer').addEventListener('dragstart', e => { const l = e.target.closest('li[data-id]'); if (l) { e.dataTransfer.setData('text/plain', l.dataset.id); moving = +l.dataset.id } })
$('drawer').addEventListener('dragover', e => { const l = e.target.closest('li[data-id]'); if (!l || !moving) return; e.preventDefault(); document.querySelectorAll('#list .over').forEach(x => x.classList.remove('over')); l.classList.add('over') })
$('drawer').addEventListener('drop', e => { const l = e.target.closest('li[data-id]'), n = R.notes.find(x => x.id === moving); moving = 0; if (!l || !n) return; e.preventDefault(); if (n !== byId(l)) shift(n, R.notes.indexOf(byId(l))) })
$('drawer').addEventListener('dragend', () => { moving = 0; document.querySelectorAll('#list .over').forEach(x => x.classList.remove('over')) })

/* buttons */
function drawHelp(err = '') {
  const M = isMac ? '⌘' : 'Ctrl+'
  const fixed = [['Arrows', 'Move to the next thing'], [ENTER, 'Choose, then save'], [`${M}1 to ${M}9`, 'Tag the note'], [`${M}Z`, 'Undo drawing'], [show('Mod+Shift+Z'), 'Redo drawing'], [`${M}Up/Down`, 'Move a note in the list'], ['Delete', 'Delete the note whose pin is selected'], ['Escape', 'Step back, then exit. Notes are kept']]
  $('help').innerHTML = `<h2 id="hh" tabindex="-1" autofocus>Settings</h2><h3 id="hc">Colors</h3><div class="tones" role="radiogroup" aria-labelledby="hc">${Object.entries(themes).map(([k, name]) => `<label><input type="radio" name="tone" value="${k}" ${k === theme ? 'checked' : ''}><span class="dot" data-tone="${k}"></span>${name}</label>`).join('')}</div><h3>Keyboard shortcuts</h3><p class="err" role="alert" ${err ? '' : 'hidden'}>${esc(err)}</p><dl>${fixed.map(([a, b]) => `<dt>${b}</dt><dd>${a}</dd>`).join('')}${Object.entries(actions).map(([k, [name]]) => `<dt>${name}</dt><dd>${btn('rebind', '', esc(show(keys[k])), { cls: 'sec', k, attrs: `aria-label="${name}: ${esc(show(keys[k]))}. Press to change"` })}</dd>`).join('')}</dl><p style="font-size:14px;color:var(--mut)">Press a key's button to change it. Pausing and opening notes are set in the browser.</p><div class="acts">${btn('closehelp', '', 'Close', { cls: 'pri' })}${btn('browserkeys', '', 'Browser shortcuts', { cls: 'sec' })}${btn('intro', '', 'Show the intro', { cls: 'sec' })}</div>`
}
let binding = '', lostTag = null
const openMenu = (id, b) => {
  if (more === id) { shutMenu(true); return }
  if (more) shutMenu()
  more = id
  b.setAttribute('aria-expanded', 'true')
  drawMenu()
  $('menu').firstElementChild.focus()
}
const A = {
  toggle: usePage,
  select: () => { clearAim(); talk("Click what's wrong."); ui(); lay.focus() },
  area: (b, e) => {
    if (cur && !cur.re) park()
    clearAim()
    F.mode = 'area'
    F.i = -1
    const q = V.meta
    if (!e?.detail) { F.area = { x: q.w / 2 - 100, y: q.h / 2 - 60, w: 200, h: 120 }; talk('Arrows move, Shift+arrows resize, Enter to choose.') } else talk('Drag to draw a box around it.')
    ui()
    lay.focus()
  },
  whole: () => { if (cur && !cur.re) park(); pick({ x: 0, y: 0, w: V.meta.w, h: V.meta.h }, 'Whole screen') },
  notes: () => { if (inTab && !V) return; picking = null; drawerOn = !drawerOn; if (!drawerOn && preview) { preview = false; if (!V && now) { display(now, true).then(() => ui()); return } } more = 0; ui(); (drawerOn ? $('stat') : V ? lay : null)?.focus() },
  help: () => { drawHelp(); $('help').showModal() },
  closehelp: () => $('help').close(),
  intro: () => chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') }),
  browserkeys: () => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }),
  rebind: b => { binding = b.dataset.k; b.textContent = 'Press a key' },
  change: () => { cur.re = true; F.i = -1; talk('Click the right thing. Your words are kept.'); ui(); lay.focus() },
  discard, blank: () => save(true),
  unbin: async () => { const b = bin.pop(); if (!b) return; if (cur) park(); if (V?.shot !== b.shot) await display(b.shot, b.shot === now); cur = b.cur; preview = false; talk(); ui('open'); $('txt').focus(); keepCur() },
  kind: b => { cur.kind = cur.kind === b.dataset.k ? '' : b.dataset.k; ui(); $('txt').focus(); keepCur() },
  tagging: () => { tagging = !tagging; talk(); ui(); $(tagging ? 'newtag' : 'txt').focus() },
  addtag: () => {
    const { name, error } = addTag($('newtag').value)
    if (error) { talk(error, true); ui(); $('newtag').focus(); return }
    cur.kind = name
    $('newtag').value = ''
    talk(`This note is now tagged ${esc(name)}.`, true)
    ui()
    $('newtag').focus()
    keepCur()
  },
  droptag: b => {
    const name = b.dataset.k, used = cur.kind === name, at = dropTag(name)
    if (used) cur.kind = ''
    lostTag = { name, at, used: used && cur.id }
    talk(`${esc(name)} deleted. Saved notes keep it.${btn('returntag', '', 'Undo')}`, true)
    ui()
    ;(document.querySelectorAll('#tags .chip')[Math.max(0, at - 1)] || $('newtag')).focus()
    keepCur()
  },
  returntag: () => { const t = lostTag; if (!t) return; lostTag = null; returnTag(t.name, t.at); if (cur && cur.id === t.used) cur.kind = t.name; talk(); ui(); $(tagging ? 'newtag' : 'txt')?.focus(); keepCur() },
  tool: (b, e) => { if (!e.detail) return addMark(b.dataset.t); F.tool = F.tool === b.dataset.t ? '' : b.dataset.t; F.sel = -1; talk(F.tool ? { box: 'Drag to draw a box.', arrow: 'Drag from the tail to the point.', hide: 'Drag over what to cover.' }[F.tool] : '', true); ui() },
  undo: () => step(F.hist, F.redo), redo: () => step(F.redo, F.hist), open: b => openNote(byId(b)),
  unlink: () => { linking = false; $('link').value = ''; ui(); document.querySelector('[data-a=linking]').focus() },
  linking: () => { linking = true; ui(); $('link').focus() },
  backnotes: async () => { preview = false; drawerOn = true; if (now && !inTab) await display(now, true); ui(); $('stat').focus() },
  preview: async () => { if (cur) { park(); await leaveNote() } preview = !preview; if (preview && size()[0] < 900) drawerOn = false; if (preview) { if (V) hidePicture() } else if (now) await display(now, true); talk(); ui(); if (preview) { $('prev').scrollTop = 0; $('prev').focus() } },
  pdf: () => get('pdf'), git: () => get('git'),
  jump: b => $(`leaf${b.dataset.to}`).scrollIntoView(),
  folder: b => { try { chrome.downloads.show(R.saved.id) } catch { b.textContent = 'File not found' } },
  email: () => { $('stat').innerHTML = `<b>Attach ${esc(R.saved.file)}</b> to the email, then press send.` },
  cpm: b => copied(b, copyText(message())),
  cps: async b => copied(b, copyText((await import('./files.js')).summary(R))),
  cpi: b => { const n = byId(b); copied(b, navigator.clipboard.write([new ClipboardItem({ 'image/png': make('png', { note: n, review: R }) })])) },
  first: b => { const n = byId(b), v = !n.first; R.notes.forEach(x => { x.first = false }); n.first = v; keep(); ui(); focusOn('first', n.id) },
  more: b => openMenu(+b.dataset.id, b), opts: b => openMenu('note', b),
  top: b => shift(byId(b), 0), up: b => shift(byId(b), R.notes.indexOf(byId(b)) - 1), down: b => shift(byId(b), R.notes.indexOf(byId(b)) + 1),
  del: async b => { const n = byId(b); if (cur?.id === n.id) { cur = null; keepCur(); await leaveNote() } n.gone = true; more = 0; keep(); ui(); focusOn('restore', n.id) },
  picking: () => { picking = picking ? null : new Set(); ui(); (picking ? document.querySelector('[data-pick]') : document.querySelector('#drawer [data-a=picking]') || $('stat')).focus() },
  pickall: () => { const all = alive(); picking = new Set(picking.size === all.length ? [] : all.map(n => n.id)); drawPicked(); document.querySelector('[data-a=pickall]').focus() },
  bulk: async () => {
    if (!picking?.size) return
    const ids = picking, at = Date.now()
    picking = null
    if (cur && ids.has(cur.id)) { cur = null; keepCur(); await leaveNote() }
    for (const n of R.notes) if (ids.has(n.id)) Object.assign(n, { gone: true, batch: at })
    keep()
    ui()
    document.querySelector('[data-a=unbulk]').focus()
  },
  unbulk: () => { for (const n of lastBatch()) { n.gone = false; delete n.batch } keep(); ui(); $('stat').focus() },
  restore: b => { const n = byId(b); n.gone = false; keep(); ui(); focusOn('open', n.id) },
  drop: async b => {
    const n = byId(b), id = n.id
    if (cur) { park(); await leaveNote() }
    const gone = R.notes.find(x => x.id === id)
    gone.gone = true
    keep()
    talk(`Note ${gone.n} deleted.${btn('undrop', '', 'Undo', { id })}`)
    ui()
    ;(V ? lay : $('stat')).focus()
  },
  undrop: b => { const n = byId(b); n.gone = false; landed = n.id; keep(); talk(`Note ${n.n} is back.`); ui(); (V ? lay : $('stat')).focus() },
  new: async () => { picking = null; if (cur) { park(); await leaveNote() } const title = R.title; await chain; await change(ME, db => { const r = newReview(); db.reviews[r.id] = r; db.current = r.id; adoptAll(db) }); linking = false; if (!inTab) { preview = false; if (!V && now) await display(now, true) } talk(`New review started. ${esc(title)} is kept under Earlier reviews.`); ui(); $('stat')?.focus() },
  swap: async b => { picking = null; if (cur) { park(); await leaveNote() } await chain; await change(ME, db => { if (!db.reviews[db.current].notes.length) delete db.reviews[db.current]; db.current = b.dataset.id; adoptAll(db) }); talk(); ui(); $('stat').focus() },
  wipe: async b => { const id = b.dataset.id; if (wipe !== id) { wipe = id; watchCover(); ui(); document.querySelector(`[data-a=wipe][data-id="${id}"]`).focus(); return } if (covered) { if (covered === 'yes') { talk('Something on this page is covering the extension, so nothing was deleted. Delete it from the notes tab instead.', true); ui() } return } wipe = ''; await change(ME, db => { delete db.reviews[id]; adoptAll(db) }); bg('sweep'); ui(); $('stat').focus() }
}
// A website could lay its own picture over ours to steer clicks, so a permanent delete needs a clear view.
let covered = '', cover = null
const watchCover = () => {
  cover?.disconnect()
  covered = ''
  if (inTab) return
  covered = 'unsure'
  cover = new IntersectionObserver(list => { const v = list.at(-1).isVisible; covered = v === false ? 'yes' : '' }, { trackVisibility: true, delay: 100 })
  cover.observe(document.documentElement)
}
const keyed = on => document.documentElement.classList.toggle('keyed', on)
addEventListener('keydown', () => keyed(true), true)
addEventListener('pointerdown', () => keyed(false), true)
$('comp').addEventListener('submit', e => { e.preventDefault(); save() })
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]')
  const a = b?.dataset.a, armed = wipe && a !== 'wipe'
  if (armed) wipe = ''
  if (b) {
    if (say && b.closest('#drawer')) { talk(); $('say').hidden = true }
    if (more && !['more', 'opts', 'cpi'].includes(a)) shutMenu()
    A[a]?.(b, e)
    if (armed && !b.isConnected) return
    if (armed) ui()
    return
  }
  if (armed) ui()
  if (more && !e.target.closest('#menu')) shutMenu()
})
document.addEventListener('input', e => {
  const t = e.target
  if (t.dataset.pick) { const id = +t.dataset.pick; t.checked ? picking.add(id) : picking.delete(id); drawPicked(); return }
  if (t.name === 'tone') { setColors(t.value).catch(failed); return }
  if (t.id === 'txt') { cur.note = t.value; $('err').hidden = true; keepCur() }
  else if (t.id === 'title') {
    const was = R.saved?.sig === sig()
    R.title = t.value
    keep()
    if (was) { const a = t.selectionStart; ui(); $('title').focus(); $('title').setSelectionRange(a, a) }
  } else if (t.id === 'link') {
    const m = prLink(t.value.match(/[^\s()<>"']+\/pull\/\d+/)?.[0])
    if (m) { R.pr = m; R.title = `${m.repo} #${m.number} review`; linking = false; keep(); ui(); $('stat').focus() }
    else $('linkerr').textContent = t.value.length > 12 ? 'Copy the link from the pull request page. It has /pull/ in it.' : ''
  }
})
let sizing = 0
addEventListener('resize', () => { cancelAnimationFrame(sizing); sizing = requestAnimationFrame(() => ui('resize')) })

/* keyboard */
const DIR = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], h: [-1, 0], l: [1, 0], k: [0, -1], j: [0, 1] }
function near(d) {
  const c = V.els[F.i] || { x: V.meta.w / 2, y: 0, w: 0, h: 0 }, cx = c.x + c.w / 2, cy = c.y + c.h / 2
  let best = -1, score = Infinity
  V.els.forEach((r, i) => {
    if (r.box || i === F.i || (c.w && r.x >= c.x - 1 && r.y >= c.y - 1 && r.x + r.w <= c.x + c.w + 1 && r.y + r.h <= c.y + c.h + 1)) return
    const gap = d[0] ? (d[0] > 0 ? r.x - (c.x + c.w) : c.x - (r.x + r.w)) : (d[1] > 0 ? r.y - (c.y + c.h) : c.y - (r.y + r.h))
    if (gap < -6) return
    const side = d[0] ? Math.max(0, r.y - (c.y + c.h), c.y - (r.y + r.h)) : Math.max(0, r.x - (c.x + c.w), c.x - (r.x + r.w))
    const off = d[0] ? Math.abs(r.y + r.h / 2 - cy) : Math.abs(r.x + r.w / 2 - cx), q = Math.max(0, gap) + side * 3 + off * .1
    if (q < score) { score = q; best = i }
  })
  return best
}
function nest(out) {
  const c = V.els[F.i]
  if (!c) return -1
  const has = (a, b) => a.x <= b.x + 1 && a.y <= b.y + 1 && a.x + a.w >= b.x + b.w - 1 && a.y + a.h >= b.y + b.h - 1 && a.w * a.h > b.w * b.h + 4
  let best = -1, s = out ? Infinity : 0
  V.els.forEach((r, i) => { const z = r.w * r.h; if (out ? has(r, c) && z < s : has(c, r) && z > s) { s = z; best = i } })
  return best
}
function letters() {
  const L = V.els.map((r, i) => ({ r, i })).filter(({ r }) => !r.box).slice(0, 676), K = 'asdfghjklweruioqptyvcmnbxz', size = Math.min(26, Math.max(9, Math.ceil(Math.sqrt(L.length))))
  F.i = -1
  F.hints = { s: '', L: L.map((x, n) => ({ ...x, k: K[n / size | 0] + K[n % size] })) }
  hover()
  $('hints').innerHTML = F.hints.L.map(h => { const s = scr(h.r); return `<span data-k="${h.k}" style="left:${Math.max(24, s.x - 2)}px;top:${Math.max(2, s.y)}px">${h.k}</span>` }).join('')
}
const unhint = () => { F.hints = null; $('hints').innerHTML = ''; hover() }
document.addEventListener('keydown', async e => {
  const k = e.key, t = e.target, stop = () => e.preventDefault()
  if (e.isComposing) return
  if ($('help').open) {
    if (!binding) return
    stop()
    if (['Shift', 'Alt', 'Control', 'Meta'].includes(k)) return
    const name = binding
    binding = ''
    const err = k === 'Escape' ? '' : await setKey(name, e)
    drawHelp(err)
    document.querySelector(`#help [data-k="${name}"]`).focus()
    ui()
    return
  }
  if (more) {
    const L = [...$('menu').children], i = L.indexOf(document.activeElement), to = { ArrowDown: i + 1, ArrowUp: i < 0 ? -1 : i - 1, Home: 0, End: -1 }[k]
    if (to !== undefined) { stop(); L.at(to % L.length).focus(); return }
    if (k === 'Escape' || k === 'Tab') { stop(); shutMenu(true); return }
    if (i >= 0) return
  }
  const item = t.closest?.('#list li[data-id]')
  if (item && hasMod(e) && (k === 'ArrowUp' || k === 'ArrowDown')) { stop(); const n = byId(item); shift(n, R.notes.indexOf(n) + (k === 'ArrowUp' ? -1 : 1)); return }
  if (t.id === 'link' && k === 'Escape') { stop(); A.unlink(); return }
  if (picking && t.closest?.('#drawer')) {
    if (k === 'Escape') { stop(); A.picking(); return }
    if (hasMod(e) && k.toLowerCase() === 'a') { stop(); picking = new Set(alive().map(n => n.id)); drawPicked(); return }
    if (t.dataset.pick && (k === 'Delete' || k === 'Backspace')) { stop(); A.bulk(); return }
    if (t.dataset.pick && (k === 'ArrowDown' || k === 'ArrowUp')) { stop(); const L = [...document.querySelectorAll('[data-pick]')]; L[clamp(L.indexOf(t) + (k === 'ArrowDown' ? 1 : -1), 0, L.length - 1)].focus(); return }
  }
  if (t.closest?.('#drawer') && k === 'Escape') { stop(); A.notes(); return }
  if (k === 'Tab' && !inTab) {
    const L = [...$('over').querySelectorAll('button,textarea,input,a[href]')].filter(x => !x.disabled && x.tabIndex >= 0 && x.checkVisibility())
    if (F?.sel >= 0 && t === lay && cur.marks.length > 1) { stop(); F.sel = (F.sel + 1) % cur.marks.length; ui(); lay.focus(); return }
    const i = L.indexOf(t)
    if (L.length && (e.shiftKey ? i <= 0 : i === L.length - 1 || i < 0)) { stop(); L[e.shiftKey ? L.length - 1 : 0].focus() }
    return
  }
  const pinned = t.closest?.('.pin[data-id]')
  if (pinned && (k === 'Delete' || k === 'Backspace')) { stop(); A.drop(pinned); return }
  if (!F) { if (k === 'Escape') { stop(); if (preview && !inTab) A.preview() } return }
  if (t.closest?.('#drawer')) return
  const c = cur && !cur.re, txt = t.id === 'txt', act = does(e)
  if (tagging && k === 'Escape') { stop(); A.tagging(); return }
  if (t.id === 'newtag') {
    if (k === 'Enter') { stop(); t.value.trim() ? A.addtag() : A.tagging() }
    return
  }
  if (hasMod(e)) {
    const n = /^Digit[1-9]$/.test(e.code) && !e.shiftKey ? +e.code.at(-1) : 0
    if (n) { stop(); if (c && tags[n - 1]) A.kind({ dataset: { k: tags[n - 1] } }); return }
    if (['box', 'arrow', 'hide'].includes(act)) { stop(); if (c) addMark(act); return }
  }
  if (c && !txt && !isMac && hasMod(e) && k.toLowerCase() === 'y') { stop(); A.redo(); return }
  if (c && !txt && hasMod(e) && k.toLowerCase() === 'z') { stop(); e.shiftKey ? A.redo() : A.undo(); return }
  if (txt) { if (k === 'Enter' && !e.shiftKey) { stop(); if (!e.repeat) save() } else if (k === 'Escape') { stop(); park(); await leaveNote(); ui(); (V ? lay : $('stat')).focus() } return }
  if (k === 'Escape') {
    stop()
    if (F.tool) { F.tool = ''; talk(); ui(); $('txt').focus() }
    else if (F.sel >= 0) settle()
    else if (F.hints) unhint()
    else if (F.area) A.select()
    else if (cur?.re) { cur.re = false; talk(); ui(); $('txt').focus() }
    else if (c) { park(); await leaveNote(); ui(); (V ? lay : $('stat')).focus() }
    else if (F.mode === 'area') A.select()
    else if (drawerOn && !inTab) A.notes()
    else if (inTab) usePage()
    else if (!e.repeat) exit()
    return
  }
  if (t.closest?.('button') && (k === 'Enter' || k === ' ')) return
  if (e.ctrlKey || e.metaKey || e.altKey) return
  const d = DIR[k] || DIR[k.toLowerCase()]
  if (c) {
    const m = cur.marks[F.sel]
    if (!m) { if (k === 'Enter') { stop(); $('txt').focus() } return }
    if (d) { stop(); if (e.shiftKey) { m.w += d[0] * 10; m.h += d[1] * 10 } else { m.x += d[0] * 10; m.y += d[1] * 10 } soon(paint); keepCur() }
    else if (k === 'Enter') { stop(); settle() }
    else if (k === 'Delete' || k === 'Backspace') { stop(); hist(); cur.marks.splice(F.sel, 1); settle() }
    return
  }
  if (F.hints) {
    stop()
    if (k.length > 1) return
    F.hints.s += k.toLowerCase()
    const L = F.hints.L.filter(x => x.k.startsWith(F.hints.s))
    if (L.length === 1) pick(V.els[L[0].i], V.els[L[0].i].t, L[0].i)
    else if (!L.length) unhint()
    else document.querySelectorAll('#hints span').forEach(s => { s.hidden = !s.dataset.k.startsWith(F.hints.s) })
    return
  }
  if (k === '?') { stop(); A.help(); return }
  if (F.area) {
    const r = F.area, q = V.meta
    if (d) { stop(); if (e.shiftKey) { r.w = clamp(r.w + d[0] * 20, 20, q.w - r.x); r.h = clamp(r.h + d[1] * 20, 20, q.h - r.y) } else { r.x = clamp(r.x + d[0] * 20, 0, q.w - r.w); r.y = clamp(r.y + d[1] * 20, 0, q.h - r.h) } soon(hover) }
    else if (k === 'Enter') { stop(); pick(r, 'Area') }
    return
  }
  if (d || act === 'out' || act === 'in') {
    stop()
    const i = d ? near(d) : nest(act === 'out')
    F.keys = true
    if (i >= 0) { F.i = i; hover(); $('live').textContent = `${V.els[i].t}, ${i + 1} of ${V.els.length}` } else $('live').textContent = 'Nothing further that way'
  } else if (k === 'Enter' && F.i >= 0) { stop(); pick(V.els[F.i], V.els[F.i].t, F.i) }
  else if (['PageDown', 'PageUp', 'Home', 'End', ' '].includes(k)) { stop(); noScroll() }
  else if (act === 'letters') { stop(); letters() }
  else if (['select', 'area', 'whole'].includes(act)) { stop(); A[act]() }
})
chrome.runtime.onMessage.addListener((m, s, reply) => {
  if (m.to !== 'app' || m.tab !== TAB || s.id !== chrome.runtime.id || s.tab) return
  reply({})
  keyed(true)
  if (m.op === 'toggle') usePage()
  if (m.op === 'notes') { if (cur) { park(); leaveNote().then(A.notes) } else A.notes() }
})

/* start */
const pauseReady = async () => {
  const got = (await chrome.storage.session.get(PAUSE))[PAUSE]
  if (got) return got
  return new Promise(r => { const l = c => { if (c[PAUSE]?.newValue) { chrome.storage.session.onChanged.removeListener(l); r(c[PAUSE].newValue) } }; chrome.storage.session.onChanged.addListener(l); chrome.storage.session.get(PAUSE).then(x => x[PAUSE] && l({ [PAUSE]: { newValue: x[PAUSE] } })) })
}
document.documentElement.classList.add('loading')
const [db] = await Promise.all([loadAll(), loadKeys(), loadTags(), loadColors()])
adoptAll(db)
if (!inTab) {
  const p = await pauseReady()
  now = p.shot
  await display(now, true, true)
  const strange = !p.practice && ready(R).length && !R.hosts.includes(p.host)
  talk(p.practice ? 'Page paused. Click the misspelled sentence.' : strange ? `Adding to ${esc(R.title)}.${btn('new', '', 'Start a new review')}` : `Page paused. Click what's wrong.`)
  if (params.has('resumed')) {
    const c = (await chrome.storage.local.get(CUR))[CUR]
    if (c) { if (c.shot !== now) await display(c.shot, false); cur = c; delete cur.re; talk() }
  }
}
ui(cur ? 'open' : 'none')
document.documentElement.classList.remove('loading')
;(cur ? $('txt') : drawerOn ? $('stat') : lay)?.focus()
if (inTab) { document.title = `${R.title}`; if (params.has('blocked') || location.search === '?blocked') { talk("This page can't be captured. Try it on the website itself."); ui() } }
for (let i = 0; !inTab && i < 12 && !document.hasFocus(); i++) { await bg('focus').catch(() => {}); await new Promise(r => setTimeout(r, 40)) }
document.documentElement.dataset.ready = '1'
