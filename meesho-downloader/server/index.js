import express from 'express'
import axios from 'axios'
import JSZip from 'jszip'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { lookup } from 'node:dns/promises'
import net from 'node:net'
import { extract, hostAllowed } from './extract.js'

const PORT = process.env.PORT || 3000
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const app = express()
app.use(express.json({ limit: '100kb' }))

// --- tiny rate limiter: 40 requests / minute / IP
const hits = new Map()
app.use('/api', (req, res, next) => {
  const now = Date.now(), k = req.ip
  const arr = (hits.get(k) || []).filter((t) => now - t < 60000)
  arr.push(now); hits.set(k, arr)
  if (arr.length > 40) return res.status(429).json({ error: 'Too many requests. Please wait a minute.' })
  next()
})

const isPrivate = (ip) => /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip) || ip === '::1' || /^(fc|fd|fe80)/i.test(ip)
async function check(raw) {
  let u
  try { u = new URL(raw) } catch { throw new HttpErr(400, 'That is not a valid URL.') }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new HttpErr(400, 'Only http(s) links are allowed.')
  if (!hostAllowed(u.hostname)) throw new HttpErr(400, 'Only Meesho links and Meesho image servers are supported.')
  const ip = net.isIP(u.hostname) ? u.hostname : (await lookup(u.hostname)).address
  if (isPrivate(ip)) throw new HttpErr(400, 'Blocked address.')
  return u
}
class HttpErr extends Error { constructor(s, m) { super(m); this.status = s } }

// GET with manual redirects so every hop is validated
async function safeGet(raw, opts) {
  let url = raw
  for (let i = 0; i < 5; i++) {
    const u = await check(url)
    const r = await axios.get(u.href, { ...opts, maxRedirects: 0, validateStatus: () => true })
    if (r.status >= 300 && r.status < 400 && r.headers.location) { url = new URL(r.headers.location, u).href; continue }
    return { r, finalUrl: u.href }
  }
  throw new HttpErr(502, 'Too many redirects.')
}
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'
const netErr = (e) => e instanceof HttpErr ? e : /timeout/i.test(e.message) ? new HttpErr(504, 'The request timed out.') : new HttpErr(502, 'Network problem: ' + e.message)
const send = (res, e) => { const x = netErr(e); res.status(x.status).json({ error: x.message }) }

const cleanUrl = (u) => { const x = new URL(u); x.search = ''; x.hash = ''; return x.href }
const codeOf = (u) => (new URL(u).pathname.match(/\/(?:s\/)?p\/([\w-]+)/) || [])[1] || 'product'

app.post('/api/fetch', async (req, res) => {
  try {
    const u = await check(req.body.url)
    const { r, finalUrl } = await safeGet(cleanUrl(u.href), { timeout: 15000, maxContentLength: 5e6, responseType: 'text', headers: { 'User-Agent': UA, Accept: 'text/html', 'Accept-Language': 'en-US,en;q=0.9' } })
    if (r.status === 401 || r.status === 403 || r.status === 429) return res.status(403).json({ blocked: true, error: `Meesho refused automated access (HTTP ${r.status}). This app does not bypass that. Use the manual option below: open the product in your browser, copy the image addresses and paste them here.` })
    if (r.status === 404 || r.status === 410) return res.status(404).json({ error: 'Product not available.' })
    if (r.status >= 400) return res.status(502).json({ error: `Meesho returned HTTP ${r.status}.` })
    const { name, images } = extract(r.data, finalUrl)
    if (!images.length) return res.status(404).json({ error: 'No product images found on this page (it may need JavaScript to load). Try the manual option.', blocked: true })
    res.json({ name, code: codeOf(finalUrl), images })
  } catch (e) { send(res, e) }
})

const extOf = (u) => (new URL(u).pathname.match(/\.(jpe?g|png|webp|avif)$/i) || [, 'jpg'])[1].toLowerCase()
const getImage = async (url) => {
  const { r } = await safeGet(url, { timeout: 20000, maxContentLength: 15e6, responseType: 'arraybuffer', headers: { 'User-Agent': UA, Referer: 'https://www.meesho.com/' } })
  if (r.status !== 200) throw new HttpErr(502, `Image download failed (HTTP ${r.status}).`)
  return r
}
const fname = (code, i, url) => `meesho-${String(code).replace(/[^\w-]/g, '')}-${String(i).padStart(2, '0')}.${extOf(url)}`

app.get('/api/image', async (req, res) => {
  try {
    const url = String(req.query.url), r = await getImage(url)
    res.setHeader('Content-Type', r.headers['content-type'] || 'application/octet-stream')
    res.setHeader('Content-Disposition', `attachment; filename="${fname(req.query.code || 'product', req.query.n || 1, url)}"`)
    res.send(Buffer.from(r.data)) // original bytes, untouched
  } catch (e) { send(res, e) }
})

app.post('/api/zip', async (req, res) => {
  try {
    const { urls, code = 'product' } = req.body
    if (!Array.isArray(urls) || !urls.length || urls.length > 50) throw new HttpErr(400, 'Choose between 1 and 50 images.')
    const zip = new JSZip(), failed = []
    await Promise.all(urls.map(async (u, i) => {
      try { zip.file(fname(code, i + 1, u), Buffer.from((await getImage(u)).data)) } catch { failed.push(i + 1) }
    }))
    if (failed.length === urls.length) throw new HttpErr(502, 'None of the images could be downloaded.')
    const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'STORE' }) // STORE = no recompression
    res.setHeader('Content-Type', 'application/zip')
    res.setHeader('Content-Disposition', `attachment; filename="meesho-${String(code).replace(/[^\w-]/g, '')}-images.zip"`)
    if (failed.length) res.setHeader('X-Failed', failed.join(','))
    res.send(buf)
  } catch (e) { send(res, e) }
})

if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(root, 'dist')))
} else {
  const { createServer } = await import('vite')
  const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'spa' })
  app.use(vite.middlewares)
}
app.listen(PORT, () => console.log(`Meesho Image Downloader: http://localhost:${PORT}`))
