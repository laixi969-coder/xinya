// Exercise race conditions against the shipped page. No network or existing browser data.
const { chromium } = require('playwright-core')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const { test, before, after } = require('node:test')
const browserStorage = require('./browser-storage.cjs')
const ideasKey = 'category-room/ideas-v1'
const researchKey = 'category-room/req-1'
const html = fs.readFileSync('dist/新芽 xinya.html', 'utf8')
  .replace('<head>', '<head><meta name="room-session" content="fixture">')
const executablePath = process.env.CHROME_PATH || (process.platform === 'darwin'
  ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  : '/usr/bin/google-chrome')
let browser
before(async () => { browser = await chromium.launch({ executablePath }) })
after(async () => browser.close())

function quota(page, full) {
  return page.evaluate((full) => {
    if (full) {
      window.nativePut = IDBObjectStore.prototype.put
      IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError') }
    } else IDBObjectStore.prototype.put = window.nativePut
  }, full)
}

async function open(t, respond) {
  const page = await browser.newPage()
  page.setDefaultTimeout(4500)
  const errors = []
  page.on('pageerror', (err) => errors.push(err))
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  await page.route('**/*', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/') return route.fulfill({ body: html, contentType: 'text/html' })
    if (path === '/health') return route.fulfill({ json: { model: 'fixture' } })
    return respond ? respond(route, path) : route.abort()
  })
  await page.goto('http://127.0.0.1:17361/#lab')
  return page
}
for (const [path, button, count] of [['/market', '#runMarket', 4], ['/analyze', '.askAI', 6]]) {
  test(path + ' 分析期间删除研究，迟到结果不能恢复原记录', async (t) => {
    let release
    const pending = new Promise((resolve) => { release = resolve })
    const p = await open(t, async (route, url) => {
      if (url !== path) return route.abort()
      await pending
      return route.fulfill({ json: { texts: Array(count).fill('迟到的结果'), model: 'fixture', used: [] } })
    })
    await p.fill('#idea', '便携茶杯')
    await p.press('#idea', 'Enter')
    await p.click('#basis [data-r=fromPlan]')
    const request = p.waitForRequest('**' + path)
    await p.click(button)
    await request
    await p.click('#basis [data-r=history]')
    await p.click('[data-r=drop]')
    await p.click('[data-r=dropOK]')
    await p.getByText('保存的研究会在这里显示。', { exact: true }).waitFor()
    assert.equal(await p.locator('[data-r=open]').count(), 0)
    assert.deepEqual(JSON.parse((await browserStorage(p)).documents[researchKey]), [])
    const response = p.waitForResponse('**' + path)
    release()
    await (await response).finished()
    await p.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
    await p.reload()
    await p.click('#basis [data-r=history]')
    await p.getByText('保存的研究会在这里显示。', { exact: true }).waitFor()
    assert.equal(await p.locator('#modal [data-r=open]').count(), 0)
  })
}

test('外部模型取消不发送，确认只生效一次，断连时提醒先核对计费', async (t) => {
  const calls = []
  const p = await open(t, (route, path) => {
    if (path === '/analyze') calls.push(route.request().postDataJSON())
    return route.abort()
  })
  await p.click('#basis [data-r=fromPlan]')
  await p.click('[data-models=need]')
  await p.selectOption('[data-engine=need]', 'openai')
  await p.fill('#llmKey', 'fixture-only')
  await p.fill('[data-modelid=need]', 'test-model')
  await p.click('#modelDone')
  await p.click('.askAI')
  await p.waitForSelector('#runText')
  await p.keyboard.press('Escape')
  await p.getByText('已取消，未发送材料。', { exact: true }).waitFor()
  assert.equal(calls.length, 0)
  await p.click('.askAI')
  await p.locator('#runText').evaluate((button) => {
    button.click()
    button.click()
  })
  await p.locator('#rDoc .eHint').filter({ hasText: '连接' }).waitFor()
  assert.equal(calls.length, 1)
  assert.match(await p.innerText('#rDoc'), /可能已提交.*核对平台/)
  const storage = await browserStorage(p)
  assert.match(storage.documents['category-room/llm-v1'], /test-model/)
  assert.doesNotMatch(JSON.stringify(storage), /fixture-only/)
})

test('存储空间不足时保留证据表单，重试只存一条，移除失败也能重试', async (t) => {
  const p = await open(t)
  await p.fill('#idea', '茶杯')
  await p.press('#idea', 'Enter')
  await p.click('#basis [data-r=fromPlan]')
  await p.click('[data-r=add]')
  const observation = "O'Brien 的杯子 ☕️"
  await p.fill('#recordR [name=text]', observation)
  await p.fill('#recordR [name=via]', '访谈 1')
  const initial = (await browserStorage(p)).documents[researchKey]
  await quota(p, true)
  await p.click('#recordR [type=submit]')
  await p.locator('#eHint').filter({ hasText: '无法写入' }).waitFor()
  assert.ok(await p.isVisible('#recordR'))
  assert.equal(await p.inputValue('#recordR [name=text]'), observation)
  assert.match(await p.innerText('#recordR'), /无法写入/)
  assert.equal((await browserStorage(p)).documents[researchKey], initial)
  await quota(p, false)
  await p.click('#recordR [type=submit]')
  await p.waitForSelector('.ecard')
  assert.equal(await p.locator('.ecard').count(), 1)
  const saved = (await browserStorage(p)).documents[researchKey]
  assert.deepEqual(JSON.parse(saved)[0].ev.map((e) => e.text), [observation])
  await p.click('[data-r=evEdit]')
  await p.click('[data-r=remove]')
  await quota(p, true)
  await p.click('[data-r=del]')
  await p.locator('#eHint').filter({ hasText: '无法写入' }).waitFor()
  assert.ok(await p.isVisible('#recordR'))
  assert.match(await p.innerText('#recordR'), /无法写入/)
  assert.equal((await browserStorage(p)).documents[researchKey], saved)
  await quota(p, false)
  await p.click('[data-r=del]')
  await p.waitForSelector('#recordR', { state: 'hidden' })
  await p.waitForSelector('.ecard', { state: 'detached' })
  assert.equal(await p.locator('.ecard').count(), 0)
  await p.reload()
  await p.click('#basis [data-r=history]')
  assert.match(await p.innerText('#mcontent'), /0 条材料/)
})

test('研究编号用尽时不会部分收录文件或误报成功', async (t) => {
  const p = await open(t)
  await p.click('#basis [data-r=history]')
  const records = [{ uid: 'study01', q: '茶杯', kind: 'goods', stage: 'blind', cursor: 9999999, ev: [] }]
  await p.setInputFiles('#restoreFile', {
    name: '研究.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'pinlei-req-1', records })),
  })
  await p.click('#modal [data-r=open]')
  await p.click('[data-r=import]')
  await p.setInputFiles('#eFile', { name: '笔记.txt', mimeType: 'text/plain', buffer: Buffer.from('甲\n乙') })
  await p.check('[data-excerpt="0"]')
  await p.check('[data-excerpt="1"]')
  await p.click('[data-r=addFiles]')
  assert.ok(await p.isVisible('#importState'))
  assert.match(await p.innerText('#importState'), /编号/)
  await p.uncheck('[data-excerpt="1"]')
  await p.click('[data-r=addFiles]')
  await p.waitForSelector('.ecard')
  assert.equal(await p.locator('.ecard').count(), 1)
  assert.match(await p.innerText('.ecard'), /E9999999.*甲/s)
})

test('移除证据后，研究备份不保留已过期模型摘录', async (t) => {
  const privateNote = '样本甲的内部备注'
  const p = await open(t, (route, path) => {
    if (path !== '/analyze') return route.abort()
    return route.fulfill({ json: {
      model: 'fixture', texts: Array(6).fill(privateNote), used: ['E1'], anchor: 'E1',
    } })
  })
  await p.fill('#idea', '茶杯')
  await p.press('#idea', 'Enter')
  await p.click('#basis [data-r=fromPlan]')
  await p.click('[data-r=add]')
  await p.fill('#recordR [name=text]', privateNote)
  await p.fill('#recordR [name=via]', '访谈 1')
  await p.click('#recordR [type=submit]')
  await p.click('.askAI')
  await p.waitForSelector('[data-r=adopt]')
  await p.click('[data-r=evEdit]')
  await p.click('[data-r=remove]')
  await p.click('[data-r=del]')
  await p.waitForSelector('.ecard', { state: 'detached' })
  await p.click('#basis [data-r=history]')
  const downloaded = p.waitForEvent('download')
  await p.click('[data-r=backup]')
  const backup = fs.readFileSync(await (await downloaded).path(), 'utf8')
  assert.ok(!backup.includes(privateNote))
  assert.deepEqual(JSON.parse(backup).records[0].ev, [])
})

test('另存新版失败时保留编辑表单和原稿，允许重试', async (t) => {
  const p = await open(t)
  await p.click('#basis [data-r=fromPlan]')
  await p.click('#req [data-r=tolab]')
  await p.click('[data-lab=edit]')
  await p.fill('#edit-name', '新版试用装')
  const original = (await browserStorage(p)).documents[ideasKey]
  await quota(p, true)
  await p.click('[data-lab=edited]')
  await p.locator('#mcontent .rdError').filter({ hasText: '未保存' }).waitFor()
  assert.ok(await p.isVisible('#edit-name'))
  assert.match(await p.innerText('#mcontent'), /未保存/)
  assert.equal(await p.inputValue('#edit-name'), '新版试用装')
  assert.equal((await browserStorage(p)).documents[ideasKey], original)
  await quota(p, false)
  await p.click('[data-lab=edited]')
  await p.waitForSelector('#modal', { state: 'hidden' })
  await p.reload()
  await p.click('[data-lab=archive]')
  assert.equal(await p.locator('#modal [data-lab=load]').count(), 2)
  assert.match(await p.innerText('#mcontent'), /新版试用装/)
})

test('损坏的方案数据不作为空白方案打开，也不会在保存时被覆盖', async (t) => {
  const p = await open(t)
  await p.click('#plan [data-lab=save]')
  await p.locator('#toast.show').filter({ hasText: '已保存到「我的方案」' }).waitFor()
  const [record] = JSON.parse((await browserStorage(p)).documents[ideasKey])
  const saved = JSON.stringify([{ ...record, temp: [] }, { ...record, uid: 'badrecord', temp: { name: 42 } }])
  await browserStorage(p, { key: ideasKey, value: saved })
  await p.reload()
  await p.click('#plan [data-lab=save]')
  await p.locator('#toast.show').filter({ hasText: '损坏' }).waitFor()
  await p.click('.labtitle [data-lab=archive]')
  assert.equal(await p.locator('#modal [data-lab=load]').count(), 0)
  assert.match(await p.innerText('#mcontent'), /本地保存不可用/)
  assert.equal((await browserStorage(p)).documents[ideasKey], saved)
})

test('同一版市场与需求分析并行返回，两份结果都能在刷新后查看', async (t) => {
  let release
  const both = new Promise((resolve) => { release = resolve })
  const p = await open(t, async (route, path) => {
    if (path !== '/market' && path !== '/analyze') return route.abort()
    await both
    const market = path === '/market'
    return route.fulfill({ json: {
      texts: Array(market ? 4 : 6).fill(market ? '市场线索甲' : '需求线索乙'),
      model: 'fixture', used: [],
    } })
  })
  await p.fill('#idea', '便携茶杯')
  await p.press('#idea', 'Enter')
  await p.click('#basis [data-r=fromPlan]')
  const requests = Promise.all(['/market', '/analyze'].map((path) => p.waitForRequest('**' + path)))
  await p.click('#runMarket')
  await p.click('.askAI')
  await requests
  release()
  await p.waitForSelector('#marketRead details')
  await p.waitForSelector('[data-r=adopt]')
  await p.reload()
  await p.click('#basis [data-r=history]')
  await p.click('#mcontent [data-r=open]')
  await p.click('details.rAi summary')
  await p.waitForSelector('[data-r=adopt]')
  assert.match(await p.innerText('#marketRead'), /市场线索甲/)
  assert.match(await p.innerText('#rDoc'), /需求线索乙/)
})
