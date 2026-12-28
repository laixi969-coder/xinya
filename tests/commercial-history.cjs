// The two tabs share a browser database. No network, seeded storage or model is required.
const { chromium } = require('playwright-core')
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { pathToFileURL } = require('node:url')

const executablePath = process.env.CHROME_PATH || (process.platform === 'darwin'
  ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  : '/usr/bin/google-chrome')
const url = pathToFileURL('dist/新芽 xinya.html').href
const route = i => '[data-business-route="' + i + '"]'
const choose = i => route(i) + ' [data-mix=route]'
const business = '[data-mix=mode][data-value=business]'
const study = '#basis [data-r=fromPlan]'
const back = '#req [data-r=tolab]'
const archive = '.labtitle [data-lab=archive]'
let browser
before(async () => { browser = await chromium.launch({ executablePath }) })
after(async () => browser.close())

async function click(p, selector) {
  await p.locator(selector).first().click()
  await p.locator('html:not([data-saving])').waitFor({ state: 'attached' })
}
async function load(p, title) {
  await click(p, archive)
  await p.locator('.summary').filter({ hasText: title }).locator('[data-lab=load]').click()
}
async function lab(t) {
  const context = await browser.newContext({ offline: true, viewport: { width: 390, height: 900 } })
  const errors = []
  context.setDefaultTimeout(5500)
  context.on('weberror', e => errors.push(e.error().message))
  t.after(async () => {
    await context.close()
    assert.deepEqual(errors, [])
  })
  const p = await context.newPage()
  await p.goto(url)
  await p.fill('#idea', '酸奶')
  await p.press('#idea', 'Enter')
  return p
}
async function evidence(p, kind, text) {
  await click(p, study)
  await click(p, '[data-r=add]')
  await p.selectOption('#eType', kind)
  await p.fill('#recordR [name=text]', text)
  await p.fill('#recordR [name=via]', '模拟早餐观察')
  await click(p, '#recordR [type=submit]')
  await click(p, back)
}

test('本版研究为空时，另页修改了实际引用的前版依据，不能写入过期方案', async t => {
  const p = await lab(t)
  const original = await p.innerText('#plan h2')
  await evidence(p, 'use', '挂仓和蓝线搭配后更容易完成加料。')
  await click(p, choose(1))
  const saved = await p.innerText('#plan h2')
  await click(p, study)
  assert.equal(await p.locator('#rContent .ecard').count(), 0)
  await click(p, back)
  await click(p, business)
  assert.ok(await p.isEnabled(choose(2)))

  const writer = await p.context().newPage()
  await writer.goto(url)
  await load(writer, original)
  await evidence(writer, 'noNeed', '早餐时没有遇到这个问题。')
  assert.ok(await writer.isDisabled(business))

  await click(p, choose(2))
  assert.equal(await p.innerText('#plan h2'), saved)
  assert.match(await p.innerText('#toast'), /另一页面|刷新|依据已变/)
  await p.reload()
  await click(p, archive)
  assert.equal(await p.locator('.summary').count(), 2)
  assert.equal(await p.locator('.summary').filter({ hasText: '早餐团订' }).count(), 0)
  await p.locator('.summary').filter({ hasText: saved }).locator('[data-lab=load]').click()
  assert.ok(await p.isDisabled(business))
})

test('查看空白研究再返回，已输入的经营假设、排名和最终存档一致', async t => {
  const p = await lab(t)
  const volume = '[data-field=volume][data-i="2"]'
  await click(p, '.bizEdit summary')
  await p.fill(volume, '68')
  await p.fill('#bizPeriod', '周三早餐')
  await click(p, study)
  assert.equal(await p.locator('#rContent .ecard').count(), 0)
  await click(p, back)
  assert.equal(await p.inputValue(volume), '68')
  assert.equal(await p.inputValue('#bizPeriod'), '周三早餐')
  assert.equal(await p.innerText(route(2) + ' [data-net]'), '¥182.00')
  assert.match(await p.innerText('#bizResult'), /团订.*2\.00/)
  await click(p, choose(2))
  await p.reload()
  await load(p, '早餐团订')
  assert.match(await p.innerText('.businessReview'), /周三早餐.*182\.00/)
})

test('改写主体设计后，新版本与原经营测算、旧动作解除关联，原稿仍可验证', async t => {
  const p = await lab(t)
  await click(p, choose(2))
  const original = await p.innerText('#plan h2')
  const title = '周末果园体验'
  await click(p, '#plan [data-lab=edit]')
  await p.fill('#edit-name', title)
  await p.fill('#edit-plan', '到果园现场选果，搭配原味酸奶现做现吃。')
  await click(p, '[data-lab=edited]')
  for (const pass of [1, 2]) {
    if (pass === 2) {
      await p.reload()
      await load(p, title)
    }
    assert.match(await p.innerText('#plan .planSteps'), /果园现场选果/)
    assert.doesNotMatch(await p.innerText('#plan'), /先取得自提许可和冷送报价|同楼早餐客按杯自付/)
    assert.equal(await p.locator('#plan .businessReview, #plan .mixReview').count(), 0)
    assert.ok(await p.isDisabled('.mixSteps [data-mix=compare]'))
  }
  await load(p, original)
  assert.match(await p.innerText('.businessReview'), /早餐团订/)
  await click(p, '.mixSteps [data-mix=compare]')
  assert.match(await p.innerText('#mixForm'), /在一栋楼定时收单/)
})

test('研究中修订的目标用户与场景进入商业路径和新一版验证条件', async t => {
  const p = await lab(t)
  const facts = {
    user: '住院陪护家长', scene: '医院夜班', alt: '自带麦片', pain: '担心夜间干扰同室病人',
  }
  await click(p, study)
  await click(p, '#req [data-r=setup]')
  for (const [k, v] of Object.entries(facts)) await p.fill('#setupR [name=' + k + ']', v)
  await click(p, '#setupR [type=submit]')
  await click(p, back)
  assert.match(await p.innerText(route(0)), /住院陪护家长/)
  assert.match(await p.innerText('.bizHead'), /医院夜班/)
  await click(p, choose(0))
  const title = await p.innerText('#plan h2')
  await p.reload()
  await load(p, title)
  assert.match(await p.innerText('#plan .feature'), /住院陪护家长.*医院夜班/)
  await click(p, study)
  assert.equal(await p.locator('#rContent .ecard').count(), 0)
  await click(p, '#req [data-r=setup]')
  for (const [k, v] of Object.entries(facts)) assert.equal(await p.inputValue('#setupR [name=' + k + ']'), v)
})
