import * as ort from 'onnxruntime-web/wasm'
import wasm from '../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url'
import { models, prepare, type Kind, type Result } from './model'

ort.env.wasm.numThreads = 1
ort.env.wasm.wasmPaths = { wasm: new URL(wasm, document.baseURI).href }
const sessions = new Map<Kind, Promise<ort.InferenceSession>>()
export async function predict(kind: Kind, pixels: Uint8Array) {
  if (!sessions.has(kind))
    sessions.set(
      kind,
      ort.InferenceSession.create(import.meta.env.BASE_URL + kind + '.onnx', {
        executionProviders: ['wasm'],
      }).catch((e) => {
        sessions.delete(kind)
        throw e
      }),
    )
  const session = await sessions.get(kind)!
  const n = models[kind].size
  const input = prepare(kind, pixels)
  const outputs = await session.run({
    image: new ort.Tensor('float32', input, [1, kind === 'color' ? 3 : 1, n, n]),
  })
  const values = (name: string) => outputs[name].data as Float32Array
  return {
    input,
    scores: values('scores'),
    before: values('before'),
    after: values('after'),
    final: values('final'),
  }
}
export async function classify(kind: Kind, pixels: Uint8Array): Promise<Result> {
  const { scores, before, after } = await predict(kind, pixels)
  const size = models[kind].size ** 2
  let channel = 0,
    max = -1
  for (let k = 0; k < before.length / size; k++) {
    let sum = 0,
      square = 0
    for (const v of before.subarray(k * size, (k + 1) * size)) {
      sum += v
      square += v * v
    }
    const variance = square / size - (sum / size) ** 2
    if (variance > max) {
      max = variance
      channel = k
    }
  }
  return {
    kind,
    pixels,
    scores: Array.from(scores),
    channel,
    before: before.slice(channel * size, (channel + 1) * size),
    after: after.slice((channel * size) / 4, ((channel + 1) * size) / 4),
  }
}
