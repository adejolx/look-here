import { putShot, loadAll, change, adopt, sweep, countNotes } from './store.js'
import { cleanPage, cleanParts, plain, prLink } from './safe.js'

const OWN = chrome.runtime.getURL('')
const busy = new Set()
const wait = ms => new Promise(r => setTimeout(r, ms))
const page = async (tab, op, data = {}) => {
  const r = await chrome.tabs.sendMessage(tab, { to: 'page', op, ...data }, { frameId: 0 })
  if (r?.error) throw new Error(r.error)
  return r
}
const app = (tab, op) => chrome.runtime.sendMessage({ to: 'app', tab, op })
const session = chrome.storage.session
// Saved notes are readable only by the extension's own pages, never by the script that runs inside a website.
const locked = chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })
// A website can load our frames too, so each frame we add carries a pass that works once, in one tab.
const admit = async (id, op, data = {}) => {
  const pass = crypto.randomUUID()
  await session.set({ [`pass:${id}:${pass}`]: 1 })
  return page(id, op, { ...data, pass })
}

const inject = async tab => {
  if (tab.url?.startsWith(OWN)) return
  await locked
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['page.js'] })
}

const shoot = async windowId => {
  for (let i = 0; ; i++) {
    try { return await chrome.tabs.captureVisibleTab(windowId, { format: 'png' }) }
    catch (e) {
      if (i > 3 || !/MAX_CAPTURE/.test(e.message)) throw e
      await wait(350)
    }
  }
}

const take = async (tab, shown) => {
  const raw = await page(tab.id, 'collect')
  const [png, found, zoom] = await Promise.all([tab.url?.startsWith(OWN) ? chrome.tabs.sendMessage(tab.id, { to: 'welcome' }) : shoot(tab.windowId), page(tab.id, 'elements'), chrome.tabs.getZoom(tab.id).catch(() => 1)])
  // The browser photographs whichever tab is in front, so make sure that is still this one.
  const at = await chrome.tabs.get(tab.id)
  if (!at.active || tab.switched) throw new Error('SWITCHED')
  const info = cleanPage(raw, at.url || tab.url), els = cleanParts(found.els)
  const showing = shown?.()
  const shot = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const blob = await (await fetch(png)).blob()
  const pause = { shot, ...info, zoom, practice: !!tab.url?.startsWith(OWN + 'welcome') }
  await putShot({ id: shot, blob, els, meta: pause })
  await session.set({ [`pause:${tab.id}`]: pause })
  await showing
  return pause
}

const capture = async (tab, shown) => {
  const watch = i => { if (i.windowId === tab.windowId && i.tabId !== tab.id) tab.switched = true }
  chrome.tabs.onActivated.addListener(watch)
  try { return await take(tab, shown) } finally { chrome.tabs.onActivated.removeListener(watch) }
}

const blocked = async tab => {
  try {
    await chrome.action.setPopup({ tabId: tab.id, popup: 'blocked.html' })
    await chrome.action.openPopup({ windowId: tab.windowId })
  } catch { await chrome.tabs.create({ url: 'notes.html?blocked' }) }
  finally { await chrome.action.setPopup({ tabId: tab.id, popup: '' }) }
}

const exclusive = async (tab, fn) => {
  if (busy.has(tab.id)) return
  busy.add(tab.id)
  try { await fn() } finally { busy.delete(tab.id) }
}

const pause = async (tab, opts = {}) => {
  await adopt(`cur:${tab.id}`)
  await session.remove(`pause:${tab.id}`)
  try { await capture(tab, () => admit(tab.id, 'show', { drawer: !!opts.drawer })) }
  catch (e) { await page(tab.id, 'restore').catch(() => {}); throw e }
}

const live = async (tab, say = '') => {
  await session.remove(`pause:${tab.id}`)
  await session.set({ [`dock:${tab.id}`]: { say } })
  await admit(tab.id, 'live')
}

const press = (tab, opts = {}) => exclusive(tab, async () => {
  if (tab.url?.startsWith(OWN) && !tab.url.startsWith(OWN + 'welcome')) return
  try { await inject(tab) }
  catch { return opts.drawer ? openNotes() : blocked(tab) }
  const { open } = await page(tab.id, 'status')
  if (open) {
    try { await app(tab.id, opts.drawer ? 'notes' : 'toggle') } catch { await live(tab) }
    return
  }
  const pr = prLink(tab.url)
  const seen = (await session.get(`dock:${tab.id}`))[`dock:${tab.id}`]
  if (pr && !opts.drawer && !opts.force && seen?.pr !== pr.url) {
    const db = await loadAll()
    const on = db.reviews[db.current].pr?.url === pr.url
    await session.set({ [`dock:${tab.id}`]: { pr: pr.url, ask: !on, say: on ? 'started' : '' } })
    await admit(tab.id, 'live')
    return
  }
  try { await pause(tab, opts) } catch (e) { if (e.message !== 'SWITCHED') { console.warn(e); await blocked(tab) } }
})

const openNotes = async () => {
  const url = chrome.runtime.getURL('notes.html')
  const [old] = await chrome.runtime.getContexts({ contextTypes: ['TAB'], documentUrls: [url] })
  if (old) await chrome.tabs.update(old.tabId, { active: true })
  else await chrome.tabs.create({ url })
}

chrome.action.onClicked.addListener(tab => press(tab))
chrome.commands.onCommand.addListener((name, tab) => { if (name === 'notes' && tab) press(tab, { drawer: true }) })
chrome.contextMenus.onClicked.addListener((info, tab) => press(tab, { force: true }))

chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (m.to !== 'bg' || sender.id !== chrome.runtime.id || !sender.url?.startsWith(OWN)) return
  const tab = sender.tab, own = !tab || (sender.frameId === 0 && !/^(app|dock)\.html/.test(sender.url.slice(OWN.length)))
  const enter = async () => {
    const k = `pass:${tab?.id}:${m.pass}`
    if (!tab || !(await session.get(k))[k]) return 0
    await session.remove(k)
    await session.set({ [`frame:${tab.id}`]: sender.documentId })
    return tab.id
  }
  const known = async () => own || (await session.get(`frame:${tab.id}`))[`frame:${tab.id}`] === sender.documentId
  const ops = {
    pause: () => press(tab, { drawer: m.drawer, force: true }),
    live: () => live(tab, m.say),
    focus: () => page(tab.id, 'focus'),
    describe: async () => { const s = await page(tab.id, 'describe', { i: m.i }); return plain(s, 300) },
    size: () => page(tab.id, 'size', { w: m.w, h: m.h, glass: m.glass, solid: m.solid, rim: m.rim }),
    hide: async () => { await session.remove(`dock:${tab.id}`); await page(tab.id, 'gone') },
    exit: async () => { await session.remove([`pause:${tab.id}`, `dock:${tab.id}`]); await page(tab.id, 'exit') },
    notes: openNotes,
    sweep
  }
  const run = async () => m.op === 'enter' ? enter() : Object.hasOwn(ops, m.op) && await known() ? ops[m.op]() : Promise.reject(new Error('Not allowed'))
  run().then(r => reply({ ok: true, r }), e => reply({ error: e.message }))
  return true
})

const badge = async () => {
  const db = await loadAll()
  const n = countNotes(db.reviews[db.current])
  await chrome.action.setBadgeBackgroundColor({ color: '#ffd400' })
  await chrome.action.setBadgeTextColor({ color: '#14181c' })
  await chrome.action.setBadgeText({ text: n ? String(n) : '' })
}
chrome.storage.local.onChanged.addListener(c => { if (c.db) badge() })

chrome.tabs.onRemoved.addListener(async id => {
  await adopt(`cur:${id}`)
  await session.remove([`pause:${id}`, `dock:${id}`, `frame:${id}`, ...Object.keys(await session.get(null)).filter(k => k.startsWith(`pass:${id}:`))])
})
chrome.tabs.onUpdated.addListener(async (id, info, tab) => {
  if (info.status !== 'complete') return
  const s = await session.get([`pause:${id}`, `dock:${id}`])
  const cur = (await chrome.storage.local.get(`cur:${id}`))[`cur:${id}`]
  const writing = cur && (cur.note?.trim() || cur.marks?.length)
  if (!cur && !s[`pause:${id}`] && !s[`dock:${id}`]) return
  try {
    await inject(tab)
    if (writing && s[`pause:${id}`]) await admit(id, 'show', { resumed: true })
    else {
      await adopt(`cur:${id}`)
      if (s[`dock:${id}`]?.ask) await session.set({ [`dock:${id}`]: { say: '' } })
      await session.remove(`pause:${id}`)
      await admit(id, 'live')
    }
  } catch {
    await adopt(`cur:${id}`)
    await session.remove([`pause:${id}`, `dock:${id}`])
  }
})

const purge = () => change('tidy', db => { for (const r of Object.values(db.reviews)) r.notes = r.notes.filter(n => !n.gone) })
const tidy = async () => { await adopt(null); await purge(); await sweep(); await badge() }
chrome.runtime.onStartup.addListener(tidy)
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  chrome.contextMenus.create({ id: 'note', title: 'Add a note here', contexts: ['all'] }, () => chrome.runtime.lastError)
  if (reason === 'install') chrome.tabs.create({ url: 'welcome.html' })
  await tidy()
})
