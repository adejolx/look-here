import { covers } from './picture.js'

let worker, count = 0
const waiting = new Map()
export const paint = (job, data, part) => new Promise((resolve, reject) => {
  if (!worker) {
    worker = new Worker('painter.js', { type: 'module' })
    worker.onmessage = ({ data: m }) => { const w = waiting.get(m.id); if (m.part) { w.part?.(m.part); return } waiting.delete(m.id); m.error ? w.reject(new Error(m.error)) : w.resolve(m.r) }
    worker.onerror = () => { for (const w of waiting.values()) w.reject(new Error('The picture maker stopped.')); waiting.clear(); worker = null }
  }
  waiting.set(++count, { resolve, reject, part })
  worker.postMessage({ id: count, job, ...data })
})

const thumbs = new Map()
const keyOf = (n, notes) => JSON.stringify([n.shot, n.r, n.marks, n.n, covers(notes, n.shot, n.id)])
export const thumb = (n, notes, width = 76) => {
  const key = keyOf(n, notes)
  if (!thumbs.has(key)) {
    const made = paint('thumb', { note: n, notes: notes.filter(x => x.shot === n.shot), width }).then(b => made.url = URL.createObjectURL(b))
    thumbs.set(key, made)
    made.catch(() => thumbs.delete(key))
  }
  return thumbs.get(key)
}
thumb.ready = (n, notes) => thumbs.get(keyOf(n, notes))?.url
