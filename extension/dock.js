import { icon, esc, btn } from './icons.js'
import { prLink, prName } from './safe.js'
import { loadColors, onColors } from './colors.js'
import { loadAll, change, newReview, countNotes } from './store.js'
const tab = (await chrome.runtime.sendMessage({ to: 'bg', op: 'enter', pass: new URLSearchParams(location.search).get('pass') }))?.r
if (!tab) await new Promise(() => {})
const key = `dock:${tab}`, box = document.getElementById('box')
const bg = (op, data) => chrome.runtime.sendMessage({ to: 'bg', op, ...data })
const draw = async () => {
  const [{ [key]: s = {} }, db] = await Promise.all([chrome.storage.session.get(key), loadAll()])
  const r = db.reviews[db.current], pr = s.pr && prLink(s.pr)
  box.className = s.ask || s.say === 'started' ? 'bar ask' : 'bar'
  box.innerHTML = s.ask ? `<span role="status">Review ${esc(prName(pr))}?</span>${btn('start', '', 'Start review', { cls: 'pri' })}${btn('later', '', 'Not now')}`
    : s.say === 'started' ? `<span role="status">Reviewing ${esc(`${pr.repo} #${pr.number}`)}. Open the preview, then press the Look Here button there.</span>${btn('hide', 'x', '', { cls: 'ico', attrs: 'aria-label="Close"' })}`
    : `${s.say ? `<span role="status">${esc(s.say)}</span><i></i>` : ''}${btn('pause', 'plus', 'Add note')}<i></i>${btn('drawer', 'notes', `Notes<span class="num">${countNotes(r)}</span>`)}${btn('hide', 'x', '', { cls: 'ico', attrs: 'aria-label="Hide this bar" title="Hide this bar. Notes are kept."' })}`
  const c = getComputedStyle(document.documentElement), [glass, solid, rim] = ['--glass', '--solid', '--rim'].map(k => c.getPropertyValue(k))
  bg('size', { w: Math.ceil(box.getBoundingClientRect().width), h: 46, glass, solid, rim })
}
document.addEventListener('click', async e => {
  const a = e.target.closest('[data-a]')?.dataset.a, { [key]: s } = await chrome.storage.session.get(key)
  if (a === 'pause') bg('pause')
  if (a === 'drawer') bg('pause', { drawer: true })
  if (a === 'hide') bg('hide')
  if (a === 'later') { await chrome.storage.session.set({ [key]: { pr: s.pr, say: '' } }); draw() }
  if (a === 'start') {
    const m = prLink(s.pr)
    await change('dock', db => {
      let r = Object.values(db.reviews).find(r => r.pr?.url === s.pr) || db.reviews[db.current]
      if (!r.pr && (r.notes.length || r.pr)) r = newReview()
      if (r.pr?.url !== s.pr) { if (r.pr) r = newReview(); Object.assign(r, { pr: m, title: `${m.repo} #${m.number} review` }) }
      db.reviews[r.id] = r
      db.current = r.id
    })
    await chrome.storage.session.set({ [key]: { pr: s.pr, say: 'started' } })
    draw()
  }
})
chrome.storage.local.onChanged.addListener(c => { if (c.db) draw() })
onColors(draw)
await loadColors()
document.fonts.load('500 14px Archivo').then(draw)
