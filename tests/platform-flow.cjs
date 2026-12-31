const { test } = require('node:test')
const assert = require('node:assert/strict')
const { platform, batch } = require('./platform-setup.cjs')

const first = '2025-04-01'
const second = '2025-04-08'
const book = '模拟逐单核对成交额、卖家佣金、交接和退款，双方共用审核人手。'

async function commission(t, width) {
  const { p, nav, click, panel, submit, gate, sign, report, edit, importRows, follow, checkGates, reconcile, reopenCompleted } =
    await platform(t, width, 'commission')
  const sale = (id, price, extra) => batch(id, {
    date: id === 1 ? first : second, price, refunded: 1, variable: 50, spend: 15, fixed: 15, ...extra,
  })

  // 2 × ((9 × 100 − 20) × 5% − 80). Counting the whole payment would show a ¥1,600 profit.
  await importRows('sales', [sale(1, 100, { partial: 20 }), sale(2, 100, { partial: 20 })], /结余 ¥-72\.00/)
  assert.match(await panel(), /净收入 ¥88\.00 · 累计结余 ¥-72\.00/)
  assert.match(await panel(), /净成交额.*880\.00/)
  assert.match(await panel(), /退佣 ¥6\.00 · 平台佣金 ¥44\.00/)
  await checkGates('cost', /风险/)
  await follow('cost', /成本/)

  // Different prices, same rate. Different payment dates, same actual exchange day.
  await nav('sales')
  await importRows('sales', [sale(1, 200, { day: second }), sale(2, 300, { paid: 11, delivered: 10 })], /付款未交付/)
  await checkGates('sales', /风险/)
  await edit(2)
  await submit({ cancelled: 1 })
  assert.doesNotMatch(await panel(), /单待交付/)
  assert.match(await panel(), /交付前全退 1/)
  assert.match(await panel(), /净收入 ¥225\.00 · 累计结余 ¥65\.00/)
  await reconcile(20, 24, book)
  await sign(4)
  await sign(5)
  await checkGates('sales', /待核/, [6, 7])
  await follow('sales', /跨日/)
  await edit(1)
  await submit({ handoverOn: '' })
  await checkGates('sales', /风险/)
  assert.match(await panel(), /请核实实际交接日/)
  await edit(1)
  await submit({ handoverOn: first, disputes: 1 })
  await checkGates('sales', /风险/)
  assert.match(await panel(), /未结争议/)
  await edit(1)
  await submit({ disputes: 0 })
  await reconcile(20, 24, book)
  await follow('gates', /有条件扩大/)
  await sign(6)
  await sign(7)
  await reopenCompleted()
  assert.match(await p.locator('.gatePath button').nth(6).getAttribute('title'), /2 个实际交接日/)
  const saved = await report()
  for (const text of ['双边撮合覆盖率', '交付前全退 1', '平台佣金', '¥65.00', 'G7 扩张决策'])
    assert.ok(saved.includes(text), text)

  // A failed G6 card must turn its own stage red even after the G7 decision.
  await click('[data-gate=plan]')
  await p.selectOption('#gateForm [name=stage]', '6')
  await submit({
    hypothesis: '买卖双方能按期完成交接', method: '逐件核对交接清单', metric: '48 小时交接件数',
    threshold: '20 件中至少交接 12 件', owner: '模拟平台组', deadline: '2030-02-01',
  })
  for (const i of [6, 7]) assert.match(await gate(i), /待核/)
  const result = async (outcome, n) => {
    await click('[data-gate=result]')
    await p.selectOption('#gateForm [name=outcome]', outcome)
    await submit({ actual: '20 件中交接 ' + n + ' 件', evidence: '模拟交接清单 ' + n })
  }
  await result('未达标', 0)
  await checkGates('gates', /风险/, [6])
  assert.match(await p.innerText('#rdPanel :focus'), /G6 上市验证 · 未达标/)
  await checkGates('gates', /风险/, [7])
  await follow('gates', /复核实验/)
  await click('[data-gate=retest]')
  await submit()
  await result('达标', 13)
  for (const i of [6, 7]) assert.match(await gate(i), /风险/)
  await click('[data-gate=resolve]')
  await submit({ reviewer: '模拟复核人', reason: '相同试销条件下新一批按期交接 13 件。' })
  await reopenCompleted()
  assert.match(await report(), /G6 上市验证 · 未达标 · 已结案/)
}

async function capacity(t, width) {
  const { p, nav, click, panel, submit, sample, sign, report, edit, importRows, follow, checkGates, reconcile, reopenCompleted } =
    await platform(t, width, 'commission', true)
  await nav('supply')
  await click('[data-supply=quote]')
  await p.selectOption('#supplyQuote [name=qc]', 'pass')
  await submit({
    name: '模拟校区审核', reference: '每笔审核 2 元，固定值班 30 元', moq: 24, unit: 2, processing: 0,
    mold: 0, testing: 0, freight: 0, storage: 30, sampleDays: 1, lead: 1, deposit: 100, balanceDays: 0,
    qualityNote: '已核实各渠道共用同一审核组',
  })
  await click('[data-supply=scenario]')
  await submit({
    name: '平台共用审核', production: 24, sales: 24, price: 10, budget: 200, returns: 0,
    fee: 0, cac: 1, days: 1, collection: 1,
  })
  await nav('sales')
  const rows = [batch(1), batch(2, { date: second, paid: 12, refunded: 1 })]
  await importRows('sales', rows, /结余 ¥84\.00/)
  await reconcile(22, 24, book)
  for (let i = 4; i <= 7; i++) await sign(i)
  await reopenCompleted()
  await nav('sales')
  await importRows('sales', [batch(3, { channel: '合作渠道', paid: 4, fixed: 5, matched: 4 })], /新增 1 条/)
  await reconcile(22, 24, book)
  await checkGates('cost', /风险/)
  assert.match(await p.innerText('#rDoc'), /26 单.*24 单/)
  // Raising the hard limit allows scaling, but the 24-unit reservation remains unchanged.
  await p.fill('#rNumbers [name=capacity]', '30')
  await p.locator('#rNumbers [name=capacity]').blur()
  await p.locator('html:not([data-saving])').waitFor({ state: 'attached' })
  await p.check('#rNumbers [name=actual]')
  await click('#rNumbers button')
  await reopenCompleted()
  const warning = /跨渠道共享容量偏差.*26 单.*24 单.*超出 2 单/
  for (const tab of ['supply', 'sales', 'review', 'gates']) {
    await nav(tab)
    assert.match(await panel(), warning)
  }
  assert.match(await report(), warning)

  await sample('试运行 B', '2025-05-01', 'pending')
  await checkGates('sample', /风险/)
  await follow('sample', /补测应用试运行.*试运行 B/)
  await sample('试运行 B', '2025-05-01', 'pass', true)
  await checkGates('sales', /风险/)
  await edit(1)
  await submit({ paid: 11 })
  const next = [batch(4, { date: '2025-05-05' }), batch(5, { date: '2025-05-12' })]
  await importRows('sales', next, /新增 2 条/)
  await reconcile(20, 24, book)
  await reopenCompleted()
  await nav('sales')
  assert.doesNotMatch(await panel(), /跨渠道共享容量偏差/)
  assert.match(await panel(), /旧版仍有 1 单已付款未交付/)
  assert.match(await panel(), /当前样品全批次.*2 批.*累计结余 ¥80\.00/)
  await click('[data-sale=followUp]')
  await click('[data-sale=edit]:focus')
  await submit({ cancelled: 1 })
  assert.doesNotMatch(await panel(), /旧版仍有/)
}

for (const width of [1360, 390]) {
  test('二手交易平台从选题到 G7 · 佣金、异价、退佣、交接、争议与实验复核 ' + width, (t) => commission(t, width))
  test('平台共享容量与换版 · 跨渠道超限、预留偏差、旧版待交接 ' + width, (t) => capacity(t, width))
}
