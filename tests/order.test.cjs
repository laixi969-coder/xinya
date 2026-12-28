const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { readOrder, orderResult, orderRate } = vm.runInNewContext(
  fs.readFileSync(path.join(__dirname, '../src/ui/order.js'), 'utf8') + '\n;({readOrder,orderResult,orderRate})',
)
const items = ['保留原格式', '合并批注', '同步归档'].map((name) => ({ name }))
// hiccai-demand 62250f9 · assets/order.json. Each cell uses all assigned participants.
const trial = (a = 'A', b = 'B') => ({
  a,
  b,
  kind: 'random',
  standard: '同价、同交付时间，四个独立版本',
  bypass: 'no',
  proof: '复核落选清单和例外订单',
  groups: [
    [3, 1],
    [450, 180],
    [6, 3],
    [504, 360],
  ].map(([pass, pick]) => ({ n: 600, pass, pick })),
})
function run(edit = () => {}, survey = {}) {
  const raw = {
    picked: '七日内实际付费',
    passed: '下单前加入备选',
    limits: { low: 5, high: 55, small: 4, useful: 10 },
    trials: [trial()],
  }
  edit(raw.trials[0].groups, raw.trials[0], raw)
  return orderResult({ ...survey, items, order: readOrder(raw, items) })
}
const pc = (values) => Array.from(values, (x) => Number((x * 100).toFixed(6)))
const estimate = ({ p, lo, hi }) => pc([p, lo, hi])

test('upstream screening example matches all five simultaneous contrasts, denominators and pattern bounds', () => {
  const {
    arms,
    results: [r],
    direction,
    text,
    focus,
  } = run()
  assert.equal(direction, 'AB')
  assert.equal(arms, 8)
  assert.equal(r.gate, 'A单项门槛')
  assert.equal(r.picks[1].p, 0.3)
  assert.equal(r.rates[1].p, 0.75)
  assert.deepEqual(pc(r.bounds.point), [57.5, 75])
  assert.deepEqual(pc(r.bounds.interval), [41.958749, 80.66132])
  assert.deepEqual(estimate(r.effects.缺A加B), [0.333333, -1.455134, 2.183968])
  assert.deepEqual(estimate(r.effects.有A加B), [30, 16.529953, 42.705451])
  assert.deepEqual(estimate(r.effects.缺B加A), [29.833333, 22.444642, 36.581206])
  assert.deepEqual(estimate(r.effects.有B加A), [59.5, 50.927191, 66.605227])
  assert.deepEqual(estimate(r.effects.交互差), [29.666667, 14.345985, 44.160585])
  for (const entry of [
    '七日内实际付费',
    '下单前加入备选',
    '同价、同交付时间',
    '复核落选清单',
    '低线 5%',
    '高线 55%',
    '原始 600',
    '入围 450',
    '选中 180',
    '无法据此识别个人顺序',
  ])
    assert.ok(text.includes(entry), entry)
  assert.match(focus, /先守住「保留原格式」.*「合并批注」/)
  assert.equal(orderResult({ items }).text, '')
})

test('reversing popularity does not change order, swapping single-feature cells reverses it', () => {
  assert.equal(run(undefined, { n: 200, counts: [10, 20, 50, 120] }).direction, 'AB')
  assert.equal(run(undefined, { n: 200, counts: [10, 50, 20, 120] }).direction, 'AB')
  const reverse = run((g) => {
    ;[g[1], g[2]] = [g[2], g[1]]
  })
  assert.equal(reverse.direction, 'BA')
  assert.equal(reverse.results[0].gate, 'B单项门槛')
  assert.deepEqual(estimate(reverse.results[0].effects.交互差), estimate(run().results[0].effects.交互差))
  assert.equal(
    run((g, t) => {
      t.a = 'C'
    }).direction,
    'CB',
  )
})

test('non-directional gates stay unordered, even with large interaction and no bypass', () => {
  for (const [gate, edit] of [
    ['并列门槛', (g) => Object.assign(g[1], { pass: 4, pick: 2 })],
    ['任选其一', (g) => Object.assign(g[2], { pass: 450, pick: 180 })],
    ['四组均高', (g) => g.forEach((row) => (row.pass = 570))],
    ['四组均低', (g) => g.forEach((row) => Object.assign(row, { pass: 1, pick: 0 }))],
    ['未判定', (g) => Object.assign(g[2], { n: 8, pass: 0, pick: 0 })],
  ]) {
    const r = run(edit).results[0]
    assert.equal(r.gate, gate)
    assert.equal(r.direction, '')
    assert.equal(Boolean(r.bounds), ['并列门槛', '任选其一'].includes(gate))
    if (gate === '四组均高') assert.deepEqual(r.effects, run().results[0].effects)
  }
})

test('observation, missing independent screening, missing thresholds, and unresolved bypass cannot establish order', () => {
  const unmeasured = run((g, t, o) => {
    g.forEach((r) => delete r.pass)
    delete o.passed
  })
  assert.equal(unmeasured.arms, 4)
  assert.equal(unmeasured.results[0].gate, '未测')
  assert.ok(unmeasured.results[0].effects.交互差.lo > 0)
  assert.equal(unmeasured.direction, '')
  const noLimits = run((g, t, o) => delete o.limits)
  assert.equal(noLimits.results[0].gate, '未设阈值')
  assert.ok(noLimits.results[0].effects.有A加B.lo > 0)
  assert.equal(noLimits.direction, '')
  const observed = run((g, t) => {
    t.kind = 'observe'
  })
  assert.equal(observed.arms, 0)
  assert.equal(observed.results[0].gate, '仅观察')
  assert.equal(observed.results[0].effects.有A加B.lo, undefined)
  assert.equal(observed.direction, '')
  for (const bypass of ['yes', 'unknown', undefined]) {
    const result = run((g, t) => {
      t.bypass = bypass
      if (bypass !== 'yes') delete t.proof
    })
    assert.equal(result.direction, '')
    assert.match(result.focus, /绕行/)
  }
})

test('both sides of the negligible interval and both useful lower bounds must clear their margins', () => {
  for (const [baseline, onlyB] of [
    [1, 3],
    [3, 1],
  ]) {
    const r = run((g, t, o) => {
      g[0].pick = baseline
      g[2].pick = onlyB
      o.limits.small = 0.6
    })
    assert.ok(Math.abs(r.results[0].effects.缺A加B.p) < 0.006)
    assert.equal(r.direction, '')
    assert.match(r.focus, /可忽略/)
  }
  for (const [onlyA, both] of [
    [180, 180],
    [180, 252],
    [73, 360],
  ]) {
    const r = run((g) => {
      g[1].pick = onlyA
      g[3].pick = both
    })
    assert.equal(r.direction, '')
    assert.match(r.focus, /有用线/)
  }
})

test('multiplicity covers random arms together, excludes observational arms and never joins chains or cycles', () => {
  const pairs = (third) => run((g, t, o) => o.trials.push(trial('B', 'C'), ...(third ? [third] : [])))
  const two = pairs()
  assert.equal(two.arms, 16)
  assert.deepEqual(
    Array.from(two.results, (r) => r.direction),
    ['AB', 'BC'],
  )
  assert.equal(two.direction, '')
  assert.match(two.note, /不能自动串成多层/)
  assert.ok(two.results[0].picks[1].lo < run().results[0].picks[1].lo)
  assert.equal(pairs(trial('A', 'C')).direction, '')
  const cycle = pairs(trial('C', 'A'))
  assert.equal(cycle.arms, 24)
  assert.equal(cycle.direction, '')
  assert.match(cycle.note, /循环/)
  assert.equal(pairs({ ...trial('A', 'C'), kind: 'observe' }).arms, 16)
  const noScreen = trial('A', 'C')
  noScreen.groups.forEach((g) => delete g.pass)
  assert.equal(pairs(noScreen).arms, 20)
})

test('reject invalid pair identifiers, duplicate or reversed pairs, unknown fields, and missing audit records', () => {
  for (const patch of [
    { a: 'B' },
    { b: 'D' },
    { b: 'AB' },
    { kind: 'survey' },
    { bypass: 'maybe' },
    { proof: undefined },
    { proof: '\u200b' },
    { bypass: 'yes', proof: '' },
    { standard: ' ' },
    { standard: 'x'.repeat(401) },
    { anything: true },
    { groups: [] },
  ])
    assert.throws(() => run((g, t) => Object.assign(t, patch)))
  for (const pair of [trial(), trial('B', 'A')]) assert.throws(() => run((g, t, o) => o.trials.push(pair)))
  for (const patch of [{ passed: undefined }, { picked: '' }, { trials: [] }, { extra: 1 }])
    assert.throws(() => run((g, t, o) => Object.assign(o, patch)))
})

test('reject partial screening, impossible counts and unreachable thresholds', () => {
  for (const patch of [
    { n: 0 },
    { n: 1e6 + 1 },
    { n: NaN },
    { n: 600.2 },
    { n: '600' },
    { pick: -1 },
    { pick: 1.1 },
    { pass: undefined },
    { pass: null },
    { pick: 4 },
    { pass: 601 },
    { pass: 0 },
    { pass: 3.5 },
    { pick: true },
    { extra: 1 },
  ])
    assert.throws(() => run((g) => Object.assign(g[0], patch)))
  for (const patch of [
    { low: 0 },
    { low: 55 },
    { high: 100 },
    { high: NaN },
    { small: 0 },
    { small: 10 },
    { useful: 50 },
    { useful: '10' },
    { extra: 1 },
  ])
    assert.throws(() => run((g, t, o) => Object.assign(o.limits, patch)))
})

test('all and zero outcomes keep conservative uncertainty, including at the sample limit', () => {
  for (const n of [1, 8, 600, 1000000]) {
    const none = orderRate(0, n, 8),
      all = orderRate(n, n, 8)
    assert.equal(none.lo, 0)
    assert.ok(none.hi > 0 && none.hi < 1)
    assert.equal(all.hi, 1)
    assert.ok(Math.abs(1 - none.hi - all.lo) < 1e-12)
  }
})
