const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')

const kit = vm.runInNewContext(
  ['sales', 'cohorts'].map((name) => fs.readFileSync('src/ui/' + name + '.js', 'utf8')).join('\n;\n') +
    '\n;({ salesGroups, saleBinding, subscriptionReview, subscriptionRisk, readCohorts, cohortsSummary, cohortsRisk, cohortGrowth, cohortEvolution, cohortCreation })',
)
const group = { sampleId: 'sample1', sampleName: '甲', channel: '门店', price: 10 }
const batch = {
  ...group,
  independent: true,
  bias: 'regular',
  proof: '模拟记录甲',
  source: '甲区',
  date: '2022-04-01',
  reach: 100,
  paid: 50,
  delivered: 50,
  refunded: 10,
  mature: 20,
  repeat: 5,
  variable: 200,
  spend: 20,
  fixed: 10,
}
const growth = {
  pool: 2000,
  capacity: 100,
  margin: 10,
  fixed: 20,
  launch: 300,
  advance: 2,
  budget: 420,
  discount: 0,
  referrals: 10,
  reward: 2,
  opportunities: [100, 100],
  tail: [],
}
const plan = { ...group, source: '同店，去重', days: 30, growth, evolution: null, tasks: null }
const study = (rows = [batch], changes = {}) => ({
  batches: rows,
  cohorts: kit.readCohorts([{ ...plan, ...changes }]),
})
const summary = (...args) => kit.cohortsSummary(study(...args))
const risk = (...args) => kit.cohortsRisk(study(...args))

test('复购只使用同条件、满期且追踪的首购客户。未知、未满期和零复购分开', () => {
  assert.match(summary(), /到期复购 5 \/ 20 人（25%）/)
  assert.match(summary([{ ...batch, repeat: 0 }]), /到期复购 0 \/ 20 人（0%）/)
  for (const row of [
    { mature: undefined },
    { repeat: null },
    { date: new Date().toLocaleDateString('sv-SE') },
    { independent: false },
  ]) {
    assert.doesNotMatch(summary([{ ...batch, ...row }]), /多期净现值|期净现值|25%/)
    assert.match(risk([{ ...batch, ...row }]), /复购观察不足/)
  }
  for (const row of [
    { sampleId: 'sample2' },
    { sampleName: '乙' },
    { channel: '团购' },
    { price: 20 },
    { bias: 'discount' },
  ]) {
    assert.doesNotMatch(summary([{ ...batch, ...row }]), /期净现值|同店，去重/)
    assert.equal(risk([{ ...batch, ...row }]), '')
  }
  assert.equal(kit.readCohorts(), undefined)
  assert.equal(kit.cohortsSummary({ batches: [{ ...batch, mature: undefined }] }), '')
  assert.equal(kit.cohortsSummary({ ...study(), kind: 'internal' }), '')
})

test('真实退款和新增复购立即改变预测，垫款先于回款，推荐延迟一期且受客池和产能限制', () => {
  // 40 then 40 first orders. Next period 10 returning and 4 referrals, 8 reward.
  assert.match(summary(), /净现值 592 元/)
  assert.match(summary(), /预计峰值垫资 400 元/)
  assert.equal(risk(), '')
  assert.match(summary([{ ...batch, repeat: 10 }]), /净现值 692 元/)
  assert.match(summary([{ ...batch, refunded: 20 }]), /净现值 359 元/)
  assert.match(risk(undefined, { growth: { ...growth, budget: 399.99 } }), /垫资超过上限/)
  assert.equal(risk(undefined, { growth: { ...growth, budget: 400 } }), '')
  assert.match(risk(undefined, { growth: { ...growth, margin: -3 } }), /垫资超过上限|净现值不为正/)
  const capped = kit.cohortGrowth({ ...growth, capacity: 43 }, 0.4, 0.25)
  assert.equal(capped.periods[1].first, 33)
  assert.equal(capped.periods[1].extra, 0)
  assert.match(capped.risk, /产能/)
  const finite = kit.cohortGrowth({ ...growth, pool: 42 }, 0.4, 0.25)
  assert.ok(finite.periods.reduce((s, r) => s + r.first + r.extra, 0) <= 42)
  const skipped = kit.cohortGrowth(
    { ...growth, opportunities: [100, 0, 0], referrals: 0, tail: [[3, 10]] },
    0.4,
    0,
  )
  assert.equal(skipped.periods[2].repeat, 12)
})

const waves = [
  [1, '慢', 70, [100, 1000], [200, 1000], [250, 1000]],
  [1, '急', 30, [100, 1000], [200, 1000], [350, 1000]],
  [2, '慢', 70, [100, 1000], [200, 1000], [250, 1000]],
  [2, '急', 30, [900, 9000], [1800, 9000], [3150, 9000]],
]
const evolution = { threshold: 10, waves, random: false }
test('客群构成变化拉高汇总增益，不冒充用户偏好变化。至少三次滚动回测才提供下一期参考', () => {
  const observed = kit.cohortEvolution(evolution)
  assert.equal(observed.periods[0].gain, 8)
  assert.equal(observed.periods[1].gain, 8)
  assert.ok(Math.abs(observed.periods[1].direct - 14) < 1e-8)
  assert.match(observed.advice, /仅描述/)
  assert.equal(observed.outlook, '')
  const history = Array.from({ length: 5 }, (_, i) => [
    i + 1,
    'A',
    100,
    [1, 100000],
    [1000, 100000],
    [50000, 100000],
  ])
  const trend = kit.cohortEvolution({ threshold: 10, waves: history, random: true })
  assert.match(trend.outlook, /滚动回测 3 次/)
  assert.match(trend.advice, /超过升级线/)
})

const tasks = {
  label: '商品短片',
  threshold: 5,
  control: 10000,
  trial: 20000,
  random: true,
  required: true,
  periods: Array.from({ length: 3 }, () => [0, 2000, 2000, 2000, 10000, 2000, 0, 0]),
}
test('把替代自家、外部和原来自办分开。总完成率没有增加时，本品放量也不能证明创造需求', () => {
  const a = kit.cohortCreation(tasks)
  assert.equal(a.total, 0)
  assert.equal(a.contributions[0], 150)
  assert.equal(a.sustained, false)
  assert.match(risk(undefined, { tasks }), /持续新增/)
  assert.equal(risk(undefined, { tasks: { ...tasks, required: false } }), '')
  const increased = {
    ...tasks,
    periods: Array.from({ length: 3 }, () => [0, 2000, 2000, 2000, 15000, 2000, 0, 0]),
  }
  assert.equal(risk(undefined, { tasks: increased }), '')
  assert.match(risk(undefined, { tasks: { ...increased, random: false } }), /持续新增/)
  assert.match(risk(undefined, { tasks: { ...increased, periods: increased.periods.slice(0, 2) } }), /持续新增/)
})

test('坏的批量表和备份不接受。重复口径、缺失年龄、混权重、分母溢出均拒绝', () => {
  assert.throws(() => kit.readCohorts([plan, { ...plan, channel: ' 门 店 ' }]))
  assert.throws(() => kit.readCohorts(null))
  for (const invalid of [
    { growth: undefined },
    { days: 0 },
    { price: NaN },
    { source: '' },
    { extra: 1 },
    { growth: { ...growth, launch: 1.111 } },
    { growth: { ...growth, opportunities: [10, 10, 10] } },
    { growth: { ...growth, opportunities: [10, 10, 10], tail: [[3, 2]] } },
    { evolution: { ...evolution, waves: waves.slice(0, 3) } },
    { evolution: { ...evolution, waves: [waves[0], waves[0]] } },
    { evolution: { ...evolution, waves: [waves[0], [1, '急', 31, ...waves[1].slice(3)]] } },
    { tasks: { ...tasks, trial: 5000 } },
    { tasks: { ...tasks, random: 1 } },
  ])
    assert.throws(() => study(undefined, invalid))
})

test('预期、交付与传播分离。固定客群连续越线才能识别从加分项变成标配的信号', () => {
  const N = 1000000
  const waves = Array.from({ length: 4 }, (_, i) => [
    i + 1,
    '同城',
    100,
    [N / 5, N],
    [N / 2, N],
    [N / 2, N],
    [i < 2 ? N / 10 : (9 * N) / 10, N],
    [i < 2 ? Math.floor(N / 3) : N / 2, N],
  ])
  const evolution = { threshold: 10, waves, random: true, role: { expect: 60, loss: 5, signal: 4 } }
  assert.match(summary(undefined, { evolution }), /从加分项转为基本要求的信号/)
  assert.doesNotMatch(summary(undefined, { evolution: { ...evolution, random: false } }), /转为基本要求/)
  assert.doesNotMatch(
    summary(undefined, { evolution: { ...evolution, waves: waves.slice(0, 3) } }),
    /转为基本要求/,
  )
  assert.throws(() => study(undefined, { evolution: { ...evolution, role: { expect: 60, loss: 5 } } }))
})

test('自动模式用分币总额计算单笔贡献，批次补记成本和退款后重新推演，常规获客只扣一次', () => {
  const auto = { growth: { ...growth, margin: null } }
  // 94 retained at 5 each, 2×20 campaign + 2×20 overhead + 8 referral + 300 launch.
  assert.match(summary([batch], auto), /净现值 82 元/)
  assert.match(summary([{ ...batch, variable: 240 }], auto), /净现值 -12 元/)
  assert.match(risk([{ ...batch, partial: 40 }], auto), /净现值不为正/)
})

test('订阅只接受已核账同组最近到期的正常价复购，折扣、老批和跨渠道成交不能代替续费', () => {
  function risk(b, options = {}) {
    const latest = { ...batch, date: '2022-04-02', source: '乙区', proof: '模拟乙', ...b }
    const batches = [latest, batch]
    const g = kit.salesGroups({ batches })[0]
    return kit.subscriptionRisk({
      ...study(batches),
      kind: 'subscription',
      actual: true,
      period: g.period,
      cost: g.cost,
      saleBinding: kit.saleBinding(g.rows),
      batches: [
        ...batches,
        { ...batch, date: '2022-04-03', channel: '团购', proof: '模拟丙' },
        { ...batch, date: '2022-04-03', bias: 'discount', proof: '模拟丁' },
      ],
      ...options,
    })
  }
  assert.equal(risk({}), '')
  assert.match(risk({ repeat: 0 }), /2022-04-02.*尚无同客正常价续费/)
  assert.match(risk({ repeat: null }), /待核/)
  assert.match(risk({ repeat: 0, mature: 0 }), /待核/)
  assert.match(risk({ independent: false }), /独立客源/)
  assert.match(risk({ date: new Date().toLocaleDateString('sv-SE') }), /观察期冲突/)
  assert.equal(risk({ date: new Date().toLocaleDateString('sv-SE'), mature: 0, repeat: null }), '')
  assert.equal(risk({ repeat: 0 }, { kind: 'rare' }), '')
  assert.match(risk({ repeat: 0 }, { cohorts: undefined }), /订阅续费待核.*观察期/)
})

function subscription(batches) {
  const g = kit.salesGroups({ batches })[0]
  return {
    ...study(batches, { growth: null }),
    kind: 'subscription',
    actual: true,
    period: g.period,
    cost: g.cost,
    saleBinding: kit.saleBinding(g.rows),
  }
}
const daysAgo = (days) => {
  const date = new Date()
  date.setDate(date.getDate() - days)
  return date.toLocaleDateString('sv-SE')
}

test('订阅可只存观察期和来源。以首购后满 30 天为界，改期或删除后重新核对到期资格', () => {
  const older = { ...batch, date: daysAgo(60), mature: 40, repeat: 0 }
  const newer = { ...batch, date: daysAgo(30), source: '乙区', proof: '模拟乙', mature: 40 }
  const r = subscription([newer, older])
  assert.equal(kit.subscriptionRisk(r), '')
  assert.equal(kit.subscriptionReview(r).coverage, '')
  assert.match(kit.cohortsSummary(r), /到期复购 5 \/ 80 人（6.25%）[\s\S]*每期 30 天 · 同店，去重/)
  assert.doesNotMatch(kit.cohortsSummary(r), /净现值/)
  r.cohorts[0].days = 31
  assert.match(kit.subscriptionRisk(r), /观察期冲突/)
  assert.equal(kit.subscriptionReview(r).pending, false)
  assert.match(kit.cohortsSummary(r), /到期复购 0 \/ 40 人（0%）[\s\S]*40 人未到期/)
  r.cohorts = []
  assert.equal(kit.subscriptionReview(r).pending, true)
  assert.match(kit.cohortsSummary(r), /订阅续费待核.*观察期/)
  assert.doesNotMatch(kit.cohortsSummary(r), /到期复购|覆盖率|每期 30 天|先复核留存/)

  for (const date of [daysAgo(0), daysAgo(29)]) {
    const early = { ...newer, date }
    assert.match(kit.subscriptionRisk(subscription([older, early])), /观察期冲突/)
    const pending = { ...early, mature: 0, repeat: null }
    assert.match(kit.subscriptionRisk(subscription([pending, older])), /尚无同客正常价续费/)
    const ok = subscription([{ ...older, repeat: 1 }, pending])
    assert.equal(kit.subscriptionRisk(ok), '')
    assert.equal(kit.subscriptionReview(ok).coverage, '')
    assert.match(kit.cohortsSummary(ok), /40 人未到期/)
  }
  const waiting = subscription([older, newer].map((b) => ({ ...b, date: daysAgo(1), mature: 0, repeat: null })))
  assert.equal(kit.subscriptionReview(waiting).pending, true)
  assert.match(kit.subscriptionRisk(waiting), /首批满 30 天/)
  assert.equal(kit.subscriptionReview(waiting).coverage, '')
})

test('续费追踪覆盖率按到期日区分批次，扣除全退，排除未到期，仅提醒且不另设通过线', () => {
  const older = { ...batch, mature: 40, repeat: 20 }
  const newer = { ...batch, date: '2022-04-02', source: '乙区', proof: '模拟乙', refunded: 0, mature: 1, repeat: 1 }
  const pending = { ...batch, date: daysAgo(0), source: '丙区', proof: '模拟丙', mature: 0, repeat: null }
  const r = subscription([newer, older, pending])
  const warning = /2022-04-02 首购批次续费追踪覆盖率 1 \/ 50 人（2%），49 人未追踪（98%）/
  assert.match(kit.subscriptionReview(r).coverage, warning)
  assert.match(kit.cohortsSummary(r), warning)
  assert.match(kit.cohortsSummary(r), /到期复购 21 \/ 41 人（51.22%）。[\s\S]*40 人未到期/)
  assert.equal(kit.subscriptionRisk(r), '')
  assert.equal(kit.cohortsRisk(r), '')
  const missing = subscription([older, { ...newer, repeat: null }])
  assert.equal(kit.subscriptionReview(missing).pending, true)
  assert.match(kit.subscriptionReview(missing).coverage, /覆盖率 0 \/ 50 人（0%），50 人未追踪（100%）/)
  const sameDay = subscription([{ ...older, date: newer.date }, newer])
  assert.match(kit.subscriptionReview(sameDay).coverage, /覆盖率 41 \/ 90 人（45.56%），49 人未追踪/)
  const priorGap = subscription([{ ...older, mature: 30 }, { ...newer, mature: 50 }])
  assert.match(kit.subscriptionReview(priorGap).coverage, /全部已到期交付未退客户续费追踪覆盖率 80 \/ 90 人（88.89%），10 人未追踪/)
  assert.doesNotMatch(kit.cohortsSummary({ ...r, kind: 'goods' }), /续费追踪覆盖率/)
})

test('订阅核账不能挑价格。另一个正常价的零续费、错误窗口会拦截，其他渠道、旧样品和优惠隔离', () => {
  const primary = [batch, { ...batch, date: '2022-04-02', source: '第二批', proof: '模拟乙' }]
  const g = kit.salesGroups({ batches: primary })[0]
  const latest = { ...batch, date: '2022-04-03', source: '第三批', price: 9, proof: '模拟丙', repeat: 0 }
  const pending = { ...latest, date: '2022-04-04', source: '第四批', proof: '模拟丁', mature: 0, repeat: null }
  const risk = (rows) =>
    kit.subscriptionRisk({
      kind: 'subscription',
      actual: true,
      batches: [...rows, ...primary],
      period: g.period,
      cost: g.cost,
      saleBinding: kit.saleBinding(g.rows),
      cohorts: [plan, { ...plan, price: 9 }],
    })
  assert.match(risk([latest]), /9 元组.*尚无同客正常价续费/)
  assert.match(risk([pending, latest]), /9 元组.*尚无同客正常价续费/)
  assert.match(
    risk([{ ...latest, date: new Date().toLocaleDateString('sv-SE'), repeat: 1 }]),
    /9 元组.*观察期冲突/,
  )
  assert.equal(risk([latest, { ...pending, mature: 10, repeat: 1 }]), '')
  assert.equal(risk([pending]), '')
  for (const isolated of [{ sampleId: 'old03' }, { channel: '餐饮' }, { bias: 'discount' }])
    assert.equal(risk([{ ...latest, ...isolated }]), '')
})
