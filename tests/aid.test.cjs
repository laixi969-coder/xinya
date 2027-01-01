const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')

const api = vm.runInNewContext(
  ['spec', 'sales', 'enterprise', 'gates', 'aid', 'experiment']
    .map((n) => fs.readFileSync('src/ui/' + n + '.js', 'utf8'))
    .join('\n;\n') + '\n;({aidRule,readAid,aidReview,experimentStats,serviceRule,scopedSales,ledgerRisk})',
  { document: { addEventListener() {} } },
)
const today = '2025-09-10'
const spec = { id: 'sheet1' }
const sample = {
  spec,
  stage: '服务试点',
  id: 'pilot1',
  name: '第一版',
  date: '2025-08-02',
  checks: [{ result: 'pass' }],
}
const t = { spec, samples: [sample] }
function setup(mode = 'donation', rate = 0) {
  const aid = { mode, rate, shifts: [], visits: [], funds: [] }
  const r = { subject: 'service', kind: 'public', user: '用户', price: '免费', payer: '机构', aid }
  const scope = { sampleId: sample.id, sampleName: sample.name, rule: api.aidRule(r) }
  for (const i of [1, 2]) {
    const date = '2025-08-0' + (i + 1)
    aid.shifts.push({
      ...scope,
      code: '班' + i,
      team: '甲',
      area: '北',
      date,
      slot: '上午',
      people: 2,
      pair: 2,
      capacity: 1,
      hours: 2,
      purpose: '交通',
      budget: 20,
    })
    aid.visits.push({
      ...scope,
      code: '单' + i,
      person: 'Ａ',
      proxy: '',
      consent: 'yes',
      channel: '渠道' + i,
      booked: '2025-08-01',
      shift: '班' + i,
      state: 'done',
      due: '',
      proof: '签收' + i,
      hours: 2,
      cost: 20,
      follow: 'done',
      followProof: '回访' + i,
    })
  }
  aid.funds.push({
    ...scope,
    code: 'F1',
    kind: rate ? 'purchase' : 'grant',
    source: '社区',
    purpose: '交通',
    start: sample.date,
    end: today,
    pledged: rate * 2 || 40,
    received: rate * 2 || 40,
    refund: 0,
    spent: 40,
    proof: '凭据1',
  })
  return r
}
function review(r) {
  return api.aidReview(t, { ...r, aid: api.readAid(JSON.parse(JSON.stringify(r.aid)), today) }, today)
}
test('公益台账 · 拒绝重复服务、跨版借班、无本人同意的签收和未来履约', () => {
  for (const [k, delta, reason] of [
    ['visits', { code: ' 单１ ' }, /编号重复/],
    ['visits', { proof: '签\u200b收１' }, /签收凭据/],
    ['visits', { consent: 'no' }, /本人/],
    ['visits', { sampleId: 'pilot2' }, /班次/],
    ['visits', { state: 'madeUp' }, /补访期限/],
    ['visits', { followProof: '' }, /回访/],
    ['shifts', { date: '2025-08-02' }, /同一队伍/],
    ['shifts', { date: '2025-10-20' }, /已发生/],
    ['shifts', { people: 1.1 }, /可用人数/],
  ]) {
    const r = setup()
    Object.assign(r.aid[k][1], delta)
    assert.throws(() => review(r), reason)
  }
})
test('公益台账 · 过期、用途不符、重复到账与超核销都不能弥补缺口', () => {
  const r = setup()
  assert.ok(review(r).resource.done)
  const f = r.aid.funds[0]
  f.end = sample.date
  assert.match(review(r).resource.detail, /缺口 ¥20.00/)
  f.purpose = '餐费'
  assert.match(review(r).resource.detail, /缺口 ¥40.00/)
  f.refund = 0.01
  assert.throws(() => review(r), /核销/)
  f.refund = 0
  r.aid.funds.push({ ...f, code: 'F2' })
  assert.throws(() => review(r), /到账凭据重复/)
})
test('公益台账 · 先核销到期款，同一笔经费只覆盖一次，预算文本仅提示', () => {
  const r = setup()
  const f = r.aid.funds[0]
  f.received = f.pledged = f.spent = 20
  assert.match(review(r).resource.detail, /缺口 ¥20.00/)
  r.aid.funds.push({ ...f, code: 'F2', proof: '凭据2', end: sample.date })
  r.budget = '10元'
  const v = review(r)
  assert.ok(v.resource.done)
  assert.match(v.notes[3], /项目上限 ¥10.00，公益净到账 ¥40.00/)
  f.spent = 19.99
  assert.ok(review(r).resource.blocked)
  assert.match(review(r).resource.detail, /待核销 ¥0.01/)
})
test('公益台账 · 采购回款按完成日核对，条件变化保留原单但不沿用原回款', () => {
  const r = setup('purchase', 30)
  assert.ok(review(r).resource.done)
  r.aid.funds[0].end = sample.date
  assert.match(review(r).resource.detail, /期内待结算 ¥30.00/)
  for (const delta of [{ payer: '机构乙' }, { user: '另一群体' }, { price: '收费' }, { aid: { ...r.aid, rate: 12 } }]) {
    const v = review({ ...r, ...delta })
    assert.equal(v.resource.done, false)
    assert.equal(v.launch.done, false)
    assert.match(v.notes[3], /净到账 ¥0.00/)
  }
})
test('公益台账 · 不同队伍可并行，同日和试点前履约不能支持持续服务', () => {
  const r = setup()
  const s = r.aid.shifts[1]
  Object.assign(s, { team: '乙', date: sample.date })
  assert.ok(review(r).resource.done)
  assert.equal(review(r).launch.done, false)
  s.date = '2025-08-01'
  assert.match(review(r).notes[0], /已完成 1\/1 次/)
})
test('公益台账 · 正常回访、本人拒绝、未追踪和未达标分列', () => {
  const r = setup()
  const v = r.aid.visits[1]
  v.person = 'a'
  assert.match(review(r).notes[0], /本版 1 人/)
  v.follow = 'failed'
  assert.ok(review(r).launch.blocked)
  v.follow = 'declined'
  assert.ok(review(r).launch.done)
  v.follow = 'pending'
  v.followProof = ''
  assert.equal(review(r).launch.done, false)
  assert.match(review(r).notes[0], /回访已追踪 1\/2/)
})
test('公益小试 · 零支付与受益人数不替代申报的服务次数', () => {
  const trial = api.experimentStats(['10', '8', '10', '9', '0', '20', '0'], 'service')
  assert.ok(trial.ok)
  assert.match(trial.text, /每次需另筹 20.00 元/)
  assert.doesNotMatch(trial.text, /回本|贡献固定/)
  assert.equal(api.experimentStats(['1', '2', '1', '1', '', '', ''], 'service').ok, false)
})
test('服务采购 · 共用队伍跨渠道合并，独立队伍和其他周期分开核算', () => {
  const r = { subject: 'service', kind: 'business', payer: '甲', price: '30 元', cost: { capacity: 20 } }
  const rule = api.serviceRule(r)
  const b = {
    sampleId: sample.id,
    sampleName: sample.name,
    serviceRule: rule,
    channel: '甲',
    date: '2025-08-03',
    paid: 20,
    delivered: 20,
    refunded: 0,
    price: 30,
    spend: 0,
    fixed: 0,
    variable: 400,
    bias: 'regular',
  }
  const other = { ...b, channel: '乙', paid: 4, delivered: 4, price: 35, variable: 80 }
  const groups = [{ aligned: true, start: b.date, end: '2025-08-10', total: { orders: 20 }, rows: [b] }]
  r.batches = [b, other]
  assert.match(api.ledgerRisk(r, groups).detail, /24 单，超过可交付上限 20 单/)
  assert.equal(api.ledgerRisk({ ...r, separateTeams: true }, groups), null)
  assert.equal(api.ledgerRisk({ ...r, batches: [b, { ...other, date: '2025-08-11' }] }, groups), null)
  assert.equal(api.scopedSales({ ...r, payer: '乙' }, t).batches.length, 0)
})
