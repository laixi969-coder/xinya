const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const code = ['sales', 'req-core', 'supply']
  .map((n) => fs.readFileSync('src/ui/' + n + '.js', 'utf8'))
  .join('\n;\n')
const api = vm.runInNewContext(
  code +
    '\n;({ readBatches, scopedSales, saleDraft, salesGroups, saleTotals, salesStatus, saleSummary, judge, supplyPresets })',
  { document: { addEventListener() {} } },
)
const batch = (n, extra = {}) => ({
  id: 'order' + n,
  sampleId: 'first',
  sampleName: '试点',
  bias: 'regular',
  independent: true,
  date: '2025-02-0' + n,
  source: '模拟社区' + n,
  channel: '门店',
  proof: '模拟订单' + n,
  reach: 10000,
  paid: 10000,
  delivered: 10000,
  refunded: 0,
  repeat: null,
  price: 1,
  variable: 9900,
  fixed: 0,
  spend: 0,
  ...extra,
})
function reconcile(rows) {
  const record = { batches: api.readBatches(rows), cost: {}, payer: '顾客', ev: [] }
  const draft = api.saleDraft(record, api.salesGroups(record)[0])
  return { ...record, ...draft, actual: true, cost: { ...draft.cost, capacity: '50000' } }
}
const first = reconcile([batch(1), batch(2)])
test('一个正常价盈利组不能掩盖其他成交价、渠道、促销、全退、未交付或零成交支出', () => {
  assert.equal(api.salesStatus(first).done, true)
  for (const change of [
    { variable: 15000 },
    { price: 0.9, variable: 15000 },
    { price: 0.9, channel: '线上', variable: 15000 },
    { bias: 'discount', variable: 15000 },
    { price: 0.9, refunded: 10000, variable: 0 },
    { price: 0.9, delivered: 0, variable: 0 },
    { price: 0.9, paid: 0, delivered: 0, variable: 0, spend: 900 },
    { price: 0.9, paid: 0, delivered: 0, variable: 0 },
  ]) {
    const r = { ...first, batches: [...first.batches, batch(3, change)] }
    assert.equal(api.salesStatus(r).done, false)
    assert.equal(api.salesStatus(r).blocked, true)
    assert.doesNotMatch(api.judge(r).resource, /扩大一批/)
  }
})
test('旧样品、路径错配和缺乏精确明细的旧均值均不能批准扩大', () => {
  const detached = api.scopedSales(first, {})
  const restriction = { ...first, saleRestriction: '渠道与原方案不符' }
  for (const r of [detached, restriction]) {
    assert.equal(api.salesStatus(r).blocked, true)
    assert.equal(api.salesStatus(r).done, false)
    assert.match(api.judge(r).why, /验收样品|渠道/)
    assert.doesNotMatch(api.judge(r).resource, /扩大一批/)
  }
  assert.equal(api.judge(detached).sales.confirmed, false)
  for (const edit of [{ refunded: 49 }, { variable: 9949 }, { price: 2, refunded: 5000 }]) {
    const old = { ...first, saleBinding: undefined, batches: first.batches.map((b) => ({ ...b, ...edit })) }
    assert.equal(api.judge(old).sales.confirmed, false)
    assert.equal(api.salesStatus(old).done, false)
  }
})
test('同样品同价的不同渠道只分组，不拼成已复现的交付；两组手输均值相同要指明核账组', () => {
  const r = reconcile([batch(1), batch(2, { channel: '线上' })])
  assert.equal(api.salesStatus(r).done, false)
  const online = [batch(1), batch(2)].map((b) => ({ ...b, id: b.id + 'X', proof: b.proof + 'X', channel: '线上' }))
  const mixed = { ...first, batches: [...first.batches, ...online] }
  assert.equal(api.salesStatus({ ...mixed, saleBinding: undefined }).done, false)
  assert.equal(api.salesStatus(mixed).done, true)
})
test('均值或总额未变也不能复用旧核账确认', () => {
  for (const edit of [{ refunded: 49 }, { variable: 9949 }, { channel: '异地' }, { price: 2, refunded: 5000 }]) {
    const r = { ...first, batches: first.batches.map((b) => ({ ...b, ...edit })) }
    assert.equal(api.salesStatus(r).done, false)
    assert.doesNotMatch(api.judge(r).resource, /扩大一批/)
  }
})
test('按分汇总，不让单均取整改变盈亏符号、回本量和投资判断', () => {
  for (const [refunded, spend, variable, fixed, cents] of [
    [51, 40, 9800.01, 100, 1798],
    [49, 50, 9800.01, 100, 198],
    [0, 0, 9999, 0, 200],
    [49, 50, 9801.01, 100, -2],
  ]) {
    const r = reconcile([1, 2].map((i) => batch(i, { refunded, spend, variable, fixed })))
    const j = api.judge(r)
    assert.equal(j.cost.surplus, cents)
    assert.equal(api.salesStatus(r).done, cents > 0)
    assert.equal(j.cost.breakEven, Math.ceil(((spend + fixed) * 2 * 20000) / ((spend + fixed) * 2 + cents / 100)))
  }
})
test('一单多件、部分退款及复购到期分母在台账、汇总及资金参考中保持同一口径', () => {
  const data = batch(1, {
    units: 20000,
    mature: 20,
    repeat: 5,
    refunded: 10,
    partial: 7.58,
    sampleId: '',
    sampleName: '',
  })
  const rows = api.readBatches([data])
  const total = api.saleTotals(rows)
  assert.equal(total.revenue, 998242)
  assert.equal(total.balance, 8242)
  assert.equal(total.retained, 9990)
  const report = api.saleSummary(rows[0]).join(' ')
  assert.match(report, /到期复购率 25\.0%/)
  assert.match(report, /交付未退商品总量 20000 件/)
  assert.match(report, /部分退款 ¥7\.58/)
  assert.match(api.saleSummary(batch(1, { repeat: 5 })).join(' '), /复购 未测/)
  for (const patch of [{ units: 9990 }, { partial: 0 }]) {
    const batches = [{ ...data, ...patch }]
    assert.equal(api.supplyPresets({}, { batches, cost: { revenue: '1', orders: '10000' } }).length, 0)
  }
  for (const change of [
    { mature: 4 },
    { mature: 9991 },
    { mature: '20' },
    { units: 9989 },
    { units: 20000.1 },
    { partial: -1 },
    { partial: 1.001 },
    { partial: 9990 },
    { partial: 9890.11 },
    { refunded: 10000, repeat: 0, mature: 0, partial: 0 },
  ])
    assert.throws(() => api.readBatches([{ ...data, ...change }]))
})
test('同一渠道在同一核账区间共用产能，按月核账涵盖整月，退货仍占用产能', () => {
  const check = (date, period = first.period, bias = 'regular') =>
    api.salesStatus({
      ...first,
      period,
      cost: { ...first.cost, capacity: '25000' },
      batches: [...first.batches, batch(3, { date, price: 2, bias, refunded: 5000, variable: 9000 })],
    })
  assert.equal(check('2025-02-03').done, true)
  assert.equal(check('2025-02-01').done, false)
  assert.match(check('2025-02-02', first.period, 'discount').detail, /30000 单.*25000 单/)
  assert.equal(check('2025-02-28', '2025年2月').blocked, true)
  assert.equal(check('2025-03-01', '2025年2月').done, true)
})

test('活动签到与退票校验拒绝日期冲突、超额退票及少记团体占位', () => {
  const ticket = batch(1, {
    session: '读书会 A', attendedOn: '2025-02-08', paid: 6, delivered: 5, cancelled: 1,
    refunded: 1, units: 80, seats: 100, variable: 0,
  })
  const [parsed] = api.readBatches([ticket])
  assert.equal(api.saleTotals([parsed]).orders, 5)
  assert.equal(api.saleTotals([parsed]).retained, 4)
  assert.equal(api.saleTotals([parsed]).revenue, 400)
  for (const invalid of [
    { session: '\u200B' }, { session: 'A'.repeat(81) }, { cancelled: 2 }, { cancelled: -1 }, { cancelled: 0.5 },
    { attendedOn: '' }, { attendedOn: '2025-02-30' }, { attendedOn: '2025-01-31' }, { attendedOn: '2999-12-30' },
    { seats: 80 }, { seats: 81 }, { seats: 100.5 }, { seats: '100' },
  ]) assert.throws(() => api.readBatches([{ ...ticket, ...invalid }]), /场次|到场/)
})

test('活动旧记录可读但须补签到，改期须同步，独立客源按实际到场日去重', () => {
  const review = (...rows) => api.salesStatus({ ...reconcile(rows), subject: 'event' })
  const a = batch(1, { session: 'A', attendedOn: '2025-02-10', seats: 10000 })
  const b = batch(2, { session: 'B', attendedOn: '2025-02-10', seats: 10000 })
  assert.match(review(batch(1), batch(2)).detail, /补录活动场次/)
  assert.equal(review(a, b).done, true)
  assert.equal(review(a, { ...b, source: a.source }).done, false)
  assert.match(review(a, { ...b, session: ' Ａ ', attendedOn: '2025-02-11' }).detail, /日期不一致/)
})

test('同场补票占实账订单上限，不受付款日、渠道或票价影响，另场单独核算', () => {
  const a = batch(1, { session: 'A', attendedOn: '2025-02-10', seats: 10000 })
  const b = batch(2, { session: 'B', attendedOn: '2025-02-11', seats: 10000 })
  const record = reconcile([a, b])
  const review = (session) => api.salesStatus({
    ...record, subject: 'event', cost: { ...record.cost, capacity: 25000 },
    batches: [...record.batches, batch(3, {
      session, channel: '合作方', bias: 'discount', price: 0.9, variable: 7500, attendedOn: b.attendedOn, seats: 10000,
    })],
  })
  assert.match(review('Ｂ\u200b').detail, /各渠道.*30000 单.*上限 25000 单/)
  assert.equal(review('午后另场').done, true)
})

test('空间试销旧账保留但不推测到访日期，预约、退款与到访分别校验', () => {
  const slot = {
    resource: '自习区', scheduledOn: '2025-02-10', attendedOn: '2025-02-10',
    startTime: '09:00', endTime: '10:00', seats: 10000, units: 10000,
  }
  const venue = (rows) => ({ ...reconcile(rows), subject: 'venue' })
  const legacy = venue([batch(1), batch(2)])
  assert.match(api.salesStatus(legacy).detail, /补录空间/)
  const a = batch(1, slot)
  const b = batch(2, { ...slot, startTime: '10:00', endTime: '11:00' })
  assert.equal(api.judge(venue([a, b])).sales.crossDay, false)
  assert.equal(api.salesStatus(venue([a, { ...b, source: a.source }])).done, false)
  const rescheduled = { ...b, attendedOn: '2025-02-11', date: a.date }
  assert.equal(api.judge(venue([a, rescheduled])).sales.crossDay, true)
  for (const change of [
    { resource: ' \u200b' }, { scheduledOn: '2025-01-31' }, { scheduledOn: '2025-02-29' },
    { startTime: '9:00' }, { startTime: '10:00' }, { endTime: '24:60' },
    { attendedOn: '2025-01-01' }, { attendedOn: '' }, { seats: 9999 }, { cancelled: 1 },
  ]) assert.throws(() => api.readBatches([{ ...a, ...change }]), /分区|预约|时段|到场/)
})

test('空间核账汇总实际到访窗口内同一分区各渠道的订单，按分区隔离，独立客源仍按原渠道核对', () => {
  const a = { resource: 'A 区', scheduledOn: '2025-02-05', startTime: '09:00', endTime: '12:00', seats: 10000 }
  const record = reconcile([batch(1, { ...a, attendedOn: '2025-02-10' }), batch(2, { ...a, attendedOn: '2025-02-12' })])
  const review = (resource, attendedOn) => api.salesStatus({
    ...record, subject: 'venue', cost: { ...record.cost, capacity: 25000 },
    batches: api.readBatches([...record.batches, batch(3, {
      ...a, channel: '社群补位', resource, attendedOn, price: 0.9, bias: 'discount', variable: 7500,
    })]),
  })
  assert.match(review('Ａ\u200b区', '2025-02-11').detail, /各渠道.*30000 单.*上限 25000 单/)
  assert.equal(review('B 区', '2025-02-11').done, true)
  assert.equal(review('A 区', '2025-02-13').done, true)
})
