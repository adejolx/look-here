import { getShot } from './store.js'

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
export const norm = m => ({ x: Math.min(m.x, m.x + m.w), y: Math.min(m.y, m.y + m.h), w: Math.abs(m.w), h: Math.abs(m.h) })
export const outline = (r, o = 4) => `M${r.x - o} ${r.y - o}h${r.w + 2 * o}v${r.h + 2 * o}h${-r.w - 2 * o}z`
export const isWhole = n => n.r.w >= n.w * .95 && n.r.h >= n.h * .95
const YELLOW = '#ffd400', EDGE = '#14181c', BLUE = '#0a62d0'

export const bounds = n => {
  const a = [n.r, ...n.marks.map(norm)], x = Math.min(...a.map(q => q.x)), y = Math.min(...a.map(q => q.y))
  return { x, y, w: Math.max(...a.map(q => q.x + q.w)) - x, h: Math.max(...a.map(q => q.y + q.h)) - y }
}
export const closeup = n => {
  const b = bounds(n)
  let w = Math.max(320, b.w * 1.5, b.w + 80), h = Math.max(180, b.h + 90)
  w = Math.min(n.w, Math.max(w, h * 1.3))
  h = Math.min(n.h, Math.max(h, w * .45))
  return { x: clamp(b.x + b.w / 2 - w / 2, 0, n.w - w), y: clamp(b.y + b.h / 2 - h / 2, 0, n.h - h), w, h }
}
export const full = n => ({ x: 0, y: 0, w: n.w, h: n.h })

const double = (d, outer, inner, w, k) => [{ d, stroke: outer, width: (w + 4) * k }, { d, stroke: inner, width: w * k }]
export const ring = (r, k = 1, o = 4) => double(outline(r, o), EDGE, YELLOW, 3, k)
export const markPaths = (marks, selected = -1, k = 1) => marks.flatMap((m, i) => {
  const q = norm(m), grab = i === selected ? [{ d: outline(q, 6), stroke: '#fff', width: 3 }, { d: outline(q, 6), stroke: EDGE, width: 1.5, dash: [5, 4] }] : []
  if (m.t === 'hide') return [{ d: outline(q, 0), fill: m.pend ? '#0005' : EDGE, stroke: EDGE, width: 2, dash: m.pend ? [6, 4] : null }, ...grab]
  if (m.t === 'box') return [...double(outline(q, 0), '#fff', EDGE, 3, k), ...grab]
  const X = m.x + m.w, Y = m.y + m.h, a = Math.atan2(m.h, m.w), wing = t => `${X - 16 * Math.cos(a + t)} ${Y - 16 * Math.sin(a + t)}`
  return [...double(`M${m.x} ${m.y}L${X} ${Y}M${wing(.5)}L${X} ${Y}L${wing(-.5)}`, '#fff', EDGE, 3, k), ...grab]
})
export const toSVG = paths => paths.map(p => `<path d="${p.d}" fill="${p.fill || 'none'}" stroke="${p.stroke || 'none'}" stroke-width="${p.width || 0}"${p.dash ? ` stroke-dasharray="${p.dash.join(' ')}"` : ''}/>`).join('')
const toCanvas = (ctx, paths) => {
  for (const p of paths) {
    const path = new Path2D(p.d)
    ctx.setLineDash(p.dash || [])
    if (p.fill) { ctx.fillStyle = p.fill; ctx.fill(path) }
    if (p.stroke) { ctx.strokeStyle = p.stroke; ctx.lineWidth = p.width; ctx.stroke(path) }
  }
  ctx.setLineDash([])
}

const held = new Map()
export const loadShot = async id => {
  if (held.has(id)) { const s = held.get(id); held.delete(id); held.set(id, s); return s }
  const s = (async () => {
    const row = await getShot(id)
    if (!row) throw new Error('The picture for this note is missing.')
    return { ...row, bitmap: await createImageBitmap(row.blob) }
  })()
  held.set(id, s)
  s.catch(() => held.delete(id))
  if (held.size > 4) { const [old] = held.keys(); held.delete(old) }
  return s
}

// Covers belong to the screen, so a detail hidden in one note stays hidden in every note from that screen.
export const covers = (notes, shot, except) => notes.filter(n => n.shot === shot && n.id !== except).flatMap(n => n.marks.filter(m => m.t === 'hide').map(m => ({ ...m, pend: false })))

const pin = (ctx, n, q, k) => {
  const x = clamp(n.r.x - 12 * k, q.x + 16 * k, q.x + q.w - 16 * k), y = clamp(n.r.y - 12 * k, q.y + 16 * k, q.y + q.h - 16 * k)
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(k, k)
  ctx.beginPath()
  ctx.roundRect(-14, -14, 28, 28, 8)
  ctx.fillStyle = YELLOW
  ctx.fill()
  ctx.strokeStyle = EDGE
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.fillStyle = EDGE
  ctx.font = '700 14px Archivo, system-ui'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(n.n, 0, 1)
  ctx.restore()
}

export const drawCrop = async (ctx, n, notes, kind, x, y, width) => {
  const { bitmap } = await loadShot(n.shot)
  const q = kind === 'close' && !isWhole(n) ? closeup(n) : full(n), height = width * q.h / q.w, s = bitmap.width / n.w
  const k = width < 240 ? q.w / 190 : clamp(q.w / 660, .55, 1.3)
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(x, y, width, height, 5)
  ctx.clip()
  ctx.fillStyle = '#fff'
  ctx.fillRect(x, y, width, height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, q.x * s, q.y * s, q.w * s, q.h * s, x, y, width, height)
  ctx.translate(x, y)
  ctx.scale(width / q.w, width / q.w)
  ctx.translate(-q.x, -q.y)
  toCanvas(ctx, markPaths(covers(notes, n.shot, n.id)))
  toCanvas(ctx, markPaths(n.marks, -1, k))
  if (kind === 'close') {
    if (!isWhole(n)) toCanvas(ctx, ring(n.r, k, 4 * Math.max(k, .7)))
    pin(ctx, n, q, k)
  } else toCanvas(ctx, double(outline(closeup(n), 0), '#fff', BLUE, 3, q.w / 300))
  ctx.restore()
  ctx.beginPath()
  ctx.roundRect(x, y, width, height, 5)
  ctx.strokeStyle = '#14181c33'
  ctx.lineWidth = .75
  ctx.stroke()
  return height
}
export const cropRatio = (n, kind) => { const q = kind === 'close' && !isWhole(n) ? closeup(n) : full(n); return q.h / q.w }

export const drawNote = async (n, notes, width) => {
  const c = new OffscreenCanvas(width * 2, Math.round(width * 2 * cropRatio(n, 'close'))), ctx = c.getContext('2d')
  ctx.scale(2, 2)
  await drawCrop(ctx, n, notes, 'close', 0, 0, width)
  return c.convertToBlob({ type: 'image/webp', quality: .9 })
}
