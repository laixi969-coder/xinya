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

  run('首次建立研究时中止第二份文档写入，版本号、方案和研究一并回滚，同页重试后只保存一对', async (open) => {
    const p = await open()
    await p.fill('#idea', '便携茶杯')
    await p.press('#idea', 'Enter')
    const before = await browserStorage(p)
    await p.evaluate(() => {
      const put = IDBObjectStore.prototype.put
      window.attempted = []
      IDBObjectStore.prototype.put = function (value, key) {
        const request = put.call(this, value, key)
        if (this.name === 'documents') window.attempted.push(key)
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
    assert.deepEqual(await browserStorage(p), before)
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

  async function abortStudyWrite(p) {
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
  }

  run('删除研究事务中止时不留下删除标记，重试和保留新版后也拒绝旧页写回', async (open) => {
    const p = await open(seedLegacy)
    const old = await open()
    const before = await browserStorage(p)
    await p.click(history)
    await p.click('[data-r=drop]')
    await abortStudyWrite(p)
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

  const studyBackup = (records = JSON.parse(legacy[studies])) => ({
    name: '研究.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'pinlei-req-1', records })),
  })
  async function importFile(p, file) {
    await p.setInputFiles('#restoreFile', file)
    await p.locator('#historyMsg').filter({ hasText: /导入|跳过|失败|变化/ }).waitFor()
    return p.innerText('#historyMsg')
  }
  async function dropStudy(p) {
    await p.click('#mcontent [data-r=drop]')
    await p.click('#mcontent [data-r=dropOK]')
    await p.getByText('保存的研究会在这里显示。', { exact: true }).waitFor()
  }
  async function downloadBackup(p) {
    const [file] = await Promise.all([p.waitForEvent('download'), p.click('#mcontent [data-r=backup]')])
    return { ...studyBackup(), buffer: fs.readFileSync(await file.path()) }
  }

  run('另一页删除后旧页主动重新导入实备份，按已提交的内容判重', async (open) => {
    const p = await open(seedLegacy, { [studies]: legacy[studies] })
    await p.click(history)
    const file = await downloadBackup(p)
    const second = await open()
    await second.click(history)
    await dropStudy(second)
    assert.match(await importFile(p, file), /导入 1 份/)
    assert.match(await importFile(p, file), /导入 0 份，跳过 1/)
    const reader = await open()
    const { documents, marker } = await browserStorage(reader)
    assert.deepEqual(JSON.parse(documents[studies]), JSON.parse(file.buffer).records)
    assert.ok(!marker[studies].removed?.includes('study1'))
    await reader.click(history)
    await dropStudy(reader)
    await second.evaluate(seedLegacy, { [studies]: JSON.stringify([{ ...JSON.parse(legacy[studies])[0], title: '迟到的旧页' }]) })
    await conflict(await open())
    assert.equal((await browserStorage(await open())).documents[studies], '[]')
  })

  run('删除后原样恢复同一研究，旧页先前点开的删除确认不能删掉恢复结果', async (open) => {
    const p = await open(seedLegacy, { [ideas]: '[]' })
    await p.click(history)
    await importFile(p, studyBackup())
    const file = await downloadBackup(p)
    const original = (await browserStorage(p)).documents
    const stale = await open()
    await stale.click(history)
    await stale.click('[data-r=drop]')
    await dropStudy(p)
    assert.match(await importFile(p, file), /导入 1 份/)
    assert.deepEqual((await browserStorage(p)).documents, original)
    await stale.click('[data-r=dropOK]')
    await stale.waitForFunction(() => !document.documentElement.hasAttribute('data-saving'))
    assert.deepEqual((await browserStorage(await open())).documents, original)
    assert.match(await stale.innerText('#historyMsg'), /另一页|变化|刷新/)
  })

  run('只明确恢复选中的同号备份，重复导入不覆盖，预览后修改会拦截', async (open) => {
    const p = await open()
    const base = JSON.parse(legacy[studies])[0]
    const rows = [base, { ...base, uid: 'study2', title: '另一项' }]
    const latest = rows.map((r) => ({ ...r, rev: 3, title: '较新' + r.title }))
    await p.click(history)
    assert.match(await importFile(p, studyBackup(latest)), /导入 2/)
    const saved = (await browserStorage(p)).documents
    assert.match(await importFile(p, studyBackup(rows)), /跳过 2/)
    assert.deepEqual((await browserStorage(p)).documents, saved)
    assert.ok(await p.isDisabled('#backupRestore'))
    await p.locator('#backupChoices input').first().check()
    await p.click('#backupRestore')
    await p.locator('#historyMsg').filter({ hasText: '已恢复 1 份' }).waitFor()
    const result = JSON.parse((await browserStorage(await open())).documents[studies])
    assert.deepEqual(result.map((r) => r.title), ['试饮', '较新另一项'])
    assert.equal(result[0].rev, 0)
    assert.deepEqual(result[1], JSON.parse(saved[studies])[1])
    await importFile(p, studyBackup(latest))
    await p.locator('#backupChoices input').first().check()
    const other = await open()
    await other.click(history)
    await other.locator('#mcontent [data-r=open]').first().click()
    await other.click('[data-r=add]')
    await other.fill('#recordR [name=text]', '核对期间补充的实测')
    await other.fill('#recordR [name=via]', '试饮记录')
    await other.click('#recordR [type=submit]')
    await other.waitForSelector('.ecard')
    const edited = (await browserStorage(other)).documents
    await p.click('#backupRestore')
    await p.locator('#historyMsg').filter({ hasText: /另一页|变化|刷新/ }).waitFor()
    assert.ok(await p.isDisabled('#backupRestore'))
    assert.deepEqual((await browserStorage(await open())).documents, edited)
  })

  async function startSlowImport(p) {
    await p.evaluate(() => {
      const read = File.prototype.text
      File.prototype.text = async function () {
        File.prototype.text = read
        await new Promise((resolve) => { window.releaseFile = resolve })
        return read.call(this)
      }
    })
    await p.setInputFiles('#restoreFile', studyBackup())
    await p.waitForFunction(() => !!window.releaseFile)
  }

  run('读取备份时其他页删除，未重新选择文件前不能复活', async (open) => {
    const p = await open(seedLegacy, { [studies]: legacy[studies] })
    const other = await open()
    await p.click(history)
    await other.click(history)
    await startSlowImport(p)
    await dropStudy(other)
    await p.evaluate(() => window.releaseFile())
    await p.locator('#historyMsg').filter({ hasText: /已删除|重新选择/ }).waitFor()
    assert.equal((await browserStorage(p)).documents[studies], '[]')
    assert.match(await importFile(p, studyBackup()), /导入 1/)
    assert.equal(JSON.parse((await browserStorage(await open())).documents[studies]).length, 1)
  })

  run('已打开关联方案时另一页移除研究，主动恢复只导入研究，不重新挂回旧方案', async (open) => {
    const p = await open(seedLegacy)
    await p.click(archive)
    await p.click('#mcontent [data-lab=load]')
    await p.click(history)
    const file = await downloadBackup(p)
    const other = await open()
    await other.click(history)
    await dropStudy(other)
    const afterDelete = (await browserStorage(other)).documents
    assert.match(await importFile(p, file), /导入 1 份/)
    const recovered = (await browserStorage(await open())).documents
    assert.deepEqual(JSON.parse(recovered[studies]), JSON.parse(file.buffer).records)
    assert.equal(recovered[ideas], afterDelete[ideas])
    assert.equal(JSON.parse(recovered[ideas])[0].temp.review, undefined)
  })

  run('恢复事务中断不清除删除标记，两页重试同一个备份只导入一次', async (open) => {
    const p = await open(seedLegacy, { [studies]: legacy[studies] })
    await p.click(history)
    const file = await downloadBackup(p)
    await dropStudy(p)
    const before = await browserStorage(p)
    await abortStudyWrite(p)
    assert.match(await importFile(p, file), /没有导入/)
    assert.deepEqual(await browserStorage(p), before)
    const second = await open()
    await second.click(history)
    const results = await Promise.all([importFile(p, file), importFile(second, file)])
    assert.equal(results.filter((message) => message.includes('导入 1 份')).length, 1)
    assert.equal(results.filter((message) => message.includes('跳过 1 份')).length, 1)
    const { documents, marker } = await browserStorage(await open())
    assert.deepEqual(JSON.parse(documents[studies]), JSON.parse(file.buffer).records)
    assert.ok(!marker[studies].removed?.includes('study1'))
    assert.deepEqual(marker[ideas], before.marker[ideas])
  })

  const [first] = JSON.parse(legacy[studies])
  const second = { ...first, uid: 'study2', title: '第二份' }
  const third = { ...first, uid: 'study3', title: '第三份' }
  const variant = (row, title) => ({ ...row, title })
  const seedStudies = (...rows) => ({ [studies]: JSON.stringify(rows) })

  async function preview(p, rows) {
    await p.click(history)
    assert.match(await importFile(p, studyBackup(rows)), /导入 0 份/)
    const choices = p.locator('#backupChoices input')
    assert.equal(await choices.count(), rows.length)
    for (const box of await choices.all()) await box.check()
  }
  async function restore(p) {
    await p.click('#backupRestore')
    await p.locator('#historyMsg').filter({ hasText: /已恢复|未恢复|无法核对/ }).waitFor()
    return p.innerText('#historyMsg')
  }
  async function titles(open) {
    const { documents } = await browserStorage(await open())
    return JSON.parse(documents[studies]).map(({ uid, title }) => [uid, title]).sort()
  }

  run('恢复预览后另一页保留同一研究，旧确认不能覆盖新决定，其他编号仍能恢复', async (open) => {
    const p = await open(seedLegacy, seedStudies(first, second))
    const q = await open(), keeper = await open(), old = await open()
    await preview(p, [variant(first, '过期选择')])
    await preview(q, [variant(second, '独立恢复')])
    // Return to the same legacy bytes without changing the stored study.
    for (const row of [variant(first, '旧版改动'), first]) {
      await old.evaluate(seedLegacy, seedStudies(row, second))
      await keeper.click('#legacyReview')
      await keeper.click('#legacyKeep')
      await keeper.locator('#legacyState').filter({ hasText: '已保留新版' }).waitFor()
      await keeper.keyboard.press('Escape')
    }
    const kept = await browserStorage(keeper)
    assert.match(await restore(p), /未恢复/)
    assert.deepEqual(await browserStorage(p), kept)
    assert.match(await restore(q), /已恢复 1/)
    assert.deepEqual(await titles(open), [[first.uid, first.title], [second.uid, '独立恢复']])
    // The reviewer can still work on their own retained study.
    await keeper.click(history)
    await keeper.locator('#mcontent [data-r=open]').first().click()
    await keeper.waitForSelector('#rDoc')
    await keeper.selectOption('#rStage', 'quick')
    await keeper.waitForFunction(() => !document.documentElement.hasAttribute('data-saving'))
    const current = JSON.parse((await browserStorage(await open())).documents[studies])
    assert.equal(current.find((r) => r.uid === first.uid).stage, 'quick')
    assert.equal(current.find((r) => r.uid === second.uid).title, '独立恢复')
  })

  run('恢复时其他页删除一项，整批回滚，原地重新核对不补回已删项', async (open) => {
    const p = await open(seedLegacy, seedStudies(first, second)), q = await open()
    await preview(p, [variant(first, '不要复活'), variant(second, '可以恢复')])
    await q.click(history)
    await q.locator('#mcontent [data-r=drop]').first().click()
    await q.click('#mcontent [data-r=dropOK]')
    await q.waitForFunction(() => document.querySelectorAll('#mcontent .summary').length === 1)
    const deleted = await browserStorage(q)
    assert.match(await restore(p), /未恢复/)
    assert.deepEqual(await browserStorage(p), deleted)
    assert.ok(await p.isVisible('#backupRecheck'))
    await p.click('#backupRecheck')
    await p.locator('#historyMsg').filter({ hasText: /已删除/ }).waitFor()
    assert.equal(await p.locator('#backupChoices input').count(), 1)
    assert.ok(await p.isDisabled('#backupRestore'))
    assert.deepEqual(await browserStorage(p), deleted)
    await p.check('#backupChoices input')
    assert.match(await restore(p), /已恢复 1/)
    assert.deepEqual(await titles(open), [[second.uid, '可以恢复']])
    assert.ok((await browserStorage(p)).marker[studies].removed.includes(first.uid))
  })

  run('恢复无关研究时，过期的关联方案不能隐藏选择或写回被删除的研究', async (open) => {
    const p = await open(seedLegacy, { ...legacy, ...seedStudies(first, second) }), q = await open()
    await p.click(archive)
    await p.click('#mcontent [data-lab=load]')
    await q.click(history)
    await q.locator('#mcontent [data-r=drop]').first().click()
    await q.click('#mcontent [data-r=dropOK]')
    await q.waitForFunction(() => document.querySelectorAll('#mcontent .summary').length === 1)
    const after = await browserStorage(q)
    await preview(p, [variant(second, '独立研究')])
    assert.match(await restore(p), /已恢复 1/)
    assert.deepEqual(await titles(open), [[second.uid, '独立研究']])
    assert.equal((await browserStorage(p)).documents[ideas], after.documents[ideas])
    await p.keyboard.press('Escape')
    await p.click(history)
    assert.deepEqual(JSON.parse((await downloadBackup(p)).buffer).records.map((r) => r.title), ['独立研究'])
  })

  run('恢复时计算指纹失败和事务中断均可原地重试，成功后重复导入无写入', async (open) => {
    const p = await open(seedLegacy, seedStudies(first, second))
    const incoming = [variant(first, '首次'), variant(second, '再次')]
    await preview(p, incoming)
    const before = await browserStorage(p)
    await p.evaluate(() => {
      const digest = SubtleCrypto.prototype.digest
      SubtleCrypto.prototype.digest = async function () {
        SubtleCrypto.prototype.digest = digest
        throw Error('interrupted')
      }
    })
    assert.match(await restore(p), /无法核对/)
    assert.deepEqual(await browserStorage(p), before)
    assert.ok(await p.isEnabled('#backupRestore'))
    await abortStudyWrite(p)
    assert.match(await restore(p), /未恢复/)
    assert.deepEqual(await browserStorage(p), before)
    assert.match(await restore(p), /已恢复 2/)
    const after = await browserStorage(p)
    assert.match(await importFile(p, studyBackup(incoming)), /导入 0 份，跳过 2/)
    assert.equal(await p.locator('#backupChoices').count(), 0)
    assert.deepEqual(await browserStorage(await open()), after)
    assert.deepEqual(await titles(open), [[first.uid, '首次'], [second.uid, '再次']])
  })

  run('两页同时导入不同备份，共用的新编号只补入一份，各自独有的记录均保留', async (open) => {
    const p = await open(), q = await open()
    await Promise.all([p.click(history), q.click(history)])
    const a = studyBackup([variant(first, '甲的版本'), second])
    const b = studyBackup([variant(first, '乙的版本'), third])
    const results = await Promise.all([importFile(p, a), importFile(q, b)])
    const winner = results.findIndex((msg) => msg.includes('导入 2 份'))
    assert.ok(winner >= 0)
    assert.match(results[1 - winner], /导入 1 份，跳过 1 份/)
    const loser = [q, p][winner]
    assert.ok(await loser.isDisabled('#backupRestore'))
    const saved = await browserStorage(await open())
    assert.deepEqual(await titles(open), [
      [first.uid, winner === 0 ? '甲的版本' : '乙的版本'], [second.uid, second.title], [third.uid, third.title],
    ])
    await Promise.all([importFile(p, a), importFile(q, b)])
    assert.deepEqual(await browserStorage(await open()), saved)
  })

  for (const overlap of [false, true]) {
    run('两页同时恢复不同备份，' + (overlap ? '交叠时只有一整批生效，另一页可重新核对' : '各自选中的不同研究都保留'), async (open) => {
      const p = await open(seedLegacy, seedStudies(first, second, third)), q = await open()
      const a = variant(first, '甲的第一份'), b = variant(second, '甲的第二份')
      const c = variant(first, '乙的第一份'), d = variant(third, '乙的第三份')
      await Promise.all([preview(p, [a, b]), preview(q, overlap ? [c, d] : [d])])
      const results = await Promise.all([restore(p), restore(q)])
      const wins = results.map((msg) => msg.includes('已恢复'))
      assert.equal(wins.filter(Boolean).length, overlap ? 1 : 2)
      const winner = wins[0] ? a : c
      const expected = (rows) => rows.map(({ uid, title }) => [uid, title])
      assert.deepEqual(await titles(open), expected([winner, wins[0] ? b : second, wins[1] ? d : third]))
      if (!overlap) return
      const retry = wins[0] ? q : p
      await retry.click('#backupRecheck')
      await retry.locator('#historyMsg').filter({ hasText: '已重新核对' }).waitFor()
      assert.equal(await retry.locator('#backupChoices input:checked').count(), 0)
      await retry.locator('#backupChoices summary').first().click()
      assert.ok((await retry.innerText('#backupChoices')).includes(winner.title))
      await retry.locator('#backupChoices input').last().check()
      assert.match(await restore(retry), /已恢复 1/)
      assert.deepEqual(await titles(open), expected([winner, b, d]))
    })
  }

  run('恢复确认计算指纹期间同号记录被编辑，重新核对显示最新内容，取消后原文保留', async (open) => {
    const p = await open(seedLegacy), q = await open()
    await preview(p, [variant(first, '旧备份')])
    await q.click(history)
    await q.click('#mcontent [data-r=open]')
    await q.click('[data-r=add]')
    await q.fill('#recordR [name=text]', '计算指纹期间的新材料')
    await q.fill('#recordR [name=via]', '线上记录')
    await p.evaluate(() => {
      const digest = SubtleCrypto.prototype.digest
      SubtleCrypto.prototype.digest = async function (...args) {
        SubtleCrypto.prototype.digest = digest
        await new Promise((resolve) => { window.finishCheck = resolve })
        return digest.apply(this, args)
      }
    })
    await p.click('#backupRestore')
    await p.waitForFunction(() => !!window.finishCheck)
    await q.click('#recordR [type=submit]')
    await q.waitForSelector('.ecard')
    const edited = await browserStorage(q)
    await p.evaluate(() => window.finishCheck())
    await p.click('#backupRecheck')
    await p.locator('#historyMsg').filter({ hasText: '已重新核对' }).waitFor()
    await p.click('#backupChoices summary')
    assert.match(await p.innerText('#backupChoices'), /计算指纹期间的新材料/)
    assert.ok(await p.isDisabled('#backupRestore'))
    await p.keyboard.press('Escape')
    assert.deepEqual(await browserStorage(await open()), edited)
  })

  run('恢复预览后另两页换入不同备份再换回原文，早先的勾选仍然失效', async (open) => {
    const p = await open()
    await p.click(history)
    const original = studyBackup([first])
    await importFile(p, original)
    const start = await browserStorage(p)
    await importFile(p, studyBackup([variant(first, '早先勾选')]))
    await p.check('#backupChoices input')
    for (const row of [variant(first, '过渡记录'), first]) {
      const other = await open()
      await preview(other, [row])
      assert.match(await restore(other), /已恢复 1/)
    }
    const reverted = await browserStorage(p)
    assert.deepEqual(reverted.documents, start.documents)
    assert.match(await restore(p), /未恢复/)
    assert.deepEqual(await browserStorage(await open()), reverted)
  })

  run('读取备份时另一页确认保留删除结果，旧导入不能再补回，明确重选文件后允许恢复', async (open) => {
    const p = await open(seedLegacy, seedStudies(first))
    await p.click(history)
    await dropStudy(p)
    await startSlowImport(p)
    const old = await open(), keeper = await open()
    await old.evaluate(seedLegacy, seedStudies(variant(first, '旧页刚刚改过')))
    await keeper.click('#legacyReview')
    await keeper.click('#legacyKeep')
    await keeper.locator('#legacyState').filter({ hasText: '已保留新版' }).waitFor()
    const kept = await browserStorage(keeper)
    await p.evaluate(() => window.releaseFile())
    await p.locator('#historyMsg').filter({ hasText: /导入|重新选择/ }).waitFor()
    assert.match(await p.innerText('#historyMsg'), /没有导入/)
    assert.deepEqual(await browserStorage(await open()), kept)
    assert.match(await importFile(p, studyBackup()), /导入 1 份/)
    assert.deepEqual(await titles(open), [[first.uid, first.title]])
  })

  async function recheck(p) {
    await p.click('#backupRecheck')
    await p.locator('#historyMsg').filter({ hasText: '已重新核对' }).waitFor()
    assert.equal(await p.locator('#backupChoices input:checked').count(), 0)
  }

  run('多次重新核对始终覆盖原文件，前次已相同的研究再有修改也能发现', async (open) => {
    const p = await open(seedLegacy, seedStudies(first, second, third))
    const desired = [variant(first, '要恢复的第一份'), variant(second, '要恢复的第二份')]
    await preview(p, desired)
    const q = await open()
    await preview(q, [desired[0]])
    assert.match(await restore(q), /已恢复 1/)
    assert.match(await restore(p), /未恢复/)
    await recheck(p)
    await p.check('#backupChoices input')
    const r = await open()
    await preview(r, [variant(first, '第一份又有改动'), variant(second, '第二份又有改动')])
    assert.match(await restore(r), /已恢复 2/)
    const before = await browserStorage(r)
    assert.match(await restore(p), /未恢复/)
    await recheck(p)
    assert.equal(await p.locator('#backupChoices input').count(), 2)
    assert.deepEqual(await browserStorage(p), before)
    await p.locator('#backupChoices input').first().check()
    assert.match(await restore(p), /已恢复 1/)
    assert.deepEqual(await titles(open), [
      [first.uid, desired[0].title], [second.uid, '第二份又有改动'], [third.uid, third.title],
    ])
  })

  run('重新核对后他页再次替换和删除，下载备份读取已提交内容，不放宽旧确认', async (open) => {
    const p = await open(seedLegacy, seedStudies(first, second))
    await preview(p, [variant(first, '过期选择')])
    const q = await open()
    await preview(q, [variant(first, '第一次替换')])
    assert.match(await restore(q), /已恢复 1/)
    assert.match(await restore(p), /未恢复/)
    await recheck(p)
    await p.check('#backupChoices input')
    const r = await open()
    await preview(r, [variant(first, '第二次替换')])
    assert.match(await restore(r), /已恢复 1/)
    await r.locator('#mcontent [data-r=drop]').last().click()
    await r.click('#mcontent [data-r=dropOK]')
    await r.waitForFunction(() => document.querySelectorAll('#mcontent .summary').length === 1)
    const before = await browserStorage(r)
    const { records } = JSON.parse((await downloadBackup(p)).buffer)
    assert.deepEqual(records.map(({ uid, title }) => [uid, title]), [[first.uid, '第二次替换']])
    assert.match(await restore(p), /未恢复/)
    assert.deepEqual(await browserStorage(await open()), before)
  })

  run('下载排在修改和删除之间，文件完整反映前一次提交，再下载只含剩余记录', async (open) => {
    const p = await open(seedLegacy, seedStudies(first, second))
    const writer = await open(), remover = await open()
    await preview(p, [variant(first, '待核对的版本')])
    await preview(writer, [variant(first, '排在下载前的版本')])
    await remover.click(history)
    await remover.locator('[data-r=drop]').last().click()
    const release = await browserStorage.holdWrites(p)
    const file = p.waitForEvent('download')
    try {
      await writer.click('#backupRestore')
      await writer.waitForSelector('html[data-saving]')
      await p.click('#mcontent [data-r=backup]')
      await p.waitForSelector('#mcontent [data-r=backup]:disabled')
      await remover.click('[data-r=dropOK]')
      await remover.waitForSelector('html[data-saving]')
    } finally {
      await release.evaluate((unlock) => unlock())
    }
    await remover.waitForFunction(() => document.querySelectorAll('#mcontent .summary').length === 1)
    const rows = (bytes) => JSON.parse(bytes).records.map(({ uid, title }) => [uid, title])
    const latest = [[first.uid, '排在下载前的版本']]
    assert.deepEqual(rows(fs.readFileSync(await (await file).path())), [...latest, [second.uid, second.title]])
    assert.deepEqual(rows((await downloadBackup(p)).buffer), latest)
    assert.match(await restore(p), /未恢复/)
    assert.deepEqual(await titles(open), latest)
  })

  run('下载读取中断可重试，清除过期副本入口且保留原核对结果', async (open) => {
    const p = await open(seedLegacy, seedStudies(first))
    await preview(p, [variant(first, '待确认')])
    const before = await p.innerText('#historyMsg')
    await p.evaluate((key) => {
      const get = IDBObjectStore.prototype.get
      IDBObjectStore.prototype.get = function (id) {
        const request = get.call(this, id)
        if (id === key) {
          IDBObjectStore.prototype.get = get
          request.addEventListener('success', () => this.transaction.abort())
        }
        return request
      }
    }, studies)
    await p.click('[data-r=backup]')
    await p.waitForSelector('#backupLocal')
    assert.equal(JSON.parse((await downloadBackup(p)).buffer).records[0].title, first.title)
    assert.equal(await p.locator('#backupLocal').count(), 0)
    assert.doesNotMatch(await p.innerText('#mcontent'), /未下载/)
    assert.equal(await p.innerText('#historyMsg'), before)
    assert.ok(await p.isChecked('#backupChoices input'))
    assert.match(await restore(p), /已恢复 1/)
  })

  async function changeField(page, text, field = 'proof') {
    await page.click('#plan [data-lab=edit]')
    await page.fill('#edit-' + field, text)
    await page.click('[data-lab=edited]')
    await page.waitForFunction(() => !document.documentElement.hasAttribute('data-saving'))
    assert.equal(await page.isVisible('#edit-' + field), false)
  }

  run('旧版同源验证笔记沿用原编号，另存新版不回写上一版研究', async (open) => {
    const [plan] = JSON.parse(legacy[ideas])
    plan.temp.proof = '旧观察'
    const ev = [{ id: 'E3', kind: 'note', via: '方案 · 验证笔记', text: plan.temp.proof, include: true }]
    const p = await open(seedLegacy, { [ideas]: JSON.stringify([plan]), ...seedStudies({ ...first, ev }) })
    await p.click(archive)
    await p.click('[data-lab=load]')
    await changeField(p, '校正旧观察')
    const saved = (await browserStorage(p)).documents
    assert.deepEqual(JSON.parse(saved[studies])[0].ev.map((e) => [e.id, e.kind, e.text, e.include]),
      [['E3', 'note', '校正旧观察', false]])
    await p.click('#plan [data-lab=edit]')
    await p.fill('#edit-name', '新版果茶')
    await p.fill('#edit-proof', '新版观察')
    await p.click('[data-lab=edited]')
    await p.waitForSelector('#modal', { state: 'hidden' })
    const fork = (await browserStorage(p)).documents
    assert.equal(fork[studies], saved[studies])
    assert.deepEqual(JSON.parse(fork[ideas]).map((x) => x.temp.proof), ['新版观察', '校正旧观察'])
  })

  run('两页保存相同方案修改只提交一次，后提交的页面能继续编辑', async (open) => {
    const p = await open(seedLegacy)
    const q = await open()
    for (const page of [p, q]) {
      await page.click(archive)
      await page.click('[data-lab=load]')
    }
    await changeField(p, '共同结论')
    const once = await browserStorage(p)
    assert.equal(JSON.parse(once.documents[ideas])[0].temp.proof, '共同结论')
    assert.deepEqual(JSON.parse(once.documents[studies])[0].ev.map((e) => e.text), ['共同结论'])
    await changeField(q, '共同结论')
    assert.deepEqual(await browserStorage(p), once)
    await changeField(q, '再次修订')
    const { documents } = await browserStorage(await open())
    assert.deepEqual(JSON.parse(documents[ideas]).map((row) => row.temp.proof), ['再次修订'])
  })

  run('创建页与重开页自动保存相同研究阶段只提交一次，重开页能继续修改', async (open) => {
    const p = await open()
    await p.click(research)
    await p.waitForSelector('#rDoc')
    const q = await open()
    await q.click(archive)
    await q.click('[data-lab=load]')
    await q.click(research)
    await q.waitForSelector('#rDoc')
    async function setStage(page, stage) {
      await page.selectOption('#rStage', stage)
      await page.waitForFunction(() => !document.documentElement.hasAttribute('data-saving'))
      assert.equal(await page.inputValue('#rStage'), stage)
      assert.equal(await page.innerText('#rSaved'), '已存本机')
    }
    await setStage(p, 'quick')
    const once = await browserStorage(p)
    assert.equal(JSON.parse(once.documents[studies])[0].stage, 'quick')
    await setStage(q, 'quick')
    assert.deepEqual(await browserStorage(p), once)
    await setStage(q, 'check')
    const { documents } = await browserStorage(await open())
    assert.deepEqual(JSON.parse(documents[studies]).map((row) => row.stage), ['check'])
  })

  run('方案编辑再改回原文，旧的删除确认仍然失效', async (open) => {
    const writer = await open(seedLegacy)
    await writer.click(archive)
    await writer.click('[data-lab=load]')
    await changeField(writer, '第一次计划', 'trial')
    const before = await browserStorage(writer)
    const stale = await open()
    await stale.click(archive)
    await stale.click('#mcontent [data-lab=forget]')
    await changeField(writer, '另一次修改', 'trial')
    await changeField(writer, '第一次计划', 'trial')
    const after = await browserStorage(writer)
    assert.deepEqual(after.documents, before.documents)
    await stale.click('#mcontent [data-lab=erase]')
    await stale.waitForFunction(() => !document.documentElement.hasAttribute('data-saving'))
    assert.equal(JSON.parse((await browserStorage(await open())).documents[ideas]).length, 1)
    assert.deepEqual(await browserStorage(stale), after)
  })

  run('初次导入连续中断，再试只补原先缺失的研究，跳过中途被删的编号', async (open) => {
    const p = await open(seedLegacy, seedStudies(first))
    const q = await open()
    await p.click(history)
    await q.click(history)
    const original = await browserStorage(p)
    await abortStudyWrite(p)
    assert.match(await importFile(p, studyBackup([first, second])), /没有导入/)
    assert.deepEqual(await browserStorage(p), original)
    assert.ok(await p.isVisible('#backupRetry'))
    await dropStudy(q)
    const removed = await browserStorage(q)
    for (let i = 0; i < 2; i++) {
      await abortStudyWrite(p)
      await p.click('#backupRetry')
      await p.locator('#historyMsg').filter({ hasText: '没有导入' }).waitFor()
      assert.deepEqual(await browserStorage(p), removed)
    }
    await p.click('#backupRetry')
    await p.locator('#historyMsg').filter({ hasText: '导入 1 份' }).waitFor()
    assert.match(await p.innerText('#historyMsg'), /已删除/)
    assert.deepEqual(await titles(open), [[second.uid, second.title]])
    const saved = await browserStorage(p)
    assert.ok(saved.marker[studies].removed.includes(first.uid))
    await recheck(p)
    assert.deepEqual(await browserStorage(p), saved)
  })

  run('重新核对连续中止再试，丢弃旧勾选，期间又被删除的研究不回填', async (open) => {
    const p = await open(seedLegacy, seedStudies(first, second))
    await preview(p, [variant(first, '备份甲'), variant(second, '备份乙')])
    const q = await open()
    await q.click(history)
    for (let i = 0; i < 2; i++) {
      const before = await browserStorage(p)
      await p.evaluate((key) => {
        const get = IDBObjectStore.prototype.get
        IDBObjectStore.prototype.get = function (id) {
          const request = get.call(this, id)
          if (id === key) {
            IDBObjectStore.prototype.get = get
            request.addEventListener('success', () => this.transaction.abort())
          }
          return request
        }
      }, studies)
      await p.click('#backupRecheck')
      await p.locator('#historyMsg').filter({ hasText: '未重新核对' }).waitFor()
      assert.equal(await p.locator('#backupChoices input:checked').count(), 0)
      assert.deepEqual(await browserStorage(p), before)
      if (!i) {
        await q.locator('[data-r=drop]').first().click()
        await q.click('[data-r=dropOK]')
        await q.waitForFunction(() => document.querySelectorAll('#mcontent .summary').length === 1)
      }
    }
    await recheck(p)
    assert.equal(await p.locator('#backupChoices input').count(), 1)
    await p.check('#backupChoices input')
    await dropStudy(q)
    const deleted = await browserStorage(q)
    assert.match(await restore(p), /未恢复/)
    for (let i = 0; i < 2; i++) {
      await recheck(p)
      assert.match(await p.innerText('#historyMsg'), /2 份已删除/)
      assert.equal(await p.locator('#backupChoices').count(), 0)
      assert.deepEqual(await browserStorage(p), deleted)
    }
    assert.deepEqual(await titles(open), [])
  })

  run('重新核对排队期间，先提交的替换应可见，后提交的删除使整批确认失效', async (open) => {
    const p = await open(seedLegacy, seedStudies(first, second))
    const writer = await open(), remover = await open()
    await preview(p, [variant(first, '甲的备份'), variant(second, '乙的备份')])
    await preview(writer, [variant(first, '排在前面的新版本')])
    await remover.click(history)
    await remover.locator('[data-r=drop]').last().click()
    const release = await browserStorage.holdWrites(p)
    try {
      // All three transactions are queued before the first one can read.
      await writer.click('#backupRestore')
      await writer.waitForSelector('html[data-saving]')
      await p.click('#backupRecheck')
      await p.waitForSelector('html[data-saving]')
      await remover.click('[data-r=dropOK]')
      await remover.waitForSelector('html[data-saving]')
    } finally {
      await release.evaluate((unlock) => unlock())
    }
    await writer.locator('#historyMsg').filter({ hasText: '已恢复 1' }).waitFor()
    await p.locator('#historyMsg').filter({ hasText: '已重新核对' }).waitFor()
    await remover.waitForFunction(() => document.querySelectorAll('#mcontent .summary').length === 1)
    await p.locator('#backupChoices summary').first().click()
    assert.match(await p.innerText('#backupChoices'), /排在前面的新版本/)
    assert.equal(await p.locator('#backupChoices input').count(), 2)
    const before = await browserStorage(remover)
    for (const box of await p.locator('#backupChoices input').all()) await box.check()
    assert.match(await restore(p), /未恢复/)
    await recheck(p)
    assert.equal(await p.locator('#backupChoices input').count(), 1)
    assert.deepEqual(await browserStorage(await open()), before)
    assert.deepEqual(await titles(open), [[first.uid, '排在前面的新版本']])
  })
}
