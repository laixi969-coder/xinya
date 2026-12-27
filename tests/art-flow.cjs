// Verify the exact bridge payload in an offline browser. Every request is intercepted.
const { chromium } = require('playwright-core')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const browserStorage = require('./browser-storage.cjs')
const html = fs
  .readFileSync('dist/新芽 xinya.html', 'utf8')
  .replace('<head>', '<head><meta name="room-session" content="fixture">')
const executablePath =
  process.env.CHROME_PATH ||
  (process.platform === 'darwin'
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : '/usr/bin/google-chrome')
const generated =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRVsAAAAASUVORK5CYII='

// A synthetic, intentionally hard-to-compress photo. No previous pictures are read.
async function textureFile(page) {
  const encoded = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 2000
    c.height = 1500
    const ctx = c.getContext('2d')
    const pixels = ctx.createImageData(c.width, c.height)
    const out = new Uint32Array(pixels.data.buffer)
    let seed = 31
    for (let i = 0; i < out.length; i++) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      out[i] = 0xff000000 | (seed >>> 8)
    }
    ctx.putImageData(pixels, 0, 0)
    return c.toDataURL('image/jpeg', 0.93).split(',')[1]
  })
  const photo = Buffer.from(encoded, 'base64')
  assert.ok(photo.length > 1024 * 1024)
  // Insert a JPEG comment after the start marker to track private metadata.
  const comment = Buffer.from('PRIVATE_CAMERA_METADATA')
  const buffer = Buffer.concat([
    photo.subarray(0, 2),
    Buffer.from([0xff, 0xfe, 0, comment.length + 2]),
    comment,
    photo.subarray(2),
  ])
  return { name: 'private-source.jpg', mimeType: 'image/jpeg', buffer }
}

async function testArt(browser, width) {
  const page = await browser.newPage({
    viewport: { width, height: 900 },
    offline: true,
    serviceWorkers: 'block',
  })
  page.setDefaultTimeout(5000)
  const sent = [],
    errors = []
  let delay,
    pendingAtlas = false
  page.on('pageerror', (err) => errors.push(err))
  await page.route('**/*', async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname
    if (path === '/') return route.fulfill({ body: html, contentType: 'text/html' })
    if (path === '/health') return route.fulfill({ json: { model: 'fixture', providers: ['atlas'] } })
    if (path === '/art') {
      const data = req.postDataJSON()
      sent.push(data)
      if (data.prompt === '模拟失败的修改')
        return route.fulfill({ status: 400, json: { error: '模拟生成失败' } })
      if (pendingAtlas && data.action === 'generate') return route.fulfill({ json: { job: 'pending-art' } })
      if (delay) await delay
      return route.fulfill({ json: { image: generated } })
    }
    errors.push(path)
    return route.abort()
  })
  const art = (op) =>
    page
      .locator('[data-art=' + op + ']')
      .first()
      .click()
  const enter = async (q) => {
    if (await page.isVisible('#studio')) await art('return')
    await page.fill('#idea', q)
    await page.press('#idea', 'Enter')
    await art('enter')
  }
  const provider = async (k) => {
    await art('config')
    await page.selectOption('#artProvider', k)
    if (k === 'compat') {
      await page.fill('#artBase', 'https://fixture.example.com/v1')
      await page.fill('#artModel', 'fixture-image')
    }
    await page.fill('#artKey', 'test-fixture')
    await art('applyAPI')
  }
  const fits = async () =>
    assert.ok(
      await page.locator('#modal').evaluate((el) => el.scrollWidth <= el.clientWidth),
      'overflow at ' + width,
    )
  const preview = async () => {
    await page.waitForSelector('#artRefImage:visible')
    await fits()
    const uri = await page.getAttribute('#artRefImage', 'src')
    assert.match(uri, /^data:image\/jpeg;base64,\/9j\//)
    return uri.split(',')[1]
  }
  const confirm = async (k, ref, base) => {
    const before = sent.length
    const rule = await page.textContent('#artRule')
    assert.equal(!!rule, !!ref)
    assert.equal(await page.inputValue('#artFinal'), base)
    await fits()
    await art('confirmArt')
    await page.waitForSelector('[data-art=render]:enabled')
    await page.waitForSelector('#packImage img')
    assert.equal(sent.length, before + 1)
    const req = sent.at(-1)
    assert.equal(req.action, 'generate')
    assert.equal(req.provider, k)
    assert.equal(req.confirm, true)
    assert.equal(req.ref, ref)
    assert.equal(req.refSource, ref ? (rule.includes('材质与光影') ? 'texture' : 'layout') : 'none')
    if (ref) assert.ok(!Buffer.from(ref, 'base64').includes('PRIVATE_CAMERA_METADATA'))
    assert.equal(req.prompt, [base, rule].filter(Boolean).join('\n\n'))
    assert.equal(await page.inputValue('#packPrompt'), base)
    assert.doesNotMatch(JSON.stringify(req), /private-source/)
    assert.ok(Buffer.byteLength(JSON.stringify(req)) <= 1024 * 1024)
    assert.equal(await page.locator('#artRefImage[src]').count(), 0)
  }
  const textOnly = async () => {
    assert.ok(await page.isChecked('#artRefNone'))
    assert.equal(await page.getAttribute('#artRefImage', 'src'), null)
    assert.ok(await page.isEnabled('[data-art=confirmArt]'))
  }

  await page.goto('http://127.0.0.1:17361/#lab')
  await enter('零食超市')
  await provider('openai')
  const initial = await page.inputValue('#packPrompt')
  await art('render')
  await textOnly()
  await confirm('openai', undefined, initial)

  await art('render')
  await page.check('#artRef')
  const layout = await preview()
  assert.match(await page.innerText('#artRule'), /构图/)
  assert.equal(sent.length, 1)
  await confirm('openai', layout, initial)
  await art('render')
  await textOnly()
  await page.check('#artRefTexture')
  assert.ok(await page.isDisabled('[data-art=confirmArt]'))
  await page.setInputFiles('#artRefFile', {
    name: 'bad.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from('not an image'),
  })
  await page.waitForFunction(() => document.getElementById('artRefNote').textContent.includes('失败'))
  assert.ok(await page.isDisabled('[data-art=confirmArt]'))
  const file = await textureFile(page)
  await page.setInputFiles('#artRefFile', file)
  const texture = await preview()
  assert.notEqual(texture, layout)
  assert.match(await page.innerText('#artRule'), /材质与光影/)
  const [w, h] = await page.locator('#artRefImage').evaluate(async (img) => {
    await img.decode()
    return [img.naturalWidth, img.naturalHeight]
  })
  assert.ok(w <= 1600 && Math.abs(w / h - 4 / 3) < 0.01)
  await page.click('#artRefClear')
  await textOnly()
  // A slow local decode must not replace a subsequently selected layout.
  await page.evaluate(() => {
    const decode = window.createImageBitmap
    window.createImageBitmap = (...args) =>
      new Promise((resolve) => {
        window.finishDecode = async () => {
          window.createImageBitmap = decode
          resolve(await decode(...args))
          await new Promise((done) => requestAnimationFrame(done))
        }
      })
  })
  await page.check('#artRefTexture')
  await page.setInputFiles('#artRefFile', file)
  await page.check('#artRef')
  assert.equal(await preview(), layout)
  await page.evaluate(() => window.finishDecode())
  assert.equal(await preview(), layout)
  await page.check('#artRefTexture')
  await page.setInputFiles('#artRefFile', file)
  await preview()
  await page.keyboard.press('Escape')
  await page.waitForSelector('#artRefImage', { state: 'detached' })
  assert.equal(sent.length, 2)

  // A late floor plan belongs to its own view. The panorama remains selected.
  assert.match(await page.innerText('#shotFoot'), /布局参考/)
  await art('floor')
  assert.ok(await page.isDisabled('[data-art=remote]'))
  let release
  delay = new Promise((resolve) => {
    release = resolve
  })
  await art('render')
  const request = page.waitForRequest('**/art')
  await art('confirmArt')
  await request
  await art('local')
  release()
  await page.waitForSelector('[data-art=render]:enabled')
  delay = null
  assert.equal(await page.inputValue('[data-pack=form]'), 'venue')
  assert.match(await page.innerText('#shotFoot'), /布局参考/)
  await art('floor')
  assert.match(await page.innerText('#shotFoot'), /纯文字/)
  await art('render')
  await page.fill('#artFinal', '模拟失败的修改')
  await art('confirmArt')
  await page.waitForSelector('[data-art=render]:enabled')
  assert.match(await page.innerText('#artMessage'), /模拟生成失败/)
  assert.equal(await page.locator('#packImage img').count(), 0)
  await art('remote')
  assert.match(await page.innerText('#shotType'), /此前版本/)

  await enter('上门维修服务')
  assert.ok(await page.isDisabled('[data-art=remote]'))
  const beforeTexture = sent.length
  await art('render')
  await textOnly()
  await page.check('#artRefTexture')
  await page.setInputFiles('#artRefFile', file)
  const next = await preview()
  await page.fill('#artFinal', '长'.repeat(3600))
  assert.ok(await page.isDisabled('[data-art=confirmArt]'))
  assert.match(await page.innerText('#artPromptError'), /3600/)
  const custom = '按约定上门维修，在自然光下核对结果。'
  await page.fill('#artFinal', custom)
  assert.equal(sent.length, beforeTexture)
  await confirm('openai', next, custom)
  assert.match(await page.innerText('#shotFoot'), /质感参考/)
  await art('save')
  await page.locator('#toast.show').filter({ hasText: '已保存到「我的方案」' }).waitFor()
  const storage = await browserStorage(page)
  const persisted = JSON.stringify(storage)
  assert.ok(storage.documents['category-room/ideas-v1'].includes(custom))
  assert.doesNotMatch(persisted, /test-fixture|private-source|附图仅供|data:image\/jpeg/)
  assert.ok(!persisted.includes(next.slice(50, 200)))

  if (width > 600) {
    for (const k of ['gemini', 'ark', 'atlas', 'compat']) {
      await provider(k)
      await art('render')
      if (k === 'atlas' || k === 'compat') {
        assert.equal(await page.locator('#artRef').count(), 0)
        assert.match(await page.innerText('#artReview'), /纯文生图/)
        await confirm(k, undefined, custom)
      } else {
        await textOnly()
        await page.check('#artRef')
        await confirm(k, await preview(), custom)
      }
    }
    // Reload loses the exact prompt, so recovered jobs must be opened manually
    // under the original plan and form, never as the current plan's result.
    await provider('atlas')
    pendingAtlas = true
    await art('render')
    await art('confirmArt')
    await page.waitForFunction(() =>
      document.getElementById('jobActions').textContent.includes('pending-art'),
    )
    await page.reload()
    await page.waitForSelector('[data-art=resume]')
    await art('resume')
    await page.waitForSelector('[data-art=render]:enabled')
    assert.equal(sent.at(-1).action, 'poll')
    assert.equal(sent.at(-1).job, 'pending-art')
    assert.ok(await page.isDisabled('[data-art=remote]'))
    await art('projects')
    await page
      .locator('.summary')
      .filter({ hasText: '上门维修服务' })
      .first()
      .locator('[data-art=load]')
      .click()
    assert.equal(await page.locator('#packImage img').count(), 0)
    await art('remote')
    assert.match(await page.innerText('#shotType'), /此前版本/)
    assert.match(await page.innerText('#shotFoot'), /恢复查询/)
    await enter('工业机器人')
    await provider('openai')
    await art('render')
    await textOnly()
    assert.ok(await page.isDisabled('#artRef'))
  }
  assert.deepEqual(errors, [])
  await page.close()
  console.log('出图确认、实发 JPEG、清空和取消、项目隔离、提示词与本地保存通过', width)
}
;(async () => {
  const browser = await chromium.launch({ executablePath })
  try {
    for (const width of [1360, 390]) await testArt(browser, width)
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
