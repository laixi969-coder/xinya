const { test } = require('node:test')
const assert = require('node:assert/strict')
const { platform, batch } = require('./platform-setup.cjs')

for (const width of [1360, 390]) {
  test('平台商业方案 · 按实收佣金复算完整周期，两批异价同费率到 G7 ' + width, async t => {
    const { nav, panel, importRows, sign, reconcile, reopenCompleted, report, follow, checkGates } =
      await platform(t, width, 'commission', true, '成交佣金')
    const row = (id, price) => batch(id, {
      date: '2025-04-0' + id, channel: '发布页与撮合记录', paid: 40, price,
      supply: 60, demand: 50, matched: 42, fullPeriod: true,
    })
    // Two days at 5%. Net fees are 400 and 800, each day costs 150.
    await importRows('sales', [row(1, 200), row(2, 400)], /结余 ¥900\.00/)
    assert.match(await panel(), /净收入 ¥1200\.00/)
    await reconcile(80, 100, '两期净成交佣金，两天合计 80 单')
    await follow('gates', /扩大/)
    for (let i = 4; i <= 7; i++) await sign(i)
    await reopenCompleted()
    const saved = await report()
    assert.match(saved, /2 个正常价完整周期/)
    assert.match(saved, /结余 ¥650\.00/)
    assert.match(saved, /净收入 ¥800\.00/)
    // Actual merchandise prices are allowed to vary, including below the
    // expected fee. The negative contribution must still withdraw approval.
    await nav('sales')
    await importRows('sales', [row(2, 40)], /更正/)
    await checkGates('cost', /风险/)
  })

  for (const [model, title, channel, paid, price] of [
    ['subscription', '卖家会员订阅', '卖家会员页', 25, 29],
    ['ads', '广告主投放', '标明推广的广告位', 6, 120],
  ]) {
    test('平台商业方案 · ' + title + ' · 平台实收与双边交接分别核验到 G7 ' + width, async t => {
      const { nav, click, submit, panel, configure, importRows, sign, reconcile, reopenCompleted, report } =
        await platform(t, width, model, false, title)
      const member = model === 'subscription'
      if (!member) {
        await configure(model, { role: 'advertiser', payer: '广告主', price: '每次投放 120 元' })
        await nav('sales')
      }
      const row = id => batch(id, {
        date: '2025-04-0' + id, channel, price, paid, fullPeriod: true, handed: 9,
        ...(member && { repeat: 10, mature: paid }),
      })
      await importRows('sales', [row(1), row(2)], /新增 2 条/)
      // Daily spending is 2 per service, 1 per new payer and 30 fixed.
      const revenue = 2 * paid * price
      const balance = revenue - 2 * (paid * 3 + 30)
      const ledger = await panel()
      assert.ok(ledger.includes('净收入 ¥' + revenue + '.00 · 累计结余 ¥' + balance + '.00'))
      assert.match(ledger, /实际交接 18 单/)
      if (member) {
        await click('[data-cohort]')
        await submit({ days: 30, source: '模拟会员日账，另按 30 天核实同一批人是否续费' })
      }
      await reconcile(2 * paid, 2 * paid + 10, '两个完整营业日的' + title + '收费凭据')
      for (let i = 4; i <= 7; i++) await sign(i)
      await reopenCompleted()
      const saved = await report()
      assert.match(saved, /2 个正常价完整周期/)
      assert.ok(saved.includes('结余 ¥' + balance / 2 + '.00'))
      if (member) assert.match(saved, /20 \/ 50 人/)
      else assert.doesNotMatch(saved, /核对订阅续费/)
    })
  }
}
