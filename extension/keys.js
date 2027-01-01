export const isMac = /mac/i.test(navigator.userAgentData?.platform || navigator.platform)
export const ENTER = isMac ? 'Return' : 'Enter'
export const actions = {
  select: ['Select', 's'], area: ['Area', 'a'], whole: ['Whole screen', 'w'], letters: ['Letters on everything', 'f'],
  out: ['Bigger choice', '['], in: ['Smaller choice', ']'],
  box: ['Draw a box', 'Mod+B'], arrow: ['Draw an arrow', 'Mod+Shift+L'], hide: ['Cover something', 'Mod+Shift+H']
}
const plain = ['select', 'area', 'whole', 'letters', 'out', 'in'], taken = ['h', 'j', 'k', 'l', '?', ' ']
const system = ['A', 'C', 'V', 'X', 'Z', 'Y', 'N', 'T', 'W', 'Q', 'Shift+N', 'Shift+T', 'Shift+W', 'Shift+Q', 'Shift+Z', ...(isMac ? ['H', 'M'] : [])].map(k => 'Mod+' + k)
export const keys = Object.fromEntries(Object.entries(actions).map(([k, [, d]]) => [k, d]))

/* Mod is Command on a Mac and Control everywhere else. */
export const hasMod = e => (isMac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey) && !e.altKey
export const combo = e => {
  if (hasMod(e)) return `Mod+${e.shiftKey ? 'Shift+' : ''}${/^(Key|Digit)/.test(e.code) ? e.code.replace(/^(Key|Digit)/, '') : e.key}`
  if (e.altKey || e.ctrlKey || e.metaKey) return ''
  return e.key.length === 1 ? e.key.toLowerCase() : e.key
}
export const show = c => {
  if (!c.startsWith('Mod+')) return c.length === 1 ? c.toUpperCase() : c
  return isMac ? `${c.includes('Shift+') ? '⇧' : ''}⌘${c.split('+').at(-1)}` : c.replace('Mod', 'Ctrl')
}
export const does = e => { const c = combo(e); return c && Object.keys(keys).find(k => keys[k] === c) }
export const loadKeys = async () => Object.assign(keys, (await chrome.storage.local.get('keys')).keys)
export const setKey = async (name, e) => {
  const c = combo(e), simple = plain.includes(name)
  if (simple && (c.length !== 1 || taken.includes(c))) return 'Use one letter or symbol that is not h, j, k, l or ?.'
  if (!simple && !/^Mod\+(Shift\+)?[A-Z]$/.test(c)) return `Use ${isMac ? 'Command' : 'Ctrl'} with a letter.`
  if (system.includes(c)) return `Your browser needs ${show(c)}. Pick another.`
  const other = Object.keys(keys).find(k => k !== name && keys[k] === c)
  if (other) return `${actions[other][0]} already uses ${show(c)}.`
  keys[name] = c
  await chrome.storage.local.set({ keys })
}
