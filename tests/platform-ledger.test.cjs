const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const { webcrypto } = require('node:crypto')

const api = vm.runInNewContext(
  ['team', 'spec', 'platform-ledger', 'sales', 'validation', 'receipts', 'req-core', 'cohorts']
    .map((name) => fs.readFileSync('src/ui/' + name + '.js', 'utf8')).join('\n;\n') +
    '\n;({readBatches, platformRule, saleBinding, saleTotals, saleSummary, ledgerRisk, salesGroups, scopedSales, saleDraft, ' +
    'salesStatus, salesEvidence, platformCoverage, saleFollowUp, receiptDraft, platformReceiptHeader, receiptHeaders})',
  { crypto: webcrypto, document: { addEventListener() {} } },
)
const spec = { id: 'spec1' }
const t = { spec, samples: [
  { spec, stage: '应用试运行', id: 'alpha', name: '校内交易', date: '2025-01-01', checks: [{ result: 'pass' }] },
] }
const study = {
  subject: 'app', kind: 'platform', payer: '卖家', price: '每单按实际成交额收 5%', cost: {}, ev: [],
  platform: { model: 'commission', role: 'seller', rate: 5, shared: true },
}
function batch(i, changes = {}, metrics = {}, r = study) {
  const date = '2025-02-0' + i
  const trade = {
    rule: api.platformRule(r), supply: 14, demand: 12, matched: 10, handed: 10,
    disputes: 0, handoverOn: date, ...metrics,
  }
  return {
    id: 'order' + i, proof: '账单' + i, sampleId: 'alpha', sampleName: '校内交易', date, source: '校区' + i,
    channel: '面交', independent: true, bias: 'regular', price: 200, variable: 50, spend: 15, fixed: 15,
    paid: 10, reach: 20, delivered: 10, refunded: 1, repeat: null, trade, ...changes,
  }
}
function audit(rows, capacity = 24) {
  const r = { ...study, batches: api.readBatches(rows) }
  const draft = api.saleDraft(r, api.salesGroups(r)[0])
  return { ...r, ...draft, actual: true, cost: { ...draft.cost, capacity: String(capacity) } }
}
test('成交佣金按扣退后批次净额计分，不能把代收货款作为平台收入', () => {
  const r = audit([1, 2].map(i => batch(i, { price: 100, partial: 20 })))
  assert.equal(api.saleTotals(r.batches).revenue, 8800)
  assert.equal(api.saleTotals(r.batches).balance, -7200)
  assert.match(api.saleSummary(r.batches[0]).join(' '), /净成交额 ¥880\.00.*退佣 ¥6\.00.*平台佣金 ¥44\.00/)
  assert.equal(api.salesStatus(r).blocked, true)
  const buyer = { ...study, payer: '买家', platform: { ...study.platform, role: 'buyer' } }
  const [paidByBuyer] = api.readBatches([batch(1, {}, {}, buyer)])
  assert.doesNotMatch(api.saleSummary(paidByBuyer).join(' '), /卖家扣佣/)
  // 9 × 0.10 × 5% = 4.5 cents. Rounding each order separately would overstate this.
  const exact = api.readBatches([batch(1, { price: 0.1 })])
  assert.equal(api.saleTotals(exact).revenue, 5)
  const large = api.readBatches([batch(1, {
    reach: 50000, paid: 50000, delivered: 50000, refunded: 0, price: 999999999, partial: 0.10,
  }, { supply: 50000, demand: 50000, matched: 50000, handed: 50000 })])
  assert.equal(api.saleTotals(large).revenue, 249999999750000)
})
test('平台核账按佣金规则合并异价批次，跨期看实际交接，争议与未核数据必须复核', () => {
  const r = audit([batch(1), batch(2, { price: 300 })])
  assert.equal(api.saleTotals(r.batches).balance, 6500)
  assert.equal(api.salesGroups(r).length, 1)
  assert.equal(api.salesStatus(r).done, true)
  assert.equal(api.salesEvidence(r).crossDay, true)
  assert.match(api.platformCoverage(r.batches), /20 \/ 28（71.43%）.*20 \/ 24（83.33%）.*实际交接 20 单/)
  const restored = api.readBatches(JSON.parse(JSON.stringify(r.batches)))
  assert.equal(api.saleBinding(restored), api.saleBinding(r.batches))
  const same = audit([batch(1, {}, { handoverOn: '2025-02-02' }), batch(2, { paid: 11, cancelled: 1 })])
  assert.equal(api.salesStatus(same).done, true)
  assert.equal(api.salesEvidence(same).crossDay, false)
  for (const metrics of [{ disputes: 1 }, { disputes: null }, { matched: null }, { handoverOn: '' }]) {
    assert.equal(api.salesStatus(audit([batch(1), batch(2, {}, metrics)])).blocked, true)
  }
  const cancelled = batch(3, {
    paid: 1, cancelled: 1, delivered: 0, refunded: 0, variable: 0, fixed: 0, spend: 0,
  }, { handed: 0, handoverOn: '', supply: 1, demand: 1, matched: 0 })
  assert.equal(api.salesStatus(audit([batch(1), batch(2), cancelled])).done, true)
  assert.equal(api.salesStatus(audit([batch(1), batch(2), { ...cancelled, fixed: 1 }])).blocked, true)
})
test('跨渠道上限只核对当前周期，旧规则提醒保留但不支持新规则收入', () => {
  const extra = batch(3, { date: '2025-02-02', channel: '合作方' })
  const r = audit([batch(1), batch(2), extra])
  assert.match(api.ledgerRisk(r).detail, /跨渠道共享容量.*30 单.*24 单/)
  assert.equal(api.ledgerRisk({ ...r, platform: { ...study.platform, shared: false } }), null)
  assert.equal(api.ledgerRisk(audit([batch(1), batch(2), batch(3, { channel: '合作方' })])), null)
  const revised = { ...r, platform: { ...study.platform, rate: 6 } }
  const current = api.scopedSales(revised, t)
  assert.equal(current.batches.length, 0)
  assert.equal(api.salesStatus(current).target, 'sales')
  assert.equal(api.salesGroups(revised).length, 0)
  const stale = { ...revised, batches: api.readBatches([batch(1, { paid: 11 }, { disputes: 2 })]) }
  assert.match(api.saleFollowUp(stale, current).message, /旧收费规则.*1 单.*2 单未结争议/)
})
test('平台凭据导入可重复、空白保留实测，收费变化或非法计数不能改写原单', () => {
  const original = ['2025-02-01', '核验A', '校区甲', '面交', '正常价', '是', 24, 10, 10, 1, 200, 20, 10, 5,
    9, 0, '', '', '否', '', '', '', '', '', '']
  const draft = (r, fields) => api.receiptDraft('sales', api.platformReceiptHeader + '\n' + [...original, ...fields].join(','), t, r)
  const fields = [0, 15, 12, 11, 10, '2025-02-03', 1]
  const first = { ...study, ...draft(study, fields).patch }
  assert.equal(draft(first, fields).updated, 0)
  assert.equal(draft(first, Array(7).fill('')).updated, 0)
  assert.match(api.ledgerRisk(first).detail, /未结争议/)
  assert.equal(draft(first, ['', '', '', '', '', '', 0]).updated, 1)
  assert.throws(() => draft({ ...first, payer: '买家' }, fields), /另一收费规则/)
  const clean = api.readBatches([batch(1)])[0]
  for (const bad of [
    { rule: '[]' }, { rate: 99 }, { model: 'ads' }, { handoverOn: '2025-01-31' },
    { handoverOn: '2025-02-30' }, { handoverOn: '2999-01-01' }, { supply: -1 }, { disputes: -1 },
    { demand: 9 }, { matched: 13 }, { handed: 11 }, { handed: 8 }, { matched: 1.5 }, { demand: '12' },
  ]) assert.throws(() => api.readBatches([{ ...clean, trade: { ...clean.trade, ...bad } }]))
  assert.throws(() => api.readBatches([{ ...clean, cancelled: 1 }]), /交付前全退/)
  assert.throws(() => api.readBatches([{ ...clean, session: '临时活动' }]), /不能同时/)
})
test('旧平台凭据保留供补录，未确认规则时不把代收款当收入', () => {
  const batches = api.readBatches([batch(1, { trade: undefined }), batch(2, { trade: undefined })])
  assert.equal(api.salesGroups().length, 0)
  const current = api.scopedSales({ ...study, batches }, t)
  assert.equal(current.batches.length, 0)
  assert.match(api.salesStatus(current).detail, /旧批次未确认/)
  assert.equal(api.salesStatus({ ...current, platform: undefined }).target, 'research')
  assert.doesNotMatch(api.saleSummary(batches[0], study).join(' '), /净收入/)
  assert.match(api.saleSummary(batches[0], study).join(' '), /账单1/)
  const oldTemplate = api.receiptHeaders.sales + '\n' +
    '2025-02-01,账单1,校区1,面交,正常价,是,20,10,10,1,200,50,15,15,9,0,,,否,,,,,,'
  const draft = api.receiptDraft('sales', oldTemplate, t, { ...study, batches })
  const incomplete = api.scopedSales({ ...study, ...draft.patch }, t)
  assert.match(api.ledgerRisk(incomplete).detail, /请补录双边撮合/)
  assert.equal(api.salesStatus(incomplete).done, false)
})
