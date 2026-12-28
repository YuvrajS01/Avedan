/**
 * Real-browser checks against the production build (`npm run build` first).
 *
 * jsdom has no canvas, service worker or CSP, so these cover what unit tests
 * cannot: actual output pixels, offline use and the privacy policy. Uses an
 * installed Chrome; set CHROME_PATH to point at a different binary.
 */
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const screenshots = process.env.E2E_SCREENSHOTS
if (screenshots) await mkdir(screenshots, { recursive: true })

const server = await preview({ preview: { port: 0, host: '127.0.0.1' }, logLevel: 'error' })
const base = `http://127.0.0.1:${server.httpServer.address().port}/`
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: 'chrome' }),
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
})

/** Draw a fixture in the browser and return it as an uploadable file. */
async function fixture(name, type, width, height, draw) {
  const page = await browser.newPage()
  const base64 = await page.evaluate(
    ([type, width, height, source]) => {
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      new Function('ctx', 'w', 'h', `(${source})(ctx, w, h)`)(canvas.getContext('2d'), width, height)
      return canvas.toDataURL(type, 0.92).split(',')[1]
    },
    [type, width, height, draw.toString()],
  )
  await page.close()
  return { name, mimeType: type, buffer: Buffer.from(base64, 'base64') }
}

const [photo, transparent, signature, sheet] = await Promise.all([
  // Left half red, right half blue: rotation and cropping are visible.
  fixture('me.jpg', 'image/jpeg', 1200, 1600, (ctx, w, h) => {
    ctx.fillStyle = '#c03030'
    ctx.fillRect(0, 0, w / 2, h)
    ctx.fillStyle = '#3030c0'
    ctx.fillRect(w / 2, 0, w / 2, h)
  }),
  fixture('cutout.png', 'image/png', 600, 800, (ctx) => {
    ctx.fillStyle = '#335577'
    ctx.fillRect(200, 300, 200, 200)
  }),
  // Ink on grey paper that gets darker towards one corner.
  fixture('signed.jpg', 'image/jpeg', 1600, 1000, (ctx, w, h) => {
    const light = ctx.createLinearGradient(0, 0, w, h)
    light.addColorStop(0, '#d8d4cc')
    light.addColorStop(1, '#a09c94')
    ctx.fillStyle = light
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#1a2350'
    ctx.lineWidth = 8
    ctx.beginPath()
    ctx.moveTo(500, 520)
    ctx.bezierCurveTo(600, 250, 700, 750, 1100, 460)
    ctx.stroke()
  }),
  // A page in perspective, with a dot where its diagonals (its centre) meet.
  fixture('page.jpg', 'image/jpeg', 1400, 1400, (ctx, w, h) => {
    ctx.fillStyle = '#446644'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    for (const [x, y] of [[400, 200], [1000, 200], [1300, 1300], [100, 1300]]) ctx.lineTo(x, y)
    ctx.fill()
    ctx.fillStyle = '#ff0000'
    ctx.beginPath()
    ctx.arc(700, 200 + (1100 * 600) / 1800, 14, 0, 7)
    ctx.fill()
  }),
])

/** Decode an on-screen image and read pixels at relative positions. */
const inspect = (page, selector, points = []) =>
  page.$eval(
    selector,
    async (image, points) => {
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      const ctx = canvas.getContext('2d')
      ctx.drawImage(image, 0, 0)
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height)
      const red = { x: 0, y: 0, n: 0 }
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] > 150 && data[i + 1] < 110 && data[i + 2] < 110) {
          red.x += ((i / 4) % canvas.width) / canvas.width
          red.y += Math.floor(i / 4 / canvas.width) / canvas.height
          red.n++
        }
      }
      return {
        width: canvas.width,
        height: canvas.height,
        pixels: points.map(([x, y]) => {
          const i = (Math.floor(y * canvas.height) * canvas.width + Math.floor(x * canvas.width)) * 4
          return [...data.slice(i, i + 3)]
        }),
        redCentre: { x: red.x / red.n, y: red.y / red.n },
      }
    },
    points,
  )

const proceed = (page) => page.getByRole('button', { name: 'Continue', exact: true }).click()
const result = (page) => page.waitForSelector('#result-title')
const near = (actual, expected, tolerance, label) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: ${actual}, wanted ${expected}`)

const tests = {
  async 'transparent areas become white, not black, in JPG'(page) {
    await page.goto(`${base}#/photo`)
    await page.setInputFiles('#photo-file-input', transparent)
    await proceed(page)
    await result(page)
    const { width, height, pixels } = await inspect(page, '.result-preview', [[0.02, 0.02]])
    assert.deepEqual([width, height, pixels[0]], [300, 400, [255, 255, 255]])
  },

  async 'photo: rotate, zoom, export with DPI, then adjust again'(page) {
    await page.goto(`${base}#/photo?preset=example-exam-413x531`)
    await page.setInputFiles('#photo-file-input', photo)
    await page.getByRole('button', { name: 'Rotate' }).click()
    await page.waitForFunction(() => {
      const image = document.querySelector('.crop-image')
      return image?.naturalWidth > image?.naturalHeight
    })
    const stage = await page.locator('.crop-stage').boundingBox()
    await page.mouse.move(stage.x + stage.width / 2, stage.y + stage.height / 2)
    await page.mouse.wheel(0, -300)
    assert.ok(Number(await page.getByRole('slider', { name: 'Zoom' }).inputValue()) > 1, 'wheel zooms')
    await proceed(page)
    await result(page)
    // Clockwise turn: the left (red) half ends up on top.
    const { width, height, pixels } = await inspect(page, '.result-preview', [[0.5, 0.1], [0.5, 0.9]])
    assert.deepEqual([width, height], [413, 531])
    assert.ok(pixels[0][0] > 150 && pixels[1][2] > 150, `orientation: ${pixels}`)
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('link', { name: /download photo/i }).click(),
    ])
    const chunks = []
    for await (const chunk of await download.createReadStream()) chunks.push(chunk)
    const file = Buffer.concat(chunks)
    assert.deepEqual([file[13], file.readUInt16BE(14)], [1, 300], 'JPG says 300 DPI')
    assert.ok(file.length <= 50 * 1024)
    await page.getByRole('button', { name: 'Adjust' }).click()
    await page.getByRole('heading', { name: 'Crop your photo' }).waitFor()
  },

  async 'signature on grey paper is trimmed and cleaned'(page) {
    await page.goto(`${base}#/signature`)
    await page.setInputFiles('input[type=file]', signature)
    await page.waitForSelector('.result-preview[src]')
    const { width, height, pixels } = await inspect(page, '.result-preview', [[0.99, 0.99], [0.4, 0.99]])
    near(width, 608, 12, 'trimmed width')
    assert.ok(height < 260, `trimmed height ${height}`)
    assert.deepEqual(pixels[0], [255, 255, 255])
    const before = await page.getAttribute('.result-preview', 'src')
    await page.getByLabel(/clean up the paper/i).uncheck()
    await page.waitForFunction(
      (old) => document.querySelector('.result-preview')?.getAttribute('src') !== old,
      before,
    )
    const raw = await inspect(page, '.result-preview', [[0.99, 0.99]])
    assert.ok(raw.pixels[0][0] < 230, 'original paper shown when cleanup is off')
    await proceed(page)
    await result(page)
  },

  async 'signature drawing supports undo and redo'(page) {
    await page.goto(`${base}#/signature`)
    await page.getByRole('button', { name: 'Draw signature' }).click()
    await page.waitForTimeout(700) // entrance animation moves the canvas
    const box = await page.locator('canvas').boundingBox()
    await page.mouse.move(box.x + 60, box.y + 60)
    await page.mouse.down()
    await page.mouse.move(box.x + 160, box.y + 120, { steps: 6 })
    await page.mouse.move(box.x + 260, box.y + 60, { steps: 6 })
    await page.mouse.up()
    await page.getByRole('button', { name: 'Undo' }).click()
    assert.ok(await page.getByRole('button', { name: 'Continue' }).isDisabled())
    await page.getByRole('button', { name: 'Redo' }).click()
    await proceed(page)
    await result(page)
  },

  async 'document: perspective is really corrected'(page) {
    await page.goto(`${base}#/document`)
    await page.setInputFiles('input[type=file]', sheet)
    await page.waitForSelector('.quad-handle')
    await page.waitForTimeout(700) // entrance animation moves the image
    const image = await page.locator('.quad-image').boundingBox()
    const handles = await page.$$('.quad-handle')
    for (const [i, [x, y]] of [[400, 200], [1000, 200], [1300, 1300], [100, 1300]].entries()) {
      const box = await handles[i].boundingBox()
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
      await page.mouse.down()
      await page.mouse.move(image.x + (x / 1400) * image.width, image.y + (y / 1400) * image.height)
      await page.mouse.up()
    }
    await proceed(page)
    await result(page)
    const { redCentre } = await inspect(page, '.result-preview')
    near(redCentre.x, 0.5, 0.01, 'centre x')
    near(redCentre.y, 0.5, 0.01, 'centre y')
  },

  async 'batch: files stay downloadable after making the ZIP'(page) {
    await page.goto(`${base}#/batch`)
    await page.setInputFiles('input[multiple]', [photo, transparent])
    await page.getByRole('button', { name: 'Process 2 photos' }).click()
    await page.getByText('2 of 2 passed').waitFor()
    await page.getByRole('button', { name: /download zip/i }).click()
    await page.getByText('Re-download ZIP').waitFor()
    const alive = await page.$$eval('[aria-label="Batch results"] a[download]', (links) =>
      Promise.all(
        links.map((link) => {
          const image = new Image()
          image.src = link.href
          return image.decode().then(() => true, () => false)
        }),
      ),
    )
    assert.deepEqual(alive, [true, true])
  },

  async 'camera capture reaches the crop step'(page) {
    await page.goto(`${base}#/photo`)
    await page.getByRole('button', { name: 'Take a photo' }).click()
    await page.waitForFunction(() => document.querySelector('video')?.videoWidth > 0)
    await page.getByRole('button', { name: 'Capture' }).click()
    await page.getByRole('heading', { name: 'Crop your photo' }).waitFor()
  },

  async 'the browser blocks requests to other origins'(page) {
    await page.goto(base)
    const blocked = await page.evaluate(() =>
      fetch('https://example.com/', { mode: 'no-cors' }).then(
        () => false,
        () => true,
      ),
    )
    assert.ok(blocked)
    page.expectedErrors = /Content Security Policy|Fetch API cannot load|Failed to fetch/
  },

  async 'works offline after a single visit'(page, context) {
    await page.goto(base)
    await page.evaluate(() => navigator.serviceWorker.ready)
    await context.setOffline(true)
    await page.reload()
    await page.getByRole('heading', { name: /make your photo/i }).waitFor()
    // Includes the processing worker, which has not been loaded yet.
    await page.goto(`${base}#/photo`)
    await page.setInputFiles('#photo-file-input', photo)
    await proceed(page)
    await result(page)
  },

  async 'no screen scrolls sideways on a small phone'(page) {
    await page.setViewportSize({ width: 340, height: 700 })
    const routes = ['', 'photo', 'signature', 'thumb', 'kit?preset=example-thumb-kit', 'batch', 'document', 'forms']
    for (const route of routes) {
      await page.goto(`${base}#/${route}`)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      assert.ok(overflow <= 0, `#/${route} overflows by ${overflow}px`)
    }
  },
}

const outcomes = await Promise.all(
  Object.entries(tests).map(async ([name, test], index) => {
    const context = await browser.newContext({
      permissions: ['camera'],
      colorScheme: index % 2 ? 'dark' : 'light',
    })
    const page = await context.newPage()
    page.setDefaultTimeout(8_000)
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
    try {
      await test(page, context)
      const unexpected = errors.filter((error) => !page.expectedErrors?.test(error))
      assert.deepEqual(unexpected, [], 'console errors')
      console.log(`✓ ${name}`)
      return true
    } catch (error) {
      console.error(`✗ ${name}\n  ${error.message}`)
      return false
    } finally {
      if (screenshots) {
        await page.waitForTimeout(700)
        await page.screenshot({ path: `${screenshots}/${index}.png`, fullPage: true })
      }
      await context.close()
    }
  }),
)

await browser.close()
await server.close()
const failed = outcomes.filter((ok) => !ok).length
console.log(`${outcomes.length - failed} of ${outcomes.length} passed`)
process.exit(failed ? 1 : 0)
