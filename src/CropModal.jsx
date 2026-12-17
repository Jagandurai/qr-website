import { useCallback, useState } from 'react'
import Cropper from 'react-easy-crop'

const PRESETS = [
  { label: 'Original', sub: 'Keep as is', r: null },
  { label: 'Instagram Post', sub: '1:1', r: 1 },
  { label: 'Instagram Portrait', sub: '4:5', r: 4 / 5 },
  { label: 'Story / Reel', sub: '9:16', r: 9 / 16 },
  { label: 'Facebook Post', sub: '1.91:1', r: 1.91 },
  { label: 'Facebook Cover', sub: '205:78', r: 205 / 78 },
  { label: 'YouTube / X', sub: '16:9', r: 16 / 9 },
  { label: 'WhatsApp Status', sub: '9:16', r: 9 / 16 },
  { label: 'Classic', sub: '4:3', r: 4 / 3 },
  { label: 'Classic Portrait', sub: '3:4', r: 3 / 4 },
]

export default function CropModal({ src, img, onCancel, onDone }) {
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [preset, setPreset] = useState(0)
  const [area, setArea] = useState(null)
  const aspect = PRESETS[preset].r ?? img.naturalWidth / img.naturalHeight
  const onComplete = useCallback((_, px) => setArea(px), [])

  const apply = () => {
    const c = document.createElement('canvas')
    c.width = Math.round(area.width); c.height = Math.round(area.height)
    c.getContext('2d').drawImage(img, area.x, area.y, area.width, area.height, 0, 0, c.width, c.height)
    c.toBlob((b) => {
      const out = new Image()
      out.onload = () => onDone(out)
      out.src = URL.createObjectURL(b)
    }, 'image/png')
  }

  return (
    <div className="fixed inset-0 z-20 flex flex-col bg-[#06201f] text-white">
      <div className="flex items-center justify-between px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <button onClick={onCancel} className="px-2 py-2 text-sm text-white/70">Cancel</button>
        <h2 className="font-semibold">Crop background</h2>
        <button onClick={apply} className="rounded-full bg-blue-500 px-4 py-2 text-sm font-semibold text-white">Save image</button>
      </div>
      <div className="relative flex-1">
        <Cropper image={src} crop={crop} zoom={zoom} aspect={aspect} onCropChange={setCrop} onZoomChange={setZoom}
          onCropComplete={onComplete} showGrid minZoom={1} maxZoom={4} />
      </div>
      <div className="space-y-4 px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-3">
          <span className="text-xs text-white/60">Zoom</span>
          <input type="range" min={1} max={4} step={0.01} value={zoom} onChange={(e) => setZoom(+e.target.value)} className="h-2 flex-1 accent-teal-300" />
        </div>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {PRESETS.map((p, i) => (
            <button key={p.label} title={p.label} aria-label={p.label + ' ' + p.sub} onClick={() => { setPreset(i); setZoom(1); setCrop({ x: 0, y: 0 }) }}
              className={`flex h-[5.5rem] w-20 shrink-0 flex-col items-center justify-center gap-2 rounded-2xl transition ${i === preset ? 'bg-teal-300 text-slate-900' : 'bg-white/10 text-white'}`}>
              <span className="grid h-10 w-10 place-items-center">
                <span className={`block rounded-[3px] border-2 ${i === preset ? 'border-slate-900' : 'border-white/80'}`}
                  style={{ aspectRatio: p.r ?? img.naturalWidth / img.naturalHeight, ...((p.r ?? img.naturalWidth / img.naturalHeight) >= 1 ? { width: '2.5rem' } : { height: '2.5rem' }) }} />
              </span>
              <span className="text-[11px] font-medium leading-none">{p.r === null ? 'Original' : p.sub}</span>
            </button>
          ))}
        </div>
        <p className="text-center text-xs text-white/50">Drag to move · pinch or slide to zoom</p>
      </div>
    </div>
  )
}
