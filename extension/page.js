(() => {
  if (globalThis.__feedback === true) return
  globalThis.__feedback = true
  // A form lets the page replace its own properties by naming fields after them. These always reach the real ones.
  const get = (P, k) => { const f = Object.getOwnPropertyDescriptor(P, k).get; return e => f.call(e) }
  const fn = (P, k) => { const f = P[k]; return (e, ...a) => f.apply(e, a) }
  const N = Node.prototype, E = Element.prototype
  const up = get(N, 'parentNode'), upEl = get(N, 'parentElement'), nodes = get(N, 'childNodes'), words = get(N, 'textContent'), rootOf = fn(N, 'getRootNode')
  const kids = get(E, 'children'), tagOf = get(E, 'tagName'), nameOf = get(E, 'localName'), idOf = get(E, 'id'), classes = get(E, 'classList'), shadow = get(E, 'shadowRoot'), slotOf = get(E, 'assignedSlot')
  const attr = fn(E, 'getAttribute'), has = fn(E, 'hasAttribute'), rect = fn(E, 'getBoundingClientRect'), visible = fn(E, 'checkVisibility')
  const tall = get(E, 'scrollHeight'), high = get(E, 'clientHeight'), wide = get(E, 'clientWidth')
  let host, root, dialog, frame, dock, picked = [], opener
  const dark = () => matchMedia('(prefers-color-scheme: dark)').matches
  const solid = () => matchMedia('(prefers-reduced-transparency: reduce), (prefers-contrast: more)').matches
  const paint = () => new Promise(r => {
    const t = setTimeout(r, 120)
    requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); r() }))
  })
  const mount = () => {
    if (host?.isConnected) return
    host = document.createElement('div')
    host.style.cssText = `all:initial!important;display:contents!important;zoom:${1 / (document.documentElement.currentCSSZoom || 1)}!important`
    root = host.attachShadow({ mode: 'closed' })
    root.innerHTML = `<style>
      .dock{--ease:cubic-bezier(.16,1,.3,1);--out:cubic-bezier(.23,1,.32,1)}
      dialog{all:initial;position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;display:none}
      dialog[open],dialog.bye{display:block;z-index:2147483647}dialog::backdrop{display:none}
      .full{all:initial;position:absolute;inset:0;width:100%;height:100%;border:0;display:block}
      .dock{all:initial;position:fixed;left:50%;bottom:12px;translate:-50% 0;z-index:2147483647;width:0;height:48px;border:1px solid #ffffffe0;
        border-radius:14px;background:#f6f8faa8;box-shadow:0 1px 2px #0003,0 8px 24px #0003;color-scheme:light;max-width:calc(100vw - 16px);box-sizing:border-box;opacity:0;transition:opacity .16s var(--out);
        -webkit-backdrop-filter:blur(24px) contrast(.55) brightness(1.3) saturate(2);backdrop-filter:blur(24px) contrast(.55) brightness(1.3) saturate(2)}
      dialog.bye{opacity:0;pointer-events:none;transition:opacity .16s ease-out}
      .dock.on{opacity:1;transition:opacity .26s ease-out}
      @media(prefers-reduced-motion:no-preference){.dock{translate:-50% 18px;transition:opacity .16s var(--out),translate .16s var(--out)}.dock.on{translate:-50% 0;transition:opacity .26s ease-out,translate .26s var(--ease),width .22s var(--ease)}}
      .dock.dark{background:#1a2129a3;border-color:#ffffff38;color-scheme:dark;-webkit-backdrop-filter:blur(24px) brightness(.5) saturate(1.8);backdrop-filter:blur(24px) brightness(.5) saturate(1.8)}
      .dock.solid{background:#f3f5f7;backdrop-filter:none}.dock.dark.solid{background:#20272e}
      @media print{.dock{display:none}}</style>`
    document.documentElement.append(host)
  }

  const KINDS = { BUTTON: 'Button', A: 'Link', IMG: 'Picture', SVG: 'Picture', PICTURE: 'Picture', VIDEO: 'Video', CANVAS: 'Picture', IFRAME: 'Embedded page', INPUT: 'Field', TEXTAREA: 'Field', SELECT: 'Field', LABEL: 'Label', HEADER: 'Top bar', FOOTER: 'Footer', NAV: 'Menu', LI: 'List item', TABLE: 'Table', TD: 'Cell', TH: 'Cell' }
  const ROLES = { button: 'Button', link: 'Link', tab: 'Tab', menuitem: 'Menu item', checkbox: 'Field', switch: 'Switch', textbox: 'Field', combobox: 'Field', img: 'Picture', heading: 'Heading', dialog: 'Pop-up' }
  const kind = e => ROLES[attr(e, 'role')] || (/^H[1-6]$/.test(tagOf(e)) ? 'Heading' : KINDS[tagOf(e).toUpperCase()])
  const label = e => (attr(e, 'aria-label') || attr(e, 'alt') || (/^(INPUT|TEXTAREA|SELECT)$/.test(tagOf(e)) ? e.labels?.[0]?.textContent || e.placeholder : words(e).slice(0, 200)) || attr(e, 'title') || '').trim().replace(/\s+/g, ' ').slice(0, 60)
  const clips = new WeakMap()
  const clip = e => {
    const p = slotOf(e) || upEl(e) || rootOf(e).host
    if (!p) return [0, 0, innerWidth, innerHeight]
    if (clips.has(p)) return clips.get(p)
    let c = clip(p)
    const s = getComputedStyle(p)
    if (p !== document.body && p !== document.documentElement && (s.overflowX !== 'visible' || s.overflowY !== 'visible')) {
      const r = rect(p)
      c = [Math.max(c[0], r.left), Math.max(c[1], r.top), Math.min(c[2], r.right), Math.min(c[3], r.bottom)]
    }
    clips.set(p, c)
    return c
  }
  const within = (e, hit) => { for (let n = hit; n; n = up(n) || n.host) if (n === e) return true; return false }
  const seen = (e, x, y) => {
    let hit = document.elementFromPoint(x, y)
    while (hit && shadow(hit)) { const d = shadow(hit).elementFromPoint(x, y); if (!d || d === hit) break; hit = d }
    return hit && within(e, hit)
  }
  const elements = () => {
    const out = [], stack = [...document.body?.children || []].reverse(), stop = performance.now() + 250
    picked = []
    while (stack.length && out.length < 4000 && performance.now() < stop) {
      const e = stack.pop()
      try {
      if (e === host || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|BR|META|LINK)$/.test(tagOf(e))) continue
      if (!visible(e, { opacityProperty: true, visibilityProperty: false, contentVisibilityAuto: true }) && getComputedStyle(e).display !== 'contents') continue
      const svg = tagOf(e).toLowerCase() === 'svg'
      if (!svg) stack.push(...[...shadow(e)?.children || kids(e)].reverse())
      const s = getComputedStyle(e)
      if (s.visibility !== 'visible') continue
      let r = rect(e)
      const k = kind(e), text = [...nodes(e)].some(n => n.nodeType === 3 && n.data.trim())
      const bare = s.backgroundColor === 'rgba(0, 0, 0, 0)' && s.borderTopWidth === '0px' && s.backgroundImage === 'none'
      if (text && bare && s.display !== 'contents') {
        const g = document.createRange()
        g.selectNodeContents(e)
        const t = g.getBoundingClientRect()
        r = { left: Math.max(r.left, t.left), top: Math.min(r.top, t.top), right: Math.min(r.right, t.right), bottom: Math.max(r.bottom, t.bottom) }
      }
      const c = s.position === 'fixed' ? [0, 0, innerWidth, innerHeight] : clip(e)
      const x = Math.max(r.left, c[0]), y = Math.max(r.top, c[1]), w = Math.min(r.right, c[2]) - x, h = Math.min(r.bottom, c[3]) - y
      if (w < 6 || h < 6 || (w > innerWidth * .98 && h > innerHeight * .98)) continue
      const box = !text && (!k || /^(Top bar|Footer|Menu|Table|List item|Pop-up)$/.test(k))
      if (s.pointerEvents !== 'none' && ![[.5, .5], [.1, .15], [.9, .15], [.1, .85], [.9, .85]].some(([a, b]) => seen(e, x + w * a, y + h * b))) continue
      const name = box ? '' : label(e), type = k || (text ? 'Text' : 'Section')
      const last = out.at(-1)
      if (last && !box && last.x === x && last.y === y && last.w === w && last.h === h && last.t.includes(name) && last.k !== 'Section') continue
      out.push({ x, y, w, h, box, k: type, t: name ? `${type}: ${name}` : type })
      picked.push(new WeakRef(e))
      } catch { if (out.length > picked.length) out.pop() }
    }
    return out
  }

  const part = e => {
    for (const a of ['data-testid', 'data-test', 'data-cy']) if (has(e, a)) return `[${a}="${CSS.escape(attr(e, a).slice(0, 80))}"]`
    const id = idOf(e)
    if (id && id.length < 80 && !/\d{3,}|:/.test(id)) return '#' + CSS.escape(id)
    const cls = [...classes(e)].filter(c => /^[a-z][a-z-]{2,24}$/i.test(c)).slice(0, 2).map(c => '.' + CSS.escape(c)).join('')
    return nameOf(e) + cls
  }
  const selector = e => {
    const top = rootOf(e), only = s => { try { return top.querySelectorAll(s).length === 1 } catch { return false } }
    let path = ''
    for (let n = e, i = 0; n && i < 6; n = upEl(n), i++) {
      let p = part(n)
      if (only(path ? `${p} > ${path}` : p)) { path = path ? `${p} > ${path}` : p; break }
      const same = upEl(n) ? [...kids(upEl(n))].filter(c => nameOf(c) === nameOf(n)) : []
      if (same.length > 1) p = `${nameOf(n)}:nth-of-type(${same.indexOf(n) + 1})`
      path = path ? `${p} > ${path}` : p
      if (only(path)) break
    }
    return top.host ? `${selector(top.host)} >>> ${path}` : path
  }

  const scroller = () => {
    const d = document.scrollingElement
    if (d && d.scrollHeight > innerHeight + 4) return d
    let best = d, area = 0
    for (const r of picked) {
      for (let e = r.deref(); e && e !== document.body; e = upEl(e)) {
        if (tall(e) <= high(e) + 4 || !/auto|scroll/.test(getComputedStyle(e).overflowY)) continue
        const a = wide(e) * high(e)
        if (a > area) { area = a; best = e }
        break
      }
    }
    return best
  }
  const collect = async () => {
    const hover = [...document.querySelectorAll(':hover')].at(-1), focus = document.activeElement
    // Anything of ours still on screen would end up inside the picture.
    for (const el of root?.querySelectorAll('dialog, .dock') || []) if (el !== dock) el.remove()
    dialog = frame = null
    if (dock) dock.style.visibility = 'hidden'
    await paint()
    const s = scroller()
    const ua = navigator.userAgentData
    const brand = ua?.brands.filter(b => !/Not|Chromium/i.test(b.brand))[0] || ua?.brands.find(b => b.brand === 'Chromium')
    return {
      w: innerWidth, h: innerHeight, dpr: devicePixelRatio, title: typeof document.title === 'string' ? document.title.slice(0, 400) : '',
      scroll: Math.round(s?.scrollTop || 0),
      theme: dark() ? 'dark' : 'light', browser: brand ? `${brand.brand} ${brand.version}` : 'Chromium', os: ua?.platform || navigator.platform,
      hover: hover && hover !== document.documentElement && hover !== document.body ? String(hover instanceof HTMLFormElement ? '' : hover.innerText || label(hover)).trim().replace(/\s+/g, ' ').slice(0, 40) || part(hover) : '',
      focus: focus && focus !== document.body ? label(focus).slice(0, 40) || part(focus) : ''
    }
  }

  const undock = () => { dock?.remove(); dock = null }
  // The picture shows one screen, so the page under it stays where it was.
  let held = null
  const hold = e => { if (dialog?.open && held && e.target === document && (scrollX !== held[0] || scrollY !== held[1])) scrollTo({ left: held[0], top: held[1], behavior: 'instant' }) }
  addEventListener('scroll', hold, { capture: true, passive: true })
  const shut = () => { dialog?.remove(); dialog = frame = null }
  const leave = (el, name, add) => { if (!el) return; el.classList.toggle(name, add); setTimeout(() => el.remove(), 170) }
  const ops = {
    status: () => ({ open: !!dialog?.open && host.isConnected }),
    collect,
    elements: () => ({ els: elements() }),
    restore: () => { if (dock) dock.style.visibility = '' },
    show: m => {
      undock(); shut(); mount()
      opener = document.activeElement
      dialog = document.createElement('dialog')
      dialog.setAttribute('aria-label', 'Look Here')
      frame = document.createElement('iframe')
      frame.className = 'full'
      frame.allow = 'clipboard-write'
      frame.title = 'Look Here'
      frame.style.colorScheme = dark() ? 'dark' : 'light'
      frame.src = chrome.runtime.getURL(`app.html?pass=${m.pass}&theme=${dark() ? 'dark' : 'light'}${m.drawer ? '&drawer' : ''}${m.resumed ? '&resumed' : ''}`)
      const mine = dialog
      held = [scrollX, scrollY]
      dialog.addEventListener('cancel', e => e.preventDefault())
      dialog.addEventListener('close', () => { if (dialog === mine && mine.isConnected && !mine.open) { mine.showModal(); frame.focus() } })
      dialog.append(frame)
      root.append(dialog)
      dialog.showModal()
      frame.addEventListener('load', ops.focus)
    },
    live: m => {
      undock(); mount()
      const old = dialog
      dialog = frame = null
      leave(old, 'bye', true)
      dock = document.createElement('iframe')
      dock.className = `dock${dark() ? ' dark' : ''}${solid() ? ' solid' : ''}`
      dock.title = 'Look Here'
      dock.src = chrome.runtime.getURL(`dock.html?pass=${m.pass}&theme=${dark() ? 'dark' : 'light'}`)
      root.append(dock)
      old?.close()
      if (opener?.isConnected) opener.focus({ preventScroll: true })
    },
    exit: () => {
      const old = dialog
      dialog = frame = null
      leave(old, 'bye', true)
      old?.close()
      if (opener?.isConnected) opener.focus({ preventScroll: true })
    },
    size: m => { if (dock) { dock.style.width = m.w + 2 + 'px'; dock.style.height = m.h + 2 + 'px'; dock.style.backgroundColor = solid() ? m.solid : m.glass; dock.style.borderColor = m.rim; void dock.offsetWidth; dock.classList.add('on') } },
    focus: () => { if (frame) { frame.blur(); frame.focus() } },
    gone: () => { const d = dock; dock = null; leave(d, 'on', false) },
    describe: m => { const e = picked[m.i]?.deref(); return e ? selector(e) : '' }
  }
  chrome.runtime.onMessage.addListener((m, sender, reply) => {
    if (m.to !== 'page' || sender.id !== chrome.runtime.id || sender.tab || !Object.hasOwn(ops, m.op)) return
    Promise.resolve(ops[m.op](m)).then(r => reply(r ?? {}), e => reply({ error: e.message }))
    return true
  })
})()
