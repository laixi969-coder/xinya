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

    await p.click('#basis [data-r=history]')
    const backup = p.waitForEvent('download')
    await p.click('[data-r=backup]')
    const { records } = JSON.parse(fs.readFileSync(await (await backup).path(), 'utf8'))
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

test('研究移除确认打开时，后台保存其他研究不能授权删除另一页刚恢复的版本', async (t) => {
  let release
  const gate = new Promise((resolve) => { release = resolve })
  const open = await session(t, async (route, path) => {
    if (path !== '/analyze') return route.abort()
    await gate
    return route.fulfill({ json: { texts: Array(6).fill('本页分析已完成'), model: 'fixture', used: [] } })
  })
  const p = await open()
  for (const name of ['原来的茶杯', '雨伞']) {
    await p.fill('#idea', name)
    await p.press('#idea', 'Enter')
    await p.click(research)
    await p.waitForSelector('#rDoc')
    await p.waitForFunction(() => !document.documentElement.hasAttribute('data-saving'))
  }
  const [current, target] = JSON.parse((await browserStorage(p)).documents[studiesKey])
  assert.equal(target.q, '原来的茶杯')
  const request = p.waitForRequest('**/analyze')
  await p.click('.askAI')
  await request
  await p.click('#basis [data-r=history]')
  await p.click('[data-r=drop][data-rkey="' + target.uid + '"]')
  const q = await open()
  await q.click('#basis [data-r=history]')
  await q.setInputFiles('#restoreFile', {
    name: '替换.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'pinlei-req-1', records: [{ ...target, title: '刚恢复的茶杯' }] })),
  })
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
