import QRCode from 'qrcode'

export const isValidUrl = (s) => {
  try { const u = new URL(s.trim()); return u.protocol === 'http:' || u.protocol === 'https:' } catch { return false }
}

export function makeQrCanvas(url, size) {
  const c = document.createElement('canvas')
  const qr = QRCode.create(url, { errorCorrectionLevel: 'H' })
  const margin = 4, n = qr.modules.size
  const scale = Math.max(1, Math.floor(size / (n + margin * 2)))
  const px = (n + margin * 2) * scale
  c.width = c.height = px
  const g = c.getContext('2d')
  g.fillStyle = '#fff'; g.fillRect(0, 0, px, px)
  g.fillStyle = '#000'
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++)
    if (qr.modules.get(x, y)) g.fillRect((x + margin) * scale, (y + margin) * scale, scale, scale)
  return c
}

function wrap(g, text, maxW) {
  const lines = []; let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const t = line ? line + ' ' + word : word
    if (g.measureText(t).width > maxW && line) { lines.push(line); line = word } else line = t
  }
  if (line) lines.push(line)
  return lines
}

// Draws background (original size, or white square), heading above centered QR.
export function compose(canvas, { url, heading, bg }) {
  const W = bg ? bg.naturalWidth : 1024, H = bg ? bg.naturalHeight : 1024
  canvas.width = W; canvas.height = H
  const g = canvas.getContext('2d')
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H)
  if (bg) g.drawImage(bg, 0, 0, W, H)
  const qrSize = Math.round(Math.min(W, H) * 0.42)
  const qr = makeQrCanvas(url, qrSize)
  const qx = Math.round((W - qr.width) / 2), qy = Math.round((H - qr.height) / 2)
  g.imageSmoothingEnabled = false
  g.drawImage(qr, qx, qy)
  const text = heading.trim()
  if (!text) return
  const fs = Math.max(14, Math.round(qr.width * 0.09))
  g.font = `700 ${fs}px system-ui, -apple-system, Segoe UI, sans-serif`
  g.textAlign = 'center'; g.textBaseline = 'middle'
  const lines = wrap(g, text, W * 0.86)
  const lh = fs * 1.25, padX = fs * 0.8, padY = fs * 0.5, gap = fs * 0.6
  const boxW = Math.min(W, Math.max(...lines.map((l) => g.measureText(l).width)) + padX * 2)
  let boxH = lines.length * lh + padY * 2
  const maxH = qy - gap
  const scaleDown = boxH > maxH && maxH > 0 ? maxH / boxH : 1
  boxH *= scaleDown
  const by = qy - gap - boxH, bx = (W - boxW) / 2
  g.fillStyle = bg ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0)'
  if (bg) { g.beginPath(); g.roundRect(bx, by, boxW, boxH, fs * 0.5); g.fill() }
  g.fillStyle = '#111'
  if (scaleDown < 1) g.font = `700 ${fs * scaleDown}px system-ui, sans-serif`
  lines.forEach((l, i) => g.fillText(l, W / 2, by + padY * scaleDown + (i + 0.5) * lh * scaleDown))
}

export function downloadCanvas(canvas, name) {
  canvas.toBlob((b) => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(b); a.download = name; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }, 'image/png')
}

export function qrOnlyCanvas(url) {
  const c = document.createElement('canvas'); c.width = c.height = 1024
  const g = c.getContext('2d')
  g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 1024)
  const q = makeQrCanvas(url, 1024)
  g.imageSmoothingEnabled = false
  const s = Math.floor(1024 / q.width) || 1
  // integer upscale keeps modules crisp; center on 1024 white canvas
  const w = q.width * s
  g.drawImage(q, (1024 - w) / 2, (1024 - w) / 2, w, w)
  return c
}
