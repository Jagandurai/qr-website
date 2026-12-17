import * as cheerio from 'cheerio'

// Allowed hosts: Meesho pages and Meesho image CDNs only
const ALLOWED = ['meesho.com', 'meeshosupply.com']
export const hostAllowed = (h) => ALLOWED.some((d) => h === d || h.endsWith('.' + d))

const IMG_EXT = /\.(jpe?g|png|webp|avif)(\?|$)/i
const JUNK = /(logo|icon|banner|sprite|favicon|placeholder|badge|ads?\/|assets\/|static\/)/i

// "…/abc_512.webp" and "…/abc_1200.webp" are the same picture: key without size suffix
const keyOf = (u) => u.split('?')[0].replace(/_\d{2,4}(?=\.\w+$)/, '')
const sizeOf = (u) => Number((u.split('?')[0].match(/_(\d{2,4})\.\w+$/) || [])[1] || 0)

function walk(node, cb, key = '') {
  if (Array.isArray(node)) node.forEach((n) => walk(n, cb, key))
  else if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) walk(v, cb, k)
  else if (typeof node === 'string') cb(node, key)
}

export function extract(html, baseUrl) {
  const $ = cheerio.load(html)
  const found = []
  const add = (raw) => {
    let u
    try { u = new URL(String(raw).replace(/\\u002F/gi, '/').replace(/\\\//g, '/'), baseUrl) } catch { return }
    if (!/^https?:$/.test(u.protocol) || !hostAllowed(u.hostname) || !IMG_EXT.test(u.pathname) || JUNK.test(u.pathname)) return
    found.push(u.href)
  }
  let name = $('meta[property="og:title"]').attr('content') || $('title').text() || ''

  // 1. JSON-LD product data
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const j = JSON.parse($(el).text())
      for (const item of [].concat(j['@graph'] || j)) {
        if (item && /Product/i.test(item['@type'])) {
          name = item.name || name
          walk(item.image, (s) => add(s))
        }
      }
    } catch {}
  })
  // 2. og:image
  $('meta[property="og:image"], meta[name="twitter:image"]').each((_, el) => add($(el).attr('content')))
  // 3. embedded app data: only values under image-like keys (avoids recommended-product URLs elsewhere)
  $('script#__NEXT_DATA__, script[type="application/json"]').each((_, el) => {
    try { walk(JSON.parse($(el).text()), (s, k) => { if (/^(images?|product_images|image_?urls?|medias?|gallery)$/i.test(k)) add(s) }) } catch {}
  })

  // dedupe by picture, keep the largest variant
  const best = new Map()
  for (const u of found) {
    const k = keyOf(u)
    if (!best.has(k) || sizeOf(u) > sizeOf(best.get(k))) best.set(k, u)
  }
  return { name: name.replace(/\s+/g, ' ').trim().slice(0, 200), images: [...best.values()] }
}
