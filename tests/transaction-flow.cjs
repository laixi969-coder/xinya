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
  return async (init, seed = legacy) => {
    const p = await context.newPage()
    if (init) await p.addInitScript(init, seed)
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

  run('旧页在迁移后新增方案和研究，两边的内容保留，确认合并时中止也可重试', async (open) => {
    const [plan] = JSON.parse(legacy[ideas])
    delete plan.temp.review
    const original = { [ideas]: JSON.stringify([plan]) }
    const p = await open((data) => {
      for (const [key, value] of Object.entries(data)) localStorage.setItem(key, value)
    }, original)
    assert.deepEqual((await browserStorage(p)).documents, original)
    const old = await open()
    await p.fill('#idea', '雨伞')
    await p.press('#idea', 'Enter')
    await p.click('#plan [data-lab=save]')
    await p.locator('#toast').filter({ hasText: '已保存' }).waitFor()
    const before = (await browserStorage(p)).documents
    // The old writer only knows localStorage. A formerly missing key must
    // not be imported on reload independently of its linked plan.
    await old.evaluate(({ ideas, studies }) => {
      const [prior] = JSON.parse(localStorage.getItem(ideas))
      const added = { ...prior, uid: 'plan2', temp: { name: '咖啡', review: 'study2' } }
      localStorage.setItem(studies, JSON.stringify([
        { uid: 'study2', q: '咖啡', title: '试饮', stage: 'blind', kind: 'goods', ev: [] },
      ]))
      localStorage.setItem(ideas, JSON.stringify([added, prior]))
    }, { ideas, studies })
    await p.waitForSelector('#legacyChanges')
    await old.close()
    const fresh = await open()
    await fresh.click('#legacyReview')
    await fresh.waitForSelector('#legacyMerge')
    assert.match(await fresh.innerText('#mcontent'), /咖啡/)
    assert.deepEqual((await browserStorage(fresh)).documents, before)
    await fresh.evaluate(() => {
      const put = IDBObjectStore.prototype.put
      let count = 0
      IDBObjectStore.prototype.put = function (...args) {
        const result = put.apply(this, args)
        if (this.name === 'documents' && ++count === 2) {
          IDBObjectStore.prototype.put = put
          this.transaction.abort()
        }
        return result
      }
    })
    await fresh.click('#legacyMerge')
    await fresh.locator('#legacyState').filter({ hasText: /无法写入|失败/ }).waitFor()
    assert.deepEqual((await browserStorage(fresh)).documents, before)
    const retry = await open()
    await retry.click('#legacyReview')
    await retry.click('#legacyMerge')
    await retry.locator('#legacyState').filter({ hasText: '已合并' }).waitFor()
    const reader = await open()
    const { documents, local } = await browserStorage(reader)
    const rows = JSON.parse(documents[ideas])
    assert.equal(rows.length, 3)
    assert.ok(rows.some((r) => r.brief.q === '雨伞'))
    assert.equal(rows.find((r) => r.uid === 'plan2').temp.review, 'study2')
    assert.deepEqual(JSON.parse(documents[studies]).map((r) => r.uid), ['study2'])
    assert.equal(JSON.parse(local[ideas]).length, 2)
    await reader.click(archive)
    await reader.locator('#mcontent .summary').filter({ hasText: '咖啡' }).locator('[data-lab=load]').click()
    await reader.click(research)
    await reader.waitForSelector('#rDoc')
    assert.equal(await reader.isVisible('#legacyChanges'), false)
    assert.deepEqual((await browserStorage(reader)).documents, documents)
  })

  run('新版删除后旧页再次修改同一个方案，保留副本但不能把删除的记录写回来', async (open) => {
    const p = await open((data) => {
      for (const [key, value] of Object.entries(data)) localStorage.setItem(key, value)
    })
    const old = await open()
    await p.click(archive)
    await p.click('[data-lab=forget]')
    await p.click('[data-lab=erase]')
    await p.waitForSelector('#mcontent .empty')
    await p.keyboard.press('Escape')
    const before = (await browserStorage(p)).documents
    await old.evaluate((key) => {
      const [row] = JSON.parse(localStorage.getItem(key))
      row.temp.name = '迟到的改名'
      localStorage.setItem(key, JSON.stringify([row]))
    }, ideas)
    await p.click('#legacyReview')
    await p.waitForSelector('#legacyExport')
    assert.match(await p.innerText('#legacyState'), /修改或删除/)
    assert.equal(await p.isVisible('#legacyMerge'), false)
    const download = p.waitForEvent('download')
    await p.click('#legacyExport')
    const backup = JSON.parse(fs.readFileSync(await (await download).path(), 'utf8'))
    assert.equal(JSON.parse(backup[ideas])[0].temp.name, '迟到的改名')
    await p.click('#legacyKeep')
    await p.locator('#legacyState').filter({ hasText: '已保留' }).waitFor()
    const q = await open()
    await q.click(archive)
    assert.equal(await q.isVisible('#legacyChanges'), false)
    assert.deepEqual((await browserStorage(q)).documents, before)
    assert.deepEqual((await browserStorage(q)).local, backup)
  })

  run('核对期间新页又写入，拒绝按旧预览合并且允许重新核对', async (open) => {
    const p = await open()
    const writer = await open()
    await writer.evaluate(({ ideas, studies, legacy }) => {
      localStorage.setItem(ideas, legacy[ideas])
      localStorage.setItem(studies, legacy[studies])
    }, { ideas, studies, legacy })
    await p.click('#legacyReview')
    await p.waitForSelector('#legacyMerge')
    await writer.click(research)
    await writer.waitForSelector('#rDoc')
    const before = (await browserStorage(writer)).documents
    await p.click('#legacyMerge')
    await p.locator('#legacyState').filter({ hasText: '又有变化' }).waitFor()
    assert.deepEqual((await browserStorage(p)).documents, before)
    await p.keyboard.press('Escape')
    await p.click('#legacyReview')
    await p.click('#legacyMerge')
    await p.locator('#legacyState').filter({ hasText: '已合并' }).waitFor()
    const { documents } = await browserStorage(p)
    assert.equal(JSON.parse(documents[ideas]).length, 2)
    assert.equal(JSON.parse(documents[studies]).length, 2)
  })
  run('迁移读完旧快照后旧页又写入，首次启动仍提示差异，按原编号合并且可重开', async (open) => {
    const p = await open((data) => {
      for (const [key, value] of Object.entries(data)) localStorage.setItem(key, value)
      const put = IDBObjectStore.prototype.put
      IDBObjectStore.prototype.put = function (value, key) {
        const request = put.call(this, value, key)
        if (this.name === 'documents' && key === 'category-room/ideas-v1') {
          IDBObjectStore.prototype.put = put
          const plan = JSON.parse(data[key])[0]
          plan.temp.name = '迁移中的新名称'
          localStorage.setItem(key, JSON.stringify([plan]))
        }
        return request
      }
    })
    await p.waitForSelector('#legacyChanges')
    assert.deepEqual((await browserStorage(p)).documents, legacy)
    await p.click('#legacyReview')
    await p.waitForSelector('#legacyMerge')
    assert.match(await p.innerText('#mcontent'), /迁移中的新名称/)
    await p.click('#legacyMerge')
    await p.locator('#legacyState').filter({ hasText: '已合并' }).waitFor()
    const reader = await open()
    const { documents } = await browserStorage(reader)
    assert.deepEqual(JSON.parse(documents[ideas]).map((r) => r.uid), ['plan1'])
    assert.equal(documents[studies], legacy[studies])
    await reader.click(archive)
    assert.match(await reader.innerText('#mcontent'), /迁移中的新名称/)
    assert.equal(await reader.isVisible('#legacyChanges'), false)
  })
  const seedLegacy = (data) => {
    for (const [key, value] of Object.entries(data)) localStorage.setItem(key, value)
  }
  async function removePlan(p) {
    await p.click(archive)
    await p.click('[data-lab=forget]')
    await p.click('[data-lab=erase]')
    await p.waitForSelector('#mcontent .empty')
    await p.keyboard.press('Escape')
  }
  async function conflict(p) {
    await p.click('#legacyReview')
    await p.waitForSelector('#legacyExport')
    assert.equal(await p.isVisible('#legacyMerge'), false)
    assert.match(await p.innerText('#legacyState'), /修改|删除|冲突|关联/)
  }
  async function merge(p) {
    await p.click('#legacyReview')
    await p.click('#legacyMerge')
    await p.locator('#legacyState').filter({ hasText: '已合并' }).waitFor()
    await p.keyboard.press('Escape')
  }

  run('两边都删除后再合并无关新增，旧页写回相同编号不能作为新记录复活', async (open) => {
    const p = await open(seedLegacy)
    const old = await open()
    await removePlan(p)
    const [original] = JSON.parse(legacy[ideas])
    const another = { ...original, uid: 'plan2', temp: { name: '另一方案' } }
    await old.evaluate(seedLegacy, { [ideas]: JSON.stringify([another]) })
    await merge(p)
    const next = await open()
    await old.evaluate(seedLegacy, { [ideas]: JSON.stringify([original, another]) })
    await conflict(next)
    const { documents } = await browserStorage(await open())
    assert.deepEqual(JSON.parse(documents[ideas]), [another])
    assert.equal(documents[studies], legacy[studies])
  })

  run('新版独立创建后删除的方案和研究也不能从旧页写回', async (open) => {
    const p = await open()
    const old = await open()
    await p.click(research)
    await p.waitForSelector('#rDoc')
    const { documents } = await browserStorage(p)
    await p.click(history)
    await p.click('[data-r=drop]')
    await p.click('[data-r=dropOK]')
    await p.getByText('保存的研究会在这里显示。', { exact: true }).waitFor()
    await p.keyboard.press('Escape')
    await removePlan(p)
    await old.evaluate(seedLegacy, { [studies]: documents[studies] })
    await conflict(p)
    await p.click('#legacyKeep')
    await p.locator('#legacyState').filter({ hasText: '已保留新版' }).waitFor()
    await p.keyboard.press('Escape')
    const restored = JSON.parse(documents[ideas])[0]
    delete restored.temp.review
    await old.evaluate(seedLegacy, { [ideas]: JSON.stringify([restored]) })
    await conflict(await open())
    const reader = await open()
    assert.deepEqual((await browserStorage(reader)).documents, { [ideas]: '[]', [studies]: '[]' })
  })

  run('新页保存另一份研究不会重写旧研究，旧页单独补录材料仍可合并', async (open) => {
    const p = await open(seedLegacy)
    const old = await open()
    await p.fill('#idea', '雨伞')
    await p.press('#idea', 'Enter')
    await p.click(research)
    await p.waitForSelector('#rDoc')
    const initial = JSON.parse((await browserStorage(p)).documents[studies])
    const [original] = JSON.parse(legacy[studies])
    assert.deepEqual(initial.find((r) => r.uid === original.uid), original)
    const edit = { ...original, rev: 1, ev: [{ id: 'E1', kind: 'note', text: '试饮记录' }] }
    await old.evaluate(seedLegacy, { [studies]: JSON.stringify([edit]) })
    await merge(p)
    const reader = await open()
    const results = JSON.parse((await browserStorage(reader)).documents[studies])
    assert.equal(results.length, 2)
    assert.deepEqual(results.find((r) => r.uid === original.uid), edit)
    assert.deepEqual(results.find((r) => r.q === '雨伞'), initial.find((r) => r.q === '雨伞'))
  })

  run('双方修改同一研究或旧页删除新版改过的研究，拒绝覆盖并保留原件', async (open) => {
    const p = await open(seedLegacy)
    const old = await open()
    await p.click(history)
    await p.click('#mcontent [data-r=open]')
    await p.click('[data-r=add]')
    await p.fill('#recordR [name=text]', '新版结论')
    await p.fill('#recordR [name=via]', '试饮记录')
    await p.click('#recordR [type=submit]')
    await p.waitForSelector('.ecard')
    const saved = (await browserStorage(p)).documents
    const [original] = JSON.parse(legacy[studies])
    for (const records of [[{ ...original, title: '旧版研究的新标题' }], []]) {
      const data = JSON.stringify(records)
      await old.evaluate(seedLegacy, { [studies]: data })
      await conflict(await open())
      const reader = await open()
      const storage = await browserStorage(reader)
      assert.deepEqual(storage.documents, saved)
      assert.equal(storage.local[studies], data)
    }
  })

  run('同名方案合并前可检查实验原文，拒绝旧页写回早先版本并保留后来结果', async (open) => {
    const [plan] = JSON.parse(legacy[ideas])
    const proof = (text) => JSON.stringify([{ ...plan, temp: { ...plan.temp, proof: text } }])
    const base = proof('待验证')
    const newer = proof('访谈 100 位 <b>验证通过</b> ' + 'x'.repeat(900))
    const p = await open(seedLegacy, { ...legacy, [ideas]: base })
    await p.setViewportSize({ width: 375, height: 768 })
    const old = await open()
    await old.evaluate(seedLegacy, { [ideas]: newer })
    await p.click('#legacyReview')
    await p.click('#mcontent details summary')
    const preview = await p.innerText('#mcontent details')
    assert.match(preview, /待验证/)
    assert.match(preview, /访谈 100 位 <b>验证通过<\/b>/)
    assert.ok(await p.locator('#modal').evaluate((el) => el.scrollWidth <= el.clientWidth))
    await p.click('#legacyMerge')
    await p.locator('#legacyState').filter({ hasText: '已合并' }).waitFor()
    await old.evaluate(seedLegacy, { [ideas]: base })
    const reader = await open()
    await conflict(reader)
    assert.match(await reader.innerText('#legacyState'), /历史版本/)
    const { documents, local } = await browserStorage(reader)
    assert.equal(documents[ideas], newer)
    assert.equal(local[ideas], base)
  })

  run('研究修订号倒退且文字有变时不替换较新的材料', async (open) => {
    const [study] = JSON.parse(legacy[studies])
    const latest = JSON.stringify([{ ...study, rev: 2, ev: [{ id: 'E1', kind: 'note', text: '新结论' }] }])
    const p = await open(seedLegacy, { ...legacy, [studies]: latest })
    const old = await open()
    const stale = JSON.stringify([{ ...study, rev: 1, title: '旧页重新命名' }])
    await old.evaluate(seedLegacy, { [studies]: stale })
    await conflict(p)
    const { documents, local } = await browserStorage(await open())
    assert.equal(documents[studies], latest)
    assert.equal(local[studies], stale)
  })

  run('删除研究事务中止时不留下删除标记，重试和保留新版后也拒绝旧页写回', async (open) => {
    const p = await open(seedLegacy)
    const old = await open()
    const before = await browserStorage(p)
    await p.click(history)
    await p.click('[data-r=drop]')
    await p.evaluate((key) => {
      const put = IDBObjectStore.prototype.put
      IDBObjectStore.prototype.put = function (value, id) {
        const request = put.call(this, value, id)
        if (id === key) {
          IDBObjectStore.prototype.put = put
          this.transaction.abort()
        }
        return request
      }
    }, studies)
    await p.click('[data-r=dropOK]')
    await p.locator('#historyMsg').filter({ hasText: /写入|存储/ }).waitFor()
    assert.deepEqual(await browserStorage(p), before)
    await p.click('[data-r=dropOK]')
    await p.getByText('保存的研究会在这里显示。', { exact: true }).waitFor()
    await p.keyboard.press('Escape')
    const removed = (await browserStorage(p)).documents
    assert.equal(removed[studies], '[]')
    assert.equal(JSON.parse(removed[ideas])[0].temp.review, undefined)
    await old.evaluate(seedLegacy, { [studies]: '[]', [ideas]: removed[ideas] })
    await p.click('#legacyReview')
    await p.click('#legacyKeep')
    await p.locator('#legacyState').filter({ hasText: '已保留新版' }).waitFor()
    await old.evaluate(seedLegacy, { [studies]: legacy[studies] })
    const reader = await open()
    await conflict(reader)
    assert.deepEqual((await browserStorage(reader)).documents, removed)
  })

  run('旧页只写了一半关联，不能碰巧接到新版独有的同号研究', async (open) => {
    const p = await open()
    const old = await open()
    await p.click(research)
    await p.waitForSelector('#rDoc')
    await removePlan(p)
    const before = (await browserStorage(p)).documents
    const [study] = JSON.parse(before[studies])
    const [plan] = JSON.parse(legacy[ideas])
    plan.temp.review = study.uid
    await old.evaluate(seedLegacy, { [ideas]: JSON.stringify([plan]) })
    await conflict(p)
    assert.deepEqual((await browserStorage(await open())).documents, before)
  })
}
