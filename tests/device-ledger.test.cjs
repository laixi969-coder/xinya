const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const { webcrypto } = require('node:crypto')

const api = vm.runInNewContext(
  ['team', 'spec', 'device-ledger', 'sales', 'validation', 'receipts', 'req-core', 'cohorts']
    .map(name => fs.readFileSync('src/ui/' + name + '.js', 'utf8')).join('\n;\n') +
    '\n;({deviceRule, readBatches, deviceCoverage, ledgerRisk, saleBinding, saleTotals, salesGroups, scopedSales, saleDraft,' +
    'salesEvidence, deviceRenewalReview, readCohorts, receiptDraft, deviceReceiptHeader, receiptHeaders})',
  { crypto: webcrypto, document: { addEventListener() {} } },
)
const study = {
  subject: 'device', kind: 'rare', payer: '本人', price: '每只 199 元', cost: {}, ev: [],
  device: { mode: 'bundle', membership: '19 元／月' },
}
const spec = { id: 'spec1' }
const t = { spec, samples: [
  { spec, stage: '小批试产', id: 'alpha', name: '手环 A', date: '2025-02-01', checks: [{ result: 'pass' }] },
] }
const rule = api.deviceRule(study)
function batch(i, changes = {}, activation = {}) {
  const date = '2025-03-0' + i
  return {
    id: 'order' + i, proof: '凭据' + i, sampleId: 'alpha', sampleName: '手环 A', date, source: '校区' + i,
    channel: '官方店', independent: true, bias: 'regular', price: 199, variable: 1000, spend: 0, fixed: 0,
    paid: 10, reach: 20, delivered: 10, refunded: 0, mature: 10, repeat: 2,
    device: { rule, kind: 'hardware', activated: 10, paired: 9, synced: 8, syncedOn: date, ...activation },
    ...changes,
  }
}
function audit(rows) {
  const r = { ...study, batches: api.readBatches(rows) }
  const draft = api.saleDraft(r, api.salesGroups(r)[0])
  return { ...r, ...draft, actual: true, cost: { ...draft.cost, capacity: '20' } }
}

test('激活和首次同步按交付未退设备计，未追踪不按零折算，会员不混入分母', () => {
  const member = batch(3, { device: { rule, kind: 'membership' } })
  const r = audit([batch(1, { units: 15 }), batch(2), member])
  assert.match(api.deviceCoverage(r.batches), /激活覆盖率 20 \/ 25 台（80%）.*首次同步覆盖率 16 \/ 25 台（64%）/)
  assert.equal(api.salesEvidence(r).crossDay, true)
  const same = audit([batch(1, {}, { syncedOn: '2025-03-02' }), batch(2), member])
  assert.equal(api.salesEvidence(same).crossDay, false)
  const missed = audit([batch(1), batch(2, {}, { synced: null, syncedOn: '' })])
  assert.match(api.deviceCoverage(missed.batches), /首次同步覆盖率 8 \/ 10 台.*另有 10 台未追踪/)
  assert.match(api.ledgerRisk(missed).detail, /未完整追踪/)
  assert.match(api.ledgerRisk(audit([batch(1), batch(2, {}, { syncedOn: '' })])).detail, /首次同步日/)
  assert.equal(api.salesGroups({ ...study, batches: [member] }).length, 0)
})

test('激活、配对、首次同步、提前退清和收入类型在导入边界核验', () => {
  const hardwareOnly = api.deviceRule({ ...study, device: { mode: 'hardware', membership: '' } })
  for (const patch of [
    { activated: 11 }, { activated: -1 }, { paired: 8.5 }, { paired: 7 }, { synced: 10 },
    { syncedOn: '2025-02-28' }, { syncedOn: '2025-02-30' }, { syncedOn: '2999-01-01' },
    { kind: 'other' }, { rule: '[]' }, { rule: '{' }, { kind: 'membership' },
  ]) assert.throws(() => api.readBatches([batch(1, {}, patch)]))
  assert.throws(() => api.readBatches([batch(1, { device: { rule: hardwareOnly, kind: 'membership' } })]), /只核对硬件/)
  assert.throws(() => api.readBatches([batch(1, { trade: {} })]), /设备凭据/)
  assert.throws(() => api.readBatches([batch(1, { cancelled: 1 })]), /交付前全退/)
  const cancel = batch(3, {
    delivered: 0, mature: 0, repeat: 0, cancelled: 10, variable: 0, device: { rule, kind: 'hardware' },
  })
  const r = audit([batch(1), batch(2), cancel])
  assert.equal(api.ledgerRisk(r), null)
  assert.equal(api.salesGroups(r)[0].repeatable, true)
  assert.equal(api.saleTotals(r.batches).buyers, 20)
  assert.match(api.ledgerRisk(audit([batch(1), batch(2), { ...cancel, fixed: 2 }])).detail, /亏损|支出/)
})

test('同渠道同价的硬件加购与会员续费分账，观察窗绑定原收费条件', () => {
  // A promotion may give hardware and a first membership the same regular ticket price.
  const member = batch(3, { repeat: 0, device: { rule, kind: 'membership' } })
  const r = audit([batch(1), batch(2), member])
  assert.equal(api.salesGroups(r)[0].total.orders, 20)
  assert.equal(api.ledgerRisk(r), null)
  const plan = {
    sampleId: 'alpha', sampleName: '手环 A', channel: '官方店', price: 199, days: 30,
    source: '到期名单', growth: null, evolution: null, tasks: null,
  }
  const hardware = { ...plan, device: { rule, kind: 'hardware' } }
  const subscription = { ...plan, device: member.device }
  r.cohorts = api.readCohorts([hardware])
  assert.equal(api.deviceRenewalReview(r).pending, true)
  r.cohorts = api.readCohorts([hardware, subscription])
  assert.match(api.deviceRenewalReview(r).risk, /尚无同客正常价续费/)
  assert.throws(() => api.readCohorts([subscription, subscription]), /不可重复/)
  const changed = api.scopedSales({ ...r, payer: '企业' }, t)
  assert.equal(changed.actual, false)
  assert.equal(changed.batches.length, 0)
  const old = api.scopedSales({ ...study, batches: [batch(1, { device: undefined })] }, t)
  assert.match(old.saleRestriction, /旧批次未确认设备收费规则/)
})

test('设备 CSV 更正幂等，留空保留激活依据，旧凭据不能换成新收入或套用新收费', () => {
  const fields = ['硬件', 0, 10, 9, 8, '2025-03-02']
  const draft = (r, extra, header = api.deviceReceiptHeader) => api.receiptDraft('sales', header + '\n' + [
    '2025-03-01', '账单一', '独立校区', '官方店', '正常价', '是', 20, 10, 10, 0, 199,
    1000, 0, 0, 10, 0, 10, 2, '否', '', '', '', '', '', '', ...extra,
  ].join(','), t, r)
  const first = { ...study, ...draft(study, fields).patch }
  assert.equal(draft(first, fields).updated, 0)
  assert.equal(draft(first, ['硬件', '', '', '', '', '']).updated, 0)
  assert.equal(draft(first, ['硬件', '', '', '', 0, '']).updated, 1)
  assert.throws(() => draft(first, ['会员', 0, '', '', '', '']), /收入类型不符/)
  assert.throws(() => draft({ ...first, payer: '企业' }, fields), /收费规则/)
  assert.throws(() => draft(study, [], api.receiptHeaders.sales), /设备模板/)
  assert.throws(() => draft({ ...first, batches: [batch(1, {
    proof: '账单一', device: undefined,
  })] }, fields), /旧批次未确认设备收费规则/)
})
