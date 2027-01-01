import { loadColors } from './colors.js'
await loadColors()
document.getElementById('notes').onclick = async () => { await chrome.runtime.sendMessage({ to: 'bg', op: 'notes' }); close() }
