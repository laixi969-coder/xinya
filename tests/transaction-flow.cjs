// Exercise the shipped app against Chrome's real IndexedDB in a clean profile.
const { chromium } = require('playwright-core')
const { pathToFileURL } = require('node:url')
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const browserStorage = require('./browser-storage.cjs')

const file = 'dist/新芽 xinya.html'
const http = 'http://127.0.0.1:17361/'
const html = fs.readFileSync(file, 'utf8')
  .replace('<head>', '<head><meta name="room-session" content="fixture">')
const executablePath = process.env.CHROME_PATH || (process.platform === 'darwin'
  ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  : '/usr/bin/google-chrome')
const archive = '.labtitle [data-lab=archive]'
const research = '#basis [data-r=fromPlan]'
const history = '#basis [data-r=history]'
const ideas = 'category-room/ideas-v1'
const studies = 'category-room/req-1'
const legacy = {
  [ideas]: JSON.stringify([{
    uid: 'plan1', choice: '06A', temp: { name: '旧版果茶', review: 'study1' },
    brief: { q: '果茶', t: 'food', vals: Array(10).fill(''), focus: -1 },
  }], null, 2),
  [studies]: '[ { "uid":"study1", "q":"果茶", "title":"试饮", "stage":"blind", "kind":"goods", "ev":[] } ]',
  'category-room/v1': '{ "pins": ["06A"], "saved": {} }',
  'category-room/llm-v1': '{ "routes": {"idea":{"provider":"openai","model":"fixture"}} }',
  'category-room/image-prefs-v1': '{ "provider": "gemini", "prefs": {} }',
}
let browser
before(async () => { browser = await chromium.launch({ executablePath }) })
after(async () => browser.close())

async function session(t, url) {
  const context = await browser.newContext()
  context.setDefaultTimeout(6000)
  const errors = []
  context.on('weberror', (e) => errors.push(e.error()))
  t.after(async () => {
    await context.close()
    assert.deepEqual(errors, [])
  })
  await context.route(/^https?:/, (route) => {
    const request = route.request().url()
    if (request === http) return route.fulfill({ body: html, contentType: 'text/html' })
    if (request === http + 'health') return route.fulfill({ json: { model: 'fixture' } })
    return route.abort()
  })
  return async (init) => {
    const p = await context.newPage()
    if (init) await p.addInitScript(init, legacy)
    await p.goto(url + '#lab')
    await p.waitForSelector('#idea')
    return p
  }
}

for (const url of [pathToFileURL(file).href, http]) {
  const run = (name, fn) => test((url === http ? '本机' : '离线') + ' · ' + name, async (t) => fn(await session(t, url)))

  run('原样迁移五份旧数据，再次启动不回写，已删除记录不会被旧快照恢复', async (open) => {
    const p = await open((data) => {
      for (const [key, value] of Object.entries(data)) localStorage.setItem(key, value)
    })
    assert.deepEqual((await browserStorage(p)).documents, legacy)
    await p.click(archive)
    assert.match(await p.innerText('#mcontent'), /旧版果茶/)
    await p.click('#mcontent [data-lab=forget]')
    await p.click('#mcontent [data-lab=erase]')
    await p.waitForSelector('#mcontent .empty')
    const latest = (await browserStorage(p)).documents
    assert.deepEqual(JSON.parse(latest[ideas]), [])
    assert.deepEqual((await browserStorage(p)).local, legacy)
    const q = await open(() => {
      window.startupWrites = []
      const put = IDBObjectStore.prototype.put
      IDBObjectStore.prototype.put = function (value, key) {
        window.startupWrites.push(key)
        return put.call(this, value, key)
      }
    })
    await q.click(archive)
    assert.equal(await q.locator('#mcontent .summary').count(), 0)
    assert.deepEqual(await q.evaluate(() => window.startupWrites), [])
    assert.deepEqual((await browserStorage(q)).documents, latest)
  })

  run('首次建立研究时中止第二次写入，方案和研究一并回滚，同页重试后只保存一对', async (open) => {
    const p = await open()
    await p.fill('#idea', '便携茶杯')
    await p.press('#idea', 'Enter')
    const before = (await browserStorage(p)).documents
    await p.evaluate(() => {
      const put = IDBObjectStore.prototype.put
      window.attempted = []
      IDBObjectStore.prototype.put = function (value, key) {
        const request = put.call(this, value, key)
        window.attempted.push(key)
        if (window.attempted.length === 2) {
          IDBObjectStore.prototype.put = put
          this.transaction.abort()
        }
        return request
      }
    })
    await p.click(research)
    await p.locator('#toast').filter({ hasText: /写入|未保存|存储|失败/ }).waitFor()
    assert.deepEqual((await p.evaluate(() => window.attempted)).sort(), [ideas, studies])
    assert.deepEqual((await browserStorage(p)).documents, before)
    assert.equal(await p.isVisible('#rDoc'), false)
    await p.click(research)
    await p.waitForSelector('#rDoc')
    await p.close()
    const reader = await open()
    const data = (await browserStorage(reader)).documents
    const plans = JSON.parse(data[ideas])
    const records = JSON.parse(data[studies])
    assert.equal(plans.length, 1)
    assert.equal(records.length, 1)
    assert.equal(plans[0].temp.review, records[0].uid)
    await reader.click(archive)
    await reader.click('#mcontent [data-lab=load]')
    await reader.click(research)
    await reader.waitForSelector('#rDoc')
    await reader.click(history)
    assert.equal(await reader.locator('#mcontent [data-r=open]').count(), 1)
  })

  run('浏览器拒绝打开数据库时持续提示只读，保存不会改写旧资料', async (open) => {
    const p = await open((data) => {
      for (const [key, value] of Object.entries(data)) localStorage.setItem(key, value)
      IDBFactory.prototype.open = () => { throw new DOMException('Storage denied', 'SecurityError') }
    })
    const alert = p.locator('#storageError[role=alert]')
    await alert.waitFor()
    assert.match(await alert.innerText(), /只读/)
    await p.fill('#idea', '新方案')
    await p.press('#idea', 'Enter')
    await p.click('#plan [data-lab=save]')
    await p.locator('#toast').filter({ hasText: /写入|未保存|存储|失败|损坏/ }).waitFor()
    assert.ok(await alert.isVisible())
    assert.deepEqual(await p.evaluate(() => ({ ...localStorage })), legacy)
    const reader = await open()
    assert.deepEqual((await browserStorage(reader)).documents, legacy)
  })
}
