import { useState } from 'react'
import axios from 'axios'

const extractUrl = (s) => (s.match(/https?:\/\/[^\s]+/i) || [s])[0]
const isMeesho = (s) => { try { const h = new URL(s).hostname; return h === 'meesho.com' || h.endsWith('.meesho.com') } catch { return false } }
const btn = 'rounded-lg px-4 py-2 text-sm font-medium transition active:scale-95 disabled:opacity-40'
const save = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); URL.revokeObjectURL(a.href) }

export default function App() {
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [data, setData] = useState(null) // {name, code, images}
  const [sel, setSel] = useState(new Set())
  const [dims, setDims] = useState({})
  const [zoom, setZoom] = useState(null)
  const [manual, setManual] = useState(false)
  const [manualText, setManualText] = useState('')

  const clear = () => { setInput(''); setErr(''); setData(null); setSel(new Set()); setDims({}); setManual(false); setManualText('') }

  const fetchImages = async () => {
    const url = extractUrl(input.trim())
    setInput(url); setErr(''); setData(null); setSel(new Set())
    if (!isMeesho(url)) return setErr('Please enter a valid Meesho product link.')
    setBusy(true)
    try {
      const { data } = await axios.post('/api/fetch', { url }, { timeout: 30000 })
      setData(data)
    } catch (e) {
      setErr(e.code === 'ECONNABORTED' ? 'The request timed out.' : e.response?.data?.error || 'Network error. Is the server running?')
      if (e.response?.data?.blocked) setManual(true)
    }
    setBusy(false)
  }

  const useManual = () => {
    const urls = [...new Set(manualText.match(/https?:\/\/[^\s"',]+/g) || [])]
    if (!urls.length) return setErr('Paste at least one image address.')
    const code = (input.match(/\/p\/([\w-]+)/) || [])[1] || 'manual'
    setErr(''); setData({ name: 'Manually added images', code, images: urls }); setSel(new Set())
  }

  const toggle = (u) => setSel((p) => { const n = new Set(p); n.has(u) ? n.delete(u) : n.add(u); return n })
  const all = data && sel.size === data.images.length
  const imgHref = (u, i) => `/api/image?url=${encodeURIComponent(u)}&code=${data.code}&n=${i + 1}`

  const zip = async (urls, label) => {
    setBusy(true); setErr('')
    try {
      const { data: blob, headers } = await axios.post('/api/zip', { urls, code: data.code }, { responseType: 'blob', timeout: 120000 })
      save(blob, `meesho-${data.code}-images.zip`)
      if (headers['x-failed']) setErr(`Some images failed and were skipped (#${headers['x-failed']}).`)
    } catch (e) {
      let m = 'Download failed.'
      try { m = JSON.parse(await e.response.data.text()).error } catch {}
      setErr(m)
    }
    setBusy(false)
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 text-slate-800">
      <div className="mx-auto max-w-5xl">
        <h1 className="text-3xl font-bold">Meesho Image Downloader</h1>
        <p className="mt-1 text-slate-500">Paste a product link and download product images instantly.</p>

        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <label htmlFor="u" className="mb-1.5 block text-sm font-medium">Enter Meesho Product URL</label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input id="u" value={input} onChange={(e) => setInput(e.target.value)} onPaste={(e) => { const t = e.clipboardData.getData('text'); if (/https?:\/\//i.test(t)) { e.preventDefault(); setInput(extractUrl(t)) } }}
              onKeyDown={(e) => e.key === 'Enter' && fetchImages()} placeholder="https://www.meesho.com/s/p/jv5u5u"
              className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-pink-500 focus:ring-2 focus:ring-pink-200" />
            <button onClick={fetchImages} disabled={busy || !input.trim()} className={btn + ' bg-pink-600 text-white hover:bg-pink-700'}>
              {busy && !data ? 'Fetching…' : 'Fetch Images'}
            </button>
            <button onClick={clear} className={btn + ' bg-slate-100 hover:bg-slate-200'}>Clear</button>
          </div>
          {busy && <div className="mt-3 flex items-center gap-2 text-sm text-slate-500"><span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-pink-600" />Working…</div>}
          {err && <p className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{err}</p>}
        </div>

        {manual && !data && (
          <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="font-semibold">Manual fallback</h2>
            <p className="mb-2 text-sm text-slate-500">Paste image addresses (one per line) from images.meesho.com.</p>
            <textarea value={manualText} onChange={(e) => setManualText(e.target.value)} rows={5} className="w-full rounded-lg border border-slate-300 p-2 text-sm" placeholder="https://images.meesho.com/images/products/…" />
            <button onClick={useManual} className={btn + ' mt-2 bg-slate-800 text-white hover:bg-slate-900'}>Load these images</button>
          </div>
        )}

        {data && (
          <div className="mt-6">
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-lg font-semibold">{data.name || 'Product'}</h2>
                <p className="text-sm text-slate-500">{data.images.length} images found · {sel.size} selected</p>
              </div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!all} onChange={() => setSel(all ? new Set() : new Set(data.images))} />Select All</label>
              <button disabled={!sel.size || busy} onClick={() => zip(data.images.filter((u) => sel.has(u)))} className={btn + ' bg-pink-600 text-white hover:bg-pink-700'}>Download Selected</button>
              <button disabled={busy} onClick={() => zip(data.images)} className={btn + ' bg-slate-800 text-white hover:bg-slate-900'}>Download All</button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {data.images.map((u, i) => (
                <div key={u} className={'overflow-hidden rounded-xl border-2 bg-white ' + (sel.has(u) ? 'border-pink-500' : 'border-transparent shadow-sm')}>
                  <div className="relative bg-slate-100">
                    <img src={u} alt={`Product ${i + 1}`} referrerPolicy="no-referrer" onClick={() => setZoom(u)} onLoad={(e) => setDims((d) => ({ ...d, [u]: `${e.target.naturalWidth} × ${e.target.naturalHeight}` }))}
                      className="mx-auto max-h-64 w-full cursor-zoom-in object-contain" />
                    <input type="checkbox" checked={sel.has(u)} onChange={() => toggle(u)} aria-label="Select image" className="absolute left-2 top-2 h-5 w-5" />
                  </div>
                  <div className="flex items-center justify-between p-2 text-xs text-slate-500">
                    <span>{dims[u] || '—'}</span>
                    <a href={imgHref(u, i)} className="rounded-md bg-slate-100 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-200">Download</a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      {zoom && (
        <div onClick={() => setZoom(null)} className="fixed inset-0 z-10 grid cursor-zoom-out place-items-center bg-black/80 p-4">
          <img src={zoom} alt="" referrerPolicy="no-referrer" className="max-h-full max-w-full object-contain" />
        </div>
      )}
    </div>
  )
}
