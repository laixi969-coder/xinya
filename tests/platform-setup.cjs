const assert = require('node:assert/strict')
const fs = require('node:fs')
const projectPage = require('./project-page.cjs')

// Sales describe the paying cohort. Matching counts can describe different
// people, e.g. 3 advertisers and 12 successful exchanges between students.
function batch(id, {
  date = '2025-04-01', channel = '校内面交', paid = 10, cancelled = 0, delivered = paid - cancelled,
  refunded = 0, price = 200, partial = 0, variable = 2 * delivered, spend = paid, fixed = 30,
  mature = '', repeat = '', supply = 20, demand = 16, matched = 12, handed = delivered,
  day = handed ? date : '', disputes = 0, fullPeriod = false,
} = {}) {
  return [
    date, '模拟凭据' + id, '校区' + id, channel, '正常价', '是', 40, paid, delivered, refunded,
    price, variable, spend, fixed, delivered - refunded, partial, mature, repeat, fullPeriod ? '是' : '否', '', '', '', '', '', '',
    cancelled, supply, demand, matched, handed, day, disputes,
  ].join(',')
}

const rules = {
  commission: { role: 'seller', payer: '卖家', price: '按扣除退款后的净成交额收取佣金' },
  subscription: { role: 'seller', payer: '卖家', price: '卖家会员每 30 天 29 元，买家免费' },
  ads: { role: 'advertiser', payer: '广告主', price: '每次广告投放 100 元，买卖双方免费' },
}

async function platform(t, width, model, shared = false, route) {
  const name = '模拟 · 同窗验货 · ' + rules[model].price
  const page = await projectPage(t, width, name, '09D', {
    target: '二手交易平台',
    signal: '校园二手交易中，卖家遗漏瑕疵，买家到场才发现，重新议价或放弃。',
    change: '卖家上传瑕疵凭据，买家确认后锁定预约，双方当面验货并确认交接。',
    test: '10 对买卖双方中至少 9 对在 24 小时内完成预约并交接。',
  })
  const { p, nav, click, submit } = page
  const sign = (i) => page.sign(i, '已核实平台 G' + i + ' 的模拟凭据', '复核双方交接与平台实收')

  async function configure(kind, { role, payer, price } = rules[kind], rate = 5) {
    await nav('design')
    await click('#basis [data-r=fromPlan]')
    await click('#req [data-r=setup]')
    assert.equal(await p.inputValue('#rKind'), 'platform')
    await p.selectOption('#setupR [name=platformModel]', kind)
    await p.selectOption('#setupR [name=platformRole]', role)
    if (kind === 'commission') await p.fill('#setupR [name=platformRate]', String(rate))
    await p.setChecked('#setupR [name=platformShared]', shared)
    await submit({ payer, price, user: '校园买卖双方', scene: '闲置物品面交', alt: '校园群中私聊' })
    await click('#req [data-r=tolab]')
  }
  async function sample(name, date, result = 'pass', edit = false) {
    await nav('sample')
    await click(edit ? '[data-spec=editSample]' : '[data-spec=addSample]')
    await p.selectOption('#sampleForm [name=stage]', '应用试运行')
    await p.selectOption('#sampleForm [name=result]', result)
    await submit({
      name, date, change: '买家先确认瑕疵凭据，再锁定预约',
      ...(result === 'pass' && { actual: '10 对中 9 对按时交接', source: '模拟交接记录 ' + name }),
    })
  }
  async function report() {
    const [file] = await Promise.all([p.waitForEvent('download'), click('#rdPanel [data-lab=export]')])
    return fs.readFileSync(await file.path(), 'utf8')
  }
  async function edit(id) {
    await p.locator('.rdRow').filter({ hasText: '模拟凭据' + id }).locator('[data-sale=edit]').click()
  }

  if (route) {
    if (!await p.isVisible('.bizCards')) await click('[data-mix=mode][data-value=business]')
    await click('.bizEdit summary')
    await p.fill('#bizPeriod', '一天')
    await p.locator('#bizPeriod').blur()
    await click('[data-business-route]:has-text("' + route + '") [data-mix=route]')
  }
  await nav('gates')
  await click('[data-gate=project]')
  await submit({ name, owner: '模拟平台组', deadline: '2030-01-31', next: '检查买卖双方的验货成本' })
  await nav('landscape')
  await click('#rdPanel [data-rd=market]')
  await click('[data-r=addMarket]')
  await submit({ via: '模拟校内观察', when: '2025-01-10', text: '两位买家当面发现瑕疵后拒收。' })
  await click('#req [data-r=tolab]')
  await sign(0)
  await configure(model)
  await nav('design')
  await click('#basis [data-r=fromPlan]')
  for (const [kind, text] of [['old', '买家私聊三次仍漏看裂痕，现场拒收。'], ['use', '卖家上传凭据，买家核对后锁定预约。']]) {
    await click('#rContent [data-r=add]')
    await p.selectOption('#eType', kind)
    await submit({ text, via: '模拟校区交接记录', when: '2025-01-15' })
  }
  await click('#req [data-r=tolab]')
  if (route) {
    await nav('design')
    await click('.mixSteps [data-mix=compare]')
    const groups = p.locator('#mixForm [name=count], #mixForm [name=without]')
    for (const [i, n] of [40, 14, 20, 34, 24, 27, 23].slice(0, await groups.count()).entries())
      await groups.nth(i).fill(String(n))
    await page.fill({ source: '模拟独立对照，三组各 40 对，核实相同交易条件下双方交接。' })
    await click('#mixForm button.primary')
    await p.waitForSelector('#modal', { state: 'hidden' })
  }
  await sign(1)
  await nav('spec')
  await click('[data-spec=edit]')
  await submit({
    promise: '24 小时内预约并交接', metric: '完成交接的买卖对数',
    target: '10 对中至少 9 对达标', method: '核对验货凭据和双方交接时间',
  })
  await sign(2)
  await sample('试运行 A', '2025-02-01')
  await sign(3)
  await nav('sales')
  return { ...page, sign, sample, report, configure, edit }
}

module.exports = { platform, batch }
