const test = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const fs = require('node:fs')
const lib = vm.runInNewContext(
  fs.readFileSync('src/ui/relations.js', 'utf8') + '\n' +
    fs.readFileSync('src/ui/automatic.js', 'utf8') + '\n' +
    fs.readFileSync('src/ui/spec.js', 'utf8') +
    '\n;({specStatus, sampleStatus, validSpecData, specText, specDraft, specCost, samplePanel})',
  {
    document: { addEventListener() {} },
    safe: String,
    observedEvidence: (e) => !!(e.text && e.via),
    judge: (r) => ({ support: r.ev[0], against: r.ev[1] }),
    reqTypes: { paid: '已交付', reject: '弃用' },
  },
)
const m = {
  name: '杯盖',
  user: '通勤者',
  scene: '挤地铁',
  plan: '增加翻折环',
  d: { mock: '等比例模型' },
  goal: '单手开盖',
  metric: '开盖用时',
  trial: '同组新旧盖对照',
}
const spec = { ...lib.specDraft(m), id: 'sheet-1', revision: 1 }
spec.items[0].target = '5 秒内'
spec.items.push({ promise: '不漏水', metric: '渗漏克数', target: '0 克', method: '冷水倒置 5 分钟' })
const sample = {
  id: 'prototype-1',
  name: '试样甲',
  spec,
  stage: '功能样',
  change: '试开模',
  date: '2025-10-11',
  source: '测试台记录 A',
  reason: '',
  fix: '',
  checks: [
    { result: 'pass', actual: '3 秒' },
    { result: 'pass', actual: '0 克' },
  ],
}
test('仅把用户承诺、方案与已有证据的索引带入草稿，目标值由研发填写', () => {
  const draft = lib.specDraft(m, {
    scene: '站立开盖',
    budget: '80 元',
    deadline: '本周',
    ev: [
      { id: 'E2', kind: 'paid', via: '门店' },
      { id: 'E4', kind: 'reject', via: '退单' },
    ],
  })
  assert.equal(draft.scene, '站立开盖')
  assert.equal(draft.items[0].promise, m.goal)
  assert.equal(draft.items[0].target, '')
  assert.match(draft.reference, /E2.*门店\nE4.*退单/)
  assert.match(draft.constraints, /80 元/)
  assert.equal(lib.specStatus({}).done, false)
  assert.equal(lib.validSpecData({}), true)
  assert.equal(lib.validSpecData({ spec: { ...draft, id: 'sheet-2', revision: 2 } }), false)
})
test('验收按最新样品逐项判定，保留未测、失败、复测记录及试销引用状态', () => {
  const data = { spec, samples: [sample] }
  assert.equal(lib.validSpecData(data), true)
  assert.equal(lib.sampleStatus(data).done, true)
  const newer = {
    ...sample,
    id: 'prototype-2',
    name: '试样乙',
    checks: [sample.checks[0], { result: 'pending', actual: '' }],
  }
  data.samples.push(newer)
  assert.equal(lib.sampleStatus(data).done, false)
  newer.checks[1] = { result: 'fail', actual: '3 克' }
  assert.equal(lib.validSpecData(data), false)
  newer.reason = '密封不良'
  newer.fix = '增加垫圈'
  assert.equal(lib.validSpecData(data), true)
  assert.equal(lib.sampleStatus(data).blocked, true)
  assert.match(lib.specText(data, m), /试样甲[\s\S]*试样乙[\s\S]*密封不良[\s\S]*增加垫圈/)
  const locked = lib.samplePanel({ spec, samples: [sample] }, m, { batches: [{ sampleId: sample.id }] })
  assert.match(locked, /试销已引用/)
  assert.doesNotMatch(locked, /removeSample|editSample/)
})
test('改动规格不会沿用前版验收。导出保留测试时的目标与新版任务书', () => {
  const next = structuredClone(spec)
  next.id = 'sheet-2'
  next.revision = 2
  next.items[0].target = '2 秒内'
  const plan = { spec: next, samples: [sample] }
  assert.equal(lib.validSpecData(plan), true)
  assert.equal(lib.sampleStatus(plan).done, false)
  assert.match(lib.specText(plan, m), /2 秒内[\s\S]*5 秒内/)
  const altered = { ...next, id: spec.id, revision: spec.revision }
  assert.equal(lib.validSpecData({ spec: altered, samples: [sample] }), false)
})
test('拒绝虚假验收、重复版本、无效日期、越界金额及非本地预览图', () => {
  const withSample = (s) => lib.validSpecData({ spec, samples: [s] })
  for (const patch of [
    { source: ' ' },
    { date: '2025-02-30' },
    { name: '' },
    { checks: [] },
    { photo: 'https://example.com/photo' },
    { checks: [{ result: 'pass', actual: '' }, sample.checks[1]] },
    { checks: [{ result: 'other', actual: '1' }, sample.checks[1]] },
  ])
    assert.equal(withSample({ ...sample, ...patch }), false, JSON.stringify(patch))
  assert.equal(lib.validSpecData({ spec, samples: [sample, { ...sample, name: '另一件' }] }), false)
  assert.equal(lib.validSpecData({ spec, samples: [sample, { ...sample, id: 'prototype-2' }] }), false)
  const row = { part: '垫圈', qty: 3, price: '0.10' }
  assert.equal(lib.specCost([row]), 0.3)
  for (const patch of [{ qty: 0 }, { qty: 1.1 }, { price: '-1' }, { price: '0.005' }, { price: 3 }]) {
    assert.equal(lib.validSpecData({ spec: { ...spec, bom: [{ ...row, ...patch }] } }), false)
  }
})

test('联合验收须有版本、机型系统、单机和联调标准，旧任务书可读并提示补齐', () => {
  const deviceVersion = { hardware: 'H1', firmware: '1.0', app: '1.1' }
  const scope = { deviceVersion, phoneOS: '安卓14' }
  const sheet = { ...spec, ...scope, items: spec.items.map((x, i) => ({ ...x, kind: i ? 'hardware' : 'integration' })) }
  const first = { ...sample, ...scope, spec: sheet }
  const data = { spec: sheet, samples: [first] }
  assert.equal(lib.validSpecData(data), true)
  assert.equal(lib.specStatus(data, true).done, true)
  assert.equal(lib.validSpecData({ spec, samples: [sample] }), true)
  assert.equal(lib.specStatus({ spec }, true).blocked, true)
  for (const change of [
    { deviceVersion: { ...deviceVersion, app: '' } }, { deviceVersion: { ...deviceVersion, firmware: 1 } },
    { phoneOS: ' ' }, { deviceVersion: undefined },
  ]) {
    assert.equal(lib.validSpecData({ spec: { ...sheet, ...change } }), false)
    assert.equal(lib.validSpecData({ ...data, samples: [{ ...first, ...change }] }), false)
  }
  assert.equal(lib.validSpecData({ spec: { ...sheet, items: sheet.items.slice(0, 1) } }), false)
  assert.equal(lib.validSpecData({ spec: { ...sheet, items: sheet.items.toReversed() } }), false)
})

test('按测试日期确定当前样品，同日按登记顺序。补录早期样品不改变失败结论', () => {
  const failed = {
    ...sample, id: 'second', name: '试样乙', reason: '密封失效', fix: '复测',
    checks: [sample.checks[0], { result: 'fail', actual: '漏 5 克' }],
  }
  const earlier = { ...sample, id: 'third', name: '试样丙', date: '2025-10-10' }
  const data = { spec, samples: [sample, failed, earlier] }
  assert.equal(lib.validSpecData(data), true)
  assert.equal(lib.sampleStatus(data).blocked, true)
  assert.match(lib.sampleStatus(data).detail, /试样乙/)
})
