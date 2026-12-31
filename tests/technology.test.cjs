const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const vm = require('node:vm')
const src = ['spec', 'technology'].map((n) => fs.readFileSync('src/ui/' + n + '.js', 'utf8')).join('\n;\n')
const api = vm.runInNewContext(
  src +
    '\n;({techLookup,techProposal,techIdea,techReferences,validTechnology,technologyDraft,technologyAssets,technologyStatus,technologyText})',
  { URL, document: { addEventListener() {} } },
)
const m = {
  name: '随行杯',
  goal: '单手开盖',
  metric: '开启时间',
  plan: '改用拨杆',
  trial: '对比原杯盖与改进款',
  part: '水杯',
}
const card = api.techLookup('密封')[0]
const route = { ...api.techProposal({}, m, null, null, card), target: '无可见漏水', id: 'seal', revision: 1 }
const { name, metric, method, design, target } = route
const spec = { id: 'spec1', items: [{ metric, method, target }] }
const check = {
  id: 'trial1',
  routeId: route.id,
  revision: 1,
  specId: spec.id,
  name,
  metric,
  method,
  design,
  target,
  date: '2025-08-10',
  actual: '无水迹',
  proof: '自有抽样记录甲',
  result: 'pass',
  sampleId: '',
}
const data = { routes: [route], selected: route.id, checks: [check] }
const t = { spec, technology: data }
test('工艺、材料知识卡可检索、按项目语境推荐，带入技术起点与权衡条件', () => {
  assert.equal(api.techLookup('注塑 换型', '工艺')[0].name, '注塑可换镶件')
  assert.equal(api.techLookup('注塑', '材料').length, 0)
  assert.match(api.techLookup('', '', '雨具吸水衬垫')[0].name, /吸水/)
  for (const c of api.techLookup()) {
    assert.ok(c.boundary && c.transfer && c.method && c.metric)
    const v = api.techProposal({}, m, null, null, c)
    assert.ok(
      api.validTechnology({ routes: [{ ...v, id: 'test', revision: 1 }], selected: 'test', checks: [] }),
    )
  }
  const draft = api.techProposal({}, m, null, { kind: 'tech', seed: '注塑设备', design: '用同一模具换接口' })
  assert.match(draft.design, /注塑设备.*随行杯.*换接口/)
  assert.equal(draft.resource, '注塑设备')
  assert.match(draft.opposite, /型号接口/)
  const idea = api.techIdea({ ...draft, move: 'time', opposite: '收纳时折叠，使用时展开' })
  assert.match(idea, /单手开盖.*开启时间.*收纳时折叠.*不同时间/)
})
test('选中技术路线可起草任务书，成熟度或专利资料不等于技术通过', () => {
  const idea = {
    technology: {
      ...data,
      routes: [{ ...route, stage: 'release', origin: 'patent', url: 'https://example.org/doc' }],
      checks: [],
    },
  }
  assert.equal(api.technologyStatus({}).done, false)
  assert.equal(api.technologyDraft({}), null)
  assert.equal(api.technologyStatus(idea).done, false)
  assert.equal(api.technologyDraft(idea).target, target)
  const trial = { technology: { ...data, checks: [{ ...check, specId: '' }] } }
  assert.equal(api.technologyStatus(trial).done, false)
  assert.equal(api.technologyStatus({ ...trial, spec }).stale, true)
  assert.equal(api.technologyStatus(t).done, true)
  assert.match(api.technologyText(t, m), /技术验证通过[\s\S]*自有抽样记录甲/)
})
test('改规格、改路线、切换验证失败或再次复测，分别保留历史及当前判断', () => {
  const next = { ...t, spec: { ...spec, id: 'spec2' } }
  assert.equal(api.technologyStatus(next).stale, true)
  assert.match(api.technologyText(next, m), /历史参照/)
  const changed = {
    ...t,
    technology: { ...data, routes: [{ ...route, revision: 2, design: '修改接合方式' }] },
  }
  assert.equal(api.technologyStatus(changed).stale, true)
  const fail = { ...check, id: 'trial2', actual: '少量水迹', result: 'fail' }
  const failed = { ...t, technology: { ...data, checks: [check, fail] } }
  assert.equal(api.technologyStatus(failed).blocked, true)
  failed.technology.checks.push({ ...check, id: 'trial3' })
  assert.equal(api.technologyStatus(failed).done, true)
  assert.match(api.technologyText(failed, m), /未通过.*历史参照/)
})
test('引用样品要求条件和方法一致，替换、删改样品后不保留通过判断', () => {
  const sample = {
    id: 'sample',
    name: '功能样',
    spec,
    checks: [{ actual: check.actual, result: 'pass' }],
    date: check.date,
    source: check.proof,
  }
  const p = { ...t, samples: [sample] }
  assert.equal(api.techReferences(p, { ...route, method: '不同测试方法' }).length, 0)
  const [proof] = api.techReferences(p, route)
  assert.equal(proof.sampleId, sample.id)
  p.technology = { ...data, checks: [{ ...check, ...proof }] }
  assert.equal(api.validTechnology(p.technology), true)
  assert.equal(api.technologyStatus(p).done, true)
  for (const samples of [
    [],
    [sample, { ...sample, id: 'new' }],
    [{ ...sample, checks: [{ result: 'fail', actual: '渗漏' }] }],
    [{ ...sample, source: '新材料' }],
  ])
    assert.equal(api.technologyStatus({ ...p, samples }).stale, true)
})
test('跨项目只借用技术思路，隔离验收、第三方资料、成熟度与旧证据', () => {
  const [asset] = api.technologyAssets(t)
  assert.equal(asset.id, route.id)
  assert.match(asset.body, /密封/)
  assert.doesNotMatch(asset.body, /无水迹|自有抽样记录甲/)
  const draft = api.techProposal({}, m, null, null, null, { ...asset, checks: [check], stage: 'release' })
  assert.equal(draft.stage, 'idea')
  assert.equal(draft.origin, 'reuse')
  assert.equal(draft.checks, undefined)
})
test('导入拒绝重复编号、异常链接、错误版本、空证据和不合法时间', () => {
  assert.equal(api.validTechnology(JSON.parse(JSON.stringify(data))), true)
  for (const change of [
    { revision: 0 },
    { origin: 'patent', source: '' },
    { stage: 'pass' },
    { id: [] },
    { metric: ' ' },
    { url: 'javascript:alert(0)' },
    { url: 'https://user:pw@example.org/' },
    { url: 'ftp://host/test' },
  ])
    assert.equal(api.validTechnology({ ...data, routes: [{ ...route, ...change }] }), false)
  for (const change of [
    { result: 'ok' },
    { actual: '  ' },
    { proof: [] },
    { date: '2025-02-29' },
    { date: '3000-10-01' },
    { revision: 2 },
    { routeId: 'none' },
    { sampleId: 'S' },
    { sampleId: [] },
    { specId: null },
    { method: '伪造' },
    { target: '伪造' },
  ])
    assert.equal(api.validTechnology({ ...data, checks: [{ ...check, ...change }] }), false)
  for (const invalid of [
    null,
    [],
    { ...data, selected: 'other' },
    { ...data, routes: [route, route] },
    { ...data, checks: [check, check] },
  ])
    assert.equal(api.validTechnology(invalid), false)
})

test('联合设备的独立试验须匹配实测组合；更改任一版本或手机系统都要复核', () => {
  const deviceVersion = { hardware: 'H1', firmware: 'F1', app: 'A1' }
  const scope = { deviceVersion, phoneOS: '安卓 14' }
  const sheet = { ...spec, ...scope }
  const p = { spec: sheet, technology: { ...data, checks: [{ ...check, ...scope }] } }
  assert.equal(api.validTechnology(p.technology), true)
  assert.equal(api.technologyStatus(p).done, true)
  for (const change of [
    { phoneOS: 'iOS 18' },
    ...Object.keys(deviceVersion).map(key => ({ deviceVersion: { ...deviceVersion, [key]: '2.0' } })),
  ]) {
    const samples = [{ ...scope, spec: sheet, ...change }]
    assert.equal(api.technologyStatus({ ...p, samples }).stale, true)
  }
  for (const change of [
    { phoneOS: '' }, { deviceVersion: null }, { general: '通用' }, { failedSampleId: 'sample' },
  ]) assert.equal(api.validTechnology({ ...data, checks: [{ ...check, ...scope, ...change }] }), false)
})

test('同日旧样品和跨组合旧凭据均不能推翻当前失败，新凭据可以同日复验', () => {
  const scope = { deviceVersion: { hardware: 'H1', firmware: 'F2', app: 'A1' }, phoneOS: '安卓 14' }
  const sheet = { ...spec, ...scope }
  const old = { ...check, ...scope, deviceVersion: { ...scope.deviceVersion, firmware: 'F1' } }
  const sample = {
    spec: sheet, ...scope, id: 'before', name: '旧样品', date: check.date, source: '第一批测试',
    checks: [{ actual: check.actual, result: 'pass' }],
  }
  const fail = { ...check, ...scope, id: 'trial2', failedSampleId: sample.id, result: 'fail', proof: '测试失败' }
  const p = { spec: sheet, samples: [sample], technology: { ...data, checks: [old, fail] } }
  assert.equal(api.validTechnology(p.technology), true)
  const [ref] = api.techReferences(p, route)
  for (const patch of [
    ref, { proof: '自有抽样记录 甲' }, { proof: '测试失败' }, { proof: '早期检测', date: '2025-08-09' },
    { deviceVersion: old.deviceVersion, proof: '其他版本检测' },
    { general: '仅通用结论', proof: '通用试验', deviceVersion: undefined, phoneOS: undefined },
  ]) {
    const checks = [old, fail, { ...check, ...scope, id: 'trial3', ...patch }]
    assert.equal(api.technologyStatus({ ...p, technology: { ...data, checks } }).blocked, true)
  }
  p.technology.checks.push({ ...check, ...scope, id: 'trial4', proof: '同日复测' })
  assert.equal(api.technologyStatus(p).done, true)
})

test('通用原理和特定组合均有失败时，任一顺序都要分别复验', () => {
  const scope = { deviceVersion: { hardware: 'H1', firmware: 'F1', app: 'A1' }, phoneOS: '安卓 14' }
  const specific = { ...check, ...scope, id: 'specific', result: 'fail', proof: '机型失败' }
  const general = { ...check, id: 'general', result: 'fail', proof: '通用失败', general: '同规格下均适用' }
  const retest = c => ({ ...c, id: c.id + '-retest', result: 'pass', proof: c.proof + '后的复验记录' })
  for (const order of [[specific, general], [general, specific]]) {
    for (const [first, second] of [[specific, general], [general, specific]]) {
      const checks = [...order, retest(first)]
      const p = { spec: { ...spec, ...scope }, technology: { ...data, checks } }
      assert.equal(api.technologyStatus(p).blocked, true)
      assert.ok(api.technologyStatus(p).detail.includes(second.proof))
      checks.push(retest(second))
      assert.equal(api.validTechnology(p.technology), true)
      assert.equal(api.technologyStatus(p).done, true)
    }
  }
})
