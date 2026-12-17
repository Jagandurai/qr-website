// Injected into the open Meesho product tab. Reads only what the page already contains.
// Returns {ok, error?, name, code, images:[{url,w}]}. Never builds or guesses URLs.
(() => {
  const HOSTS = ['meesho.com', 'meeshosupply.com']
  const okHost = (h) => HOSTS.some((d) => h === d || h.endsWith('.' + d))
  const JUNK = /(logo|icon|banner|sprite|favicon|placeholder|badge|\/assets\/|\/static\/|\.svg)/i
  const RECO = /(similar|recommend|you may also|more from|people also|related|recently viewed|trending)/i
  const IMG = /\.(jpe?g|png|webp|avif)(\?|$)/i

  const path = location.pathname
  if (!okHost(location.hostname)) return { ok: false, error: 'This tab is not a Meesho page.' }
  const ld = []
  document.querySelectorAll('script[type="application/ld+json"]').forEach((s) => {
    try { const j = JSON.parse(s.textContent); [].concat(j['@graph'] || j).forEach((x) => x && /Product/i.test(x['@type']) && ld.push(x)) } catch {}
  })
  if (!/\/p\/[\w-]+/.test(path) && !ld.length) return { ok: false, error: 'This is not a Meesho product page. Open a product and try again.' }
  if (document.readyState !== 'complete') return { ok: false, error: 'The page is still loading. Wait for it to finish, then click Refresh Images.' }
  if (/(not found|no longer available|page unavailable|404)/i.test(document.title) && !ld.length) return { ok: false, error: 'This product page is unavailable.' }

  const abs = (u) => { try { return new URL(u, location.href) } catch { return null } }
  const valid = (u) => { const x = abs(u); return x && /^https?:$/.test(x.protocol) && okHost(x.hostname) && IMG.test(x.pathname) && !JUNK.test(x.pathname) ? x.href : null }
  const widthHint = (u) => Number((u.split('?')[0].match(/_(\d{2,4})\.\w+$/) || [])[1] || (u.match(/[?&](?:w|width)=(\d+)/) || [])[1] || 0)
  const key = (u) => u.split('?')[0].replace(/_\d{2,4}(?=\.\w+$)/, '')

  // best real URL on one element (largest srcset entry, else src / lazy attributes)
  const fromSrcset = (ss) => ss.split(',').map((p) => p.trim().split(/\s+/)).filter((p) => p[0]).map(([u, d]) => ({ url: u, w: parseInt(d) || 0 }))
  const candidates = (el) => {
    const out = []
    const isImg = el.tagName === 'IMG'
    ;['srcset', 'data-srcset'].forEach((a) => el.getAttribute(a) && out.push(...fromSrcset(el.getAttribute(a))))
    if (isImg) {
      ;['src', 'data-src', 'data-original', 'data-lazy-src'].forEach((a) => el.getAttribute(a) && out.push({ url: el.getAttribute(a), w: 0 }))
      if (el.currentSrc) out.push({ url: el.currentSrc, w: el.naturalWidth || 0 })
      if (el.parentElement?.tagName === 'PICTURE') el.parentElement.querySelectorAll('source').forEach((s) => s.srcset && out.push(...fromSrcset(s.srcset)))
    }
    return out.map((c) => ({ url: valid(c.url), w: c.w || widthHint(c.url || '') })).filter((c) => c.url)
  }
  const bestOf = (el) => candidates(el).sort((a, b) => b.w - a.w)[0]

  const imgs = [...document.querySelectorAll('img')].filter((i) => !i.closest('header, footer, nav') && bestOf(i))
  const area = (i) => { const r = i.getBoundingClientRect(); return (r.width * r.height) || (i.naturalWidth * i.naturalHeight) || 0 }

  // 1. main gallery: start at the biggest image, climb while the container still looks like "this product only"
  let pool = []
  if (imgs.length) {
    const main = imgs.slice().sort((a, b) => area(b) - area(a))[0]
    let box = main.parentElement, best = [main]
    while (box && box !== document.body) {
      const inside = imgs.filter((i) => box.contains(i))
      const hasReco = [...box.querySelectorAll('h1,h2,h3,h4,[role=heading]')].some((h) => RECO.test(h.textContent))
      if (inside.length > 14 || hasReco) break
      best = inside; box = box.parentElement
    }
    pool = best.map(bestOf)
  }
  // 2. structured data about THIS product
  ld.forEach((p) => [].concat(p.image || []).forEach((i) => { const u = valid(typeof i === 'string' ? i : i?.url); u && pool.push({ url: u, w: widthHint(u) }) }))
  const og = document.querySelector('meta[property="og:image"]')?.content
  if (og && valid(og)) pool.push({ url: valid(og), w: widthHint(og) })

  // 3. de-duplicate, keeping the largest variant that already exists on the page
  const byKey = new Map()
  pool.forEach((c) => { const k = key(c.url); if (!byKey.has(k) || c.w > byKey.get(k).w) byKey.set(k, c) })
  const images = [...byKey.values()]
  if (!images.length) return { ok: false, error: 'No product images found yet. Scroll through the product gallery so the images load, then click Refresh Images.' }

  const name = (ld[0]?.name || document.querySelector('h1')?.textContent || document.querySelector('meta[property="og:title"]')?.content || document.title || '').replace(/\s+/g, ' ').trim().slice(0, 120)
  const code = (path.match(/\/p\/([\w-]+)/) || [])[1] || 'product'
  return { ok: true, name, code, images }
})()
