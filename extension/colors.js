// Every theme is the same frosted glass. Only the colours under it change.
export const themes = { gray: 'Graphite', blue: 'Sky', green: 'Mint', purple: 'Iris', pink: 'Rose' }
export let theme = 'gray'
const wear = name => { theme = Object.hasOwn(themes, name) ? name : 'gray'; document.documentElement.dataset.tone = theme }
export const loadColors = async () => wear((await chrome.storage.local.get('colors')).colors)
export const setColors = name => { wear(name); return chrome.storage.local.set({ colors: theme }) }
export const onColors = fn => chrome.storage.local.onChanged.addListener(c => { if (c.colors && c.colors.newValue !== theme) { wear(c.colors.newValue); fn?.() } })
