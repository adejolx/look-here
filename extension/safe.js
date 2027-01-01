// Everything a website can influence passes through here before it is saved, shown or sent.
const ODD = /[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu
export const plain = (v, max) => typeof v === 'string' ? v.slice(0, max * 4).replace(ODD, ' ').replace(/\s+/g, ' ').trim().slice(0, max).toWellFormed() : ''
const num = (v, lo, hi, or = lo) => Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : or

const SECRET = /token|secret|key|auth|session|sig|pass|code|jwt|email|otp|credential|bearer|invite|assertion|ticket/i
const LEADS = /^(reset|verify|confirm|invite|invitation|magic|magic-link|activate|unsubscribe|token|auth|login|reset-password|password-reset|password|verification|share)$/i
const jwt = /^ey[\w-]{8,}\.[\w-]+(\.[\w-]*)?$/
const mixed = s => s.length >= 32 && /[a-z]/.test(s) && /[A-Z]/.test(s) && /\d/.test(s) && /^[\w.~+=-]+$/.test(s)
const parts = path => path.split('/').map((s, i, a) => jwt.test(s) || mixed(s) || (LEADS.test(a[i - 1] || '') && s.length >= 12 && /\d/.test(s)) ? 'hidden' : s).join('/')
export const address = link => {
  const u = new URL(link)
  u.username = u.password = ''
  const clean = p => { for (const [k, v] of [...p]) if (SECRET.test(k) || jwt.test(v) || /^[\w+/=.-]{24,}$/.test(v)) p.set(k, 'hidden') }
  u.pathname = parts(u.pathname)
  clean(u.searchParams)
  if (/^#[^/]*=/.test(u.hash)) { const h = new URLSearchParams(u.hash.slice(1)); clean(h); u.hash = h.toString() }
  else if (u.hash) u.hash = parts(u.hash.slice(1).split('?')[0])
  return u.href.slice(0, 2000)
}

export const cleanPage = (p, link) => {
  const url = address(link)
  return {
    url, host: new URL(link).host || 'this file', title: plain(p.title, 120),
    w: num(p.w, 1, 2e4), h: num(p.h, 1, 2e4), dpr: num(p.dpr, .1, 16, 1), scroll: num(p.scroll, 0, 1e9),
    theme: p.theme === 'dark' ? 'dark' : 'light', browser: plain(p.browser, 40), os: plain(p.os, 40), hover: plain(p.hover, 40), focus: plain(p.focus, 40)
  }
}
export const cleanParts = els => (Array.isArray(els) ? els : []).slice(0, 4000).map(e => ({
  x: num(e?.x, 0, 2e4), y: num(e?.y, 0, 2e4), w: num(e?.w, 1, 2e4), h: num(e?.h, 1, 2e4), box: !!e?.box, k: plain(e?.k, 20), t: plain(e?.t, 90)
}))

export const prLink = text => {
  try {
    const t = String(text).trim(), u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`), m = u.pathname.match(/^\/([\w.-]+)\/([\w.-]+)\/pull\/(\d{1,9})(?:\/|$)/)
    return m && !u.username && !u.password && u.host.includes('.') ? { owner: m[1], repo: m[2], number: +m[3], url: `https://${u.host}/${m[1]}/${m[2]}/pull/${m[3]}` } : null
  } catch { return null }
}
export const prName = pr => `${/^https:\/\/github\.com\//.test(pr.url) ? '' : new URL(pr.url).host + '/'}${pr.owner}/${pr.repo} #${pr.number}`
