// Upgrade actual v1 through v7 databases in Chrome. The fixture tab represents an older
// page on the same origin, with its own connection and localStorage writes.
const { chromium } = require('playwright-core')
const { test, before, after } = require('node:test')
const { createHash } = require('node:crypto')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const browserStorage = require('./browser-storage.cjs')
const currentVersion = 8
const file = 'dist/新芽 xinya.html'
const url = 'http://127.0.0.1:17361/'
const html = fs.readFileSync(file, 'utf8')
  .replace('<head>', '<head><meta name="room-session" content="fixture">')
const executablePath = process.env.CHROME_PATH ||
  (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : '/usr/bin/google-chrome')
const ideas = 'category-room/ideas-v1'
const notes = 'category-room/v1'
const archive = '.labtitle [data-lab=archive]'
const save = '#plan [data-lab=save]'
const storageAlert = '#storageError[role=alert]'
const legacyAlert = '#legacyChanges[role=alert]'
const plans = (name) => JSON.stringify([{
  uid: 'v1plan', choice: '06A', temp: { name },
  brief: { q: '果茶', t: 'food', vals: Array(10).fill(''), focus: -1 },
}], null, 2)
const current = { [ideas]: plans('已存方案') }
const obsolete = { [ideas]: plans('过时方案') }
let browser
before(async () => { browser = await chromium.launch({ executablePath }) })
after(async () => browser.close())

async function session(t, documents = current, legacy = {}, hold = false) {
  const context = await browser.newContext()
  context.setDefaultTimeout(6000)
  const errors = []
  context.on('weberror', (e) => errors.push(e.error()))
  t.after(async () => {
    await context.close()
    assert.deepEqual(errors, [])
  })
  await context.route('**/*', (route) => {
    const address = route.request().url()
    if (address === url) return route.fulfill({ body: html, contentType: 'text/html' })
    if (address === url + 'old') return route.fulfill({ body: '<!doctype html>', contentType: 'text/html' })
    if (address === url + 'health') return route.fulfill({ json: { model: 'fixture' } })
    return route.abort()
  })
  const old = await context.newPage()
  await old.goto(url + 'old')
  await old.evaluate(({ documents, legacy, hold }) => new Promise((resolve, reject) => {
    for (const [key, raw] of Object.entries(legacy)) localStorage.setItem(key, raw)
    const request = indexedDB.open('xinya', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('documents')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction('documents', 'readwrite')
      const store = tx.objectStore('documents')
      for (const [key, raw] of Object.entries(documents)) store.put(raw, key)
      tx.onabort = () => reject(tx.error)
      tx.oncomplete = () => {
        if (hold) {
          db.onversionchange = (event) => { window.versions = [event.oldVersion, event.newVersion] }
          window.release = () => db.close()
        } else db.close()
        resolve()
      }
    }
  }), { documents, legacy, hold })
  async function open(init) {
    const page = await context.newPage()
    if (init) await page.addInitScript(init)
    await page.goto(url + '#lab')
    await page.waitForSelector('#idea')
    return page
  }
  return { old, open }
}

async function inspect(page) {
  const { documents, local: legacy } = await browserStorage(page)
  const version = await page.evaluate(async () =>
    (await indexedDB.databases()).find((db) => db.name === 'xinya').version)
  return { version, documents, legacy }
}

async function tryWrite(page) {
  await page.fill('#idea', '升级后的新方案')
  await page.press('#idea', 'Enter')
  await page.click(save)
}

async function assertReadOnly(page) {
  const alert = page.locator(storageAlert)
  await alert.waitFor()
  assert.match(await alert.innerText(), /只读/)
  await page.click('[data-page=matrix]')
  await page.click('[data-page=lab]')
  assert.ok(await alert.isVisible())
  assert.equal(await alert.count(), 1)
}

async function verifySave(page, old) {
  assert.equal(await page.isVisible(storageAlert), false)
  await tryWrite(page)
  await page.locator(save).filter({ hasText: '更新方案' }).waitFor()
  const { version, documents } = await inspect(old)
  assert.equal(version, currentVersion)
  assert.equal(JSON.parse(documents[ideas]).length, 2)
  assert.match(documents[ideas], /已存方案/)
  assert.match(documents[ideas], /升级后的新方案/)
}

async function recover(page, old) {
  await page.reload()
  await page.waitForSelector('#idea')
  await verifySave(page, old)
}

for (const version of [2, 3, 4, 5, 6, 7]) test('升级 v' + version + ' 后旧连接不能提交或重开，未核对的修改仍可合并且保留新版独有方案', async (t) => {
  const [base] = JSON.parse(current[ideas])
  const extra = { ...base, uid: 'v2plan', temp: { name: '新版独有方案' } }
  const documents = { [ideas]: JSON.stringify([base, extra]) }
  const legacy = { [ideas]: plans('旧页待核对的改名') }
  const { old, open } = await session(t, documents, legacy)
  const hash = (text) => createHash('sha256').update(text).digest('base64')
  const marker = {
    [ideas]: { hash: hash(current[ideas]), rows: [[base.uid, hash(JSON.stringify(base))]] },
    'category-room/req-1': { hash: null },
    [notes]: { hash: null },
    'category-room/llm-v1': { hash: null },
    'category-room/image-prefs-v1': { hash: null },
  }
  if (version >= 3) {
    marker[ideas].removed = ['deleted1']
    marker[ideas].replaced = [hash(plans('历史版本'))]
  }
  if (version >= 4) {
    marker.review = 9
    marker[ideas].generations = [[base.uid, 3], ['deleted1', 1]]
    marker['category-room/req-1'].generations = [['study1', 4]]
    marker['category-room/req-1'].removed = ['study1']
  }
  await old.evaluate(({ marker, version }) => new Promise((resolve, reject) => {
    const request = indexedDB.open('xinya', version)
    request.onupgradeneeded = () => request.result.createObjectStore('migration').put(marker, 'legacy')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => db.close()
      window.commitOld = () => db.transaction('migration', 'readwrite').objectStore('migration').put({}, 'legacy')
      resolve()
    }
  }), { marker, version })
  if (version >= 6) {
    const interrupted = await open(() => {
      const open = IDBFactory.prototype.open
      IDBFactory.prototype.open = function (...args) {
        const request = open.apply(this, args)
        request.addEventListener('upgradeneeded', () => request.transaction.abort())
        return request
      }
    })
    await assertReadOnly(interrupted)
    assert.deepEqual(await inspect(old), { version, documents, legacy })
    assert.deepEqual((await browserStorage(old)).marker, marker)
    await interrupted.close()
  }
  const page = await open()
  await page.waitForSelector(legacyAlert)
  assert.equal(await old.evaluate(() => {
    try { window.commitOld() } catch (e) { return e.name }
  }), 'InvalidStateError')
  assert.equal(await old.evaluate((version) => new Promise((resolve, reject) => {
    const request = indexedDB.open('xinya', version)
    request.onerror = () => resolve(request.error.name)
    request.onsuccess = () => reject(Error('旧版仍可写入'))
  }), version), 'VersionError')
  assert.deepEqual(await inspect(old), { version: currentVersion, documents, legacy })
  assert.deepEqual((await browserStorage(old)).marker, marker)
  await page.click('#legacyReview')
  await page.waitForSelector('#legacyMerge')
  assert.match(await page.innerText('#mcontent'), /旧页待核对的改名/)
  await page.click('#legacyMerge')
  await page.locator('#legacyState').filter({ hasText: '已合并' }).waitFor()
  const reader = await open()
  await reader.click(archive)
  assert.equal(await reader.isVisible(legacyAlert), false)
  const result = await inspect(old)
  assert.deepEqual(JSON.parse(result.documents[ideas]), [...JSON.parse(legacy[ideas]), extra])
  assert.deepEqual(result.legacy, legacy)
  if (version >= 4) {
    const latest = (await browserStorage(reader)).marker
    assert.equal(latest.review, marker.review + 1)
    assert.deepEqual(latest['category-room/req-1'], marker['category-room/req-1'])
    assert.deepEqual(latest[ideas].generations, [[base.uid, 4], ['deleted1', 1]])
  }
})

test('两页同时升级 v1，保留已存方案并提示旧存储冲突', async (t) => {
  const { open, old } = await session(t, current, obsolete)
  const pages = await Promise.all([open(), open()])
  for (const page of pages) {
    await page.waitForSelector(legacyAlert)
    assert.equal(await page.locator(storageAlert).count(), 0)
    await page.click(archive)
    assert.match(await page.innerText('#mcontent'), /已存方案/)
    assert.doesNotMatch(await page.innerText('#mcontent'), /过时方案/)
  }
  assert.deepEqual(await inspect(old), { version: currentVersion, documents: current, legacy: obsolete })
})

test('v1 已删方案不复活，旧页面后写的收藏也不会在刷新时重新导入', async (t) => {
  const deleted = { [ideas]: '[]' }
  const { open, old } = await session(t, deleted, obsolete)
  const page = await open()
  await page.waitForSelector(legacyAlert)
  const extra = JSON.stringify({ pins: ['06A'], saved: {} })
  await old.evaluate(([key, value]) => localStorage.setItem(key, value), [notes, extra])
  await page.reload()
  await page.waitForSelector(legacyAlert)
  await page.click(archive)
  assert.equal(await page.locator('#mcontent .summary').count(), 0)
  assert.deepEqual(await inspect(old), { version: currentVersion, documents: deleted, legacy: { ...obsolete, [notes]: extra } })
})

test('v1 中相同的旧快照不误报，升级后正常删除也不回填', async (t) => {
  const { open, old } = await session(t, current, current)
  const page = await open()
  await page.click(archive)
  await page.click('#mcontent [data-lab=forget]')
  await page.click('#mcontent [data-lab=erase]')
  await page.waitForSelector('#mcontent .empty')
  const reader = await open()
  await reader.click(archive)
  assert.equal(await reader.locator('#mcontent .summary').count(), 0)
  assert.equal(await reader.isVisible(legacyAlert), false)
  const state = await inspect(old)
  assert.deepEqual(JSON.parse(state.documents[ideas]), [])
  assert.deepEqual(state.legacy, current)
})

test('旧版资料损坏时可确认保留新版，同一差异不再提示，后续变更再次提醒', async (t) => {
  const damaged = { [ideas]: 'broken' }
  const { open, old } = await session(t, current, damaged)
  const page = await open()
  await page.click('#legacyReview')
  await page.waitForSelector('#legacyKeep')
  assert.equal(await page.isVisible('#legacyMerge'), false)
  await page.click('#legacyKeep')
  await page.locator('#legacyState').filter({ hasText: '已保留新版' }).waitFor()
  await page.waitForSelector(legacyAlert, { state: 'hidden' })
  await page.reload()
  await page.click(archive)
  assert.equal(await page.isVisible(legacyAlert), false)
  assert.deepEqual(await inspect(old), { version: currentVersion, documents: current, legacy: damaged })
  await old.evaluate(([key, raw]) => localStorage.setItem(key, raw), [ideas, obsolete[ideas]])
  await page.waitForSelector(legacyAlert)
  assert.deepEqual((await inspect(old)).documents, current)
})

test('旧标签页阻塞升级时提示只读，释放连接后刷新能继续保存', async (t) => {
  const { open, old } = await session(t, current, {}, true)
  const page = await open()
  await assertReadOnly(page)
  assert.deepEqual(await old.evaluate(() => window.versions), [1, currentVersion])
  await old.evaluate(() => window.release())
  // A blocked request can still resume. It must not migrate in the background.
  assert.deepEqual(await inspect(old), { version: 1, documents: current, legacy: {} })
  await recover(page, old)
})

test('排在受阻升级之后的页面显示等待提示，释放旧连接后自动可用', async (t) => {
  const { open, old } = await session(t, current, {}, true)
  const first = await open()
  await first.waitForSelector(storageAlert)
  // Chrome sends "blocked" to the first upgrade request only. This new page
  // has not reached its upgrade callback and must wait for the earlier one.
  const queued = await old.context().newPage()
  await queued.goto(url + '#lab')
  const waiting = queued.locator('#storageWaiting[role=status]')
  await waiting.waitFor()
  assert.equal(await queued.isVisible(storageAlert), false)
  await old.evaluate(() => window.release())
  await queued.waitForSelector('#idea')
  await waiting.waitFor({ state: 'hidden' })
  await verifySave(queued, old)
})

test('写入迁移标记时事务中止，数据库仍为 v1，刷新可安全重试', async (t) => {
  const { open, old } = await session(t)
  const page = await open(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      const request = put.apply(this, args)
      if (this.name === 'migration' && !sessionStorage.getItem('interrupted')) {
        sessionStorage.setItem('interrupted', '1')
        this.transaction.abort()
      }
      return request
    }
  })
  await assertReadOnly(page)
  assert.equal(await page.evaluate(() => sessionStorage.getItem('interrupted')), '1')
  assert.deepEqual(await inspect(old), { version: 1, documents: current, legacy: {} })
  await recover(page, old)
})

async function interruptUpgrade(old) {
  await old.evaluate((nextVersion) => new Promise((resolve, reject) => {
    const request = indexedDB.open('xinya', nextVersion)
    request.onblocked = () => reject(Error('旧页面未释放连接'))
    request.onupgradeneeded = () => request.transaction.abort()
    request.onerror = () => request.error.name === 'AbortError' ? resolve() : reject(request.error)
    request.onsuccess = () => reject(Error('应中止升级'))
  }), currentVersion + 1)
}

test('升级中断后旧窗口无法重新核对或恢复，只能主动下载标为过期的本页副本', async (t) => {
  const key = 'category-room/req-1'
  const study = { uid: 'study1', title: '原研究', kind: 'goods', stage: 'blind', ev: [] }
  const { open, old } = await session(t, { [key]: JSON.stringify([study]) }, {})
  const p = await open()
  const before = await browserStorage(old)
  const file = {
    name: '备份.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'pinlei-req-1', records: [{ ...study, title: '过期替换' }] })),
  }
  await p.click('#basis [data-r=history]')
  await p.setInputFiles('#restoreFile', file)
  await p.check('#backupChoices input')
  await interruptUpgrade(old)
  await p.click('#backupRestore')
  await p.locator('#historyMsg').filter({ hasText: '只读' }).waitFor()
  await p.click('#backupRecheck')
  await p.locator('#historyMsg').filter({ hasText: '未重新核对' }).waitFor()
  assert.equal(await p.locator('#backupRestore').count(), 0)
  const downloads = []
  p.on('download', (file) => downloads.push(file))
  await p.click('[data-r=backup]')
  await p.waitForSelector('#backupLocal')
  assert.equal(downloads.length, 0)
  const [copy] = await Promise.all([p.waitForEvent('download'), p.click('#backupLocal')])
  assert.match(copy.suggestedFilename(), /可能过期/)
  assert.equal(JSON.parse(fs.readFileSync(await copy.path(), 'utf8')).records[0].title, study.title)
  await p.setInputFiles('#restoreFile', file)
  await p.locator('#historyMsg').filter({ hasText: '无法读取最新记录' }).waitFor()
  assert.deepEqual(await browserStorage(old), before)
})

test('收到更高版本的升级请求后释放连接，即使对方回滚也持续提示只读', async (t) => {
  const { open, old } = await session(t)
  const page = await open()
  await interruptUpgrade(old)
  await assertReadOnly(page)
  await tryWrite(page)
  await page.locator('#toast').filter({ hasText: /只读|未保存|失败/ }).waitFor()
  assert.deepEqual((await inspect(old)).documents, current)
  await recover(page, old)
})

test('连接失效后保存失败时提示只读，刷新恢复且原数据完整', async (t) => {
  const { open, old } = await session(t)
  const page = await open(() => {
    // A normal close() does not dispatch a close event. The first attempted
    // transaction must handle the resulting InvalidStateError.
    const native = IDBFactory.prototype.open
    IDBFactory.prototype.open = function (...args) {
      const request = native.apply(this, args)
      if (args[0] === 'xinya') request.addEventListener('success', () => {
        window.disconnect = () => request.result.close()
      })
      return request
    }
  })
  await page.evaluate(() => window.disconnect())
  await tryWrite(page)
  await assertReadOnly(page)
  assert.deepEqual((await inspect(old)).documents, current)
  await recover(page, old)
})
