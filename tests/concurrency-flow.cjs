// Independent tabs in one fresh browser context share the same storage partition.
// Check the actual persisted result by opening the shipped app in another tab.
const { chromium } = require('playwright-core')
const { pathToFileURL } = require('node:url')
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')

const file = 'dist/新芽 xinya.html'
const http = 'http://127.0.0.1:17361/'
const html = fs.readFileSync(file, 'utf8')
  .replace('<head>', '<head><meta name="room-session" content="fixture">')
const executablePath = process.env.CHROME_PATH ||
  (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : '/usr/bin/google-chrome')
const archive = '.labtitle [data-lab=archive]'
const edit = '#plan [data-lab=edit]'
const edited = '[data-lab=edited]'
const research = '#basis [data-r=fromPlan]'
const history = '#basis [data-r=history]'
const submit = '#recordR [type=submit]'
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
  return async () => {
    const p = await context.newPage()
    await p.goto(url + '#lab')
    await p.waitForSelector('#idea')
    return p
  }
}
async function draft(p, product) {
  await p.fill('#idea', product)
  await p.press('#idea', 'Enter')
}
async function save(p) {
  await p.click('#plan [data-lab=save]')
  await p.locator('#plan [data-lab=save]').filter({ hasText: '更新方案' }).waitFor()
}
async function load(p, product) {
  await p.click(archive)
  await p.locator('#mcontent .summary').filter({ hasText: product }).locator('[data-lab=load]').click()
  await p.waitForSelector('#modal', { state: 'hidden' })
}
async function add(p, value) {
  await p.click('[data-r=add]')
  await p.fill('#recordR [name=text]', value)
  await p.fill('#recordR [name=via]', '访谈')
}
async function sameStudy(open) {
  const p = await open()
  await draft(p, '茶杯')
  await p.click(research)
  await p.waitForSelector('#rDoc')
  const q = await open()
  await load(q, '茶杯')
  await q.click(research)
  await q.waitForSelector('#rDoc')
  return [p, q]
}
async function together(pages, selector) {
  // Finish preparing every form before starting any of the writes.
  await Promise.all(pages.map((p) => p.waitForSelector(selector)))
  await Promise.all(pages.map((p) => p.evaluate((s) => document.querySelector(s).click(), selector)))
}

for (const url of [pathToFileURL(file).href, http]) {
  const run = (name, fn) => test((url === http ? '本机' : '离线') + ' · ' + name, async (t) => fn(await session(t, url)))

  run('并行新建方案、独立修改及重复保存后，重开仍各有一份', async (open) => {
    const products = ['香水', '茶杯', '雨伞']
    const pages = await Promise.all(products.map(async (q) => {
      const p = await open()
      await draft(p, q)
      return p
    }))
    await together(pages, '#plan [data-lab=save]')
    await Promise.all(pages.map((p) => p.locator('#plan [data-lab=save]').filter({ hasText: '更新方案' }).waitFor()))
    const reader = await open()
    await reader.click(archive)
    assert.equal(await reader.locator('#mcontent .summary').count(), products.length)
    await Promise.all(pages.map(async (p, i) => {
      await p.click(edit)
      await p.fill('#edit-name', products[i] + '改良款')
    }))
    await together(pages, edited)
    await Promise.all(pages.map((p) => p.waitForSelector('#modal', { state: 'hidden' })))
    await Promise.all(pages.map(async (p, i) => {
      await p.reload()
      await load(p, products[i])
      await p.click('#plan [data-lab=save]')
      await p.locator('#toast').filter({ hasText: '已保存' }).waitFor()
    }))
    await reader.reload()
    await reader.click(archive)
    const rows = reader.locator('#mcontent .summary')
    assert.equal(await rows.count(), products.length)
    for (const q of products) assert.equal(await rows.filter({ hasText: q + '改良款' }).count(), 1)
  })

  run('并行建立研究、添加证据，重开各方案后只看到自己的材料', async (open) => {
    const products = ['茶杯', '雨伞']
    const values = ['杯底观察', '伞架观察']
    const pages = await Promise.all(products.map(async (q) => {
      const p = await open()
      await draft(p, q)
      return p
    }))
    await together(pages, research)
    await Promise.all(pages.map((p, i) => add(p, values[i])))
    await together(pages, submit)
    await Promise.all(pages.map((p) => p.waitForSelector('.ecard')))
    const reader = await open()
    for (const [i, product] of products.entries()) {
      await load(reader, product)
      await reader.click(research)
      await reader.waitForSelector('#rDoc')
      assert.equal(await reader.locator('.ecard').count(), 1)
      assert.ok((await reader.innerText('.ecard')).includes(values[i]))
    }
    await reader.click(history)
    assert.equal(await reader.locator('#mcontent [data-r=open]').count(), products.length)
  })

  run('两页同时修改同一名称，只接受一次，冲突页保留未提交的输入', async (open) => {
    const p = await open()
    await draft(p, '茶杯')
    await save(p)
    const q = await open()
    await load(q, '茶杯')
    const pages = [p, q]
    const names = ['左手杯', '右手杯']
    await Promise.all(pages.map(async (page, i) => {
      await page.click(edit)
      await page.fill('#edit-name', names[i])
    }))
    await together(pages, edited)
    await Promise.all(pages.map((page) => page.waitForFunction(() =>
      !document.getElementById('modal').open || document.querySelector('#mcontent .rdError')?.textContent.trim())))
    const pending = await Promise.all(pages.map((page) => page.isVisible('#edit-name')))
    assert.equal(pending.filter(Boolean).length, 1)
    const loser = pending.indexOf(true)
    assert.equal(await pages[loser].inputValue('#edit-name'), names[loser])
    const reader = await open()
    await reader.click(archive)
    assert.equal(await reader.locator('#mcontent .summary').count(), 1)
    assert.ok((await reader.innerText('#mcontent')).includes(names[1 - loser]))
  })

  run('另一页已删除方案，旧编辑页不能把原稿写回来', async (open) => {
    const p = await open()
    await draft(p, '茶杯')
    await save(p)
    const q = await open()
    await load(q, '茶杯')
    await q.click(edit)
    await q.fill('#edit-name', '旧稿修改')
    await p.click(archive)
    await p.click('#mcontent [data-lab=forget]')
    await p.click('#mcontent [data-lab=erase]')
    await p.waitForSelector('#mcontent .empty')
    await q.click(edited)
    await q.locator('#mcontent .rdError').filter({ hasText: /未保存|冲突|删除|修改/ }).waitFor()
    const reader = await open()
    await reader.click(archive)
    assert.equal(await reader.locator('#mcontent .summary').count(), 0)
  })

  run('同一方案另一页已修改，提交小试数据失败时证据和成本也应保持原状', async (open) => {
    const p = await open()
    await draft(p, '茶杯')
    await p.click(research)
    await p.click('#req [data-r=tolab]')
    await p.click('[data-lab=experiment]')
    const inputs = p.locator('.expinputs input')
    await inputs.nth(4).fill('65')
    await inputs.nth(5).fill('18')
    const q = await open()
    await load(q, '茶杯')
    await q.click(edit)
    await q.fill('#edit-proof', '已复核本周记录')
    await q.click(edited)
    await q.waitForSelector('#modal', { state: 'hidden' })
    await p.click('[data-lab=applydata]')
    await p.locator('#numbers').filter({ hasText: /未保存|冲突|另一页面|已修改/ }).waitFor()
    assert.equal(await inputs.nth(4).inputValue(), '65')
    const reader = await open()
    await load(reader, '茶杯')
    assert.match(await reader.innerText('#plan'), /已复核本周记录/)
    assert.equal(await reader.locator('#plan .edata').count(), 0)
    await reader.click(research)
    await reader.waitForSelector('#rDoc')
    assert.equal(await reader.locator('.ecard').count(), 0)
    await reader.click('#rNav [data-rkey=cost]')
    assert.equal(await reader.inputValue('#rNumbers [name=revenue]'), '')
    assert.equal(await reader.inputValue('#rNumbers [name=variable]'), '')
  })

  run('同一方案首次同时开启研究，历史依据中只有一份且仍能打开', async (open) => {
    const p = await open()
    await draft(p, '茶杯')
    await save(p)
    await p.reload()
    const q = await open()
    const pages = [p, q]
    await Promise.all(pages.map((page) => load(page, '茶杯')))
    await together(pages, research)
    await Promise.all(pages.map((page) => page.waitForFunction(() =>
      document.getElementById('rDoc') || document.getElementById('toast').textContent.trim())))
    const reader = await open()
    await reader.click(history)
    assert.equal(await reader.locator('#mcontent [data-r=open]').count(), 1)
    await reader.click('#mcontent [data-r=open]')
    await reader.waitForSelector('#rDoc')
    await reader.click(archive)
    assert.equal(await reader.locator('#mcontent .summary').count(), 1)
  })

  run('同时给同一份研究提交两条材料，冲突的表单保留原文', async (open) => {
    const pages = await sameStudy(open)
    const labels = ['杯底观察', '杯沿观察']
    await Promise.all(pages.map((page, i) => add(page, labels[i])))
    await together(pages, submit)
    await Promise.all(pages.map((page) => page.waitForFunction(() =>
      !document.getElementById('modal').open || /另一页|冲突/.test(document.getElementById('eHint').textContent))))
    const pending = await Promise.all(pages.map((page) => page.isVisible('#recordR')))
    assert.equal(pending.filter(Boolean).length, 1)
    const loser = pending.indexOf(true)
    assert.equal(await pages[loser].inputValue('#recordR [name=text]'), labels[loser])
    const reader = await open()
    await load(reader, '茶杯')
    await reader.click(research)
    await reader.waitForSelector('#rDoc')
    assert.equal(await reader.locator('.ecard').count(), 1)
    assert.ok((await reader.innerText('.ecard')).includes(labels[1 - loser]))
  })

  run('一页删除研究，另一页不能写回旧材料，原方案仍可重新建立研究', async (open) => {
    const [p, q] = await sameStudy(open)
    await add(q, '杯底观察')
    await p.click(history)
    await p.click('[data-r=drop]')
    await p.click('[data-r=dropOK]')
    await p.waitForSelector('[data-r=dropOK]', { state: 'hidden' })
    await q.click(submit)
    await q.locator('#eHint').filter({ hasText: /另一页|冲突|删除/ }).waitFor()
    assert.equal(await q.inputValue('#recordR [name=text]'), '杯底观察')
    const reader = await open()
    await reader.click(history)
    assert.equal(await reader.locator('#mcontent [data-r=open]').count(), 0)
    await reader.keyboard.press('Escape')
    await load(reader, '茶杯')
    await reader.click(research)
    await reader.waitForSelector('#rDoc')
    assert.equal(await reader.locator('.ecard').count(), 0)
  })

  run('同页连点保存、连续提交表单，重开只有一份方案和一条证据', async (open) => {
    const p = await open()
    await draft(p, '茶杯')
    // Dispatch both events in one task, before IndexedDB can complete the first write.
    const button = p.locator('#plan [data-lab=save]')
    await button.evaluate((el) => {
      el.click()
      el.click()
    })
    await button.filter({ hasText: '更新方案' }).waitFor()
    await p.click(research)
    await add(p, '杯沿观察')
    await p.locator('#recordR').evaluate((form) => {
      form.requestSubmit()
      form.requestSubmit()
    })
    await p.waitForSelector('#modal', { state: 'hidden' })
    await p.waitForSelector('.ecard')
    const reader = await open()
    await reader.click(archive)
    assert.equal(await reader.locator('#mcontent .summary').count(), 1)
    await reader.click('#mcontent [data-lab=load]')
    await reader.click(research)
    await reader.waitForSelector('#rDoc')
    assert.equal(await reader.locator('.ecard').count(), 1)
    assert.match(await reader.innerText('.ecard'), /杯沿观察/)
  })

  run('编辑金额后直接点击返回，失焦保存不吞掉导航，重开仍有金额', async (open) => {
    const p = await open()
    const cost = '#basis [data-rkey=cost]'
    const revenue = '#rNumbers [name=revenue]'
    await draft(p, '茶杯')
    await p.click(cost)
    await p.fill(revenue, '68')
    // The click itself blurs the input and triggers the save.
    await p.locator('#req [data-r=tolab]').first().click()
    await p.waitForSelector('#req', { state: 'hidden' })
    const reader = await open()
    await load(reader, '茶杯')
    await reader.click(cost)
    assert.equal(await reader.inputValue(revenue), '68')
  })
  run('旧页独立保存后直接打开合并来的方案，沿用同一份研究和证据', async (open) => {
    const [writer, stale] = await Promise.all([open(), open()])
    await draft(writer, '折叠雨伞')
    await writer.click(research)
    await add(writer, '在地铁上收伞')
    await writer.click(submit)
    await writer.waitForSelector('.ecard')
    await draft(stale, '咖啡杯')
    await save(stale)
    await load(stale, '折叠雨伞')
    await stale.click(research)
    await stale.waitForSelector('#rDoc')
    assert.equal(await stale.locator('.ecard').count(), 1)
    assert.match(await stale.innerText('.ecard'), /在地铁上收伞/)
    const reader = await open()
    await reader.click(history)
    assert.equal(await reader.locator('#mcontent [data-r=open]').count(), 1)
  })
}
