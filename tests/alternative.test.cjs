const test = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const fs = require('node:fs')

const { validAlternative, compareResult, contribution, reducedAlternative } = vm.runInNewContext(
  ['combine', 'explore'].map(f => fs.readFileSync('src/ui/' + f + '.js', 'utf8')).join('\n') +
    '\n;({validAlternative, compareResult, contribution, reducedAlternative})',
  { document: { addEventListener() {} } },
)

const fixture = () => ({
  alternative: true,
  layers: ['13E', '15F'],
  moves: { '13E': '集中交付', '15F': '确认预订再备货' },
  base: { plan: '单一版的分仓盖', goal: '吃到脆粒' },
  comparison: { counts: [12, 4, 8, 10], without: [7, 6], source: '同一达标标准' },
})
const pair = { confirmed: true, a: 0, b: 1 }
const accepted = t => validAlternative(t) && !!compareResult(t.comparison, t.layers.length)

test('独立路径的单一版不能代替同撤组，缺测时没有交互预览', () => {
  const t = fixture()
  assert.ok(accepted(t))
  const c = contribution(t)
  assert.equal(c.pair, null)
  assert.doesNotMatch(c.rows.join(' '), /交互差/)
  assert.match(c.rows.join(' '), /独立对照.*同时撤去/)
  t.comparison.pair = pair
  assert.equal(accepted(t), false)
  for (const neither of [null, -1, 1.5, 13, '2', undefined]) {
    t.comparison.pair = { ...pair, neither }
    assert.equal(accepted(t), false)
  }
  for (const neither of [0, 2, 4, 11]) {
    t.comparison.pair = { ...pair, neither }
    assert.ok(accepted(t))
    const r = contribution(t)
    assert.equal(r.pair.base, neither)
    assert.equal(r.pair.interaction, BigInt(neither - 3))
    assert.equal(r.delta, 10 - Math.max(8, neither))
  }
})
test('四组领先也需比较独立单一版和实际测过的所有简化版', () => {
  const t = fixture()
  t.comparison.pair = { ...pair, neither: 4 }
  t.comparison.counts[2] = 11
  const c = contribution(t)
  assert.equal(c.pair.interaction, 1n)
  assert.doesNotMatch(c.rows.join(' '), /组合领先/)
  assert.equal(c.delta, -1)
  t.comparison.counts[2] = 8
  t.comparison.without[0] = 10
  assert.match(contribution(t).title, /持平/)
})
test('传统叠加设计仍使用单一版作基线，拒绝混用两种对照结构', () => {
  const t = fixture()
  delete t.alternative
  t.comparison.pair = pair
  assert.ok(accepted(t))
  assert.equal(contribution(t).pair.base, 8)
  assert.equal(validAlternative({ ...t, commercial: {} }), false)
  t.comparison.pair = { ...pair, neither: 0 }
  assert.equal(accepted(t), false)
  for (const change of [{ alternative: 1 }, { layers: ['13E'] }, { moves: {} }])
    assert.equal(validAlternative({ ...fixture(), ...change }), false)
})
test('独立路径精简仅保留所选动作，清空旧试算和对照，单项不挂组合标识', () => {
  const t = fixture()
  t.commercial = {}
  t.layers.push('01A')
  t.moves['01A'] = '首次体验'
  const two = reducedAlternative(t, t.layers.slice(0, 2), '酸奶')
  assert.equal(two.plan, '集中交付\n确认预订再备货')
  assert.equal(two.base, t.base)
  assert.equal(two.alternative, true)
  assert.ok(validAlternative(two))
  const one = reducedAlternative(two, ['13E'], '酸奶')
  assert.equal(one.plan, '集中交付')
  assert.match(one.name, /13E/)
  for (const k of ['layers', 'base', 'moves', 'alternative']) assert.equal(one[k], undefined)
  for (const draft of [one, two]) {
    assert.equal(draft.goal, t.base.goal)
    assert.equal(draft.commercial, undefined)
    assert.equal(draft.comparison, undefined)
  }
})
