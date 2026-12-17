// Dev/preview server endpoints: /api/media?url=  (scan a page for images/videos)
//                               /api/download?url=&name= (proxy a file as a download)
import { lookup } from 'node:dns/promises'
import net from 'node:net'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'
const IMG = /\.(jpe?g|png|webp|gif|avif)(\?|$)/i
const VID = /\.(mp4|webm|mov|m3u8)(\?|$)/i

const isPrivate = (ip) =>
  /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip) || ip === '::1' || /^(fc|fd|fe80)/i.test(ip)

async function safeUrl(raw) {
  const u = new URL(raw)
  if (!/^https?:$/.test(u.protocol)) throw new Error('Only http(s) links are allowed')
  const ip = net.isIP(u.hostname) ? u.hostname : (await lookup(u.hostname)).address
  if (isPrivate(ip)) throw new Error('Blocked address')
  return u
}

function scan(html, base) {
  const found = new Map()
  const add = (raw, type) => {
    if (!raw) return
    raw = raw.replace(/\\u002F/gi, '/').replace(/\\\//g, '/').replace(/&amp;/g, '&').trim()
    let u
    try { u = new URL(raw, base).href } catch { return }
    if (!/^https?:/.test(u)) return
    if (/(sprite|favicon|logo|icon|pixel|tracking|1x1)/i.test(u) && type === 'image') return
    if (/\/\d+$/.test(new URL(u).pathname)) return // bare numbers like /wiki/1178 are not media
    if (!found.has(u)) found.set(u, type)
  }
  // meta tags
  for (const m of html.matchAll(/<meta[^>]+(?:property|name)=["'](?:og|twitter):(image|video)[^"']*["'][^>]*content=["']([^"']+)["']/gi)) add(m[2], m[1] === 'video' ? 'video' : 'image')
  for (const m of html.matchAll(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og|twitter):(image|video)/gi)) add(m[1], m[2] === 'video' ? 'video' : 'image')
  // tags
  for (const m of html.matchAll(/<(?:img|video|source|audio)\b[^>]*?\b(?:src|data-src|data-original|poster)=["']([^"']+)["']/gi)) add(m[1], VID.test(m[1]) ? 'video' : 'image')
  for (const m of html.matchAll(/\bsrcset=["']([^"']+)["']/gi)) m[1].split(',').forEach((p) => add(p.trim().split(/\s+/)[0], 'image'))
  // any absolute media URL inside scripts / JSON (e.g. __NEXT_DATA__)
  const flat = html.replace(/\\u002F/gi, '/').replace(/\\\//g, '/')
  for (const m of flat.matchAll(/https?:\/\/[^\s"'<>\\)]+/gi)) {
    if (VID.test(m[0])) add(m[0], 'video')
    else if (IMG.test(m[0])) add(m[0], 'image')
  }
  return [...found].map(([url, type]) => ({ url, type }))
}

export default function mediaPlugin() {
  const handler = async (req, res, next) => {
    const full = new URL(req.url, 'http://x')
    const send = (code, body) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)) }
    try {
      if (full.pathname === '/api/media') {
        const u = await safeUrl(full.searchParams.get('url'))
        const r = await fetch(u, { headers: { 'User-Agent': UA, Accept: 'text/html,*/*', 'Accept-Language': 'en-US,en;q=0.9' }, redirect: 'follow', signal: AbortSignal.timeout(15000) })
        if (!r.ok) return send(502, { error: `The site refused access (HTTP ${r.status}). Some shops block automated readers.` })
        const html = await r.text()
        return send(200, { items: scan(html, r.url || u.href).slice(0, 80) })
      }
      if (full.pathname === '/api/download') {
        const u = await safeUrl(full.searchParams.get('url'))
        const r = await fetch(u, { headers: { 'User-Agent': UA, Referer: u.origin + '/' }, signal: AbortSignal.timeout(60000) })
        if (!r.ok) return send(502, { error: 'Fetch failed' })
        const ext = (u.pathname.match(/\.(\w{2,4})$/) || [])[1] || 'bin'
        const name = (full.searchParams.get('name') || 'download').replace(/[^\w.-]/g, '_')
        res.setHeader('Content-Type', r.headers.get('content-type') || 'application/octet-stream')
        res.setHeader('Content-Disposition', `attachment; filename="${name}.${ext}"`)
        return res.end(Buffer.from(await r.arrayBuffer()))
      }
    } catch (e) { return send(400, { error: e.message }) }
    next()
  }
  return {
    name: 'media-proxy',
    configureServer(s) { s.middlewares.use(handler) },
    configurePreviewServer(s) { s.middlewares.use(handler) },
  }
}
