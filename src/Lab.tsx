import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ImagePlus, LockKeyhole, Trash2 } from 'lucide-react'
import { models, best, type Kind, type Result } from './model'
import { Lesson, Pixels } from './Visual'

type Crop = { zoom: number; x: number; y: number; invert: boolean }
const initial: Crop = { zoom: 1, x: 50, y: 50, invert: false }
function draw(image: HTMLImageElement, kind: Kind, crop: Crop, canvas: HTMLCanvasElement) {
  const n = models[kind].size
  const { naturalWidth: w, naturalHeight: h } = image
  const size = Math.min(w, h) / crop.zoom
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, 400, 400)
  ctx.drawImage(
    image,
    ((w - size) * crop.x) / 100,
    ((h - size) * crop.y) / 100,
    size,
    size,
    0,
    0,
    400,
    400,
  )
  const tiny = document.createElement('canvas')
  tiny.width = tiny.height = n
  const t = tiny.getContext('2d')!
  t.imageSmoothingQuality = 'high'
  t.drawImage(canvas, 0, 0, n, n)
  const rgba = t.getImageData(0, 0, n, n).data
  const pixels = new Uint8Array(n * n * (kind === 'fashion' ? 1 : 3))
  for (let i = 0; i < n * n; i++) {
    const [r, g, b] = rgba.subarray(i * 4, i * 4 + 3)
    if (kind === 'color') pixels.set([r, g, b], 3 * i)
    else {
      const v = Math.round(0.299 * r + 0.587 * g + 0.114 * b)
      pixels[i] = crop.invert ? 255 - v : v
    }
  }
  return pixels
}

export function Lab() {
  const [kind, setKind] = useState<Kind>('fashion')
  const [image, setImage] = useState<HTMLImageElement>()
  const [crop, setCrop] = useState(initial)
  const [pixels, setPixels] = useState<Uint8Array>()
  const [result, setResult] = useState<Result>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const ticket = useRef(0)
  const model = models[kind]
  useEffect(
    () => () => {
      ticket.current++
    },
    [],
  )
  useEffect(() => {
    if (image && canvas.current) setPixels(draw(image, kind, crop, canvas.current))
  }, [kind, image, crop])
  function invalidate() {
    ticket.current++
    setBusy(false)
    setResult(undefined)
    setError('')
    setPixels(undefined)
  }
  function clear() {
    invalidate()
    setImage(undefined)
    setCrop(initial)
  }
  async function pick(f?: File) {
    if (!f) return
    clear()
    if (!['image/jpeg', 'image/webp', 'image/png'].includes(f.type)) {
      setError('Choose a JPEG, PNG or WebP photo.')
      return
    }
    const id = ticket.current
    const url = URL.createObjectURL(f)
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      if (ticket.current === id) setImage(img)
    } catch {
      if (ticket.current === id) setError('This picture couldn’t be read. Try a different file.')
    } finally {
      URL.revokeObjectURL(url)
    }
  }
  async function run() {
    if (!pixels) return
    const id = ++ticket.current
    setBusy(true)
    setError('')
    try {
      const { classify } = await import('./inference')
      const output = await classify(kind, pixels)
      if (ticket.current === id) setResult(output)
    } catch {
      if (ticket.current === id)
        setError(
          'The model couldn’t run on this device. Try again or return to the challenge. Your photo stayed here.',
        )
    } finally {
      if (ticket.current === id) setBusy(false)
    }
  }
  return (
    <div className="lab spread">
      <div>
        <input
          hidden
          type="file"
          accept="image/jpeg,image/webp,image/png"
          ref={file}
          onChange={(e) => {
            pick(e.target.files?.[0])
            e.target.value = ''
          }}
        />
        {image ? (
          <>
            <canvas
              className="crop"
              ref={canvas}
              width="400"
              height="400"
              aria-label="Cropped photo"
            />
            <div className="split">
              <button onClick={() => file.current?.click()}>
                <ImagePlus size={17} />
                Replace
              </button>
              <button onClick={clear}>
                <Trash2 size={16} />
                Clear photo
              </button>
            </div>
          </>
        ) : (
          <button
            className="drop"
            onClick={() => file.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              pick(e.dataTransfer.files[0])
            }}
          >
            <ImagePlus size={52} strokeWidth={1.3} />
            <strong>Choose a photo</strong>
            <span>or drop a JPEG, PNG or WebP here</span>
          </button>
        )}
      </div>
      <section>
        <div className="kicker">
          <LockKeyhole size={15} />
          Private · On this device
        </div>
        <h1>
          Photo <em>lab</em>
        </h1>
        <p>
          Try an image with either model. Your photo stays in this tab and won’t affect your score.
        </p>
        <div className="tabs">
          {(['fashion', 'color'] as Kind[]).map((k) => (
            <button
              key={k}
              aria-pressed={k === kind}
              onClick={() => {
                if (k !== kind) {
                  invalidate()
                  setKind(k)
                }
              }}
            >
              {models[k].name}
            </button>
          ))}
        </div>
        <p>
          {kind === 'fashion'
            ? 'Center one garment on a plain background. Aim for pale clothing on dark pixels in the preview.'
            : 'Center one animal or vehicle. Keep the subject large enough to recognize at 32 pixels.'}
        </p>
        <details className="categories">
          <summary>See all 10 labels</summary>
          <p>{model.labels.join(' · ')}</p>
        </details>
        {image && (
          <div className="controls">
            <div>
              {(['zoom', 'x', 'y'] as const).map((k) => (
                <label key={k}>
                  {{ zoom: 'Zoom', x: 'Horizontal', y: 'Vertical' }[k]}
                  <input
                    type="range"
                    min={k === 'zoom' ? 1 : 0}
                    step={k === 'zoom' ? 0.05 : 1}
                    max={k === 'zoom' ? 4 : 100}
                    value={crop[k]}
                    onChange={(e) => {
                      invalidate()
                      setCrop({ ...crop, [k]: +e.target.value })
                    }}
                  />
                </label>
              ))}
              {kind === 'fashion' && (
                <label>
                  <input
                    type="checkbox"
                    checked={crop.invert}
                    onChange={() => {
                      invalidate()
                      setCrop({ ...crop, invert: !crop.invert })
                    }}
                  />
                  Invert brightness
                </label>
              )}
            </div>
            {pixels && (
              <div>
                <Pixels item={{ kind, pixels }} alt="Prepared input" />
                <small>
                  {model.size} × {model.size}
                </small>
              </div>
            )}
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        {image && !result && (
          <button className="primary" disabled={!pixels || busy} onClick={run}>
            {busy ? 'Running locally…' : error ? 'Try again' : 'Predict label'} <ArrowRight />
          </button>
        )}
        {result && (
          <div className="labResult" aria-live="polite">
            <small>Closest of the ten labels</small>
            <h2>{model.labels[best(result.scores)]}</h2>
            <p>The model always picks a label, even if none fits. Change the crop to try again.</p>
            <Lesson item={result} />
          </div>
        )}
      </section>
    </div>
  )
}
