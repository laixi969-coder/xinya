const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { warehouse, modes, terms } = require('./warehouse-setup.cjs')

for (const width of [1360, 390]) for (const mode of modes) {
  test('智能仓储 · ' + mode + ' · 选题至 G7、退款、回款、合同变更 · ' + width, async t => {
    const page = await warehouse(t, width, mode)
    const { nav, panel, record, startLine, submit, sign, audit, configure, checkGates, reopenCompleted, p, click } = page
    await record(1)
    await startLine(2, { fields: { refund: 4000 } })
    if (mode === 'whole') {
      await p.selectOption('#saleForm [name=stage]', 'initial')
      await click('#addStage')
      await page.fill({ site: '仓2', team: '联合组', accepted: '2025-03-06', signer: '信息部', receipt: 'UAT2 终验' })
      await page.fill({ label: '预付款', amount: 36000, received: 36000, refund: 0 })
      await click('#addPayment')
      await page.fill({ label: '验收款', amount: 72000, received: 72000, due: '2025-03-07', on: '2025-03-07', refund: 4000 })
      await click('#addPayment')
      await page.fill({ label: '质保金', amount: 12000, due: '2025-12-31', received: 12000, on: '2025-12-30' })
    }
    await submit()
    assert.match(await panel(), /实施净实收 ¥236000\.00/)
    assert.match(await panel(), /累计结余 ¥56000\.00/)
    await audit()
    for (let i = 4; i <= 7; i++) await sign(i)
    await reopenCompleted()
    if (mode === 'whole') {
      const [download] = await Promise.all([p.waitForEvent('download'), click('#rdPanel [data-lab=export]')])
      const report = fs.readFileSync(await download.path(), 'utf8')
      for (const fact of [terms.alt, terms.user, terms.pain, terms.buyer, terms.budgetOwner,
        '初验', '终验', '质保金', 'ERP E1', '¥236000.00', '¥56000.00']) assert.ok(report.includes(fact), fact)
      assert.doesNotMatch(report, /希望解决当前问题的人|沿用现有做法，遇到问题临时协调/)
      await nav('sales')
      assert.match(await panel(), /质保金/)
      assert.match(await panel(), /初验/)
      assert.match(await panel(), /2 家企业 · 2 份实施合同 · 2 个已验收站点/)
      for (const changes of [{ price: '每仓 15 万' }, { payer: '总集成商' }, { terms: '改为终验后全额结算' }]) {
        await configure(changes)
        await checkGates('sales', /风险/)
        await configure(terms)
        await audit()
      }
      await configure({ price: '' })
      await checkGates('research', /待/)
    }
  })
}
