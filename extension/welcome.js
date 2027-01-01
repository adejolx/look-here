const all = await chrome.commands.getAll(), key = all.find(c => c.name === '_execute_action')?.shortcut
document.getElementById('keys').textContent = key ? `Shortcut: ${key}. You can also right-click any page.` : 'No shortcut is set, because another tool uses it. You can right-click any page, or set one at chrome://extensions/shortcuts.'

const tiles = [
  ['point', "Point at what's wrong", 'Click it and type what happened.'],
  ['area', 'Drag around an area', 'For anything bigger than one thing.'],
  ['draw', 'Draw on the picture', 'Add boxes and arrows.'],
  ['hide', 'Cover private details', 'Names, emails, prices. They are covered in the report too.'],
  ['sort', 'Put the worst first', 'Star a note or move it up the list.'],
  ['send', 'Send one report', 'Download a PDF that anyone can open.']
]
document.getElementById('tiles').innerHTML = tiles.map(([id, name, line]) => `<figure><img data-id="${id}" width="720" height="450" loading="lazy" alt=""><figcaption><b>${name}</b>${line}</figcaption></figure>`).join('')
const button = document.getElementById('play')
let moving = !matchMedia('(prefers-reduced-motion: reduce)').matches
const show = () => {
  for (const i of document.querySelectorAll('#tiles img')) i.src = `tour/${i.dataset.id}.${moving ? 'gif' : 'webp'}`
  button.textContent = moving ? 'Pause pictures' : 'Play pictures'
}
button.onclick = () => { moving = !moving; show() }
show()

// Browsers do not let an extension photograph its own pages, so the practice page draws its own picture.
const text = async u => (await fetch(u)).text()
const data = async u => { const b = await (await fetch(u)).blob(); return new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b) }) }
const parts = Promise.all([text('style.css'), data('fonts/archivo-latin.woff2'), data('icons/32.png')])
const stills = new Map()
const still = id => { if (!stills.has(id)) stills.set(id, data(`tour/${id}.webp`)); return stills.get(id) }
const picture = async () => {
  const [css, font, logo] = await parts, w = innerWidth, h = innerHeight, k = devicePixelRatio
  const main = document.querySelector('main').cloneNode(true)
  main.querySelector('.hello img').src = logo
  const real = [...document.querySelectorAll('#tiles img')]
  await Promise.all([...main.querySelectorAll('#tiles img')].map(async (i, n) => {
    i.removeAttribute('loading')
    i.removeAttribute('src')
    const r = real[n].getBoundingClientRect()
    if (r.bottom > 0 && r.top < h) i.src = await still(i.dataset.id)
  }))
  const dark = matchMedia('(prefers-color-scheme: dark)').matches
  const style = css.replace('fonts/archivo-latin.woff2', font).replace(/@font-face\{[^}]*latin-ext[^}]*\}/, '').replaceAll(':root', '.root').replace(/html,body\{[^}]*\}/, '').replace(/\bbody\b(?=[.{])/g, '.page')
  const box = document.createElement('div')
  box.className = 'root'
  box.dataset.theme = dark ? 'dark' : 'light'
  box.setAttribute('style', `color-scheme:${dark ? 'dark' : 'light'};width:${w}px;height:${h}px;overflow:hidden`)
  const page = document.createElement('div'), sheet = document.createElement('style')
  page.className = 'page welcome'
  page.setAttribute('style', `height:${h}px;margin-top:${-scrollY}px;overflow:visible`)
  sheet.textContent = style
  page.append(main)
  box.append(sheet, page)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * k}" height="${h * k}" viewBox="0 0 ${w} ${h}"><foreignObject width="${w}" height="${h}">${new XMLSerializer().serializeToString(box)}</foreignObject></svg>`
  const img = new Image()
  img.src = 'data:image/svg+xml,' + encodeURIComponent(svg)
  await img.decode()
  const c = document.createElement('canvas')
  c.width = w * k
  c.height = h * k
  const ctx = c.getContext('2d')
  ctx.fillStyle = getComputedStyle(document.body).backgroundColor
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.drawImage(img, 0, 0)
  return c.toDataURL()
}
chrome.runtime.onMessage.addListener((m, s, reply) => { if (m.to === 'welcome' && s.id === chrome.runtime.id && !s.tab) { picture().then(reply, () => reply('')); return true } })
