const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const source = fs.readFileSync('src/ui/category.js', 'utf8')
const context = {
  document: { addEventListener() {} },
  safe: (s) => String(s).replaceAll('<', '&lt;'),
}
const lib = vm.runInNewContext(
  source +
    '\n;({ categoryDraft, defineCategory, validCategory, categoryStatus, categoryText, categoryPanel })',
  context,
)
const draft = lib.categoryDraft(
  {
    name: '挂耳分水桥',
    goal: '均匀注水',
    old: '水壶',
    user: '上班族',
    scene: '办公室冲泡时',
    channel: '茶水间',
    metric: '首次注水后的干粉面积',
  },
  { alt: '纸杯引流' },
  '咖啡',
)
const initial = lib.defineCategory(null, draft)
const choice = {
  kind: 'choice',
  definition: initial.definition,
  date: '2025-01-20',
  source: '茶水间首批',
  controlled: true,
  action: '实际付款',
  price: '18.50',
  aN: 20,
  aY: 6,
  bN: 10,
  bY: 5,
}
const research = {
  kind: 'research',
  definition: initial.definition,
  date: '2025-01-21',
  source: '独立访谈',
  topic: '陌生样品归类',
  total: 10,
  hits: 6,
  observation: '四人归到一次性杯架',
}
const withRounds = (...rounds) => ({ ...initial, rounds })
const status = (...rounds) => lib.categoryStatus({ category: withRounds(...rounds) })

test('采用当前研究的替代方案生成可编辑初稿，沿用旧品类可跳过验证', () => {
  assert.equal(draft.alternative, '纸杯引流')
  assert.equal(lib.validCategory(initial), true)
  assert.equal(lib.categoryText({}), '')
  assert.equal(lib.categoryStatus({}).blocked, false)
  const category = { mode: 'keep', definition: null, rounds: [] }
  assert.equal(lib.validCategory(category), true)
  assert.equal(lib.categoryStatus({ category }).done, true)
  assert.equal(lib.validCategory({ ...category, mode: 'explore' }), false)
  assert.equal(lib.validCategory({ ...category, rounds: [choice] }), false)
  for (const name of ['咖 啡', ' ', '名'.repeat(81), 12])
    assert.equal(lib.validCategory(lib.defineCategory(null, { ...draft, name })), false)
})

test('按各组分母比较选择率，不把复述、归类和真实选择合并计算', () => {
  assert.equal(status(research).label, '待做同价对照')
  assert.equal(status(choice).label, '待做认知研究')
  assert.equal(status(choice, research).label, '已记录两类验证')
  assert.equal(status(choice, { ...research, hits: 0 }).done, false)
  const flat = { ...choice, bY: 3, source: '另一个办公室' }
  assert.equal(status(choice, research, flat).done, false)
  const text = lib.categoryText({ category: withRounds(choice, research, flat) })
  assert.match(text, /B 比 A 高20.00 个百分点/)
  assert.match(text, /持平/)
  assert.match(text, /归类 · 达标 6\/10 人/)
  assert.match(text, /四人归到一次性杯架/)
  assert.match(text, /不作为交易/)
})

test('定义更改留存原快照，旧结果不能回流，未修改时保留当前版', () => {
  const first = withRounds(choice, research)
  const repeated = lib.defineCategory(first, draft)
  assert.equal(lib.categoryStatus({ category: repeated }).done, true)
  const second = lib.defineCategory(first, { ...draft, standard: '注水总时间' })
  assert.equal(lib.validCategory(second), true)
  assert.equal(lib.categoryStatus({ category: second }).label, '待验证')
  const restored = lib.defineCategory(second, draft)
  assert.equal(lib.categoryStatus({ category: restored }).label, '待验证')
  const text = lib.categoryText({ category: second })
  assert.match(text, /注水总时间/)
  assert.match(text, /历史验证/)
  assert.match(text, /首次注水后的干粉面积/)
  const fake = { ...choice, definition: { ...choice.definition, channel: '假渠道' } }
  assert.equal(lib.validCategory(withRounds(fake)), false)
  assert.equal(lib.validCategory({ ...second, rounds: [research, fake] }), false)
})

test('拒绝不真实或重复的输入，允许真实零选择', () => {
  const valid = (round) => lib.validCategory(withRounds(round))
  for (const patch of [
    { aN: 0 },
    { bN: '3' },
    { bY: true },
    { aY: 0.01 },
    { bY: 11 },
    { aY: -1 },
    { controlled: 'true' },
    { controlled: false },
    { action: '愿意买' },
    { price: '1.005' },
    { price: '0' },
    { date: '2025-02-29' },
    { date: '2999-01-01' },
    { source: '' },
    { definition: null },
  ])
    assert.equal(valid({ ...choice, ...patch }), false, JSON.stringify(patch))
  for (const patch of [{ total: 0 }, { hits: 11 }, { topic: 'toString' }, { observation: ' ' }])
    assert.equal(valid({ ...research, ...patch }), false)
  assert.equal(valid({ ...choice, aY: 0, bY: 0 }), true)
  assert.equal(lib.validCategory(withRounds(choice, { ...choice, source: '茶水间 首批' })), false)
  for (const x of [null, [], {}, undefined, { ...initial, rounds: [null] }])
    assert.equal(lib.validCategory(x), false)
})

test('呈现原话时转义 HTML，保存失败不改变方案、历史和交易记录', async () => {
  const category = withRounds({ ...research, observation: '<img src=x>' })
  assert.doesNotMatch(lib.categoryPanel({ category }), /<img/)
  const plan = { category, sales: [{ id: 'existing' }] }
  const archive = [{ uid: 'old' }]
  Object.assign(context, {
    temp: plan,
    projects: archive,
    active: 'old',
    async savePlan({ draft }) {
      assert.equal(draft.category.mode, 'keep')
      assert.equal(plan.category, category)
      return false
    },
    drawPlan() {},
  })
  assert.match(await vm.runInNewContext('categoryCommit({mode:"keep",definition:null,rounds:[]})', context), /失败/)
  assert.equal(context.projects, archive)
  assert.equal(context.active, 'old')
  assert.deepEqual(plan, { category, sales: [{ id: 'existing' }] })
})
