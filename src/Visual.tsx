import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  Grid2X2,
  Maximize2,
  X,
  Shirt,
  ImageIcon,
} from 'lucide-react'
import { models, patch, type Result } from './model'

export function Pixels({
  item,
  mode = 'natural',
  alt,
}: {
  item: Pick<Result, 'kind' | 'pixels'>
  mode?: string
  alt: string
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const n = models[item.kind].size
  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!
    const image = ctx.createImageData(n, n)
    for (let i = 0; i < n * n; i++) {
      const p = item.pixels[i]
      const rgb =
        item.kind === 'fashion' ? [p, p, p] : Array.from(item.pixels.subarray(i * 3, i * 3 + 3))
      if (mode === 'ink' && item.kind === 'fashion') {
        image.data.set([14, 22, 56, Math.min(255, Math.pow(p / 255, 0.78) * 305)], 4 * i)
      } else {
        const index = ['Red', 'Green', 'Blue'].indexOf(mode)
        image.data.set(
          [...(index < 0 ? rgb : rgb.map((v, k) => (k === index ? v : 0))), 255],
          4 * i,
        )
      }
    }
    ctx.putImageData(image, 0, 0)
  }, [item, n, mode])
  return <canvas className="pixels" role="img" aria-label={alt} ref={ref} width={n} height={n} />
}

export function Dialog({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialogContent">
        <button className="icon close" aria-label="Close" onClick={close}>
          <X />
        </button>
        {children}
      </div>
    </dialog>
  )
}

export function Picture({ item, alt }: { item: Result; alt: string }) {
  const [grid, setGrid] = useState(false)
  const [zoom, setZoom] = useState(false)
  const { name, size } = models[item.kind]
  const Icon = item.kind === 'fashion' ? Shirt : ImageIcon
  const pic = (
    <div className={'sample ' + item.kind}>
      <div className="sampleTop">
        <span className="tag">
          <Icon size={16} />
          {name}
        </span>
        {!zoom && (
          <button className="icon glass" aria-label="Enlarge image" onClick={() => setZoom(true)}>
            <Maximize2 size={18} />
          </button>
        )}
      </div>
      <div
        className={'art ' + (grid ? 'gridded' : '')}
        style={{ '--side': size } as React.CSSProperties}
      >
        <Pixels item={item} mode="ink" alt={alt} />
      </div>
      <div className="sampleBase">
        <span>
          {size} × {size} px
        </span>
        <button aria-pressed={grid} onClick={() => setGrid(!grid)}>
          <Grid2X2 size={16} />
          {grid ? 'Hide grid' : 'Show grid'}
        </button>
      </div>
    </div>
  )
  return (
    <>
      {pic}
      {zoom && (
        <Dialog title="Enlarged image" close={() => setZoom(false)}>
          {pic}
        </Dialog>
      )}
    </>
  )
}

function Pool({ item }: { item: Result }) {
  const n = models[item.kind].size,
    side = n / 2
  const [pos, setPos] = useState(() => item.after.indexOf(Math.max(...item.after)))
  const patchValues = patch(item.before, n, pos)
  const max = Math.max(0.000001, ...item.before)
  return (
    <div className="pool">
      <p>
        Filters make grids of numbers called feature maps. Pick a square on this one to see which
        value survives max pooling.
      </p>
      <div className="poolRow">
        <div>
          <div
            className="map"
            aria-hidden="true"
            style={{ gridTemplateColumns: 'repeat(' + side + ',1fr)' }}
          >
            {Array.from(item.after, (v, i) => (
              <span
                key={i}
                onClick={() => setPos(i)}
                className={pos === i ? 'selected' : ''}
                style={{ background: 'rgba(30,63,201,' + (0.08 + (0.92 * v) / max) + ')' }}
              />
            ))}
          </div>
          <input
            type="range"
            min={0}
            max={side * side - 1}
            value={pos}
            aria-label="Selected patch"
            onChange={(e) => setPos(+e.target.value)}
          />
        </div>
        <div className="numbers">
          {patchValues.map((v, i) => (
            <span key={i} className={v === item.after[pos] ? 'winner' : ''}>
              {v.toFixed(2)}
            </span>
          ))}
        </div>
        <span aria-hidden="true">→</span>
        <b aria-live="polite">{item.after[pos].toFixed(2)}</b>
      </div>
      <small>
        Feature map {item.channel + 1} · Patch {pos + 1} of {side * side}
      </small>
      <p>
        Only the largest value in each 2 × 2 patch passes through. Two pooling steps shrink the
        grids from {n} × {n} to {side} × {side}, then {side / 2} × {side / 2}. This shows the
        calculation, but can’t prove why the model chose a label.
      </p>
    </div>
  )
}

export function Lesson({ item }: { item: Result }) {
  const [channel, setChannel] = useState('RGB')
  const fashion = item.kind === 'fashion'
  const weights = item.scores.map((x) => Math.exp(x - Math.max(...item.scores)))
  const total = weights.reduce((a, b) => a + b, 0)
  const ranking = weights
    .map((x, i) => ({ label: models[item.kind].labels[i], percent: (100 * x) / total }))
    .sort((a, b) => b.percent - a.percent)
  return (
    <details className="lesson">
      <summary>
        <BookOpen size={19} />
        What did the model see?
        <ChevronDown size={18} />
      </summary>
      <div className="lessonBody">
        <h3>Top three across all ten labels</h3>
        {ranking.slice(0, 3).map(({ label, percent }) => (
          <div className="rank" key={label}>
            <span>{label}</span>
            <div>
              <i style={{ width: percent + '%' }} />
            </div>
            <b>{percent < 0.1 ? '< 0.1' : percent.toFixed(1)}%</b>
          </div>
        ))}
        <p>
          Softmax turns the ten scores into shares that add up to 100%. Even a high share can go to
          the wrong label.
        </p>
        <div className="inputPreview">
          <Pixels item={item} mode={channel} alt="Model input before normalization" />
          <div>
            <strong>{fashion ? '784 grayscale pixels' : 'Three color channels'}</strong>
            <p>
              {fashion
                ? 'Each of the 784 pixels has one brightness value. Here’s the original grayscale input.'
                : 'Each pixel has red, green and blue values. Isolate one channel to see its contribution.'}
            </p>
            {!fashion && (
              <div className="tabs">
                {['RGB', 'Red', 'Green', 'Blue'].map((c) => (
                  <button key={c} aria-pressed={channel === c} onClick={() => setChannel(c)}>
                    {c}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        <Pool item={item} />
        <details className="lesson">
          <summary>
            Follow the image in PyTorch
            <ChevronDown size={18} />
          </summary>
          <p>Inside each block, the kernel size sets the width and height of the patch.</p>
          <pre>
            {'nn.MaxPool2d(kernel_size=2)\n\n' +
              (fashion
                ? 'X = self.conv_block1(X)\nX = self.conv_block2(X)\nreturn self.classifier(X)'
                : 'X = self.firstblock(X)\nX = self.secondblock(X)\nreturn self.Classification(X)')}
          </pre>
          <p>
            {fashion
              ? 'The classifier reads 10 grids of 7 × 7 values.'
              : 'The third block is defined but skipped. The classifier reads 64 grids of 8 × 8 values.'}{' '}
            The final layer produces ten scores.
          </p>
          <a href={models[item.kind].notebook} target="_blank" rel="noreferrer">
            Read the training notebook <ArrowUpRight size={16} />
          </a>
        </details>
      </div>
    </details>
  )
}
