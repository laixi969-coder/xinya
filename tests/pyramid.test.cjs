const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const src = ['sales', 'relations', 'order', 'pyramid']
  .map((k) => fs.readFileSync('src/ui/' + k + '.js', 'utf8'))
  .join('\n;\n')
const { readPyramid, pyramidContext, pyramidReport, pyramidSummary, pyramidFocus } = vm.runInNewContext(
  src + '\n;({readPyramid, pyramidContext, pyramidReport, pyramidSummary, pyramidFocus})',
  { document: { addEventListener() {} } },
)
const context = { user: '早餐客', scene: '食堂', payer: '本人', price: '10 元', kind: 'goods' }
const item = (name) => ({ name })
const marginal = () => ({
  scope: '模拟午餐',
  source: '模拟调查',
  n: 200,
  step: 'buy',
  context,
  refs: [],
  levels: [],
  items: [
    { name: '解渴', count: 170 },
    { name: '口味', count: 154 },
    { name: '少糖', count: 100 },
  ],
})
const complete = () => ({
  ...marginal(),
  items: [item('解渴'), item('口味'), item('少糖')],
  groups: [
    ['ABC', 72],
    ['AB', 60],
    ['AC', 16],
    ['BC', 8],
    ['A', 22],
    ['B', 14],
    ['C', 4],
    ['', 4],
  ].map(([keys, n]) => ({ keys, n })),
  levels: [
    { keys: 'A', why: '缺少后另跑一趟' },
    { keys: 'BC', why: '待核实并列门槛' },
  ],
})
const study = (p) => ({ ...context, pyramid: readPyramid(p), ev: [] })

test('同人组合保留没有要求者，分开单项、联合、任一与逐层覆盖', () => {
  const m = study(marginal())
  assert.match(pyramidSummary(m), /24–100 人，至少一项 170–200 人/)
  const p = study(complete())
  assert.match(pyramidSummary(p), /72 人，至少一项 196 人/)
  const report = pyramidReport(p)
  assert.match(report, /BC　共同 80 人，任一 174 人/)
  assert.match(report, /本层 80 人，累计 72 人/)
  assert.match(report, /B · 口味　154\/200/)
  assert.match(report, /不能证明先后/)
  assert.equal(pyramidSummary(), '')
  assert.equal(pyramidFocus({}), '')
})

test('组合总数、单项重复、行动越界、混用分母、伪层级与非法导入都拒绝', () => {
  for (const mutate of [
    (p) => p.groups.pop(),
    (p) => (p.groups[1].keys = 'CB'),
    (p) => (p.groups[1].keys = 'D'),
    (p) => (p.groups[0].keys = 'AA'),
    (p) => (p.items[1].name = ' 解  渴 '),
    (p) => (p.items[1].count = 154),
    (p) => (p.items[0].gap = 171),
    (p) => (p.items[0].action = 1),
    (p) => Object.assign(p.items[0], { gap: 0, action: 1 }),
    (p) => p.refs.push({ id: 'E1', edit: -1 }),
    (p) => (p.levels[1].keys = 'AC'),
    (p) => (p.levels[1].why = ' '),
    (p) => (p.levels[0].keys = ''),
    (p) => (p.scope = ''),
    (p) => (p.n = Infinity),
    (p) => (p.step = 'comment'),
    (p) => (p.groups[0].n = '72'),
    (p) => (p.proven = true),
  ]) {
    const data = complete()
    mutate(data)
    assert.throws(() => readPyramid(data), mutate.toString())
  }
})

test('缺口和付出代价的人数分开核对，未知不计成零', () => {
  const p = complete()
  p.items[0].gap = 50
  Object.assign(p.items[1], { gap: 42, action: 30 })
  Object.assign(p.items[2], { gap: 28, action: 12 })
  const r = study(p)
  assert.match(pyramidReport(r), /50 人.*行动未追踪/)
  assert.match(pyramidReport(r), /42 人（27.3%）.*30 人.*71.4%/)
  assert.match(pyramidFocus(r), /口味/)
})

test('修改引用、移除证据、改变阶段或人群和报价后不得继续采用原优先级', () => {
  const r = study({ ...complete(), refs: [{ id: 'E1', edit: 1 }] })
  const ev = { id: 'E1', edit: 1, event: { step: 'buy' } }
  assert.match(pyramidSummary({ ...r, ev: [ev] }), /72 人/)
  for (const delta of [
    { ev: [] },
    { ev: [{ ...ev, edit: 2 }] },
    { ev: [{ ...ev, event: { step: 'use' } }] },
    { user: '家长' },
    { price: '15 元' },
  ]) {
    const changed = { ...r, ev: [ev], ...delta }
    for (const view of [pyramidSummary, pyramidReport, pyramidFocus]) {
      assert.match(view(changed), /暂停采用/)
      assert.doesNotMatch(view(changed), /72 人/)
    }
  }
})

test('平台改费率应复核需求优先级，单独调整共享容量不影响原选择', () => {
  const platform = { model: 'commission', role: 'seller', rate: 5, shared: false }
  const r = { ...context, kind: 'platform', platform }
  r.pyramid = readPyramid({ ...complete(), context: pyramidContext(r) })
  platform.shared = true
  assert.match(pyramidSummary(r), /72 人/)
  platform.rate = 6
  assert.match(pyramidSummary(r), /暂停采用/)
})

const upgrade = () => ({
  kind: 'random',
  guard: 'pass',
  base: '4000/20000',
  low: '3600/20000',
  high: '5400/20000',
  cost: { reach: 100000, base: 5, next: 5, per: 0.03, fixed: 7000 },
})

test('已达标的保冷要守住，投入优先看快取；小样本、观察和履约受限不参与投入排序', () => {
  const p = marginal()
  const hold = upgrade()
  Object.assign(hold, {
    low: '2000/20000',
    high: '4100/20000',
    cost: { reach: 100000, base: 5, next: 4.8, per: 0, fixed: 10000 },
  })
  p.items = [
    { name: '保冷', count: 180, test: hold },
    { name: '快取', count: 130, test: upgrade() },
    {
      name: '浓淡',
      count: 45,
      test: {
        kind: 'random',
        guard: 'pass',
        base: '20/100',
        high: '35/100',
        cost: { reach: 100000, base: 5, next: 5, per: 0, fixed: 15000 },
      },
    },
    { name: '防漏', count: 40, test: { ...upgrade(), kind: 'observe', high: '19000/20000' } },
    { name: '定制', count: 20, test: { ...upgrade(), kind: 'observe', guard: 'fail' } },
  ]
  const r = study(p)
  const text = pyramidReport(r)
  assert.match(pyramidFocus(r), /守住「保冷、快取」.*复测「快取」/)
  assert.match(text, /保冷.*降级损失 10.00.*升级增益 0.50.*-11600.00.*暂缓升级/)
  assert.match(text, /快取.*22.00%.*25000.00.*14852.91.*35120.17/)
  assert.match(text, /浓淡.*复测，尚无稳定正增量/)
  assert.match(text, /防漏.*观察差异/)
  assert.match(text, /定制.*先解决履约约束/)
})

test('负毛利、未确认履约及无效报价不可被升级转化率掩盖', () => {
  const p = marginal()
  for (const patch of [
    { base: '0/0' },
    { high: '2/1' },
    { kind: 'yes' },
    { guard: '??' },
    { cost: { ...upgrade().cost, next: 0.011 } },
    { cost: { ...upgrade().cost, fixed: -1 } },
    { cost: { reach: 300 } },
  ]) {
    p.items[0].test = { ...upgrade(), ...patch }
    assert.throws(() => study(p))
  }
  p.items[0].test = upgrade()
  p.items[0].test.cost.next = -1
  p.items[1].test = { ...upgrade(), guard: 'pending' }
  const report = pyramidReport(study(p))
  assert.match(report, /贡献非正/)
  assert.match(report, /先核实约束/)
  assert.doesNotMatch(report, /进入小试候选/)
})

test('高单项覆盖不可替代共同选择；完全分离和零需求都不推荐合并', () => {
  const p = {
    ...marginal(),
    items: [item('保冷'), item('保热')],
    groups: [
      { keys: 'A', n: 100 },
      { keys: 'B', n: 100 },
    ],
  }
  const split = study(p)
  assert.match(pyramidReport(split), /AB　共同 0 人，任一 200 人。仅 A 100 人，仅 B 100 人，均未要求 0 人/)
  assert.match(pyramidFocus(split), /拆分客群/)
  assert.match(pyramidFocus(study({ ...p, groups: [{ keys: '', n: 200 }] })), /未观察到所列要求/)
})

test('保本率须向上取整；不会把刚好全转化才能回本显示为不可行', () => {
  const p = marginal()
  const t = (p.items[0].test = upgrade())
  t.cost = { reach: 100000, base: 5, next: 4.8, per: 0, fixed: 10000 }
  assert.match(pyramidReport(study(p)), /保本转化率 22.92%/)
  t.cost = { reach: 100, base: 0.5, next: 0.3, per: 0.2, fixed: 0 }
  assert.match(pyramidReport(study(p)), /保本转化率 100.00%/)
  t.cost.fixed = 0.01
  assert.match(pyramidReport(study(p)), /全转化仍无法回本/)
})

const orderOnly = () => ({
  ...marginal(),
  n: null,
  items: [item('保留原格式'), item('合并批注')],
  unit: '家',
  order: {
    picked: '七日付款',
    passed: '进入清单',
    limits: { low: 5, high: 55, small: 4, useful: 10 },
    trials: [
      {
        a: 'A',
        b: 'B',
        standard: '原样导出、批注汇总',
        kind: 'random',
        bypass: 'no',
        proof: '核对采购清单和豁免',
        groups: [
          [3, 1],
          [450, 180],
          [6, 3],
          [504, 360],
        ].map(([pass, pick]) => ({ n: 600, pass, pick })),
      },
    ],
  },
})

test('仅测层级时分开报告入围与选中，不推算人数。补同一对象覆盖后按家统计', () => {
  const p = orderOnly()
  const s = study(p)
  assert.match(pyramidFocus(s), /先守住「保留原格式」/)
  assert.match(pyramidSummary(s), /市场覆盖未测/)
  const report = pyramidReport(s)
  assert.doesNotMatch(report, /NaN|undefined|Infinity|null/)
  assert.match(report, /产品决策书 · 自动草案/)
  p.n = 200
  p.groups = [
    { keys: 'AB', n: 120 },
    { keys: 'A', n: 20 },
    { keys: 'B', n: 50 },
    { keys: '', n: 10 },
  ]
  assert.match(pyramidSummary(study(p)), /都要求 120 家，至少一项 190 家/)
  assert.match(pyramidReport(study(p)), /本层 170 家，累计 120 家/)
  p.order.trials[0].bypass = 'yes'
  assert.doesNotMatch(pyramidFocus(study(p)), /先守住「保留原格式」/)
})

test('手填层序与检验不能混用，缺覆盖时不接收假计数，产品决策书须完整', () => {
  for (const mutate of [
    (p) => p.levels.push({ keys: 'A', why: '假设' }, { keys: 'B', why: '待核' }),
    (p) => (p.items[0].count = 0),
    (p) => (p.items[0].gap = 0),
    (p) => (p.groups = [{ keys: 'AB', n: 2 }]),
    (p) => delete p.order,
    (p) => (p.unit = '<bad>'),
    (p) => (p.decision = { keep: '守住' }),
    (p) => (p.order.trials[0].groups[1].pick = 451),
  ]) {
    const x = orderOnly()
    mutate(x)
    assert.throws(() => readPyramid(x), mutate.toString())
  }
})
