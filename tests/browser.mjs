import { chromium, firefox, webkit } from 'playwright'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { preview } from 'vite'

const server = await preview({ preview: { host: '127.0.0.1', port: 4196, strictPort: true } })
const origin = 'http://127.0.0.1:4196'
const { rounds } = JSON.parse(await readFile('public/rounds.json', 'utf8'))
const logs = []
const tests = { chrome: chromium, firefox, webkit }
try {
  for (const name of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(tests)) {
    const browser = await tests[name].launch(name === 'chrome' ? { channel: 'chrome' } : {})
    try {
      const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
      p.setDefaultTimeout(12000)
      const errors = [],
        requests = []
      p.on('pageerror', (e) => errors.push(e.message))
      p.on('console', (m) => {
        if (m.type() === 'error') console.log(name, m.text().slice(0, 300))
      })
      p.on('request', (r) => requests.push([r.method(), r.url(), r.postData()?.length || 0]))
      const button = (text) => p.getByRole('button', { name: text, exact: true })
      const click = async (text) => button(text).click()
      const shot = async (file) => {
        if (name === 'chrome')
          await p.screenshot({ path: 'reports/' + file + '.png', fullPage: true })
      }
      async function overflow() {
        assert.equal(
          await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
          false,
          'page overflow',
        )
      }
      await p.goto(origin)
      await p.waitForSelector('.choices')
      await p.evaluate(() => document.fonts.ready)
      await shot('screen1440')
      await click('How to play')
      await p.keyboard.press('Escape')
      await click('Enlarge image')
      await p.getByRole('dialog').getByText('Show grid').click()
      await click('Close')
      await p.setViewportSize({ width: 390, height: 844 })
      await shot('screen390')
      for (const [i, r] of rounds.entries()) {
        const choices = p.locator('.choices button')
        assert.equal(await choices.count(), r.options.length)
        await overflow()
        await choices.nth(r.options.findIndex((label) => label !== r.truth)).press('Enter')
        await p.locator('.reveal').waitFor()
        if (i === 0 || i === 1) {
          await p.locator('.lesson summary').first().click()
          assert.equal(await p.locator('.rank').count(), 3)
          await p.locator('.lesson .lesson summary').click()
          if (i === 1) await click('Green')
          await p.getByRole('slider').press('Home')
          await overflow()
          await shot('lesson' + i)
          await click('Photo lab')
          await click('Challenge')
          assert.equal(await p.locator('.reveal').count(), 1)
        }
        await click(i === 5 ? 'See final scores' : 'Next round')
      }
      const ai = rounds.filter(
        (r) => r.truth === r.options.reduce((a, b) => (r.scores[b] > r.scores[a] ? b : a)),
      ).length
      assert.match(await p.locator('.summary h2').innerText(), new RegExp('You 0.+AI ' + ai))
      await overflow()
      await p.locator('.review button').first().click()
      await p.locator('.back').click()
      await click('Play again')
      assert.equal(await p.locator('.score').getAttribute('aria-label'), 'You 0, AI 0')
      assert(!requests.some(([, url]) => /onnx|wasm/.test(url)))
      await click('Models')
      await overflow()
      await p.setViewportSize({ width: 1366, height: 860 })
      await shot('models')
      await click('Photo lab')
      const photo = async (r) => {
        const data = await p.evaluate(({ kind, pixels }) => {
          const n = kind === 'color' ? 32 : 28
          const c = document.createElement('canvas')
          c.width = c.height = n
          const ctx = c.getContext('2d')
          const img = ctx.createImageData(n, n),
            raw = atob(pixels)
          for (let i = 0; i < n * n; i++) {
            for (let k = 0; k < 3; k++)
              img.data[i * 4 + k] = raw.charCodeAt(kind === 'color' ? i * 3 + k : i)
            img.data[i * 4 + 3] = 255
          }
          ctx.putImageData(img, 0, 0)
          return c.toDataURL().split(',')[1]
        }, r)
        return {
          name: 'private-example.png',
          mimeType: 'image/png',
          buffer: Buffer.from(data, 'base64'),
        }
      }
      const input = p.locator('input[type=file]')
      const start = requests.length
      const times = []
      for (const i of [0, 1]) {
        if (i === 1) await click('CIFAR-10')
        await input.setInputFiles(await photo(rounds[i]))
        await p.locator('.controls .pixels').waitFor()
        await shot('crop' + i)
        const t = Date.now()
        await click('Predict label')
        await p.locator('.labResult h2, [role=alert]').waitFor({ timeout: 30000 })
        if (await p.getByRole('alert').count()) throw Error(await p.getByRole('alert').innerText())
        times.push(Date.now() - t)
        assert.equal(
          await p.locator('.labResult h2').innerText(),
          i === 0 ? 'Ankle boot' : 'Automobile',
        )
        await p.setViewportSize({ width: 360, height: 780 })
        await p.locator('.labResult summary').first().click()
        await overflow()
        await p.getByLabel('Zoom', { exact: true }).press('End')
        await button('Predict label').waitFor()
        await click('Clear photo')
        assert.equal(await p.locator('canvas.crop').count(), 0)
      }
      await input.setInputFiles({
        name: 'bad.png',
        mimeType: 'image/png',
        buffer: Buffer.from('bad'),
      })
      await p.getByRole('alert').waitFor()
      const changes = requests.slice(start).filter(([, url]) => /^https?:/.test(url))
      for (const [method, url, len] of changes) {
        assert.equal(method, 'GET')
        assert.equal(len, 0)
        assert.equal(new URL(url).origin, origin)
        assert.match(
          new URL(url).pathname,
          /^\/(assets\/[\w.-]+\.(js|wasm|woff2)|color\.onnx|fashion\.onnx)$/,
        )
        assert.equal(new URL(url).search, '')
      }
      assert.equal(
        await p.evaluate(
          async () =>
            localStorage.length +
            sessionStorage.length +
            (await caches.keys()).length +
            (indexedDB.databases ? (await indexedDB.databases()).length : 0),
        ),
        0,
      )
      assert.deepEqual(errors, [])
      await p.route('**/*.onnx', (route) => route.abort())
      await p.reload()
      await click('Photo lab')
      await input.setInputFiles(await photo(rounds[0]))
      await click('Predict label')
      await p.getByRole('alert').waitFor({ timeout: 30000 })
      await click('Challenge')
      await p.locator('.choices button').first().click()
      await click('Next round')
      logs.push({
        name,
        version: browser.version(),
        firstPredictionsMs: times,
        photoAssetRequests: changes.map((r) => r[1].split('/').at(-1)),
        storageEntries: 0,
        failedModelFallback: true,
      })
      console.log(name, 'passed')
    } finally {
      await browser.close()
    }
  }
} finally {
  await writeFile(
    'reports/browser-' + (process.argv.slice(2).join('-') || 'all') + '.json',
    JSON.stringify(logs, null, 2),
  )
  server.httpServer.close()
}
