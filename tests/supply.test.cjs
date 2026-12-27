const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const source = ['engine', 'spec', 'sales', 'supply']
  .map((n) => fs.readFileSync('src/ui/' + n + '.js', 'utf8'))
  .join('\n;\n')
const api = vm.runInNewContext(
  source + '\n;({supplyCalc,supplyStatus,supplyText,validSupply,supplyPresets,supplyPanel,deliveryProfile})',
  {
    kit: require('../data/kit.json'),
    byid: new Map(),
    document: { addEventListener() {} },
    safe: String,
    rdButton: (_, label) => label,
  },
)
const quote = {
  id: 'quoted',
  specId: 'v1',
  name: '甲厂',
  reference: '虚构报价',
  qualityNote: '测试样件已验收',
  qc: 'pass',
  moq: 1000,
  yieldPct: 100,
  unit: 12,
  processing: 0,
  mold: 8000,
  testing: 2000,
  freight: 0,
  storage: 0,
  sampleDays: 0,
  lead: 20,
  deposit: 100,
  balanceDays: 0,
}
const plan = {
  id: 's1',
  name: '直采',
  source: '测试用情境',
  quote,
  production: 1000,
  sales: 1000,
  price: 30,
  returns: 0,
  fee: 0,
  cac: 0,
  days: 10,
  collection: 10,
  budget: 12000,
}
function project(s = plan) {
  return { spec: { id: 'v1' }, supply: { quotes: [s.quote], scenarios: [s], selected: s.id } }
}
test('首批 8000 模具 + 1000 件 × 12 + 2000 样检，预算 12000，仍需 10000', () => {
  const result = api.supplyCalc(quote, plan)
  assert.equal(result.before, 22000 * 100)
  assert.equal(result.gap, 10000 * 100)
  assert.equal(result.balance, 8000 * 100)
  assert.equal(result.stock, 0)
  const st = api.supplyStatus(project())
  assert.equal(st.blocked, true)
  assert.equal(st.done, false)
  const text = api.supplyText(project(), { name: '测试产品' })
  assert.match(text, /资金缺口　¥10000.00/)
  assert.match(text, /品控.*已核实通过/)
  assert.match(text, /第 40 天.*回款.*30000.00/)
})
test('回款前、同日先付和回款后付尾款的现金低点不同，预算含全部负现金流', () => {
  const delayed = api.supplyCalc({ ...quote, sampleDays: 7 }, plan)
  assert.equal(delayed.shipDay, 27)
  assert.equal(delayed.payDay, 47)
  assert.equal(delayed.tailDay, 27)
  const terms = { ...quote, deposit: 10, balanceDays: 21 }
  const deferred = api.supplyCalc(terms, plan)
  assert.equal(deferred.before, 1120000)
  assert.equal(deferred.gap, 0)
  assert.equal(deferred.balance, 800000)
  assert.equal(api.supplyCalc({ ...terms, balanceDays: 20 }, plan).gap, 1000000)
  const loss = api.supplyCalc(terms, { ...plan, sales: 10 })
  assert.equal(loss.peak, 2170000)
  assert.equal(loss.gap, 970000)
  assert.equal(loss.stock, 990)
  assert.equal(api.supplyStatus(project({ ...plan, quote: terms })).done, true)
})
test('低于起订量按 MOQ 计费，发货受良率限制，退件向上取整且单列库存', () => {
  const q = { ...quote, yieldPct: 90.09, freight: 2, storage: 500, processing: 3 }
  const x = api.supplyCalc(q, {
    ...plan,
    production: 500,
    sales: 899,
    price: 50,
    returns: 10,
    fee: 10,
    cac: 1,
  })
  assert.equal(x.produced, 1000)
  assert.equal(x.good, 900)
  assert.equal(x.stock, 1)
  assert.equal(x.returned, 90)
  assert.equal(x.income, 809 * 45 * 100)
  assert.equal(x.reserve, (899 * 3 + 500) * 100)
  assert.equal(x.total, (15000 + 10000 + 899 * 3 + 500) * 100)
  assert.match(x.risks.join(''), /起订/)
  const limited = api.supplyCalc(q, plan)
  assert.equal(limited.sold, 900)
  assert.match(limited.risks.join(''), /良品/)
})
test('品控失败、待核、已通过，未选、已选、换版或重报价均有不同评审结果', () => {
  const ok = { ...plan, budget: 22000 }
  assert.equal(api.supplyStatus({}).blocked, false)
  const p = project(ok)
  assert.equal(api.supplyStatus(p).done, true)
  for (const qc of ['pending', 'fail']) {
    const state = api.supplyStatus(project({ ...ok, quote: { ...quote, qc } }))
    assert.equal(state.done, false)
    assert.equal(state.blocked, qc === 'fail')
  }
  const unselected = { ...p, supply: { ...p.supply, selected: '' } }
  assert.equal(api.supplyStatus(unselected).done, false)
  assert.equal(api.supplyStatus(unselected).blocked, false)
  assert.equal(api.supplyStatus({ ...p, spec: { id: 'v2' } }).stale, true)
  const repriced = { ...p, supply: { ...p.supply, quotes: [{ ...quote, unit: 18 }] } }
  assert.equal(api.supplyStatus(repriced).stale, true)
  assert.match(api.supplyText(repriced, { name: '测试' }), /历史情境[\s\S]*¥12/)
  assert.equal(
    api.supplyStatus({ supply: project({ ...ok, quote: { ...quote, specId: '' } }).supply }).done,
    true,
  )
})
test('拒绝异常数值、重复编号、失联报价或错误选择，整批金额保持分级精度', () => {
  const data = project().supply
  assert.equal(api.validSupply(JSON.parse(JSON.stringify(data))), true)
  for (const q of [
    { unit: -1 },
    { unit: 0.001 },
    { deposit: 100.01 },
    { lead: 1.2 },
    { moq: '1' },
    { yieldPct: 0 },
    { balanceDays: false },
    { qc: 'x' },
    { specId: [] },
  ])
    assert.equal(api.validSupply({ ...data, quotes: [{ ...quote, ...q }] }), false)
  for (const s of [
    { returns: 101 },
    { budget: NaN },
    { price: 1.001 },
    { sales: 1.1 },
    { production: 0 },
    { cac: Infinity },
    { fee: -1 },
    { sales: true },
    { source: null },
    { quote: null },
    { quote: { ...quote, id: 'unknown' } },
  ]) {
    assert.equal(api.validSupply({ ...data, scenarios: [{ ...plan, ...s }] }), false)
  }
  for (const bad of [
    null,
    {},
    { selected: 'missing' },
    { quotes: [quote, quote] },
    { scenarios: [plan, plan] },
    { scenarios: [null] },
  ])
    assert.equal(api.validSupply(bad === null || !Object.keys(bad).length ? bad : { ...data, ...bad }), false)
  assert.equal(api.supplyCalc({ ...quote, yieldPct: 500 }, plan), null)
  assert.equal(api.supplyCalc(quote, { ...plan, budget: null }), null)
  const x = api.supplyCalc({ ...quote, unit: 9999999.99, deposit: 99.99 }, { ...plan, production: 1000000 })
  assert.equal(x.goods, 999999999000000)
  assert.equal(x.upfront + x.tail, x.total)
})
test('仅带入当前样品正常价首单与成本参考，原始账目保持不变', () => {
  const b = {
    sampleId: 'B',
    sampleName: '样品B',
    date: '2026-05-01',
    source: 'A',
    price: 20,
    paid: 20,
    delivered: 20,
    refunded: 2,
    spend: 12,
    variable: 0,
    fixed: 0,
    bias: 'regular',
  }
  const spec = { id: 'spec' }
  const t = {
    spec,
    samples: [{ id: 'B', name: '样品B', spec, date: '2026-04-01', checks: [{ result: 'pass' }] }],
  }
  const r = {
    batches: [b, { ...b, sampleId: 'A', price: 12 }, { ...b, bias: 'friend', price: 9 }],
    cost: { revenue: '18', orders: '20', cash: '45000', spend: '100', buyers: '10' },
    actual: true,
  }
  const old = JSON.stringify(r)
  const list = api.supplyPresets(t, r)
  assert.equal(list.length, 2)
  assert.equal(list[0].values.sales, 20)
  assert.equal(list[0].values.returns, 10)
  assert.equal(list[0].values.price, 20)
  assert.equal(list[0].values.cac, 0.6)
  assert.equal(list[1].values.price, 18)
  assert.equal(list[1].values.returns, 0)
  assert.equal(list[1].values.fee, 0)
  const six = api.supplyPresets(t, { batches: [{ ...b, paid: 6, delivered: 6, refunded: 1 }] })[0]
  assert.equal(api.supplyCalc(quote, { ...plan, ...six.values }).returned, 1)
  assert.equal(list[1].values.budget, 45000)
  list[1].values.budget = 1
  assert.equal(JSON.stringify(r), old)
})

test('试销全退率带入后，按原量试算能还原实际全退数，包含百万单上限', () => {
  for (const [orders, refunded] of [[10001, 1], [1000000, 1], [999999, 333333], [6, 1], [7, 7], [1, 0]]) {
    const batch = {
      sampleId: '', date: '2026-05-01', source: 'A', bias: 'regular', price: 20,
      paid: orders, delivered: orders, refunded, spend: 0, variable: 0, fixed: 0,
    }
    const [preset] = api.supplyPresets({}, { batches: [batch] })
    const result = api.supplyCalc(quote, { ...plan, production: orders, ...preset.values })
    assert.equal(result.returned, refunded, String(orders))
    assert.equal(result.gross, (orders - refunded) * 2000)
  }
  assert.equal(api.supplyCalc(quote, { ...plan, returns: 0.00001 }), null)
  assert.equal(api.supplyCalc(quote, { ...plan, returns: 12.34 }).returned, 124)
})

test('资金试算只按交付单数分摊获客支出，未交付和复购不能改变分母', () => {
  const batch = {
    sampleId: '', date: '2026-05-01', source: 'A', bias: 'regular', price: 20,
    paid: 100, delivered: 10, refunded: 1, spend: 100, variable: 0, fixed: 0,
  }
  const cost = { spend: '100', orders: '10', buyers: '5' }
  const presets = api.supplyPresets({}, { batches: [batch], cost })
  assert.equal(presets.length, 2)
  for (const preset of presets) {
    const result = api.supplyCalc(quote, { ...plan, ...preset.values })
    assert.equal(result.reserve, 10000)
    assert.equal(result.gap, 1010000)
  }
  const [missing] = api.supplyPresets({}, { cost: { ...cost, orders: '', cash: '500' } })
  assert.equal(missing.values.cac, undefined)
  const [rounding] = api.supplyPresets({}, { cost: { orders: '2', spend: '0.29' } })
  assert.equal(rounding.values.cac, 0.15)
})

test('非实物按预留量付资源与人工，按实际交付计履约与获客，闲置不产生收入', () => {
  const q = {
    ...quote,
    capacity: true,
    name: '合作方',
    qualityNote: '试点核验',
    yieldPct: 90,
    processing: 3,
    freight: 4,
    storage: 500,
  }
  const s = { ...plan, quote: q, production: 500, sales: 800, cac: 2, returns: 10 }
  const x = api.supplyCalc(q, s)
  assert.equal(x.goods, 1000 * 15 * 100)
  assert.equal(x.reserve, (800 * 6 + 500) * 100)
  assert.equal(x.income, 720 * 30 * 100)
  assert.equal(x.stock, 100)
  assert.equal(api.validSupply(project(s).supply), true)
  const over = { ...s, sales: 1200 }
  const risk = api.supplyStatus(project(over))
  assert.match(risk.detail, /最低预留量/)
  assert.match(risk.detail, /有效容量不足，最多交付 900 单/)
  for (const t of ['service', 'app', 'event', 'content', 'venue', 'solution']) {
    const m = { name: '项目', delivery: api.deliveryProfile({ t, q: '测试' }) }
    for (const obj of [
      project(s),
      project(over),
      { supply: { quotes: [q], scenarios: [], selected: '' } },
      {},
    ]) {
      const text = api.supplyPanel(obj, m) + api.supplyText(obj, m)
      assert.ok(text.includes(m.delivery.unit))
      assert.ok(text.includes(m.delivery.cost))
      assert.doesNotMatch(text, /件|模具|仓储|库存|退货|投产|物料|打样|起订|良率|发货|良品/)
      if (obj.supply?.scenarios.length) {
        assert.match(text, /闲置容量/)
        assert.match(text, /逐单履约费/)
        assert.match(text, /预计实际交付/)
      }
    }
  }
})
test('历史实物报价沿用原口径，并阻止混用预留报价或篡改快照口径', () => {
  const obj = project()
  const m = { name: '历史项目', delivery: api.deliveryProfile({ t: 'service' }) }
  for (const text of [api.supplyPanel(obj, m), api.supplyText(obj, m)]) {
    assert.match(text, /沿用已有报价的实物投产口径/)
    assert.match(text, /模具/)
    assert.doesNotMatch(text, /逐单履约费/)
  }
  const { supply } = obj
  const q = { ...quote, capacity: true }
  assert.equal(api.validSupply({ ...supply, quotes: [quote, { ...q, id: 'partner' }] }), false)
  assert.equal(api.validSupply({ ...supply, quotes: [q] }), false)
  assert.equal(api.validSupply(project({ ...plan, quote: { ...q, capacity: 'true' } }).supply), false)
  assert.equal(api.supplyStatus({ ...obj, supply: { ...supply, quotes: [q] } }).stale, true)
})
