const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { band } = require('./band-setup.cjs')

// Two independent hardware cohorts. Existing owners can subscribe elsewhere.
function hardware(i, {
  paid = 10, cancelled = 0, delivered = 10, refunded = 0, partial = 0, activated = delivered - refunded,
  paired = activated, synced = paired, syncedOn = synced ? '2025-03-0' + i : '',
} = {}) {
  return [
    '2025-03-0' + i, '设备凭据' + i, '社区' + i, '官方店', '正常价', '是', 20, paid, delivered, refunded,
    199, 1000, 0, 0, delivered - refunded, partial, delivered - refunded, 2, '否', '', '', '', '', '', '',
    '硬件', cancelled, activated, paired, synced, syncedOn,
  ].join(',')
}
const member = (i, repeat = 0, channel = '配套 App', mature = 5, {
  cancelled = 0, refunded = 0, partial = 0, variable = 25,
} = {}) => [
  '2025-03-0' + i, '会员凭据' + i, '老用户' + i, channel, '正常价', '是', 10, 5 + cancelled, 5, refunded, 19, variable, 0, 0,
  5 - refunded, partial, mature, repeat, '否', '', '', '', '', '', '', '会员', cancelled, '', '', '', '',
].join(',')
const book = '官方店硬件签收清单与退款单，另核对配对和首次同步。'
async function report({ p, click }) {
  const [file] = await Promise.all([p.waitForEvent('download'), click('#rdPanel [data-lab=export]')])
  return fs.readFileSync(await file.path(), 'utf8')
}

for (const width of [1360, 390]) {
  test('智能手环 · 签收未激活、同日同步、跨日实测与交付前后退款到 G7 ' + width, async t => {
    const page = await band(t, width)
    const { p, click, nav, panel, submit, sign, reconcile, checkGates, importRows, reopenCompleted } = page
    const edit = () => p.locator('.rdRow').filter({ hasText: '设备凭据1' }).locator('[data-sale=edit]').click()
    await importRows('sales', [hardware(1, { activated: 0 }), hardware(2)], /尚未激活/)
    await checkGates('sales', /风险/)
    await edit()
    await submit({ activated: 10, paired: 9 })
    await checkGates('sales', /风险/)
    assert.match(await panel(), /未完成首次同步/)
    await edit()
    await submit({ synced: 8, syncedOn: '2025-03-02' })
    await reconcile(20, 30, book)
    await sign(4)
    await sign(5)
    await checkGates('sales', /待核/, [6, 7])
    await edit()
    await submit({ syncedOn: '2025-03-01' })
    await reconcile(20, 30, book)
    await sign(6)
    await sign(7)
    await reopenCompleted()
    assert.match(await report(page), /激活覆盖率 20 \/ 20 台.*首次同步覆盖率 18 \/ 20 台/)
    await nav('sales')
    // One paid but not delivered, one full refund after delivery and a ¥20 partial refund.
    await importRows('sales', [hardware(1, { paid: 11, refunded: 1, partial: 20, activated: 8 })], /付款未交付/)
    await checkGates('sales', /风险/)
    await edit()
    await submit({ cancelled: 1 })
    assert.doesNotMatch(await panel(), /单待交付/)
    assert.match(await panel(), /交付前全退 1 单/)
    assert.match(await panel(), /净收入 ¥3761\.00 · 累计结余 ¥1761\.00/)
    await reconcile(20, 30, book)
    await reopenCompleted()
    const coverage = /激活覆盖率 18 \/ 19 台.*首次同步覆盖率 18 \/ 19 台/
    for (const tab of ['sales', 'review', 'gates']) {
      await nav(tab)
      assert.match(await panel(), coverage)
    }
    assert.match(await report(page), coverage)
  })

  test('智能手环 · 硬件加购不能替代同渠道或跨渠道会员续费 ' + width, async t => {
    const page = await band(t, width, { mode: 'bundle' })
    const { p, click, nav, panel, submit, sign, reconcile, importRows, checkGates, reopenCompleted } = page
    const plan = async channel => {
      await p.locator('.cohortPanel article').filter({ hasText: channel + ' · 会员' }).locator('[data-cohort]').click()
      await submit({ days: 30, source: '同一付费账户逐笔核对会员续费' })
    }
    await importRows('sales', [member(3), member(4)], /不能代替硬件核账/)
    assert.equal(await p.locator('[data-sale=cost]').count(), 0)
    await plan('配套 App')
    await importRows('sales', [hardware(1), hardware(2)], /结余 ¥2120\.00/)
    assert.equal(await p.locator('[data-sale=cost]').count(), 1)
    await reconcile(20, 30, book)
    await sign(4)
    await sign(5)
    await checkGates('sales', /风险/, [6, 7])
    assert.match(await panel(), /配套 App · 会员 19 元组.*尚无同客正常价续费/)
    assert.match(await panel(), /到期复购 4 \/ 20 人/)
    assert.match(await panel(), /到期续费 0 \/ 10 人/)
    await importRows('sales', [member(3, 1), member(4, 1, '配套 App', 3), member(5, 0, '官方店')], /新增 1 条 · 更正 2 条/)
    await plan('官方店')
    await reconcile(20, 30, book)
    await checkGates('sales', /风险/, [6, 7])
    assert.match(await panel(), /官方店 · 会员 19 元组.*尚无同客正常价续费/)
    await importRows('sales', [member(5, 1, '官方店')], /更正 1 条/)
    await reconcile(20, 30, book)
    await sign(6)
    await sign(7)
    await reopenCompleted()
    const saved = await report(page)
    assert.match(saved, /会员 19 元组.*续费追踪覆盖率 3 \/ 5 人/)
    assert.match(saved, /到期续费 2 \/ 8 人/)
    await nav('sales')
    // Opening five memberships after one cancellation, then fully refunding one and returning ¥6,
    // leaves four eligible members at ¥70. A hardware return does not cancel another service.
    const adjusted = member(3, 1, '配套 App', 4, { cancelled: 1, refunded: 1, partial: 6 })
    await importRows('sales', [adjusted, hardware(1, { refunded: 1 })], /更正 2 条/)
    assert.match(await panel(), /净收入 ¥4041\.00 · 累计结余 ¥1966\.00/)
    await reconcile(20, 30, book)
    await reopenCompleted()
    const afterRefund = await report(page)
    assert.match(afterRefund, /硬件净收入 ¥3781\.00，已退 ¥199\.00/)
    assert.match(afterRefund, /会员净收入 ¥260\.00，已退 ¥44\.00/)
    assert.match(afterRefund, /到期续费 2 \/ 7 人/)
    assert.match(afterRefund, /续费追踪覆盖率 3 \/ 5 人/)
    await nav('sales')
    await importRows('sales', [member(4, 0)], /更正 1 条/)
    await reconcile(20, 30, book)
    await checkGates('sales', /风险/, [6, 7])
    assert.match(await panel(), /配套 App · 会员 19 元组.*尚无同客正常价续费/)
    await importRows('sales', [member(4, 1), member(5, 1, '官方店', 5, { variable: 100 })], /更正 2 条/)
    await checkGates('cost', /风险/)
  })

  test('智能手环 · 硬件改价、企业换付、增设会员与会员改价后重核 ' + width, async t => {
    const page = await band(t, width)
    const { p, click, nav, panel, submit, sign, configure, importRows, reconcile, gate, reopenCompleted } = page
    const stale = async () => {
      await nav('gates')
      assert.match(await panel(), /原评审待复核/)
      assert.equal(await p.locator('.gateHistory').count(), 8)
      for (const i of [4, 6, 7]) assert.doesNotMatch(await gate(i), /已记录/)
      await nav('sales')
      assert.equal(await p.locator('[data-sale=cost]').count(), 0)
      assert.match(await panel(), /历史参照/)
      await click('#rdPanel [data-rd=cost]')
      assert.equal(await p.isChecked('#rNumbers [name=actual]'), false)
    }
    await importRows('sales', [hardware(1), hardware(2)], /新增 2 条/)
    await reconcile(20, 30, book)
    for (let i = 4; i <= 7; i++) await sign(i)
    await reopenCompleted()
    await configure('hardware', { price: '手环每只 299 元' })
    await stale()
    await configure('hardware', { payer: '企业采购部门' })
    await stale()
    await configure('bundle')
    await stale()
    await nav('sales')
    await importRows('sales', [hardware(3), hardware(4)], /新增 2 条/)
    await reconcile(20, 30, book)
    await nav('gates')
    for (const i of [6, 7]) assert.match(await gate(i), /待核/)
    await nav('sales')
    await importRows('sales', [member(5, 1), member(6, 1)], /新增 2 条/)
    await p.locator('.cohortPanel article').filter({ hasText: '配套 App' }).locator('[data-cohort]').click()
    await submit({ days: 30, source: '会员实收与到期清单' })
    await reconcile(20, 30, book)
    await reopenCompleted()
    await configure('bundle', { membership: '每月 29 元' })
    await stale()
    await nav('sales')
    await click('[data-receipt=sales]')
    const header = (await p.inputValue('#receiptInput')).trim()
    await p.fill('#receiptInput', header + '\n' + member(5, 1))
    await click('#receiptForm [type=submit]')
    assert.match(await p.innerText('#receiptForm .rdError'), /原凭据的收费规则或收入类型不符/)
  })
}
