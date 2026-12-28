// Real browser writes, delayed locally. Every model response is a fixture.
const { chromium } = require('playwright-core')
const { test, before, after } = require('node:test')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const browserStorage = require('./browser-storage.cjs')

const html = fs.readFileSync('dist/新芽 xinya.html', 'utf8')
  .replace('<head>', '<head><meta name="room-session" content="fixture">')
const executablePath = process.env.CHROME_PATH || (process.platform === 'darwin'
  ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  : '/usr/bin/google-chrome')
const save = '#plan [data-lab=save]'
const research = '#basis [data-r=fromPlan]'
const history = '#basis [data-r=history]'
const plansKey = 'category-room/ideas-v1'
const studiesKey = 'category-room/req-1'
let browser
before(async () => { browser = await chromium.launch({ executablePath }) })
after(async () => browser.close())

async function session(t, reply) {
  const context = await browser.newContext()
  const errors = []
  context.on('weberror', (e) => errors.push(e.error()))
  context.setDefaultTimeout(5000)
  t.after(async () => {
    await context.close()
    assert.deepEqual(errors, [])
  })
  await context.route('**/*', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/') return route.fulfill({ body: html, contentType: 'text/html' })
    if (path === '/health') return route.fulfill({ json: { model: 'fixture' } })
    return reply ? reply(route, path) : route.abort()
  })
  return async () => {
    const page = await context.newPage()
    await page.goto('http://127.0.0.1:17361/#lab')
    await page.waitForSelector('#idea')
    return page
  }
}

async function createStudy(p, name) {
  await p.fill('#idea', name)
  await p.press('#idea', 'Enter')
  await p.click(research)
  await p.waitForSelector('#rDoc')
  await p.waitForSelector('html:not([data-saving])')
}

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
  }, studiesKey)
}

async function backupRecords(p) {
  const download = p.waitForEvent('download')
  await p.click('[data-r=backup]')
  return JSON.parse(fs.readFileSync(await (await download).path(), 'utf8')).records
}

async function importRecords(p, records) {
  await p.setInputFiles('#restoreFile', {
    name: '研究.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'pinlei-req-1', records })),
  })
}

for (const action of [save, research]) {
  test((action === save ? '保存方案' : '建立研究') + '期间切换产品，迟到的提交不接管新草稿', async (t) => {
    const open = await session(t)
    const [p, other] = await Promise.all([open(), open()])
    await p.fill('#idea', '茶杯')
    await p.press('#idea', 'Enter')
    const release = await browserStorage.holdWrites(other)
    try {
      await p.click(action)
      await p.waitForSelector('html[data-saving]')
      await p.fill('#idea', '雨伞')
      await p.selectOption('#focus', '1')
      assert.match(await p.innerText('#basis'), /雨伞/)
    } finally {
      await release.evaluate((unlock) => unlock())
    }
    await p.waitForSelector('html:not([data-saving])')
    await p.click(save)
    await p.waitForSelector('html:not([data-saving])')
    const { documents } = await browserStorage(other)
    const plans = JSON.parse(documents[plansKey])
    assert.deepEqual(plans.map((row) => row.brief.q).sort(), ['茶杯', '雨伞'])
    assert.equal(plans.find((row) => row.brief.q === '雨伞').temp.review, undefined)
    if (action === research) {
      const [study] = JSON.parse(documents[studiesKey])
      assert.equal(study.q, '茶杯')
      assert.equal(plans.find((row) => row.brief.q === '茶杯').temp.review, study.uid)
    }
  })
}

const analyses = [
  { path: '/analyze', button: '.askAI', text: '访谈分析建议', count: 6, key: 'ai' },
  { path: '/market', button: '#runMarket', text: '渠道对比建议', count: 4, key: 'marketAI' },
]
for (const failed of analyses) {
  test(failed.path + ' 失败可导出，其他提交不代为保存，重试才替换草稿', async (t) => {
    const other = analyses.find((item) => item !== failed)
    const release = {}
    const delayed = {}
    for (const { path } of analyses)
      delayed[path] = new Promise((resolve) => { release[path] = resolve })
    let retry = false
    const open = await session(t, async (route, path) => {
      const item = analyses.find((item) => item.path === path)
      if (!item) return route.abort()
      await delayed[path]
      const texts = Array(item.count).fill(retry ? '重新分析结果' : item.text)
      return route.fulfill({ json: { texts, model: 'fixture', used: [] } })
    })
    const p = await open()
    await p.fill('#idea', '茶杯')
    await p.press('#idea', 'Enter')
    await p.click(research)
    for (const { path, button } of analyses) {
      const request = p.waitForRequest('**' + path)
      await p.click(button)
      await request
    }
    await abortStudyWrite(p)
    release[failed.path]()
    await p.locator('#rSaved').filter({ hasText: '未保存' }).waitFor()
    assert.ok(!(await browserStorage(p)).documents[studiesKey].includes(failed.text))
    release[other.path]()
    await p.locator('#rDoc').filter({ hasText: other.text }).waitFor()
    assert.match(await p.innerText('#rSaved'), /未保存/)
    const download = p.waitForEvent('download')
    await p.click('#req [data-r=export]')
    const report = fs.readFileSync(await (await download).path(), 'utf8')
    for (const { text } of analyses) assert.ok(report.includes(text))
    await p.fill('#idea', '雨伞')
    await p.press('#idea', 'Enter')
    await p.click(research)
    await p.waitForSelector('#rDoc')
    const rows = JSON.parse((await browserStorage(p)).documents[studiesKey])
    assert.equal(rows.length, 2)
    const original = rows.find((row) => row.q === '茶杯')
    assert.equal(original[other.key].texts[0], other.text)
    assert.equal(original[failed.key], undefined)
    assert.doesNotMatch(JSON.stringify(rows.find((row) => row.q === '雨伞')), /访谈分析建议|渠道对比建议/)

    await p.click(history)
    const records = await backupRecords(p)
    assert.equal(records.find((row) => row.uid === original.uid)[failed.key].texts[0], failed.text)
    await p.click('#modal [data-r=open][data-rkey="' + original.uid + '"]')
    retry = true
    await p.click(failed.button)
    await p.locator('#rDoc').filter({ hasText: '重新分析结果' }).waitFor()
    assert.equal(await p.innerText('#rSaved'), '已存本机')
    const updated = JSON.parse((await browserStorage(p)).documents[studiesKey]).find((row) => row.uid === original.uid)
    assert.equal(updated[failed.key].texts[0], '重新分析结果')
    assert.equal(updated[other.key].texts[0], other.text)
  })
}

for (const addAnother of [false, true]) {
  const scenario = addAnother ? '另页还新增研究' : '整份数据原样恢复'
  test('删除后恢复同一研究，保存其他研究不能把旧分析草稿混入备份 · ' + scenario, async (t) => {
    const draft = '删除前未保存的分析'
    const open = await session(t, (route, path) => {
      if (path !== '/analyze') return route.abort()
      return route.fulfill({ json: { texts: Array(6).fill(draft), model: 'fixture', used: [] } })
    })
    const p = await open()
    // Import first so the restored record also has the exact same serialized form.
    await p.click(history)
    await importRecords(p, [{ uid: 'study1', q: '茶杯', title: '茶杯', ev: [], stage: 'blind', kind: 'goods' }])
    await p.locator('#historyMsg').filter({ hasText: '导入 1 份' }).waitFor()
    await p.click('[data-r=open]')
    await abortStudyWrite(p)
    await p.click('.askAI')
    await p.locator('#rSaved').filter({ hasText: '未保存' }).waitFor()
    await createStudy(p, '雨伞')
    await p.click(history)
    const tea = (rows) => rows.find((row) => row.uid === 'study1')
    assert.equal(tea(await backupRecords(p)).ai.texts[0], draft)

    const q = await open()
    await q.click(history)
    const saved = await backupRecords(q)
    assert.equal(tea(saved).ai, undefined)
    const before = (await browserStorage(q)).documents[studiesKey]
    await q.click('[data-r=drop][data-rkey=study1]')
    await q.click('[data-r=dropOK]')
    await q.locator('[data-r=open][data-rkey=study1]').waitFor({ state: 'detached' })
    await importRecords(q, saved)
    await q.locator('#historyMsg').filter({ hasText: '导入 1 份' }).waitFor()
    assert.equal((await browserStorage(q)).documents[studiesKey], before)
    if (addAnother) {
      await q.keyboard.press('Escape')
      await createStudy(q, '背包')
    }

    assert.deepEqual(tea(await backupRecords(p)), tea(saved))
    await p.keyboard.press('Escape')
    await p.selectOption('#rStage', 'quick')
    await p.waitForSelector('html:not([data-saving])')
    await p.click(history)
    const records = await backupRecords(p)
    assert.equal(records.length, addAnother ? 3 : 2)
    assert.equal(records.find((row) => row.q === '雨伞').stage, 'quick')
    assert.deepEqual(tea(records), tea(saved))
  })
}

test('初始没有研究的页面也能下载另一页刚保存的研究', async (t) => {
  const open = await session(t)
  const [p, q] = await Promise.all([open(), open()])
  await createStudy(q, '茶杯')
  await p.click(history)
  assert.ok(await p.isVisible('[data-r=backup]'))
  assert.deepEqual((await backupRecords(p)).map((row) => row.q), ['茶杯'])
})

test('多份小文件合成的大备份可以完整恢复，等待读取时被删除的研究不会意外补回', async (t) => {
  const open = await session(t)
  const p = await open()
  await p.click(history)
  const ev = Array.from({ length: 800 }, (_, i) => ({ id: 'E' + (i + 1), kind: 'note', text: '茶'.repeat(1800) }))
  for (const uid of ['study1', 'study2']) {
    await importRecords(p, [{ uid, title: uid, kind: 'goods', stage: 'blind', ev }])
    await p.waitForSelector('[data-r=drop][data-rkey=' + uid + ']')
  }
  const [download] = await Promise.all([p.waitForEvent('download'), p.click('[data-r=backup]')])
  const file = await download.path()
  assert.ok(fs.statSync(file).size > 8 * 1024 * 1024)
  const target = await session(t)
  const q = await target()
  await q.click(history)
  await q.setInputFiles('#restoreFile', file)
  await q.click('#readLargeBackup')
  await q.locator('#historyMsg').filter({ hasText: '导入 2 份' }).waitFor()
  const original = (await browserStorage(p)).documents[studiesKey]
  assert.equal((await browserStorage(q)).documents[studiesKey], original)
  await q.setInputFiles('#restoreFile', file)
  await q.waitForSelector('#readLargeBackup')
  const remover = await target()
  await remover.click(history)
  await remover.click('[data-r=drop][data-rkey=study2]')
  await remover.click('[data-r=dropOK]')
  await remover.locator('[data-r=open][data-rkey=study2]').waitFor({ state: 'detached' })
  await q.click('#readLargeBackup')
  await q.locator('#historyMsg').filter({ hasText: '已删除' }).waitFor()
  assert.deepEqual(JSON.parse((await browserStorage(q)).documents[studiesKey]).map((r) => r.uid), ['study1'])
})

test('研究移除确认打开时，后台保存其他研究不能授权删除另一页刚恢复的版本', async (t) => {
  let release
  const gate = new Promise((resolve) => { release = resolve })
  const open = await session(t, async (route, path) => {
    if (path !== '/analyze') return route.abort()
    await gate
    return route.fulfill({ json: { texts: Array(6).fill('本页分析已完成'), model: 'fixture', used: [] } })
  })
  const p = await open()
  for (const name of ['原来的茶杯', '雨伞']) await createStudy(p, name)
  const [current, target] = JSON.parse((await browserStorage(p)).documents[studiesKey])
  assert.equal(target.q, '原来的茶杯')
  const request = p.waitForRequest('**/analyze')
  await p.click('.askAI')
  await request
  await p.click(history)
  await p.click('[data-r=drop][data-rkey="' + target.uid + '"]')
  const q = await open()
  await q.click(history)
  await importRecords(q, [{ ...target, title: '刚恢复的茶杯' }])
  await q.check('#backupChoices input')
  await q.click('#backupRestore')
  await q.locator('#historyMsg').filter({ hasText: '已恢复 1' }).waitFor()
  release()
  await p.locator('#rDoc').filter({ hasText: '本页分析已完成' }).waitFor()
  const before = await browserStorage(p)
  const saved = JSON.parse(before.documents[studiesKey])
  assert.equal(saved.find((r) => r.uid === current.uid).ai.texts[0], '本页分析已完成')
  assert.equal(saved.find((r) => r.uid === target.uid).title, '刚恢复的茶杯')
  await p.click('#mcontent [data-r=dropOK]')
  await p.waitForFunction(() => !document.documentElement.hasAttribute('data-saving'))
  const latest = await browserStorage(await open())
  assert.equal(JSON.parse(latest.documents[studiesKey]).length, 2)
  assert.deepEqual(latest.documents, before.documents)
  assert.deepEqual(latest.marker, before.marker)
  assert.match(await p.innerText('#historyMsg'), /已变化|刷新|重新核对/)
})
