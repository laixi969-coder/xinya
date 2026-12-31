// Walk the offline artifact without a model, a server, or a pre-seeded business plan.
const { chromium } = require('playwright-core')
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { pathToFileURL } = require('node:url')
const executablePath =
  process.env.CHROME_PATH ||
  (process.platform === 'darwin'
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : '/usr/bin/google-chrome')
let browser
before(async () => {
  browser = await chromium.launch({ executablePath })
})
after(async () => browser.close())

const route = (i) => '[data-business-route="' + i + '"]'
const choose = (i) => route(i) + ' [data-mix=route]'
const input = (i, k) => '[data-i="' + i + '"][data-field=' + k + ']'
const business = '[data-mix=mode][data-value=business]'
const price = (i) => route(i) + ' [data-net]'
async function lab(t, width) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, offline: true })
  const p = await ctx.newPage()
  p.setDefaultTimeout(5000)
  const errors = []
  ctx.on('weberror', (e) => errors.push(e.error().message))
  t.after(async () => {
    await ctx.close()
    assert.deepEqual(errors, [])
  })
  const click = async (sel) => {
    await p.locator(sel).first().click()
    await p.locator('html:not([data-saving])').waitFor({ state: 'attached' })
  }
  const enter = async (q) => {
    await p.fill('#idea', q)
    await p.press('#idea', 'Enter')
  }
  const fits = async () =>
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'width ' + width)
  const open = async (word) => {
    await p.reload()
    await click('.labtitle [data-lab=archive]')
    await p.locator('.summary').filter({ hasText: word }).first().locator('[data-lab=load]').click()
  }
  await p.goto(pathToFileURL('dist/新芽 xinya.html').href)
  await enter('酸奶')
  return { p, click, enter, fits, open }
}
async function preview(p, click, kind, rows) {
  await click('[data-receipt=' + kind + ']')
  const text = await p.inputValue('#receiptInput')
  await p.fill('#receiptInput', text.trim() + '\n' + rows)
  await click('#receiptForm [type=submit]')
  assert.equal(await p.innerText('#receiptForm .rdError'), '')
  return p.innerText('#receiptPreview')
}
for (const width of [1360, 390])
  test('报价、试销、修正与改判联动，重导幂等，重载与导出 ' + width, async (t) => {
    const { p, click, fits, open } = await lab(t, width)
    const nav = (k) => click('#rdNav [data-rd=' + k + ']')
    const apply = async () => {
      await click('#receiptForm [type=submit]')
      await p.locator('#modal').waitFor({ state: 'hidden' })
    }
    await nav('landscape')
    const date = new Date().toLocaleDateString('sv-SE')
    const quote = date + ',模拟甲店,同类,写字楼集中预订,杯,8.5,"酸奶,单杯",'
    assert.match(await preview(p, click, 'market', quote), /新增 1/)
    await apply()
    await nav('design')
    assert.match(await p.innerText('#marketStrip'), /C 高于样本/)
    await click('.bizEdit summary')
    await p.fill(input(2, 'volume'), '68')
    await click(choose(2))
    await nav('sales')
    const csv = fs.readFileSync('docs/market-validation.md', 'utf8').split('```csv\n')[1].split('```')[0]
    const [header, row] = csv.trim().split('\n')
    if (width === 1360) {
      await click('[data-receipt=sales]')
      const [template] = await Promise.all([p.waitForEvent('download'), click('#receiptTemplate')])
      assert.equal(fs.readFileSync(await template.path(), 'utf8').trim(), header)
      await p.setInputFiles('#receiptFile', {
        name: '销售台账.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from('\uFEFF' + csv),
      })
      await p.waitForFunction((line) => document.getElementById('receiptInput').value.includes(line), row)
      await click('#receiptForm [type=submit]')
      assert.match(await p.innerText('#receiptPreview'), /162.00/)
    } else assert.match(await preview(p, click, 'sales', row), /162.00/)
    await apply()
    await fits()
    assert.match(await p.innerText('.revision'), /182.00[\s\S]*162.00[\s\S]*超过 A 需 73杯/)
    assert.match(await p.innerText('.cohortPanel'), /20 \/ 60/)
    assert.match(await preview(p, click, 'sales', row), /没有变更/)
    await click('#modal [data-act=close]')
    await nav('design')
    await click(business)
    assert.equal(await p.innerText(price(2)), '¥162.00')
    assert.match(await p.innerText(route(2)), /73杯/)
    await nav('gates')
    await click('#gateExperiments [data-gate=autoPlan]')
    assert.match(await p.inputValue('#gateForm [name=threshold]'), /超过 A 需 73杯/)
    await click('#modal [data-act=close]')
    await nav('sales')
    assert.match(await preview(p, click, 'sales', row.replace(',68,0,60,20,', ',68,12.5,60,10,')), /更正 1/)
    await apply()
    assert.equal(await p.locator('[data-sale=edit]').count(), 1)
    assert.match(await p.innerText('.revision'), /149.50/)
    assert.match(await p.innerText('.cohortPanel'), /10 \/ 60/)
    await open('写字楼早餐团订')
    assert.match(await p.innerText('.businessReview'), /149.50/)
    const [file] = await Promise.all([p.waitForEvent('download'), click('#plan [data-lab=export]')])
    const report = fs.readFileSync(await file.path(), 'utf8')
    assert.match(report, /试销修订[\s\S]*149.50/)
    assert.match(report, /模拟甲店/)
    await nav('sales')
    await click('[data-sale=edit]')
    await p.fill('#saleForm [name=channel]', '工厂团购')
    await click('#saleForm [type=submit]')
    assert.match(await p.innerText('.revision'), /渠道与原方案不符/)
    assert.doesNotMatch(await p.innerText('.revision'), /复算门槛/)
  })
test('早期未确认的试销保留在账，商业卡、实验草稿与导出沿用最近完整一期', async (t) => {
  const { p, click, open, fits } = await lab(t, 390)
  const nav = (k) => click('#rdNav [data-rd=' + k + ']')
  await click('.bizEdit summary')
  await p.fill(input(2, 'volume'), '68')
  await click(choose(2))
  await nav('sales')
  const row = fs.readFileSync('docs/market-validation.md', 'utf8').split('```csv\n')[1].split('\n')[1]
  const earlier = row.replace('03-01,模拟订单甲', '02-28,模拟订单乙').replace(',20,是,', ',20,否,')
  assert.match(await preview(p, click, 'sales', [row, earlier].join('\n')), /1 批未确认完整周期/)
  await click('#receiptForm [type=submit]')
  await p.locator('#modal').waitFor({ state: 'hidden' })
  assert.equal(await p.locator('[data-sale=edit]').count(), 2)
  assert.match(await p.innerText('.revision'), /2025-03-01.*162.00.*73杯.*未确认完整周期/)
  await fits()
  await nav('design')
  await click(business)
  assert.equal(await p.innerText(price(2)), '¥162.00')
  assert.equal(await p.locator('.bizCards article.leading').count(), 0)
  await nav('gates')
  await click('#gateExperiments [data-gate=autoPlan]')
  assert.match(await p.inputValue('#gateForm [name=threshold]'), /超过 A 需 73杯/)
  assert.match(await p.inputValue('#gateForm [name=method]'), /未确认完整周期/)
  await click('#modal [data-act=close]')
  await open('写字楼早餐团订')
  const [file] = await Promise.all([p.waitForEvent('download'), click('#plan [data-lab=export]')])
  assert.match(fs.readFileSync(await file.path(), 'utf8'), /试销修订.*162.00.*未确认完整周期/)
})

test('产品线计入老款损失与对手跟进，未知不当作零，存档复算不串版', async (t) => {
  const { p, click, open, fits } = await lab(t, 390)
  await click('.bizEdit summary')
  for (const [i, cost, volume, fixed] of [
    [0, 5.2, 34000, 5000],
    [1, 5, 28000, 7000],
    [2, 5, 32000, 10000],
  ]) {
    for (const [key, value] of Object.entries({
      price: 10,
      cost,
      capacity: 100000,
      fee: 0,
      stock: 0,
      volume,
      fixed,
    }))
      await p.fill(input(i, key), String(value))
  }
  assert.equal(await p.innerText(price(0)), '¥158200.00')
  await click('.lineEdit summary')
  await click('#lineEnabled')
  const put = (k, v) => p.fill('[data-line="' + k + '"]', String(v))
  for (const [k, v] of Object.entries({
    base: 100000,
    old: 25000,
    margin: 6,
    share: 0,
    '0.remaining': 15000,
    '1.remaining': 24000,
    '2.remaining': 24000,
    '1.reply': 26000,
    '1.replyOld': 24000,
    '2.reply': 21000,
    '2.replyOld': 24000,
  }))
    await put(k, v)
  await fits()
  assert.equal(await p.innerText(price(0)), '¥-1800.00')
  assert.equal(await p.innerText(price(1)), '¥27000.00')
  assert.equal(await p.innerText(price(2)), '¥44000.00')
  assert.match(await p.innerText('#bizResult'), /C 净增归零时覆盖约 80.0%/)
  assert.match(await p.innerText('#bizResult'), /B 与 C 排名互换时共同覆盖约 37.8%/)
  await put('share', 100)
  assert.match(await p.innerText('#bizResult'), /暂不排名/)
  assert.equal(await p.innerText(price(1)), '¥17000.00')
  assert.equal(await p.innerText(price(2)), '¥-11000.00')
  await put('0.reply', 34000)
  assert.ok(await p.isDisabled(choose(1)))
  await put('0.replyOld', 15000)
  assert.match(await p.innerText('#bizResult'), /B 产品线净增最高/)
  await p.selectOption('[data-line=response]', 'independent')
  assert.match(await p.innerText('#bizResult'), /暂不排名/)
  await put('0.alone', 250000)
  await put('1.alone', 218000)
  await put('2.alone', 214000)
  assert.equal(await p.innerText(price(1)), '¥49000.00')
  assert.equal(await p.innerText(price(2)), '¥25000.00')
  await p.selectOption('[data-line=response]', 'uncertain')
  assert.equal(await p.innerText(price(1)), '¥17000.00')
  assert.equal(await p.innerText(price(2)), '¥-11000.00')
  await click(choose(1))
  await open('分仓盖溢价')
  assert.match(await p.innerText('.businessReview'), /17000.00/)
  await click(business)
  assert.equal(await p.inputValue('[data-line=share]'), '100')
})

test('已核实的交付与三路径复算独立，更正结余后立即撤销旧核账并刷新关卡', async (t) => {
  const { p, click } = await lab(t, 1360)
  const nav = (k) => click('#rdNav [data-rd=' + k + ']')
  const fill = async (fields, scope = '#modal') => {
    for (const [k, v] of Object.entries(fields))
      await p
        .locator(scope + ' [name=' + k + ']')
        .last()
        .fill(String(v))
  }
  const submit = async () => {
    await click('#modal [type=submit]')
    await p.locator('#modal').waitFor({ state: 'hidden' })
  }
  const gate = (i) => p.locator('.gatePath button').nth(i).getAttribute('title')
  await click('.bizEdit summary')
  await p.fill(input(2, 'volume'), '68')
  await click(choose(2))
  await nav('spec')
  await click('[data-spec=edit]')
  await fill({ target: '保持酥脆' })
  await submit()
  await nav('sample')
  await click('[data-spec=addSample]')
  await fill({ name: '模拟批次', date: '2025-01-01', change: '分仓', source: '模拟验收', actual: '酥脆' })
  await p.selectOption('#sampleForm [name=stage]', '小批试产')
  await p.selectOption('#sampleForm [name=result]', 'pass')
  await submit()
  await nav('sales')
  const row = (i, cost = 90) =>
    '2025-03-0' +
    i +
    ',模拟凭据' +
    i +
    ',模拟园区' +
    i +
    ',写字楼集中预订,正常价,是,100,68,68,0,9,340,0,' +
    cost +
    ',68,0,60,20,是,,,,,,'
  await preview(p, click, 'sales', [row(1), row(2)].join('\n'))
  await submit()
  await click('[data-sale=cost]')
  await click('[data-sale=confirmCost]')
  await click('#rdPanel [data-rd=cost]')
  await fill({ capacity: 150, book: '两期对账' }, '#rNumbers')
  await p.check('#rNumbers [name=actual]')
  await p.locator('html:not([data-saving])').waitFor({ state: 'attached' })
  await click('#rNumbers button')
  await click('#req [data-r=setup]')
  await fill({ payer: '模拟公司' })
  await submit()
  await nav('gates')
  assert.match(await gate(4), /已核对多批交付/)
  await nav('sales')
  await preview(p, click, 'sales', row(2, 110))
  await submit()
  await nav('gates')
  assert.doesNotMatch(await gate(4), /已核对多批交付/)
  assert.match(await gate(4), /超过 A 需 73杯/)
  assert.match(await gate(7), /未独立领先/)
  await nav('sales')
  await preview(p, click, 'sales', row(3).replace(',20,是,', ',20,否,'))
  await submit()
  await nav('gates')
  assert.doesNotMatch(await gate(4), /已核对多批交付/)
  assert.match(await gate(4), /超过 A 需 73杯/)
  assert.match(await gate(7), /未确认完整周期/)
  await nav('sales')
  await preview(p, click, 'sales', row(3))
  await submit()
  assert.match(await p.innerText('.revision'), /2025-03-03.*182.00.*超过 A 需 68杯/)
  assert.doesNotMatch(await p.innerText('.revision'), /未确认完整周期/)
})

test('已预览的退款不覆盖新账，冲突页保留待核的输入', async (t) => {
  const { p, click, open } = await lab(t, 1360)
  await click('.bizEdit summary')
  await p.fill(input(2, 'volume'), '68')
  await click(choose(2))
  const sales = '#rdNav [data-rd=sales]',
    confirm = '#receiptForm [type=submit]'
  await click(sales)
  const csv = fs.readFileSync('docs/market-validation.md', 'utf8').split('```csv\n')[1].split('```')[0].trim()
  const row = csv.split('\n')[1]
  await preview(p, click, 'sales', row)
  await click(confirm)
  await p.locator('#modal').waitFor({ state: 'hidden' })
  const q = await p.context().newPage()
  q.setDefaultTimeout(5000)
  await q.goto(p.url())
  await q.click('.labtitle [data-lab=archive]')
  await q.locator('.summary').filter({ hasText: '写字楼早餐团订' }).first().locator('[data-lab=load]').click()
  await q.click(sales)
  const alternate = row.replace('68,0,60', '68,22,60')
  await preview(q, (s) => q.click(s), 'sales', alternate)
  await preview(p, click, 'sales', row.replace('68,0,60', '68,12.50,60'))
  await click(confirm)
  await p.locator('#modal').waitFor({ state: 'hidden' })
  await q.click(confirm)
  await q.locator('html:not([data-saving])').waitFor({ state: 'attached' })
  assert.match(await q.innerText('#receiptForm .rdError'), /另一页面/)
  assert.match(await q.inputValue('#receiptInput'), /68,22,60/)
  await open('写字楼早餐团订')
  assert.match(await p.innerText('.businessReview'), /149.50/)
  await q.close()
})
