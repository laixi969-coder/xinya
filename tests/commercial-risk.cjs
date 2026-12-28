// Adversarial changes of scope, source evidence and actual costs in the built offline page.
const { chromium } = require('playwright-core')
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { pathToFileURL } = require('node:url')

const executablePath = process.env.CHROME_PATH ||
  (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : '/usr/bin/google-chrome')
let browser
before(async () => { browser = await chromium.launch({ executablePath }) })
after(async () => browser.close())

const choose = i => '[data-business-route="' + i + '"] [data-mix=route]'
const business = '[data-mix=mode][data-value=business]'
async function lab(t) {
  const p = await browser.newPage({ offline: true, viewport: { width: 390, height: 860 } })
  p.setDefaultTimeout(6000)
  const errors = []
  p.on('pageerror', e => errors.push(e.message))
  t.after(async () => {
    await p.close()
    assert.deepEqual(errors, [])
  })
  const click = async selector => {
    await p.locator(selector).first().click()
    await p.locator('html:not([data-saving])').waitFor({ state: 'attached' })
  }
  const experiment = async () => {
    await click('#rdNav [data-rd=gates]')
    await click('#gateExperiments [data-gate=autoPlan]')
    const values = {}
    for (const k of ['hypothesis', 'method', 'metric', 'threshold'])
      values[k] = await p.inputValue('#gateForm [name=' + k + ']')
    return values
  }
  await p.goto(pathToFileURL('dist/新芽 xinya.html').href)
  await p.fill('#idea', '酸奶')
  await p.press('#idea', 'Enter')
  return { p, click, experiment }
}

async function linkedRoute(t) {
  const page = await lab(t)
  const { p, click } = page
  await click('#basis [data-r=fromPlan]')
  await click('[data-r=add]')
  await p.selectOption('#eType', 'use')
  await p.fill('#recordR [name=text]', '挂仓和蓝线搭配后更容易完成加料。')
  await p.fill('#recordR [name=via]', '模拟观察')
  await click('#recordR [type=submit]')
  await click('#req [data-r=tolab]')
  await click(choose(1))
  assert.match(await p.innerText('.mixReview'), /互补/)
  return page
}

test('按分判断边际贡献，单价与成本同为 0.29 时不误报亏损', async t => {
  const { p, click } = await lab(t)
  const route = '[data-business-route="2"]'
  const change = (key, value) => p.fill('[data-i="2"][data-field=' + key + ']', value)
  await click('.bizEdit summary')
  await change('fee', '0')
  await change('fixed', '0')
  await change('price', '0.29')
  await change('cost', '0.29')
  assert.equal(await p.innerText(route + ' [data-net]'), '¥0.00')
  assert.doesNotMatch(await p.innerText(route + ' [data-limit]'), /亏损/)
  await change('cost', '0.30')
  assert.equal(await p.innerText(route + ' [data-net]'), '¥-0.60')
  assert.match(await p.innerText(route + ' [data-limit]'), /增售会亏损/)
})

test('当前内部使用模式优先于前版关系来源，实验保留关系验证并去掉商业门槛', async t => {
  const { p, click, experiment } = await linkedRoute(t)
  await click('#basis [data-r=fromPlan]')
  await click('[data-r=setup]')
  await p.selectOption('#rKind', 'internal')
  await click('#setupR [type=submit]')
  await click('#req [data-r=tolab]')
  assert.ok(await p.isDisabled(business))
  assert.match(await p.innerText('.businessReview'), /内部使用目标/)
  const card = await experiment()
  assert.match(card.hypothesis, /互补/)
  assert.doesNotMatch(Object.values(card).join(' '), /试算门槛|保本|每杯报价|实际付款|实交量/)
})

test('改判前版关系后重载，新实验不再带入失效的指定两项对照', async t => {
  const { p, click, experiment } = await linkedRoute(t)
  assert.match((await experiment()).method, /同时撤去 09D、11E/)
  await click('#modal [data-act=close]')
  await click('#rdNav [data-rd=design]')
  await click('.basisNote [data-r=open]')
  await click('#rContent [data-r=evEdit]')
  await p.fill('#recordR [name=text]', '顾客早餐时主动打开杯盖。')
  await click('#recordR [type=submit]')
  await p.reload()
  await click('.labtitle [data-lab=archive]')
  await p.locator('.summary').filter({ hasText: '分仓盖溢价' }).first().locator('[data-lab=load]').click()
  assert.match(await p.innerText('.mixReview'), /前版依据已变化/)
  const card = await experiment()
  assert.doesNotMatch(card.method, /同时撤去 09D、11E|09D和11E有无两项的四组对照/)
  assert.doesNotMatch(card.hypothesis, /互补/)
  assert.match(card.threshold, /超过 A 需 87杯/)
})

test('正常价亏损批次使排名及实验提示复核，同版经营假设不被实账覆盖', async t => {
  const { p, click, experiment } = await lab(t)
  await click(choose(0))
  await click('#rdNav [data-rd=sales]')
  await click('[data-sale=add]')
  const batch = {
    date: '2024-06-03', source: '模拟商圈', channel: '便利店', proof: '模拟批次一',
    reach: 100, paid: 85, delivered: 85, refunded: 0, price: 10, variable: 1100, spend: 10, fixed: 20,
  }
  for (const [key, value] of Object.entries(batch))
    await p.fill('#saleForm [name=' + key + ']', String(value))
  await p.check('#saleForm [name=independent]')
  await click('#saleForm [type=submit]')
  await click('#rdNav [data-rd=design]')
  assert.match(await p.innerText('.businessReview'), /合计结余 ¥-280\.00/)
  await click(business)
  assert.equal(await p.innerText('[data-business-route="0"] [data-net]'), '¥180.00')
  assert.match(await p.innerText('#bizResult'), /正常价.*未获正结余.*复核成本与周期/)
  assert.equal(await p.locator('.bizCards article.leading').count(), 0)
  assert.match((await experiment()).method, /正常价.*未获正结余.*复核成本与周期/)
})
