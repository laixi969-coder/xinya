// Use independent pages in one fresh context. All network requests stay inside the fixture.
const { chromium } = require('playwright-core')
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const html = fs.readFileSync('dist/新芽 xinya.html', 'utf8')
  .replace('<head>', '<head><meta name="room-session" content="fixture">')
const executablePath = process.env.CHROME_PATH ||
  (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : '/usr/bin/google-chrome')
let browser
before(async () => { browser = await chromium.launch({ executablePath }) })
after(async () => browser.close())

async function session(t, view) {
  const context = await browser.newContext()
  const errors = []
  context.setDefaultTimeout(6000)
  context.on('weberror', (e) => errors.push(e.error()))
  t.after(async () => {
    const data = await context.storageState({ indexedDB: true })
    await context.close()
    assert.deepEqual(errors, [])
    assert.doesNotMatch(JSON.stringify(data), /fixture-secret/)
  })
  await context.route('**/*', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/') return route.fulfill({ body: html, contentType: 'text/html' })
    if (path === '/health') return route.fulfill({ json: { model: 'fixture' } })
    return route.abort()
  })
  return async () => {
    const page = await context.newPage()
    await page.goto('http://127.0.0.1:17361/#' + view)
    await page.waitForSelector('[data-page=' + view + '][aria-pressed=true]')
    return page
  }
}

// Several real input events in a single turn, before the first transaction completes.
async function typeFast(page, selector, final) {
  await page.locator(selector).evaluate((el, text) => {
    el.value = ''
    for (const c of text) {
      el.value += c
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }
  }, final)
}

const target = '[data-field=target]', signal = '[data-field=signal]'
async function edit(page, id = '06A') {
  await page.click('#results [data-open="' + id + '"]')
  await page.click('#detail .dactions [data-act=edit]')
}

test('收藏与同一选题的独立草稿字段并发写入，冲突后能导出本页草稿', async (t) => {
  const open = await session(t, 'matrix')
  const [a, b] = await Promise.all([open(), open()])
  await Promise.all([edit(a), edit(b, '06B')])
  await Promise.all([a, b].map((p) => p.click('#detail [data-act=star]')))
  await edit(b)
  await Promise.all([typeFast(a, target, '携带式茶杯'), typeFast(b, signal, '通勤路上每天喝茶')])
  await Promise.all([a, b].map((p) => p.locator('#saveState').filter({ hasText: '草稿已在本机保存' }).waitFor()))
  await b.fill(target, '本页未保存的编辑')
  await b.locator('#saveState').filter({ hasText: '另一页面' }).waitFor()
  await b.fill('[data-field=test]', '验证独立字段')
  const [download] = await Promise.all([b.waitForEvent('download'), b.click('#form [data-act=download]')])
  assert.match(fs.readFileSync(await download.path(), 'utf8'), /本页未保存的编辑/)
  assert.match(await b.innerText('#saveState'), /另一页面/)
  const reader = await open()
  await reader.click('[data-page=shelf]')
  assert.equal(await reader.locator('#results [data-open]').count(), 2)
  await edit(reader)
  assert.equal(await reader.inputValue(target), '携带式茶杯')
  assert.equal(await reader.inputValue(signal), '通勤路上每天喝茶')
  assert.equal(await reader.inputValue('[data-field=test]'), '验证独立字段')
})

test('两个标签同时改同一字段只成功一个，清空后旧值不会因编辑其他字段复活', async (t) => {
  const open = await session(t, 'matrix')
  const pages = await Promise.all([open(), open()])
  await Promise.all(pages.map((p) => edit(p)))
  await Promise.all(pages.map((p, i) => p.fill(target, '选题' + i)))
  await Promise.all(pages.map((p) => p.locator('#saveState').filter({ hasText: /另一页面|草稿已在本机保存/ }).waitFor()))
  const states = await Promise.all(pages.map((p) => p.innerText('#saveState')))
  assert.equal(states.filter((s) => s.includes('另一页面')).length, 1)
  const winner = pages[states.findIndex((s) => s.includes('草稿已在本机保存'))]
  const stale = await open()
  await edit(stale)
  assert.equal(await stale.inputValue(target), await winner.inputValue(target))
  await winner.fill(target, '')
  await winner.locator('#saveState').filter({ hasText: '未填写草稿' }).waitFor()
  await stale.fill(signal, '未删除的另一字段')
  await stale.locator('#saveState').filter({ hasText: '草稿已在本机保存' }).waitFor()
  await stale.fill(target, '过时的目标')
  await stale.locator('#saveState').filter({ hasText: '另一页面' }).waitFor()
  const reader = await open()
  await edit(reader)
  assert.equal(await reader.inputValue(target), '')
  assert.equal(await reader.inputValue(signal), '未删除的另一字段')
})

test('文字模型按任务合并，拒绝覆盖别页模型或把模型分配给未见过的新地址', async (t) => {
  const open = await session(t, 'studio')
  const [a, b] = await Promise.all([open(), open()])
  await Promise.all([a, b].map((p) => p.click('[data-models=name]')))
  await Promise.all([a.selectOption('[data-engine=need]', 'openai'), b.selectOption('[data-engine=name]', 'deepseek')])
  await a.fill('#llmKey', 'fixture-secret-text')
  await Promise.all([typeFast(a, '[data-modelid=need]', 'model-a'), typeFast(b, '[data-modelid=name]', 'model-b')])
  await a.selectOption('#llmProvider', 'custom1')
  await a.fill('#llmBase', 'https://source.example.com/v1')
  await b.selectOption('#llmProvider', 'custom2')
  await b.fill('#llmBase', 'https://second.example.com/v1')
  const first = await open()
  await first.click('[data-models=name]')
  assert.equal(await first.inputValue('[data-modelid=need]'), 'model-a')
  assert.equal(await first.inputValue('[data-modelid=name]'), 'model-b')
  await b.selectOption('[data-engine=need]', 'ark')
  await b.locator('#textPrefWarning').filter({ hasText: '未保存' }).waitFor()
  await b.selectOption('[data-engine=idea]', 'custom1')
  assert.equal(await b.inputValue('#llmBase'), '')
  await b.fill('[data-modelid=idea]', 'unseen-address')
  await b.fill('#llmBase', 'https://stale.example.com/v1')
  const reader = await open()
  await reader.click('[data-models=name]')
  assert.equal(await reader.inputValue('[data-modelid=need]'), 'model-a')
  assert.equal(await reader.inputValue('[data-engine=idea]'), 'local')
  await reader.selectOption('#llmProvider', 'custom1')
  assert.equal(await reader.inputValue('#llmBase'), 'https://source.example.com/v1')
  await reader.selectOption('#llmProvider', 'custom2')
  assert.equal(await reader.inputValue('#llmBase'), 'https://second.example.com/v1')
})

test('图片模型保留各平台独立修改，同一平台冲突保留本页设置且不覆盖默认选择', async (t) => {
  const open = await session(t, 'studio')
  const [a, b, c] = await Promise.all([open(), open(), open()])
  async function apply(p, provider, model) {
    await p.locator('[data-art=config]').first().click()
    await p.selectOption('#artProvider', provider)
    await p.fill('#artKey', 'fixture-secret-art')
    await p.fill('#artModel', model)
    await p.click('[data-art=applyAPI]')
  }
  await apply(a, 'openai', 'first-model')
  await a.locator('#toast').filter({ hasText: '已应用' }).waitFor()
  await apply(b, 'gemini', 'second-model')
  await b.locator('#toast').filter({ hasText: '未保存' }).waitFor()
  await apply(c, 'openai', 'local-model')
  await c.locator('#toast').filter({ hasText: '未保存' }).waitFor()
  assert.match(await c.innerText('#renderLine'), /local-model/)
  const reader = await open()
  await reader.locator('[data-art=config]').first().click()
  assert.equal(await reader.inputValue('#artProvider'), 'openai')
  assert.equal(await reader.inputValue('#artModel'), 'first-model')
  await reader.selectOption('#artProvider', 'gemini')
  assert.equal(await reader.inputValue('#artModel'), 'second-model')
})

test('钥匙串旧请求回到已改址表单，不清掉新密钥或标记新地址已保存', async (t) => {
  const open = await session(t, 'studio')
  const p = await open()
  let release
  const pending = new Promise((done) => { release = done })
  await p.route('**/vault', async (route) => {
    await pending
    await route.fulfill({ json: { saved: true } })
  })
  await p.click('[data-models=name]')
  await p.selectOption('#llmProvider', 'custom1')
  await p.fill('#llmBase', 'https://first.example.com/v1')
  await p.fill('#llmKey', 'fixture-secret-first')
  const request = p.waitForRequest('**/vault')
  await p.click('#llmVault [data-keyop=save]')
  await request
  await p.keyboard.press('Escape')
  await p.click('[data-models=name]')
  await p.fill('#llmBase', 'https://new.example.com/v1')
  await p.fill('#llmKey', 'fixture-secret-second')
  release()
  await p.locator('#toast').filter({ hasText: '接口设置已变化' }).waitFor()
  assert.equal(await p.inputValue('#llmKey'), 'fixture-secret-second')
  const reader = await open()
  await reader.click('[data-models=name]')
  await reader.selectOption('#llmProvider', 'custom1')
  assert.equal(await reader.inputValue('#llmBase'), 'https://new.example.com/v1')
  assert.equal(await reader.locator('#llmVault [data-keyop=delete]').count(), 0)
})

test('另一页占用写事务时提醒暂缓刷新，取消刷新后仍保存最后一个字', async (t) => {
  const open = await session(t, 'matrix')
  const [writer, blocker] = await Promise.all([open(), open()])
  await edit(writer)
  // Keep an unrelated transaction active until the user dismisses the prompt.
  const release = await blocker.evaluateHandle(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('xinya')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const tx = request.result.transaction('documents', 'readwrite')
      request.result.close()
      const store = tx.objectStore('documents')
      let hold = true
      function read() {
        if (hold) store.get('fixture').onsuccess = read
      }
      store.get('fixture').onsuccess = () => {
        read()
        resolve(() => { hold = false })
      }
    }
  }))
  try {
    await typeFast(writer, target, '等待写入的最后一个字')
    assert.match(await writer.innerText('#saveState'), /正在保存/)
    const prompt = writer.waitForEvent('dialog')
    await writer.evaluate(() => { setTimeout(() => location.reload(), 0) })
    const dialog = await prompt
    await dialog.dismiss()
    assert.equal(dialog.type(), 'beforeunload')
  } finally {
    await release.evaluate((unlock) => unlock())
  }
  await writer.locator('#saveState').filter({ hasText: '草稿已在本机保存' }).waitFor()
  await writer.reload()
  await edit(writer)
  assert.equal(await writer.inputValue(target), '等待写入的最后一个字')
})
