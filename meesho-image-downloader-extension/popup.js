const $ = (id) => document.getElementById(id)
let data = null, selected = new Set()
const msg = (t, err) => { $('msg').textContent = t || ''; $('msg').className = 'msg' + (err ? ' err' : '') }
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)
const extOf = (u) => (new URL(u).pathname.match(/\.(jpe?g|png|webp|avif)$/i) || [, 'jpg'])[1].toLowerCase()
const base = () => `meesho-${slug(data.name) || 'product'}-${data.code}`
const fname = (i, u) => `${base()}-${String(i + 1).padStart(2, '0')}.${extOf(u)}`

async function load() {
  msg('Reading the open page…'); $('fetch').disabled = $('refresh').disabled = true
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (!tab?.url || !/^https:\/\/([\w-]+\.)*meesho\.com\//.test(tab.url)) throw new Error('Current tab is not a Meesho product page. Open a product first.')
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['extract.js'] })
    const r = res?.result
    if (!r) throw new Error('Could not read this page.')
    if (!r.ok) throw new Error(r.error)
    msg('Removing duplicate images…')
    r.images = await dedupeByContent(r.images)
    const keep = new Set([...selected].filter((u) => r.images.some((i) => i.url === u)))
    data = r; selected = keep
    msg(''); render()
  } catch (e) { data = null; $('results').hidden = true; msg(e.message, true) }
  $('fetch').disabled = false; $('refresh').disabled = false
}

// Same photo at different sizes/URLs -> same 64-bit difference hash. Keep the largest.
async function hashOf(url) {
  const bmp = await createImageBitmap(await (await fetch(url, { credentials: 'omit' })).blob())
  const c = new OffscreenCanvas(9, 8), x = c.getContext('2d')
  x.drawImage(bmp, 0, 0, 9, 8)
  const d = x.getImageData(0, 0, 9, 8).data, g = (i) => d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11
  const bits = []
  for (let r = 0; r < 8; r++) for (let q = 0; q < 8; q++) bits.push(g(r * 9 + q) > g(r * 9 + q + 1) ? 1 : 0)
  const area = bmp.width * bmp.height; bmp.close()
  return { bits, area }
}
async function dedupeByContent(images) {
  const info = await Promise.all(images.map((im) => hashOf(im.url).then((h) => ({ im, ...h }), () => null)))
  const kept = []
  for (const it of info.filter(Boolean)) {
    const twin = kept.find((k) => k.bits.reduce((n, b, i) => n + (b !== it.bits[i]), 0) <= 5)
    if (!twin) kept.push(it)
    else if (it.area > twin.area) Object.assign(twin, it)
  }
  const failed = info.map((v, i) => (v ? null : images[i])).filter(Boolean) // couldn't read: keep as-is
  const order = new Map(images.map((im, i) => [im.url, i]))
  return [...kept.map((k) => k.im), ...failed].sort((a, b) => order.get(a.url) - order.get(b.url))
}

function render() {
  $('results').hidden = false
  $('name').textContent = data.name || 'Product'
  $('count').textContent = `${data.images.length} images found · ${selected.size} selected` + (data.images.length < 3 ? ' — scroll the product gallery, then click Refresh Images if some are missing' : '')
  $('grid').innerHTML = ''
  data.images.forEach((im, i) => {
    const c = document.createElement('div'); c.className = 'card' + (selected.has(im.url) ? ' sel' : '')
    c.innerHTML = '<div class="pic"><img alt=""><input type="checkbox"></div><div class="foot"><span>—</span><button>Download</button></div>'
    const img = c.querySelector('img'), cb = c.querySelector('input')
    img.src = im.url; img.referrerPolicy = 'no-referrer'
    img.onload = () => (c.querySelector('span').textContent = `${img.naturalWidth}×${img.naturalHeight}`)
    img.onclick = () => { $('zoom').querySelector('img').src = im.url; $('zoom').hidden = false }
    cb.checked = selected.has(im.url)
    cb.onchange = () => { cb.checked ? selected.add(im.url) : selected.delete(im.url); c.classList.toggle('sel', cb.checked); sync() }
    c.querySelector('button').onclick = () => single(im.url, i)
    $('grid').appendChild(c)
  })
  sync()
}
function sync() {
  $('dlSel').disabled = !selected.size
  $('all').checked = !!data && selected.size === data.images.length
  $('count').textContent = $('count').textContent.replace(/\d+ selected/, `${selected.size} selected`)
}
$('all').onchange = (e) => { selected = e.target.checked ? new Set(data.images.map((i) => i.url)) : new Set(); render() }
$('zoom').onclick = () => ($('zoom').hidden = true)

// Individual: hand the original file URL to Chrome's download manager (no re-encoding)
function single(url, i) {
  chrome.downloads.download({ url, filename: fname(i, url) }, (id) => {
    if (chrome.runtime.lastError || id === undefined) return msg(`Image ${i + 1} download failed: ${chrome.runtime.lastError?.message || 'blocked'}`, true)
    const done = (d) => {
      if (d.id !== id || !d.state) return
      if (d.state.current === 'interrupted') { chrome.downloads.onChanged.removeListener(done); msg(`Image ${i + 1} download was blocked or failed (${d.error?.current || 'interrupted'}).`, true) }
      if (d.state.current === 'complete') { chrome.downloads.onChanged.removeListener(done); msg(`Saved ${fname(i, url)}`) }
    }
    chrome.downloads.onChanged.addListener(done)
  })
}

async function zip(urls) {
  msg(`Preparing ZIP (${urls.length} images)…`); $('dlAll').disabled = $('dlSel').disabled = true
  const z = new JSZip(), failed = []
  await Promise.all(urls.map(async (u) => {
    const i = data.images.findIndex((x) => x.url === u)
    try {
      const r = await fetch(u, { credentials: 'omit' })
      if (!r.ok) throw new Error('HTTP ' + r.status)
      z.file(fname(i, u), await r.blob()) // original bytes
    } catch (e) { failed.push(`#${i + 1} (${e.message})`) }
  }))
  if (failed.length === urls.length) { msg('All image downloads failed: ' + failed.join(', '), true) }
  else {
    const blob = await z.generateAsync({ type: 'blob', compression: 'STORE' }) // no recompression
    const href = URL.createObjectURL(blob)
    chrome.downloads.download({ url: href, filename: `${base()}-images.zip` }, () => setTimeout(() => URL.revokeObjectURL(href), 60000))
    msg(failed.length ? `ZIP saved, but these images failed and were skipped: ${failed.join(', ')}` : `ZIP saved with ${urls.length} images.`, !!failed.length)
  }
  $('dlAll').disabled = false; sync()
}
$('dlAll').onclick = () => data && zip(data.images.map((i) => i.url))
$('dlSel').onclick = () => data && zip(data.images.map((i) => i.url).filter((u) => selected.has(u)))
$('fetch').onclick = load
$('refresh').onclick = load
