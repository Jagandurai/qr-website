import { useEffect, useRef, useState } from 'react'
import CropModal from './CropModal'
import { compose, downloadCanvas, isValidUrl, qrOnlyCanvas } from './compose'

const TYPES = ['image/jpeg', 'image/png', 'image/webp']
const field =
  'w-full rounded-2xl border border-slate-200 bg-white px-4 py-3.5 text-base text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-teal-500 focus:ring-4 focus:ring-teal-100'
const card = 'rounded-3xl border border-teal-100 bg-white p-5 shadow-[0_12px_40px_-18px_rgba(13,148,136,0.45)] backdrop-blur sm:p-6'
const primary =
  'w-full rounded-2xl bg-blue-600 py-4 text-base font-semibold text-white transition hover:bg-blue-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400'

const Step = ({ n, title, hint, children }) => (
  <section className={card}>
    <div className="mb-4 flex items-center gap-3">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-teal-400 to-sky-600 text-sm font-bold text-white shadow-md shadow-teal-300/60">{n}</span>
      <div>
        <h2 className="font-semibold text-slate-900">{title}</h2>
        {hint && <p className="text-xs text-slate-500">{hint}</p>}
      </div>
    </div>
    {children}
  </section>
)

export default function App() {
  // Pull just the first http(s) link out of pasted share text
  const extractUrl = (s) => {
    const m = s.match(/https?:\/\/[^\s]+/i)
    return m ? m[0] : s
  }
  const [url, setUrl] = useState('')
  const [media, setMedia] = useState(null)
  const [mediaBusy, setMediaBusy] = useState(false)
  const [mediaErr, setMediaErr] = useState('')
  const [picked, setPicked] = useState(new Set())

  const scanMedia = async () => {
    setMediaBusy(true); setMediaErr(''); setPicked(new Set())
    try {
      const r = await fetch('/api/media?url=' + encodeURIComponent(url.trim()))
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || 'Failed')
      setMedia(j.items)
      if (!j.items.length) setMediaErr('No images or videos found at this link.')
    } catch (e) { setMedia(null); setMediaErr('Could not read this link: ' + e.message) }
    setMediaBusy(false)
  }
  const toggle = (u) => setPicked((p) => { const n = new Set(p); n.has(u) ? n.delete(u) : n.add(u); return n })
  const saveFiles = (list) => list.forEach((u, i) => setTimeout(() => {
    const a = document.createElement('a')
    a.href = `/api/download?url=${encodeURIComponent(u)}&name=media-${i + 1}`
    document.body.appendChild(a); a.click(); a.remove()
  }, i * 400))
  const [heading, setHeading] = useState('')
  const [bg, setBg] = useState(null)
  const [bgName, setBgName] = useState('')
  const [fileErr, setFileErr] = useState('')
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(null)
  const canvasRef = useRef(null)
  const fileRef = useRef(null)

  const valid = isValidUrl(url)
  const showErr = url.trim() && !valid

  useEffect(() => {
    if (valid) compose(canvasRef.current, { url: url.trim(), heading, bg })
  }, [url, heading, bg, valid])

  const onFile = (e) => {
    const f = e.target.files[0]
    e.target.value = ''
    if (!f) return
    if (!TYPES.includes(f.type)) return setFileErr('Please upload a JPG, PNG or WebP image.')
    setFileErr('')
    const img = new Image()
    img.onload = () => setPending({ img, src: img.src, name: f.name })
    img.onerror = () => setFileErr('Could not read that image.')
    img.src = URL.createObjectURL(f)
  }

  const dl = (withBg) => {
    if (withBg) downloadCanvas(canvasRef.current, 'qr-with-background.png')
    else downloadCanvas(qrOnlyCanvas(url.trim()), 'qr-code.png')
    setOpen(false)
  }

  const ghost = 'rounded-xl bg-slate-100 px-3.5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-200 active:scale-95'

  return (
    <div className="min-h-screen bg-[radial-gradient(36rem_24rem_at_0%_0%,rgba(45,212,191,0.35),transparent),radial-gradient(36rem_24rem_at_100%_5%,rgba(251,191,36,0.28),transparent),radial-gradient(40rem_28rem_at_50%_100%,rgba(56,189,248,0.3),transparent)] bg-[#f4fbf9] pb-32 lg:pb-12">
      <header className="mx-auto flex max-w-6xl items-center gap-3 px-4 pt-5 sm:px-6 lg:pt-8">
        <div className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-teal-400 to-sky-600 shadow-lg shadow-teal-500/40">
          <svg viewBox="0 0 24 24" className="h-6 w-6 text-white" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M20 20h.01M17 20v-3" />
          </svg>
        </div>
        <div>
          <h1 className="bg-gradient-to-r from-teal-700 to-sky-700 bg-clip-text text-2xl font-extrabold tracking-tight text-transparent sm:text-3xl">QR Code Generator</h1>
          <p className="text-sm text-teal-900/60">Create and download custom QR codes instantly.</p>
        </div>
      </header>

      <main className="mx-auto mt-6 grid max-w-6xl gap-5 px-4 sm:px-6 lg:mt-10 lg:grid-cols-[minmax(0,26rem)_1fr] lg:items-start lg:gap-8 xl:grid-cols-[28rem_1fr]">
        <div className="space-y-4">
          <Step n="1" title="Your link" hint="Any http or https address">
            <div className="flex gap-2">
            <input className={field + ' min-w-0 flex-1'} type="text" inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder="https://example.com" value={url} onChange={(e) => setUrl(extractUrl(e.target.value))} onPaste={(e) => { const t = e.clipboardData.getData('text'); if (/https?:\/\//i.test(t)) { e.preventDefault(); setUrl(extractUrl(t)) } }} aria-label="Enter URL" />
            <button disabled={!valid || mediaBusy} onClick={scanMedia} title="Find images & videos at this link" aria-label="Find images and videos" className="grid w-12 shrink-0 place-items-center rounded-xl bg-teal-600 text-white transition hover:bg-teal-700 active:scale-95 disabled:opacity-40">
              {mediaBusy ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : (
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="9" cy="9" r="2" /><path d="m21 15-5-5L5 21" /></svg>
              )}
            </button>
            </div>
            {showErr && <p className="mt-2 flex items-center gap-1.5 text-sm text-rose-600">⚠ Enter a valid http:// or https:// URL.</p>}
            {valid && <p className="mt-2 text-sm font-medium text-emerald-600">✓ QR code ready</p>}
          </Step>

          <Step n="2" title="Heading" hint="Optional · shown above the QR code">
            <input className={field} placeholder="Scan to visit our website" value={heading} onChange={(e) => setHeading(e.target.value)} aria-label="Enter Heading" />
          </Step>

          <Step n="3" title="Background" hint="Optional · crop to Instagram, Facebook & more">
            <input ref={fileRef} type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" className="hidden" onChange={onFile} />
            {bg ? (
              <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-2.5">
                <img src={bg.src} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-800">{bgName}</p>
                  <p className="text-xs text-slate-500">{bg.naturalWidth} × {bg.naturalHeight}px</p>
                </div>
              </div>
            ) : (
              <button onClick={() => fileRef.current.click()} className="group w-full rounded-2xl border-2 border-dashed border-teal-200 bg-teal-50/40 px-4 py-6 text-center transition hover:border-teal-400 hover:bg-teal-50/60 active:scale-[0.99]">
                <span className="mx-auto mb-2 grid h-11 w-11 place-items-center rounded-full bg-white text-xl text-teal-600 shadow-sm">↑</span>
                <span className="block text-base font-medium text-slate-800">Upload &amp; crop image</span>
                <span className="block text-xs text-slate-500">JPG, PNG or WebP</span>
              </button>
            )}
            {bg && (
              <div className="mt-3 grid grid-cols-3 gap-2">
                <button className={ghost} onClick={() => setPending({ img: bg, src: bg.src, name: bgName })}>Crop</button>
                <button className={ghost} onClick={() => fileRef.current.click()}>Replace</button>
                <button className={ghost + ' !text-rose-600 hover:!bg-rose-50'} onClick={() => { setBg(null); setBgName('') }}>Remove</button>
              </div>
            )}
            {fileErr && <p className="mt-2 text-sm text-rose-600">{fileErr}</p>}
          </Step>

          <button disabled={!valid} onClick={() => setOpen(true)} className={primary + ' hidden lg:block'}>Download QR Code</button>
        </div>

        <div className="lg:sticky lg:top-6">
          <div className={card + ' !p-3 sm:!p-5'}>
            <div className="mb-3 flex items-center justify-between px-1">
              <h2 className="text-sm font-semibold text-slate-700">Live preview</h2>
              {valid && bg && <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-500">{bg.naturalWidth} × {bg.naturalHeight}</span>}
            </div>
            <div className="grid min-h-[16rem] place-items-center rounded-2xl bg-[linear-gradient(45deg,#f1f5f9_25%,transparent_25%,transparent_75%,#f1f5f9_75%),linear-gradient(45deg,#f1f5f9_25%,#fff_25%,#fff_75%,#f1f5f9_75%)] bg-[length:20px_20px] bg-[position:0_0,10px_10px] p-3 sm:p-6">
              {valid ? (
                <canvas ref={canvasRef} className="max-h-[70vh] max-w-full rounded-xl shadow-2xl shadow-slate-400/40 ring-1 ring-slate-200" style={{ width: 'auto', height: 'auto' }} />
              ) : (
                <div className="text-center text-slate-400">
                  <div className="mx-auto mb-3 grid h-16 w-16 place-items-center rounded-2xl bg-white text-3xl shadow-sm">▦</div>
                  <p className="text-sm">Enter a URL to see your QR code</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-teal-100 bg-white/90 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_-8px_30px_-12px_rgba(0,0,0,0.15)] backdrop-blur lg:hidden">
        <button disabled={!valid} onClick={() => setOpen(true)} className={primary}>Download QR Code</button>
      </div>

      {(media?.length > 0 || mediaErr) && (
        <section className="mx-auto mt-6 max-w-6xl px-4 sm:px-6">
          <div className={card}>
            {mediaErr && <p className="text-sm text-rose-600">{mediaErr}</p>}
            {media?.length > 0 && (
              <>
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-700">{media.length} found · {picked.size} selected</span>
                  <div className="flex gap-2">
                    <button title="Select all / none" aria-label="Select all" onClick={() => setPicked(picked.size === media.length ? new Set() : new Set(media.map((m) => m.url)))} className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 active:scale-95"><svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m3 7 2 2 4-4M3 17l2 2 4-4M13 7h8M13 17h8" /></svg></button>
                    <button title="Download selected" aria-label="Download selected" disabled={!picked.size} onClick={() => saveFiles([...picked])} className="grid h-10 w-10 place-items-center rounded-xl bg-teal-600 text-white hover:bg-teal-700 active:scale-95 disabled:opacity-40"><svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12m0 0-4-4m4 4 4-4M4 21h16" /></svg></button>
                    <button title="Download all" aria-label="Download all" onClick={() => saveFiles(media.map((m) => m.url))} className="grid h-10 w-10 place-items-center rounded-xl bg-sky-600 text-white hover:bg-sky-700 active:scale-95"><svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v10m0 0-3-3m3 3 3-3M5 17h14M5 21h14" /></svg></button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                  {media.map((m) => (
                    <div key={m.url} className={'relative aspect-square overflow-hidden rounded-xl bg-slate-100 ring-2 transition ' + (picked.has(m.url) ? 'ring-teal-500' : 'ring-transparent')}>
                      {m.type === 'video'
                        ? <video src={m.url} muted preload="metadata" className="h-full w-full object-cover" />
                        : <img src={m.url} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" onError={(e) => { e.currentTarget.parentElement.style.display = 'none' }} />}
                      {m.type === 'video' && <span className="absolute bottom-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-xs text-white">▶</span>}
                      <input type="checkbox" checked={picked.has(m.url)} onChange={() => toggle(m.url)} aria-label="Select" className="absolute left-2 top-2 h-5 w-5 accent-teal-600" />
                      <button title="Download" aria-label="Download" onClick={() => saveFiles([m.url])} className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-white/90 text-slate-700 shadow hover:bg-white"><svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12m0 0-4-4m4 4 4-4M4 21h16" /></svg></button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </section>
      )}

      {pending && (
        <CropModal src={pending.src} img={pending.img} onCancel={() => setPending(null)} onDone={(out) => { setBg(out); setBgName(pending.name); setPending(null) }} />
      )}

      {open && (
        <div className="fixed inset-0 z-30 flex items-end justify-center bg-slate-900/50 backdrop-blur-sm sm:items-center" onClick={() => setOpen(false)}>
          <div className="w-full max-w-md space-y-3 rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl sm:p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto mb-1 h-1.5 w-10 rounded-full bg-slate-200 sm:hidden" />
            <h2 className="text-lg font-bold text-slate-900">Download</h2>
            <button disabled={!bg} onClick={() => dl(true)} className={primary + ' text-left !px-5'}>
              With Background
              <span className="block text-xs font-normal opacity-80">{bg ? `Full image · ${bg.naturalWidth} × ${bg.naturalHeight}px PNG` : 'Upload a background first'}</span>
            </button>
            <button onClick={() => dl(false)} className="w-full rounded-2xl border border-slate-200 bg-white px-5 py-4 text-left font-semibold text-slate-900 transition hover:bg-slate-50 active:scale-[0.98]">
              Without Background
              <span className="block text-xs font-normal text-slate-500">QR only · 1024 × 1024px PNG</span>
            </button>
            <button onClick={() => setOpen(false)} className="w-full py-2 text-sm text-slate-500">Cancel</button>
          </div>
        </div>
      )}
    </div>
  )
}
