export type Kind = 'fashion' | 'color'
export const models = {
  fashion: {
    name: 'Fashion-MNIST',
    size: 28,
    labels: [
      'T-shirt / top',
      'Trouser',
      'Pullover',
      'Dress',
      'Coat',
      'Sandal',
      'Shirt',
      'Sneaker',
      'Bag',
      'Ankle boot',
    ],
    notebook:
      'https://github.com/burhanalikhan/FashionMNist/blob/74c8390c7c121a2154e810d6ccd171fc8e5632a3/CNN.ipynb',
  },
  color: {
    name: 'CIFAR-10',
    size: 32,
    labels: [
      'Airplane',
      'Automobile',
      'Bird',
      'Cat',
      'Deer',
      'Dog',
      'Frog',
      'Horse',
      'Ship',
      'Truck',
    ],
    notebook:
      'https://github.com/burhanalikhan/CYFAR10_Computer_Vision/blob/f3b04c50263557675d5304694eb3f1b7e6bf027f/CIFAR.ipynb',
  },
}
export type Result = {
  kind: Kind
  pixels: Uint8Array
  scores: number[]
  channel: number
  before: Float32Array
  after: Float32Array
}
export type Round = Result & { index: number; truth: number; options: number[]; clue: string }
export type Game = { rounds: Round[]; correct: Record<Kind, number> }
export function decode(encoded: string) {
  return Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))
}
export async function loadGame(): Promise<Game> {
  const res = await fetch(import.meta.env.BASE_URL + 'rounds.json')
  if (!res.ok) throw Error('Missing rounds')
  const data = await res.json()
  if (data.rounds.length !== 6) throw Error('Incomplete set')
  for (const r of data.rounds) {
    r.pixels = decode(r.pixels)
    r.before = new Float32Array(decode(r.before).buffer)
    r.after = new Float32Array(decode(r.after).buffer)
  }
  return data
}
export function best(scores: number[], options = scores.map((_, i) => i)) {
  return options.reduce((a, b) => (scores[b] > scores[a] ? b : a))
}
export function points(rounds: Round[], answers: number[]) {
  let human = 0,
    ai = 0
  answers.forEach((guess, i) => {
    const r = rounds[i]
    if (guess === r.truth) human++
    if (best(r.scores, r.options) === r.truth) ai++
  })
  return { human, ai }
}
export function prepare(kind: Kind, pixels: Uint8Array) {
  if (kind === 'fashion') return Float32Array.from(pixels, (v) => v / 255)
  const mean = [0.4914, 0.4822, 0.4465],
    std = [0.247, 0.2435, 0.2616]
  const input = new Float32Array(3072)
  for (let i = 0; i < 1024; i++)
    for (let c = 0; c < 3; c++)
      input[c * 1024 + i] =
        Math.fround(Math.fround(pixels[3 * i + c] / 255) - Math.fround(mean[c])) /
        Math.fround(std[c])
  return input
}
export function patch(before: Float32Array, n: number, pos: number) {
  const i = Math.floor(pos / (n / 2)) * 2 * n + (pos % (n / 2)) * 2
  return [before[i], before[i + 1], before[i + n], before[i + n + 1]]
}
