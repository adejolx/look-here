const paths = {
  select: 'M5 3l14 8-6 2-3 6z', area: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4', screen: 'M3 5h18v12H3zM9 21h6',
  notes: 'M4 4h16v12h-9l-5 4v-4H4z', page: 'M8 5l11 7-11 7z', box: 'M4 6h16v12H4z', arrow: 'M5 19L19 5M10 5h9v9',
  hide: 'M3 3l18 18M10 6a9 9 0 0 1 11 6 12 12 0 0 1-3 4M6 8a12 12 0 0 0-3 4 9 9 0 0 0 12 5',
  undo: 'M9 5L4 10l5 5M4 10h10a5 5 0 0 1 0 10h-3', redo: 'M15 5l5 5-5 5M20 10H10a5 5 0 0 0 0 10h3', plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18',
  sliders: 'M4 7h8M18 7h2M4 17h2M12 17h8M12 7a3 3 0 1 0 6 0 3 3 0 1 0-6 0M6 17a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  download: 'M12 4v11M7 11l5 5 5-5M5 20h14', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6', folder: 'M3 6h6l2 3h10v10H3z',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1', mail: 'M3 6h18v12H3zM3 7l9 7 9-7', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5', check: 'M5 13l4 4L19 7',
  link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1', tag: 'M4 4h8l8 8-8 8-8-8zM8.500 8.500h.01',
  top: 'M5 4h14M12 20V9M7 13l5-5 5 5', up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6',
  star: 'M12 3l2.7 6 6.3.6-4.8 4.3 1.4 6.300L12 17l-5.600 3.200 1.400-6.300L3 9.600 9.300 9z', dots: 'M5 12h.01M12 12h.01M19 12h.01'
}
export const icon = Object.fromEntries(Object.entries(paths).map(([k, d]) => [k, `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"${k === 'dots' ? ' style="stroke-width:3"' : ''}><path d="${d}"/></svg>`]))
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
// An icon alone still has a name: read aloud, and shown on hover and on keyboard focus.
export const pic = (action, name, tip, { attrs = '', cls = 'sec', ...more } = {}) => btn(action, name, '', { cls: `${cls} only`, tip, attrs: `aria-label="${esc(tip)}" ${attrs}`, ...more })
export const btn = (action, pic, label, { cls = '', attrs = '', ...data } = {}) => `<button type="button" class="b ${cls}" data-a="${action}"${Object.entries(data).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('')} ${attrs}>${pic ? icon[pic] : ''}${label}</button>`
