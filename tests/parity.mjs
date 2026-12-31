import { chromium } from 'playwright'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.error(e))
  await page.goto(process.env.SITE || 'http://127.0.0.1:5180/')
  const report = {}
  for (const kind of ['fashion', 'color']) {
    const cases = JSON.parse(await readFile('reports/fixtures/' + kind + '.json', 'utf8'))
    const stats = await page.evaluate(
      async ({ kind, cases }) => {
        const { predict } = await import('/src/inference.ts')
        const { decode } = await import('/src/model.ts')
        let maxDifference = 0,
          mismatches = 0,
          incorrect = 0,
          checked = 0
        const timings = []
        const floats = (s) => new Float32Array(decode(s).buffer)
        const top = (v) => v.indexOf(Math.max(...v))
        for (const test of cases) {
          const start = performance.now()
          const out = await predict(kind, decode(test.pixels))
          timings.push(Math.round(performance.now() - start))
          if (top(out.scores) !== top(floats(test.outputs[0]))) incorrect++
          const refs = [test.input, ...test.outputs]
          ;[out.input, out.scores, out.before, out.after, out.final].forEach((values, j) => {
            const reference = floats(refs[j])
            if (values.length !== reference.length) throw Error('Shape mismatch')
            values.forEach((v, i) => {
              checked++
              const diff = Math.abs(v - reference[i])
              maxDifference = Math.max(maxDifference, diff)
              if (!Number.isFinite(v) || diff > 1e-5 + 1e-4 * Math.abs(reference[i])) mismatches++
            })
          })
        }
        return {
          cases: cases.length,
          checked,
          mismatches,
          incorrect,
          maxDifference,
          firstMs: timings[0],
          repeatMs: timings.slice(1),
        }
      },
      { kind, cases },
    )
    console.log(kind, stats)
    report[kind] = stats
  }
  await writeFile('reports/browser-parity.json', JSON.stringify(report, null, 2))
  for (const r of Object.values(report)) {
    assert.equal(r.incorrect, 0)
    assert.equal(r.mismatches, 0)
  }
} finally {
  await browser.close()
}
