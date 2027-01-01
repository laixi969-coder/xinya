const { test } = require('node:test')
const assert = require('node:assert/strict')
const { community } = require('./community-setup.cjs')
const pending = { hours: 0, proof: '', followProof: '', due: '2025-08-04' }
const missed = { state: 'missed', follow: 'pending' }
const order = (i, date, channel, n, delivered = n, price = 30) =>
  [
    '2025-08-' + date,
    '街道结算 S' + i,
    '站点' + i,
    channel,
    '正常价',
    '是',
    n,
    n,
    delivered,
    0,
    price,
    20 * delivered,
    0,
    0,
    delivered,
    0,
    '',
    '',
    '否',
    '',
    0,
    '',
    '',
    '',
    '',
  ].join(',')

for (const width of [1360, 390]) {
  test('公益 · 跨渠道超排、漏访、补访、撤回及停班 ' + width, async (t) => {
    const { p, nav, panel, follow, checkGates, shift, visit, record, sign, projectList, click, evidence } =
      await community(t, width)
    await shift(1)
    await shift(2)
    await visit(1)
    await visit(2, {}, { shift: '班1' })
    assert.match(await panel(), /跨渠道 2\/1 次，4\/2 人时/)
    await checkGates('supply', /风险/, [5, 7])
    await follow('supply', /排班/)
    await record('visits', pending, { shift: '班2', ...missed }, 1)
    assert.match(await panel(), /漏访逾期 1 单/)
    await checkGates('sales', /风险/)
    await follow('sales', /待履约/)
    await record(
      'visits',
      { hours: 2, proof: '补访签收', followProof: '补访回访' },
      { state: 'madeUp', follow: 'done' },
      1,
    )
    await visit(
      3,
      { ...pending, proof: '撤回记录', due: '' },
      { shift: '班1', consent: 'no', state: 'cancelled', follow: 'pending' },
    )
    assert.match(await panel(), /已完成 2\/2 次/)
    for (let i = 4; i <= 7; i++) await sign(i)
    await evidence('unsustainable', '志愿者停班，经费中断。', '2025-09-01')
    await checkGates('research', /风险/, [4, 6, 7])
    await nav('gates')
    assert.doesNotMatch(await projectList('done'), /邻里守望/)
    assert.match(await projectList('risk'), /邻里守望/)
    await click('[data-gate=decide]')
    assert.equal(await p.locator('#gateAck').count(), 1)
  })
  test('公益 · 未到账、人员不足、退款、经费缺口恢复 ' + width, async (t) => {
    const { panel, checkGates, shift, visit, fund, record, sign, reopenCompleted, projectList } = await community(
      t,
      width,
      'donation',
    )
    await shift(1, { people: 1 })
    await shift(2)
    await fund('grant', 40, 0, { received: 10 })
    assert.match(await panel(), /可用 1 人，每次需 2 人/)
    await record('shifts', { people: 2 }, {}, 0)
    assert.match(await panel(), /承诺未到 ¥30.00.*缺口 ¥30.00/)
    await checkGates('supply', /风险/, [5, 7])
    await visit(1)
    await visit(2)
    await record('funds', { received: 40, spent: 40 }, {}, 0)
    for (let i = 4; i <= 7; i++) await sign(i)
    await record('funds', { refund: 10, spent: 30 }, {}, 0)
    assert.match(await panel(), /缺口 ¥10.00/)
    await checkGates('supply', /风险/, [4, 5, 7])
    assert.doesNotMatch(await projectList('done'), /邻里守望/)
    await record('funds', { refund: 0, spent: 40 }, {}, 0)
    await reopenCompleted()
  })
  test('公益 · 旧单跟踪、新版服务证据、实验复核及重新签署 ' + width, async (t) => {
    const { p, nav, panel, click, submit, gate, shift, visit, record, sample, sign, projectList } = await community(
      t,
      width,
    )
    await shift(1)
    await shift(2)
    await visit(1)
    await visit(2)
    for (let i = 4; i <= 6; i++) await sign(i)
    await click('[data-gate=plan]')
    await p.selectOption('#gateForm [name=stage]', '7')
    await submit({ hypothesis: '换班可交接', method: '核对两次探访', metric: '本人签收', threshold: '两次均确认' })
    await click('[data-gate=result]')
    await p.selectOption('#gateForm [name=outcome]', '达标')
    await submit({ actual: '2 次', evidence: '签收 B' })
    await sign(7)
    await visit(3, pending, { shift: '班2', ...missed })
    await sample('试点 C', '2025-08-03')
    await nav('gates')
    assert.match(await panel(), /历史版本或原条件 1 单，漏访逾期 1 单/)
    for (const i of [4, 6, 7]) assert.doesNotMatch(await gate(i), /已记录/)
    await record('visits', { proof: '本人取消凭据' }, { state: 'cancelled' }, 2)
    assert.match(await panel(), /历史版本或原条件 0 单/)
    await shift(4)
    await shift(5)
    await visit(4)
    await visit(5)
    await nav('gates')
    assert.match(await gate(7), /风险/)
    await click('[data-gate=verifyVersion]')
    await submit({ reviewer: '模拟服务站', evidence: '试点 C 换班后复验签收' })
    assert.match(await panel(), /原评审待复核/)
    assert.doesNotMatch(await projectList('done'), /邻里守望/)
    await click('[data-gate=decide]')
    await submit({ reason: '核对新版服务结果', next: '下一片区' })
    await p.reload()
    await projectList('done', true)
    assert.equal(await p.locator('.gateHistory').count(), 9)
  })
  test('服务采购 · 更换付款方、单价、跨渠道共用容量及同版欠单 ' + width, async (t) => {
    const { p, nav, panel, click, submit, configure, projectList, importRows, reconcile, sign, gate, checkGates } =
      await community(t, width)
    const terms = { payer: '街道', price: '每次 30 元' }
    await configure(terms, 'business')
    await nav('sales')
    await importRows('sales', [order(1, '01', '街道', 10), order(2, '08', '街道', 10)], /200.00/)
    await reconcile(20, 20, '两期服务单据')
    for (let i = 4; i <= 7; i++) await sign(i)
    for (const changes of [{ payer: '基金会' }, { price: '每次 12 元' }]) {
      await configure({ ...terms, ...changes }, 'business')
      await nav('gates')
      assert.doesNotMatch(await gate(7), /已记录/)
      assert.doesNotMatch(await projectList('done'), /邻里守望/)
    }
    await configure(terms, 'business')
    await nav('sales')
    await importRows('sales', [order(3, '05', '机构', 4, 4, 35)], /60.00/)
    await reconcile(20, 20, '两期服务单据')
    await checkGates('cost', /风险/, [4, 7])
    await nav('review')
    assert.match(await panel(), /24.*20/)
    await nav('sales')
    await click('.rdRow:has-text("第 2 批") [data-sale=edit]')
    await submit({ delivered: 9 })
    await configure({}, 'internal')
    await checkGates('sales', /风险/)
    await nav('gates')
    assert.match(await panel(), /1 单已付款未交付/)
    await configure({}, 'public')
    await checkGates('sales', /风险/)
    assert.equal(await p.locator('[data-sale=add]').count(), 0)
    await click('.rdRow:has-text("第 2 批") [data-sale=edit]')
    await submit({ delivered: 10 })
    await nav('gates')
    assert.doesNotMatch(await panel(), /1 单已付款未交付/)
  })
  test('服务采购 · 资金缺口在切换为内部使用和公益后仍阻止无提示签字 ' + width, async (t) => {
    const { p, nav, click, submit, configure, projectList, importRows, reconcile, sign, checkGates, panel } =
      await community(t, width)
    await configure({ payer: '街道', price: '每次 30 元' }, 'business')
    await nav('sales')
    await importRows('sales', [order(1, '01', '街道', 10), order(2, '08', '街道', 10)], /200.00/)
    await reconcile(20, 20, '两期采购凭据')
    for (let i = 4; i <= 7; i++) await sign(i)
    await nav('supply')
    await click('[data-supply=quote]')
    await p.selectOption('#supplyQuote [name=qc]', 'pass')
    await submit({
      name: '服务站',
      reference: '每次交通物资 20 元',
      moq: 1,
      unit: 20,
      processing: 0,
      mold: 0,
      testing: 0,
      freight: 0,
      storage: 0,
      sampleDays: 2,
      lead: 3,
      deposit: 100,
      balanceDays: 0,
      qualityNote: '试点 B 签收通过',
    })
    await click('[data-supply=scenario]')
    await submit({
      name: '两周 20 次',
      production: 20,
      sales: 20,
      price: 30,
      budget: 100,
      returns: 0,
      fee: 0,
      cac: 0,
      days: 14,
      collection: 0,
    })
    for (const kind of ['internal', 'public']) {
      await configure({}, kind)
      await checkGates('supply', /风险/, [4, 5, 7])
      await nav('gates')
      assert.match(await panel(), /资金缺口 ¥300.00/)
      assert.doesNotMatch(await projectList('done'), /邻里守望/)
      assert.match(await projectList('risk'), /邻里守望/)
      await click('[data-gate=decide]')
      await p.selectOption('#gateForm [name=decision]', '继续投入')
      assert.ok(await p.isVisible('#gateAck'))
      await p.keyboard.press('Escape')
    }
  })
}
