// All examples are synthetic. The imported offline app owns the only state.
const { chromium } = require('playwright-core')
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { pathToFileURL } = require('node:url')
const fs = require('node:fs')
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

async function lab(t, width) {
  const p = await browser.newPage({ offline: true, viewport: { width, height: 900 } })
  p.setDefaultTimeout(5500)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  t.after(async () => {
    await p.close()
    assert.deepEqual(errors, [])
  })
  const click = async (s) => {
    await p.locator(s).first().click()
    await p.locator('html:not([data-saving])').waitFor({ state: 'attached' })
  }
  const nav = (id) => click('#rdNav [data-rd=' + id + ']')
  const fill = async (data, scope = '#modal') => {
    for (const [k, v] of Object.entries(data))
      await p
        .locator(scope + ' [name=' + k + ']')
        .last()
        .fill(String(v))
  }
  const submit = async () => {
    assert.ok(await p.locator('#modal').evaluate((el) => el.scrollWidth <= el.clientWidth))
    await click('#modal [type=submit]')
    await p.waitForSelector('#modal', { state: 'hidden' })
  }
  const panel = () => p.innerText('#rdPanel')
  await p.goto(pathToFileURL(process.env.XINYA_TEST_PAGE || 'dist/新芽 xinya.html').href)
  return { p, click, nav, fill, submit, panel }
}

for (const width of [390, 1360])
  test('跨期推演跟随真实批次更正、跨页重载与导出，换版停止引用 ' + width, async (t) => {
    const { p, click, nav, fill, submit, panel } = await lab(t, width)
    await p.fill('#idea', '护手霜')
    await p.press('#idea', 'Enter')
    await nav('spec')
    await click('[data-spec=edit]')
    await fill({ target: '掌心无油印' })
    await submit()
    await nav('sample')
    await click('[data-spec=addSample]')
    await fill({ name: '甲', date: '2022-01-01', change: '更换浸润层', source: '模拟报告', actual: '无油印' })
    await p.selectOption('#sampleForm [name=result]', 'pass')
    await submit()
    await nav('sales')
    await click('[data-sale=add]')
    await fill({
      channel: '门店',
      source: '甲区',
      date: '2022-04-01',
      proof: '模拟凭据',
      reach: 100,
      paid: 50,
      delivered: 50,
      refunded: 10,
      mature: 20,
      repeat: 5,
      price: 10,
      variable: 110,
      spend: 30,
      fixed: 20,
    })
    await p.check('#saleForm [name=independent]')
    await submit()
    assert.match(await panel(), /到期复购 5 \/ 20 人（25%）/)
    await click('[data-cohort]')
    for (const key of ['growth', 'evolution', 'tasks']) {
      await click('#cohortForm details:has([name=' + key + ']) summary')
      await p.check('#cohortForm [name=' + key + ']')
    }
    await fill({
      days: 30,
      source: '模拟门店分配记录 <img src=x> </textarea>',
      pool: 2000,
      capacity: 100,
      margin: 10,
      fixed: 20,
      launch: 300,
      advance: 2,
      budget: 399,
      discount: 0,
      referrals: 10,
      reward: 2,
      opportunities: '100,100',
      upgrade: 10,
      waves: '1,慢,70,100/1000,200/1000,250/1000\n1,急,30,900/9000,1800/9000,3150/9000',
      task: '测试任务',
      control: 10000,
      trial: 20000,
      increment: 5,
      periods: '20001,0,0,0,0,0,0,0',
    })
    await click('#cohortForm [type=submit]')
    assert.match(await p.innerText('#cohortForm .rdError'), /不超过/)
    await fill({ periods: Array(3).fill('0,2000,2000,2000,10000,2000,0,0').join('\n') })
    await submit()
    for (const text of ['净现值 592 元', '超过上限', '直接汇总 +14', '固定构成 +8', '持续新增尚未证实'])
      assert.ok((await panel()).includes(text), await panel())
    assert.equal(await p.locator('.cohortPanel img').count(), 0)
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await click('.cohortPanel details summary')
    assert.match(await p.innerText('.cohortPanel tbody'), /512/)
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await nav('gates')
    assert.match(await p.locator('.gatePath button').nth(7).getAttribute('title'), /垫资超过上限/)
    await nav('category')
    assert.match(await panel(), /全部任务净增 0 次/)
    await nav('sales')
    await click('[data-sale=edit]')
    await fill({ repeat: 10 })
    await submit()
    assert.match(await panel(), /净现值 692 元/)
    await p.reload()
    await click('[data-lab=archive]')
    await p.locator('.summary').filter({ hasText: '免沾掌心护手滚棒' }).first().locator('[data-lab=load]').click()
    await nav('sales')
    assert.match(await panel(), /净现值 692 元/)
    await click('[data-cohort]')
    await fill({ budget: 400 })
    await submit()
    assert.doesNotMatch(await panel(), /超过上限/)
    await nav('gates')
    assert.doesNotMatch(await p.locator('.gatePath button').nth(7).getAttribute('title'), /垫资超过上限/)
    await nav('review')
    const download = p.waitForEvent('download')
    await click('#rdPanel [data-lab=export]')
    assert.match(fs.readFileSync(await (await download).path(), 'utf8'), /净现值 692 元/)
    await nav('spec')
    await click('[data-spec=edit]')
    await fill({ target: '滚涂后掌心无油印' })
    await submit()
    await nav('sales')
    assert.doesNotMatch(await panel(), /期净现值|全部任务净增/)
  })

for (const repriced of [false, true])
  test('最新到期批次零续费暂停扩量 · ' + (repriced ? '异价' : '同价'), async (t) => {
    const { p, click, nav, fill, submit } = await lab(t, 1360)
    await p.fill('#idea', '家电维修')
    await p.press('#idea', 'Enter')
    await click('#basis [data-r=fromPlan]')
    await click('#rContent [data-r=add]')
    await p.selectOption('#eType', 'market')
    await fill({ text: '同小区维修年卡', via: '模拟门店报价' })
    await submit()
    await nav('spec')
    await click('[data-spec=edit]')
    await fill({ target: '预计时间内到场' })
    await submit()
    await nav('sample')
    await click('[data-spec=addSample]')
    await fill({ name: '上门年卡', date: '2022-02-02', change: '首次试行', source: '模拟记录', actual: '达标' })
    await p.selectOption('#sampleForm [name=result]', 'pass')
    await submit()
    await nav('sales')
    for (const i of repriced ? [1, 2, 3] : [1, 2]) {
      await click('[data-sale=add]')
      await fill({
        date: '2022-03-0' + i,
        source: '小区' + i,
        channel: '门店',
        proof: '模拟凭据' + i,
        reach: 30,
        paid: 20,
        delivered: 20,
        refunded: 0,
        mature: 20,
        repeat: i === (repriced ? 3 : 2) ? 0 : 10,
        price: i === 3 ? 90 : 100,
        variable: 1200,
        fixed: 0,
        spend: 0,
      })
      await p.check('#saleForm [name=independent]')
      await submit()
    }
    for (const price of repriced ? [100, 90] : [100]) {
      await click(`.cohortPanel article:has-text("每单 ${price} 元") [data-cohort]`)
      await fill({ days: 365, source: '模拟年卡到期账单' })
      await submit()
    }
    await click('[data-sale=cost]')
    await click('[data-sale=confirmCost]')
    await click('#rdPanel [data-rd=cost]')
    await fill({ capacity: 100, book: '模拟台账已核对' }, '#rNumbers')
    await p.check('#rNumbers [name=actual]')
    await p.waitForSelector('html:not([data-saving])')
    await click('#rNumbers button')
    await click('#req [data-r=setup]')
    await p.selectOption('#rKind', 'subscription')
    await fill({ payer: '个人' })
    await submit()
    await nav('gates')
    const gate = (i) => p.locator('.gatePath button').nth(i).getAttribute('title')
    assert.match(await gate(4), /已核对多批交付/)
    for (const i of [6, 7]) assert.match(await gate(i), /尚无同客正常价续费/)
    await nav('sales')
    assert.match(await p.innerText('.cohortPanel'), /尚无同客正常价续费/)
    await click('#rdPanel [data-rd=cost]')
    assert.match(await p.innerText('#rDoc'), /尚无同客正常价续费/)
    assert.doesNotMatch(await p.innerText('#rDoc'), /有条件扩大一批/)
  })
