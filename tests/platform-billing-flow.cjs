const { test } = require('node:test')
const assert = require('node:assert/strict')
const { platform, batch } = require('./platform-setup.cjs')

async function membership(t, width) {
  const { p, nav, click, panel, submit, sign, report, importRows, follow, checkGates, reconcile, reopenCompleted } =
    await platform(t, width, 'subscription')
  const members = (id, extra) => batch(id, {
    date: id === 1 ? '2025-04-01' : '2025-04-03', channel: '卖家会员', paid: id === 1 ? 12 : 15,
    price: 29, variable: id === 1 ? 36 : 45, spend: 0, fixed: 5, handed: 9, mature: id === 1 ? 12 : 15,
    repeat: 0, ...extra,
  })
  const book = '卖家会员每 30 天续费，另核两批买卖双方的免费交接。'
  // 27 paid memberships, but no buyers and no actual matches.
  const sellers = [1, 2].map((id) => members(id, { demand: 0, matched: 0, handed: 0 }))
  await importRows('sales', sellers, /双边撮合/)
  assert.match(await panel(), /净收入 ¥783\.00 · 累计结余 ¥692\.00/)
  await checkGates('sales', /风险/)
  await follow('sales', /台账/)

  // Verify matching without treating all paid members as successfully matched.
  await importRows('sales', [members(1), members(2)], /更正 2 条/)
  const coverage = /双边撮合覆盖率.*24 \/ 40（60\.00%）.*24 \/ 32（75\.00%）.*实际交接 18 单/
  assert.match(await panel(), coverage)
  await click('[data-cohort]')
  await submit({ days: 30, source: '模拟会员清册，核对原价续费' })
  await reconcile(27, 60, book)
  await sign(4)
  await sign(5)
  await checkGates('sales', /风险/, [6, 7])
  await follow('sales', /订阅续费/)
  assert.match(await panel(), /尚无同客正常价续费/)
  await importRows('sales', [members(2, { repeat: 7 })], /更正 1 条/)
  await reconcile(27, 60, book)
  await sign(6)
  await sign(7)
  await reopenCompleted()
  for (const tab of ['sales', 'review', 'gates']) {
    await nav(tab)
    assert.match(await panel(), coverage)
  }
  const saved = await report()
  assert.match(saved, /会员订阅/)
  assert.match(saved, coverage)
  assert.match(saved, /7 \/ 27 人/)
  assert.match(saved, /累计结余 ¥692\.00/)

  // Revoke the renewal evidence after signing, without erasing the eight decisions.
  await nav('sales')
  await importRows('sales', [members(2)], /更正 1 条/)
  await reconcile(27, 60, book)
  await nav('gates')
  assert.match(await panel(), /原评审待复核/)
  assert.equal(await p.locator('.gateHistory').count(), 8)
  await checkGates('sales', /风险/, [6, 7])
}

async function ruleChange(t, width) {
  const { p, nav, click, panel, gate, sign, configure, importRows, reconcile, report, reopenCompleted } =
    await platform(t, width, 'commission')
  const first = batch(1)
  const second = batch(2, { date: '2025-04-03' })
  await importRows('sales', [first, second], /新增 2 条/)
  await reconcile(20, 30, '模拟校区卖家交接后佣金清册')
  for (let i = 4; i <= 7; i++) await sign(i)
  await reopenCompleted()

  const stale = async () => {
    await nav('gates')
    assert.match(await panel(), /原评审待复核/)
    assert.equal(await p.locator('.gateHistory').count(), 8)
    for (const i of [4, 6, 7]) assert.doesNotMatch(await gate(i), /已记录/)
    await nav('sales')
    assert.match(await panel(), /历史参照/)
    assert.equal(await p.locator('[data-sale=cost]').count(), 0)
    await click('#rdPanel [data-rd=cost]')
    assert.equal(await p.isChecked('#rNumbers [name=actual]'), false)
  }
  await configure('commission', undefined, 3)
  await stale()
  await configure('commission', { role: 'buyer', payer: '买家', price: '买家付 5% 佣金' })
  await stale()
  await configure('ads')
  await stale()

  // A new account requires ad receipts, not the same sellers at a new price.
  const ad = (id) => batch(id, {
    channel: '站内广告', paid: 3, price: 100, date: id === 3 ? '2025-05-02' : '2025-05-03',
    handed: 12, variable: 10, spend: 10, fixed: 30,
  })
  await nav('sales')
  await click('[data-receipt=sales]')
  const header = (await p.inputValue('#receiptInput')).trim()
  await p.fill('#receiptInput', header + '\n' + first)
  await click('#receiptForm [type=submit]')
  assert.match(await p.innerText('#receiptForm .rdError'), /原凭据属于另一收费规则/)
  await click('#modal [data-act=close]')
  await importRows('sales', [ad(3), ad(4)], /新增 2 条/)
  assert.match(await panel(), /当前样品全批次.*2 批.*净收入 ¥600\.00 · 累计结余 ¥500\.00/)
  await reconcile(6, 30, '广告主投放结算单及学生交接记录')
  await reopenCompleted()
  const saved = await report()
  assert.match(saved, /广告收入/)
  assert.match(saved, /广告主/)
  assert.match(saved, /双边撮合覆盖率.*实际交接 24 单/)
  assert.match(saved, /历史参照/)
  assert.match(saved, /累计结余 ¥500\.00/)
  assert.doesNotMatch(saved, /核对订阅续费/)
}

for (const width of [1360, 390]) {
  test('二手交易平台会员订阅 · 卖家单边、免费侧撮合、零续费、核实与撤销 ' + width, (t) => membership(t, width))
  test('二手交易平台从佣金到广告 · 改费率、付款角色、计费方式与重核 ' + width, (t) => ruleChange(t, width))
}
