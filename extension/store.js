const open = () => new Promise((resolve, reject) => {
  const r = indexedDB.open('feedback', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('shots', { keyPath: 'id' })
  r.onsuccess = () => resolve(r.result)
  r.onerror = () => reject(r.error)
})
let opening
const shots = async (mode, run) => {
  const db = await (opening ??= open())
  return new Promise((resolve, reject) => {
    const tx = db.transaction('shots', mode)
    const req = run(tx.objectStore('shots'))
    tx.oncomplete = () => resolve(req.result)
    tx.onerror = tx.onabort = () => reject(tx.error)
  })
}
export const putShot = shot => shots('readwrite', s => s.put(shot))
export const getShot = id => shots('readonly', s => s.get(id))

export const newReview = (title = 'Feedback') => ({
  id: crypto.randomUUID(), title, pr: null, notes: [], seq: 0, saved: null, hosts: [], exports: 0, at: Date.now()
})
export const loadAll = async () => {
  const { db } = await chrome.storage.local.get('db')
  if (db?.reviews?.[db.current]) return db
  const r = newReview()
  return { current: r.id, reviews: { ...db?.reviews, [r.id]: r } }
}
export const saveAll = (db, by) => chrome.storage.local.set({ db: { ...db, by } })
export const countNotes = r => r.notes.filter(n => !n.gone).length

// Every writer of the whole store goes through one lock, so a closing tab cannot undo another tab's save.
export const change = (by, fn) => navigator.locks.request('feedback-db', async () => {
  const db = await loadAll()
  const out = await fn(db)
  await saveAll(db, by)
  return out
})

export const adopt = async keys => {
  const all = await chrome.storage.local.get(keys)
  const left = Object.entries(all).filter(([k]) => k.startsWith('cur:'))
  if (!left.length) return
  await change('adopt', db => {
    for (const [, c] of left) {
      const r = db.reviews[c.review] || db.reviews[db.current]
      const old = r.notes.find(n => n.id === c.id)
      if (!c.note?.trim() && !c.marks?.length) continue
      const draft = old ? old.draft : true
      const note = { ...c, re: false, draft, n: c.n || ++r.seq }
      if (old && !old.draft && !note.note.trim()) note.note = old.note
      if (old) Object.assign(old, note)
      else r.notes.push(note)
    }
  })
  await chrome.storage.local.remove(left.map(([k]) => k))
}

export const sweep = async () => {
  const db = await loadAll()
  const local = await chrome.storage.local.get(null)
  const session = await chrome.storage.session.get(null)
  const used = new Set()
  for (const r of Object.values(db.reviews)) for (const n of r.notes) used.add(n.shot)
  for (const [k, v] of Object.entries(local)) if (k.startsWith('cur:')) used.add(v.shot)
  for (const [k, v] of Object.entries(session)) if (k.startsWith('pause:')) used.add(v.shot)
  const keys = await shots('readonly', s => s.getAllKeys())
  const spare = keys.filter(k => !used.has(k) && Number(k.split('-')[0]) < Date.now() - 6e4)
  if (spare.length) await shots('readwrite', s => { let q; for (const k of spare) q = s.delete(k); return q })
}
