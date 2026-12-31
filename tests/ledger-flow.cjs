// Isolated browser replay of the same-channel repricing and stale-confirmation regression.
const { chromium } = require('playwright-core')
const { pathToFileURL } = require('node:url')
const { test } = require('node:test')
const assert = require('node:assert/strict')

test('真页面核账后退款使旧确认失效，重新核对后新增的异价亏损会暂停扩量', async (t) => {
  const executablePath =
    process.env.CHROME_PATH ||
    (process.platform === 'darwin'
      ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      : '/usr/bin/google-chrome')
  const browser = await chromium.launch({ executablePath })
  t.after(() => browser.close())
  const page = await browser.newPage({ offline: true, viewport: { width: 390, height: 880 } })
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const saved = () => page.locator('html:not([data-saving])').waitFor({ state: 'attached' })
  const click = async (s) => {
    await page.locator(s).first().click()
    await saved()
  }
  const fill = async (fields, scope = '#modal') => {
    for (const [k, v] of Object.entries(fields))
      await page
        .locator(scope + ' [name=' + k + ']')
        .last()
        .fill(String(v))
  }
  const nav = async (tab) => click('#rdNav [data-rd=' + tab + ']')
  const submit = async () => {
    await click('#modal [type=submit]')
    await page.waitForSelector('#modal', { state: 'hidden' })
  }
  const batch = async (i, price, variable, n = 10000) => {
    await click('[data-sale=add]')
    await fill({
      date: '2025-03-0' + i,
      source: '模拟社区' + i,
      channel: '门店',
      proof: '模拟凭据' + i,
      reach: n,
      paid: n,
      delivered: n,
      refunded: 0,
      price,
      variable,
      fixed: 0,
      spend: 0,
      mature: 30,
      repeat: 5,
    })
    await page.check('#saleForm [name=independent]')
    await submit()
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= window.innerWidth))
  }
  const confirm = async () => {
    await click('[data-sale=cost]')
    await click('[data-sale=confirmCost]')
    await click('#rdPanel [data-rd=cost]')
    await fill({ capacity: 50000, book: '模拟已核账' }, '#rNumbers')
    await page.check('#rNumbers [name=actual]')
    await saved()
    await click('#rNumbers button')
  }
  const checkGate = async (done) => {
    await nav('gates')
    const gate = (i) => page.locator('.gatePath button').nth(i).getAttribute('title')
    assert.equal((await gate(4)).includes('已核对多批交付'), done)
    if (!done) {
      assert.doesNotMatch(await gate(6), /已有跨日交付/)
      assert.doesNotMatch(await gate(7), /可提交扩张评审/)
    }
    await nav('sales')
  }
  await page.goto(pathToFileURL('dist/新芽 xinya.html').href)
  await page.fill('#idea', '家电维修')
  await page.press('#idea', 'Enter')
  await click('#basis [data-r=fromPlan]')
  await click('#req [data-r=setup]')
  await page.selectOption('#rKind', 'goods')
  await fill({ payer: '个人' })
  await submit()
  await nav('spec')
  await click('[data-spec=edit]')
  await fill({ target: '预计时间内到场' })
  await submit()
  await nav('sample')
  await click('[data-spec=addSample]')
  await fill({ name: '试点一', date: '2025-02-02', change: '首次试行', source: '模拟记录', actual: '达标' })
  await page.selectOption('#sampleForm [name=result]', 'pass')
  await submit()
  await nav('sales')
  await batch(1, 1, 9900)
  await batch(2, 1, 9900)
  await confirm()
  await checkGate(true)
  assert.match(await page.innerText('.saleTotal'), /累计结余 ¥200\.00/)
  for (const i of [0, 1]) {
    await page.locator('#rdPanel [data-sale=edit]').nth(i).click()
    await fill({ refunded: 49 })
    await submit()
  }
  await checkGate(false)
  assert.match(await page.innerText('.saleTotal'), /累计结余 ¥102\.00/)
  await click('#rdPanel [data-rd=cost]')
  assert.equal(await page.isChecked('#rNumbers [name=actual]'), false)
  assert.equal(await page.inputValue('#rNumbers [name=book]'), '模拟已核账')
  await nav('sales')
  await confirm()
  assert.match(await page.innerText('#rDoc'), /¥102\.00/)
  await checkGate(true)
  await batch(3, 0.9, 1500, 100)
  await page.reload()
  await click('.labtitle [data-lab=archive]')
  await page.locator('.summary').filter({ hasText: '家电维修' }).first().locator('[data-lab=load]').click()
  await checkGate(false)
  assert.match(await page.innerText('.saleTotal'), /累计结余 ¥-1308\.00/)
  assert.match(await page.innerText('#rdPanel'), /到期复购率 16\.7%/)
  await click('#rdPanel [data-rd=cost]')
  assert.equal(await page.isChecked('#rNumbers [name=actual]'), false)
  const metrics = await page.innerText('#rDoc')
  assert.doesNotMatch(metrics, /有条件扩大一批/)
  assert.match(metrics, /¥-1308\.00/)
  assert.deepEqual(errors, [])
})
