import { expect, it } from 'vitest'
import { best, patch, points, prepare, type Round } from '../src/model'
import data from '../public/rounds.json'
it('restricts the competition to visible labels even when every score is negative', () => {
  expect(best([-4, -1, -3], [0, 2])).toBe(2)
  expect(best([-4, -1, -3])).toBe(1)
})
it('keeps both datasets and every reference label in the right rounds', () => {
  expect(data.rounds.map((r) => r.options.length)).toEqual([3, 3, 5, 5, 10, 10])
  data.rounds.forEach((r, i) => {
    expect(r.kind).toBe(i % 2 ? 'color' : 'fashion')
    expect(new Set(r.options).size).toBe(r.options.length)
    expect(r.options).toContain(r.truth)
  })
})
it('scores a perfect run independently from the model', () => {
  const rounds = data.rounds as unknown as Round[]
  expect(
    points(
      rounds,
      rounds.map((r) => r.truth),
    ).human,
  ).toBe(6)
  expect(
    points(
      rounds,
      rounds.map((r) => r.options.find((x) => x !== r.truth)!),
    ).human,
  ).toBe(0)
})
it('reads the correct 2x2 patch at both boundaries', () => {
  const map = Float32Array.from({ length: 16 }, (_, i) => i)
  expect(patch(map, 4, 0)).toEqual([0, 1, 4, 5])
  expect(patch(map, 4, 3)).toEqual([10, 11, 14, 15])
})
it('splits interleaved RGB pixels into normalized channel planes', () => {
  const rgb = new Uint8Array(3072)
  rgb[0] = 255
  rgb[4] = 255
  rgb[8] = 255
  const x = prepare('color', rgb)
  expect(x[0]).toBeCloseTo((1 - 0.4914) / 0.247)
  expect(x[1025]).toBeCloseTo((1 - 0.4822) / 0.2435)
  expect(x[2050]).toBeCloseTo((1 - 0.4465) / 0.2616)
})
