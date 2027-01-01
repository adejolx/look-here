import { drawNote } from './picture.js'
import { reportPages, notePNG, makePDF } from './report.js'

const fonts = Promise.all([['archivo-latin', 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'], ['archivo-latin-ext', 'U+0100-02BA,U+1E00-1E9F,U+1EF2-1EFF,U+20A0-20AB,U+20AD-20C4']].map(async ([file, unicodeRange]) => {
  const f = new FontFace('Archivo', `url(${new URL(`fonts/${file}.woff2`, import.meta.url)}) format("woff2")`, { weight: '400 700', stretch: '112%', unicodeRange })
  self.fonts.add(await f.load())
})).catch(() => {})
const jobs = {
  thumb: m => drawNote(m.note, m.notes, m.width),
  pages: m => reportPages(m.review, part => postMessage({ id: m.id, part })),
  pdf: m => makePDF(m.pages, m.title),
  png: m => notePNG(m.note, m.review)
}
let line = Promise.resolve()
self.onmessage = ({ data: m }) => {
  line = line.then(() => fonts).then(() => jobs[m.job](m)).then(r => postMessage({ id: m.id, r }), e => postMessage({ id: m.id, error: e.message }))
}
