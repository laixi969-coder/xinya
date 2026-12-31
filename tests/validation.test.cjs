const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const { webcrypto } = require('node:crypto')
const api = vm.runInNewContext(
  ['team', 'spec', 'sales', 'landscape', 'economics', 'commercial', 'validation', 'receipts', 'req-input']
    .map((s) => fs.readFileSync('src/ui/' + s + '.js', 'utf8'))
    .join('\n;\n') +
    '\n;({trialRevision,trialScope,compareEconomics,readBatches,receiptDraft,receiptHeaders,assessBusinessScope,marketSignals,marketContext,validLine})',
  { crypto: webcrypto, structuredClone, document: { addEventListener() {} } },
)
function plan(period = '一个营业日') {
  const row = { price: 9, volume: 68, cost: 5, capacity: 100, fixed: 90, stock: 0, fee: 0, available: true }
  const routes = ['老品', '加料', '团订'].map((title, i) => ({
    title,
    channel: '楼宇',
    unit: '杯',
    customer: '白领',
    row:
      i === 2 ? row : { ...row, price: i ? 12 : 10, volume: 85, stock: 100, fee: 20, fixed: 0, cost: i ? 6.5 : 5 },
  }))
  return { commercial: { period, index: 2, routes } }
}
function batch(t, fields = {}) {
  return api.readBatches([
    {
      id: 'batch1',
      source: '栋一',
      sampleId: '',
      sampleName: '',
      date: '2025-02-11',
      bias: 'regular',
      channel: '楼宇',
      price: 9,
      reach: 100,
      paid: 68,
      delivered: 68,
      refunded: 0,
      units: 68,
      independent: true,
      proof: '凭据甲',
      repeat: null,
      variable: 340,
      fixed: 110,
      spend: 0,
      scope: api.trialScope(t.commercial),
      ...fields,
    },
  ])[0]
}
test('全退仍占产能，部分退款改变净收入，用精确总额复核门槛', () => {
  const t = plan()
  const review = (f) => api.trialRevision(t, { batches: [batch(t, f)] })
  assert.match(review({ reach: 120, paid: 120, delivered: 120, refunded: 30, units: 90 }).hold, /产能/)
  assert.match(review({ refunded: 17, units: 51 }).threshold, /最多保留 75杯/)
  assert.match(review({ variable: 800, fixed: 0 }).threshold, /增加销量会亏损/)
  assert.equal(review({ partial: 0.01 }).calc.results[2].net, 16199)
  assert.match(review({}).breakdown, /相对 A 的差额 ¥-18.00/)
  assert.match(review({ paid: 1, delivered: 1, price: 612, fixed: 90 }).hold, /仅一位/)
  assert.equal(t.commercial.routes[2].row.fixed, 90)
})
test('同月、同周、跨渠道和改价不拼接，实测低于对照暂停扩大', () => {
  for (const period of ['一个月', '一周', '14天']) {
    const t = plan(period)
    assert.match(api.assessBusinessScope({ batches: [batch(t), batch(t, { date: '2025-02-13' })] }, t), /重叠/)
  }
  const t = plan()
  for (const fields of [
    { channel: '新店' },
    { price: 8 },
    { scope: undefined },
    { units: undefined },
    { paid: 72 },
  ])
    assert.ok(api.assessBusinessScope({ batches: [batch(t, fields)] }, t))
  assert.match(api.trialRevision(t, { batches: [batch(t)] }).hold, /未独立领先/)
  assert.match(api.trialRevision(t, { batches: [batch(t)], saleRestriction: '未验收' }).hold, /未验收/)
})
test('按期末选最近完整一期，未确认的独立周期只参与整账风险，不改写复算', () => {
  const t = plan()
  const full = batch(t)
  const old = batch(t, { date: '2025-02-01', fixed: 100 })
  const earlier = batch(t, { date: '2025-02-10', scope: undefined, fixed: 70 })
  const later = batch(t, { date: '2025-02-12', scope: undefined, fixed: 80 })
  for (const batches of [[earlier, full], [full, later], [later, old, full, earlier]]) {
    const revision = api.trialRevision(t, { batches })
    assert.equal(revision.calc?.results[2].net, 16200)
    assert.match(revision.text, /2025-02-11.*超过 A 需 73杯/)
    assert.match(revision.hold, /未确认完整周期/)
  }
  const loss = api.trialRevision(t, { batches: [full, { ...earlier, fixed: 500 }] })
  assert.equal(loss.calc.results[2].net, 16200)
  assert.match(loss.hold, /未获正结余/)
  assert.match(loss.text, /未确认完整周期/)
  assert.equal(api.trialRevision(t, { batches: [earlier, later] }).calc, undefined)
  assert.equal(api.trialRevision(t, { batches: [full, earlier], saleRestriction: '未验收' }).calc, undefined)
  for (const change of [{ channel: '异地' }, { price: 8 }, { units: undefined }, { paid: 69 }])
    assert.equal(api.trialRevision(t, { batches: [full, { ...earlier, ...change }] }).calc, undefined)
})
test('部分批次与完整期相交时不校准，不明的自定义期长需人工核实', () => {
  for (const [period, date, allowed] of [
    ['一个营业日', '2025-03-01', false],
    ['一个营业日', '2025-02-28', true],
    ['一个月', '2025-03-28', false],
    ['一个月', '2025-02-28', true],
    ['一周', '2025-02-23', false],
    ['一周', '2025-02-22', true],
    ['14天', '2025-03-14', false],
    ['14天', '2025-03-15', true],
    ['试点周期', '2025-02-28', false],
  ]) {
    const t = plan(period)
    const complete = batch(t, { date: '2025-03-01' })
    const pending = batch(t, { date, scope: undefined })
    const revision = api.trialRevision(t, { batches: [complete, pending] })
    assert.equal(!!revision.calc, allowed, period + ' ' + date)
    assert.match(revision.hold, allowed ? /未确认完整周期/ : /重叠|同一期|自定义/)
  }
})
test('现金按分回放，先验与试销基准分开，检查全容量整数门槛', () => {
  // Exhaustive small-volume search, independent of the production binary search.
  const t = plan(),
    ref = t.commercial.routes[2].row
  for (const stock of [0, 9, 51, 75, 100])
    for (const refunded of [0, 15, 37])
      for (const variable of [0, 102.12, 371.19, 700]) {
        ref.stock = stock
        const units = 68 - refunded
        const r = api.trialRevision(t, { batches: [batch(t, { refunded, variable, units, partial: 12.34 })] })
        const x = r.calc.results[2]
        assert.equal(x.net, units * 900 - 1234 - 11000 - Math.round(variable * 100))
        const net = (q) =>
          ((units * 900 - 1234) * q) / units -
          (Math.round(variable * 100) * Math.max(stock, (q * 68) / units)) / Math.max(stock, 68) -
          11000
        const domain = Array.from({ length: Math.floor((100 * units) / 68) + 1 }, (_, i) => i)
        assert.equal(x.breakEven, domain.find((q) => Math.round(net(q)) >= 0) ?? null)
        assert.equal(x.beat, domain.find((q) => Math.round(net(q)) > 18000) ?? null)
      }
})
test('导入一次、重导、修正空值、凭据冲突及损坏整批拒绝', () => {
  const t = plan()
  const csv = (text, study) => api.receiptDraft('sales', api.receiptHeaders.sales + '\r\n' + text, t, study)
  const row = '2025-02-11,凭据一,"A,1",楼宇,正常价,是,100,68,68,0,9,340,0,110,68,200,20,4,是,10,0,8,10,20,15'
  const first = csv(row)
  assert.equal(first.patch.batches[0].oldOrders, 10)
  assert.equal(first.patch.batches[0].competitor, 20)
  assert.throws(() => csv(row.replace('10,0,8,10,20,15', '10,33,8,10,20,15')), /缺货/)
  assert.throws(() => csv(row.replace('10,0,8,10,20,15', '10,0,8,10,20,31')), /购买来源合计/)
  const limited = csv(row.replace('10,0,8,10,20,15', '10,32,8,10,20,15'))
  assert.match(api.trialRevision(t, limited.patch).text, /32 人因缺货.*同类竞品转入 20 人/)
  assert.equal(first.patch.batches[0].source, 'A,1')
  assert.equal(csv(row, first.patch).updated, 0)
  const blank = row.replace('68,200,20,4,是', ',,,,是')
  assert.equal(csv(blank, first.patch).updated, 0)
  const correction = csv(row.replace('200,20', '0,20'), first.patch)
  assert.equal(correction.updated, 1)
  assert.equal(correction.patch.batches[0].partial, 0)
  for (const invalid of [
    row + '\n' + row,
    row + '\n坏行',
    row.replace('楼宇', '其他渠道'),
    row.replace('9,340', '9,1e3'),
    row.replace('200,20', '999,20'),
  ])
    assert.throws(() => csv(invalid, first.patch))
  assert.equal(first.patch.batches[0].partial, 200)
})
test('竞品报价按当前渠道和单位压力试算，报价更新使旧引用待核，未复购不得当正向片段', () => {
  const t = plan()
  const date = new Date().toLocaleDateString('sv-SE')
  const make = (price) =>
    api.receiptDraft('market', api.receiptHeaders.market + '\n' + date + ',同城,甲,楼宇,杯,' + price + ',一杯,', t)
  t.landscape = make(8).patch.landscape
  assert.match(api.marketContext(t, null, t.commercial), /C 高于样本.*¥114.00/)
  assert.equal(make(8).updated, 0)
  t.landscape = make(10).patch.landscape
  assert.equal(t.landscape.rows[0].rev, 2)
  assert.match(api.marketContext(t, null, t.commercial), /C 低于样本.*¥250.00/)
  const signals = api.marketSignals({
    ev: ['未复购', '不再续约', '再次购买'].map((text) => ({ text, kind: 'market' })),
  })
  assert.equal(signals[1][1].length, 2)
  assert.equal(signals[2][1].length, 1)
})
test('老款实际损失替换假设，无法再用单品盈利解释产品线增量', () => {
  const t = plan()
  const p = (t.commercial.portfolio = {
    base: 100,
    margin: 6,
    old: 25,
    share: 0,
    response: 'induced',
    rows: Array.from({ length: 3 }, () => ({ remaining: 25, reply: null, replyOld: null, alone: null })),
  })
  assert.ok(api.validLine(p, t.commercial.routes))
  const read = (oldOrders) => api.trialRevision(t, { batches: [batch(t, { oldOrders })] })
  assert.match(read(undefined).hold, /老款实销/)
  assert.equal(read(10).line.rows[2].weighted, -2800)
  assert.match(read(10).hold, /未证明正增量/)
  assert.equal(p.rows[2].remaining, 25)
  assert.equal(read(25).line.rows[2].weighted, 6200)
  assert.equal(api.validLine({ ...p, share: 101 }, t.commercial.routes), false)
})

test('多件订单、全退与备量并存，随机生成 12000 组实收和费用，逐一枚举所有可行销量', () => {
  let seed = 0x62250f9
  function rand(n) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return Math.floor((seed * n) / 4294967296)
  }
  for (let n = 0; n < 12000; n++) {
    const capacity = 1 + rand(160),
      stock = rand(capacity + 1),
      size = 1 + rand(Math.min(6, capacity))
    const orders = 1 + rand(Math.floor(capacity / size)),
      retained = 1 + rand(orders),
      volume = retained * size
    const row = { stock, price: 9, fee: 0, cost: 5, fixed: 0, capacity, volume, available: true }
    const ref = { ...row, cost: rand(1500) / 100, stock: 0 }
    const revenue = retained + rand(899 * size * retained),
      variable = rand(1600 * volume),
      fixed = rand(5000),
      spend = rand(400)
    const { results } = api.compareEconomics([ref, ref, row], {
      units: volume,
      index: 2,
      totals: { retained, orders, revenue, variable, fixed, spend },
    })
    const x = results[2]
    assert.equal(x.net, revenue - variable - spend - fixed)
    const prepared = Math.max(stock, size * orders)
    let be = null,
      win = null
    for (let q = 0; q * orders <= capacity * retained; q++) {
      const den = prepared * volume * retained
      const v = revenue * q * prepared * retained - variable * volume * Math.max(stock * retained, q * orders)
      // Exact small amounts, tie away from zero before the two period charges.
      const profit = Math.sign(v) * Math.floor((Math.abs(v) * 2 + den) / (den * 2)) - spend - fixed
      if (be === null && profit >= 0) be = q
      if (win === null && profit > results[0].net) win = q
    }
    assert.equal(x.breakEven, be)
    assert.equal(x.beat, win)
  }
})
