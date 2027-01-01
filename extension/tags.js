export const MAX = 12
export let tags = ['Broken', 'Confusing', 'Idea']
const put = list => { tags = list; return chrome.storage.local.set({ tags }) }
export const loadTags = async () => { const got = (await chrome.storage.local.get('tags')).tags; if (Array.isArray(got)) tags = got }
export const addTag = text => {
  const name = text.trim().replace(/\s+/g, ' ').slice(0, 24)
  if (!name) return { error: 'Type a name first.' }
  const same = tags.find(t => t.toLowerCase() === name.toLowerCase())
  if (same) return { name: same }
  if (tags.length >= MAX) return { error: `That's ${MAX} tags, the most you can have. Delete one first.` }
  put([...tags, name])
  return { name }
}
export const dropTag = name => { const at = tags.indexOf(name); if (at >= 0) put(tags.filter(t => t !== name)); return at }
export const returnTag = (name, at) => { if (!tags.includes(name)) put(tags.toSpliced(at, 0, name)) }
