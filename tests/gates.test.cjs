const test = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const fs = require('node:fs')
const checks = Array.from({ length: 8 }, (_, i) => ({
  done: true,
  blocked: false,
  label: '已记录',
  detail: '当前依据' + i,
}))
const lib = vm.runInNewContext(
  fs.readFileSync('src/ui/gates.js', 'utf8') +
    '\n;({validGates,gateSummary,gatesStatus,gateSnapshot,gateCarry,gatesText})',
  { gateChecks: () => checks },
)
const task = { owner: '研发部', next: '验证供方交付', deadline: '2026-02-20' }
const base = { name: '新版挂耳咖啡', ...task, cards: [], history: [] }
const make = (history = [], cards = []) => ({ ...base, history, cards })
const decision = (stage, choice, to = stage) => ({
  ...task,
  stage,
  to,
  decision: choice,
  date: '2026-01-10',
  reason: '首轮样机已到',
  risk: true,
  snapshot: '评审当时的依据',
})
const card = {
  stage: 0,
  owner: task.owner,
  deadline: task.deadline,
  date: '2026-01-05',
  hypothesis: '通勤人群能自主使用',
  method: '第一次打开后无协助试用',
  metric: '独立完成数',
  threshold: '五名受访者均能独立完成',
}
const result = { outcome: '未达标', date: '2026-01-08', actual: '三人可以完成', evidence: '访谈表 B1' }
const passed = {
  ...card,
  date: '2026-01-09',
  result: { outcome: '达标', date: '2026-01-10', actual: '五人均完成', evidence: '复测表 B2' },
}
const resolution = { retestIndex: 1, date: '2026-01-11', reviewer: '李工', reason: '按原方法复核五人记录' }

test('只解除明确复核的原实验，保留失败、达标和结案依据', () => {
  for (const outcome of ['未达标', '无法判断']) {
    const failed = { ...card, result: { ...result, outcome } }
    const cards = [failed, passed]
    assert.equal(lib.gateSnapshot(checks, 0, cards).risk, true)
    cards[0] = { ...failed, resolution }
    assert.equal(lib.validGates(make([], cards)), true)
    const review = lib.gateSnapshot(checks, 0, cards)
    assert.equal(review.risk, false)
    assert.match(review.snapshot, /已结案.*实验 2/)
    const text = lib.gatesText({ gates: make([], cards) }, {})
    for (const detail of [outcome, result.evidence, passed.result.evidence, resolution.reviewer, resolution.reason])
      assert.ok(text.includes(detail), detail)
    for (const other of [failed, card])
      assert.equal(lib.gateSnapshot(checks, 0, [...cards, other]).risk, true)
  }
})

test('拒绝复测引用越界、条件变化、证据复用、日期倒置或缺少复核依据', () => {
  const closed = { ...card, result, resolution }
  const valid = (cards) => lib.validGates(make([], cards))
  for (const change of [
    { retestIndex: -1 }, { retestIndex: 0 }, { retestIndex: 2 }, { retestIndex: '1' },
    { date: '2026-01-09' }, { date: '2026-02-31' }, { reviewer: ' ' }, { reason: '' },
  ])
    assert.equal(valid([{ ...closed, resolution: { ...resolution, ...change } }, passed]), false)
  for (const wrong of [
    card, { ...card, result }, { ...passed, stage: 1 }, { ...passed, date: '2026-01-07' },
    { ...passed, result: { ...passed.result, date: '2026-01-08' } },
    ...['hypothesis', 'method', 'metric', 'threshold'].map((key) => ({ ...passed, [key]: '另一条件' })),
  ])
    assert.equal(valid([closed, wrong]), false)
  for (const original of [card, passed, { ...closed, resolution: null }])
    assert.equal(valid([{ resolution, ...original }, passed]), false)
  const reversed = { ...card, date: '2026-01-12', result }
  assert.equal(valid([reversed, passed]), true, '旧记录仍可读取')
  assert.equal(valid([{ ...reversed, resolution }, passed]), false)
  const duplicate = { ...closed, resolution: { ...resolution, retestIndex: 2 } }
  assert.equal(valid([duplicate, duplicate, passed]), false)
  assert.equal(valid([passed, { ...closed, resolution: { ...resolution, retestIndex: 0 } }]), false)
})

test('老方案可直接进入 G0，派生版只继承项目名与负责人', () => {
  assert.equal(lib.validGates(undefined), true)
  assert.equal(lib.gateSummary({}, undefined).stage, 0)
  assert.equal(lib.gateCarry({}), undefined)
  const t = { gates: make([decision(0, '终止项目')], [{ ...card, result }]) }
  const carry = lib.gateCarry(t)
  assert.equal(lib.validGates(carry), true)
  assert.deepEqual(JSON.parse(JSON.stringify(carry)), { ...base, deadline: '', next: '' })
  assert.equal(lib.gatesStatus({ gates: carry }).blocked, false)
  assert.equal(lib.gatesStatus(t).blocked, true)
})

test('逐阶投入、复测、搁置、恢复与回退都可追溯，禁止跳阶和无恢复记录复工', () => {
  const continue0 = decision(0, '继续投入', 1)
  const history = [continue0, decision(1, '修改复测'), decision(1, '暂时搁置')]
  const t = { gates: make(history) }
  assert.equal(lib.validGates(t.gates), true)
  assert.equal(lib.gatesStatus(t).blocked, true)
  assert.equal(lib.gateSummary(t).stage, 1)
  assert.equal(lib.validGates(make([...history, decision(1, '继续投入', 2)])), false)
  assert.equal(lib.validGates(make([decision(0, '继续投入', 2)])), false)
  assert.equal(lib.validGates(make([decision(1, '修改复测')])), false)
  assert.equal(lib.validGates(make([decision(0, '回到前阶')])), false)
  history.push(decision(1, '恢复项目'), decision(1, '回到前阶', 0))
  assert.equal(lib.validGates(t.gates), true)
  assert.equal(lib.gateSummary(t).stage, 0)
  assert.equal(lib.gatesStatus(t).blocked, false)
  const stages = checks.map((_, i) => decision(i, '继续投入', Math.min(i + 1, 7)))
  assert.equal(lib.validGates(make(stages)), true)
  assert.equal(lib.gatesStatus({ gates: make(stages.slice(0, 7)) }).done, false)
  assert.equal(lib.gatesStatus({ gates: make(stages) }).done, true)
})

test('计划未测、失败、前置风险和团队主张不冒充当前依据，导出保留当时与现在的差异', () => {
  const c = { ...card, result }
  assert.equal(lib.gateSnapshot(checks, 0, []).risk, false)
  assert.equal(lib.gateSnapshot(checks, 0, [card]).risk, true)
  assert.equal(lib.gateSnapshot(checks, 0, [c]).risk, true)
  const flagged = [{ ...checks[0], blocked: true }, ...checks.slice(1)]
  assert.equal(lib.gateSnapshot(flagged, 1, []).risk, true)
  const g = make([decision(0, '继续投入', 1)], [c])
  assert.equal(lib.validGates(g), true)
  const exported = lib.gatesText({ gates: g }, {})
  for (const text of [
    '评审当时的依据',
    '当前依据1',
    c.threshold,
    c.result.actual,
    c.result.evidence,
    c.result.outcome,
  ])
    assert.ok(exported.includes(text), text)
  assert.match(lib.gatesText({ gates: make([], [card]) }, {}), /待记录/)
})

test('边界校验拒绝无效日期、缺少计划条件或依据、伪造阶段与错误快照', () => {
  for (const value of [
    null,
    [],
    { ...base, deadline: '2026-02-30' },
    { ...base, name: ' ' },
    make([], [{ ...card, stage: '0' }]),
    make([], [{ ...card, threshold: '' }]),
    make([], [{ ...card, result: { ...result, evidence: ' ' } }]),
    make([], [{ ...card, result: { ...result, outcome: '继续投入' } }]),
    make([{ ...decision(0, '继续投入', 1), risk: 'true' }]),
    make([{ ...decision(0, '修改复测'), snapshot: '' }]),
    make([decision(0, '无效决策')]),
  ])
    assert.equal(lib.validGates(value), false, JSON.stringify(value))
})
