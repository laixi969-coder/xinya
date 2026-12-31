const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const { webcrypto } = require('node:crypto')
const api = vm.runInNewContext(
  ['team', 'spec', 'sales', 'enterprise', 'validation', 'receipts', 'req-core'].map(n =>
    fs.readFileSync('src/ui/' + n + '.js','utf8')).join('\n;\n') +
    '\n;({ enterpriseHeader, enterpriseRule, receiptDraft, salesGroups, scopedSales, saleTotals, readBatches, ' +
    'contractCash, contractRenewal, enterpriseSummary, ledgerRisk, contractNotices, projectBudgetIssue })',
  { crypto:webcrypto, document:{ addEventListener() {} } },
)
const spec = { id: 'sheet1' }
const plan = { spec, samples: [
  { spec, stage: '方案试行', id:'sample1', name:'集成版本 B', date:'2025-02-01', checks:[{ result:'pass' }] },
] }
const study = {
  subject:'solution', kind:'business', user:'仓管', payer:'采购企业', price:'终验后 30 天内付清', cost:{ capacity:2 },
  enterprise:{ mode:'whole', rate:120000, scope:'单仓项目', budgetOwner:'财务总监', buyer:'采购部', approver:'仓管与信息部', terms:'30% 预付，60% 验收，10% 质保' },
}
const rule = api.enterpriseRule(study)
function row(i, changes = {}) {
  const on = '2025-03-0' + i
  return {
    id:'order' + i, proof:'模拟订单' + i, source:'客户' + i, channel:'直签', bias:'regular', independent:true,
    date:on, sampleId:'sample1', sampleName:'集成版本 B', variable:80000, spend:5000, fixed:5000,
    contract:{
      number:'单据' + i, module:'出库', rule, kind:'whole', negotiated:'',
      stages:[{ site:'仓' + i, stage:'final', signer:'仓管和信息部', team:'实施 A', live:on, date:on, proof:'UAT-' + i }],
      payments:[{ label:'验收款', amount:120000, due:on, received:120000, refund:0, on }], ...changes,
    },
  }
}
const scope = (rows, r = study) => api.scopedSales({ ...r, batches:api.readBatches(rows) }, plan)
test('修改合同主体、单价、范围、账期或决策链后不能沿用旧凭据，旧研究需补录', () => {
  const order = row(1)
  for (const fields of [{ payer:'集成商' },{ price:'' },{ user:'审计' },{ price:'15 万' },
    ...[{ rate:150000 },{ mode:'module' },{ terms:'全额预付' },{ buyer:'' },{ scope:'货架模块' }].map(v =>
      ({ enterprise:{ ...study.enterprise,...v } }))]) {
    const current = scope([order], { ...study, ...fields, actual:true })
    assert.equal(current.batches.length, 0)
    assert.equal(current.actual, false)
  }
  const [old] = api.readBatches([order])
  delete old.contract
  assert.match(scope([old]).saleRestriction,/旧批次/)
  assert.equal(api.enterpriseRule(study), rule)
})
test('跨仓交付按企业去重，里程碑不制造交付，议价单需要同范围复核', () => {
  const a = row(1)
  const b = row(2)
  b.source = '客 户１'
  const stages = a.contract.stages
  stages.unshift({ ...stages[0], stage:'initial' })
  stages.push({ ...stages[1], site:'新仓' })
  a.contract.payments[0].amount = a.contract.payments[0].received = 240000
  let current = scope([a,b])
  assert.equal(api.salesGroups(current)[0].independent, 1)
  assert.match(api.enterpriseSummary(current.batches),/1 家企业 · 2 份实施合同 · 3 个已验收站点/)
  b.source = '客户乙'
  b.contract.payments[0].amount = b.contract.payments[0].received = 130000
  assert.equal(api.salesGroups(scope([a,b]))[0].repeatable, false)
  b.contract.negotiated = '同一范围附议价批复'
  assert.equal(api.salesGroups(scope([a,b]))[0].repeatable, true)
  b.contract.kind = 'pilot'
  assert.equal(api.salesGroups(scope([a,b]))[0].independent, 1)
})
test('先验收后收款与预付款可分开登记，部分退款和质保金按分核对', () => {
  const order = row(1)
  const p = order.contract.payments[0]
  p.received = 0
  p.on = ''
  const r = scope([order])
  assert.equal(r.batches[0].paid, 0)
  assert.equal(r.batches[0].delivered, 1)
  assert.equal(api.saleTotals(r.batches).revenue, 0)
  assert.match(api.ledgerRisk(r).detail,/逾期/)
  p.amount = p.received = 108000
  p.on = p.due
  p.refund = 4000.01
  order.contract.payments.push({ label:'质保金', amount:12000, due:'2099-01-01', received:0, on:'', refund:0 })
  assert.equal(api.saleTotals(scope([order]).batches).revenue, 10399999)
  assert.equal(api.contractCash(order.contract).open, 1200000)
  assert.equal(api.contractCash(order.contract).overdue, 0)
  order.contract.stages[0].stage = 'initial'
  assert.equal(api.saleTotals(scope([order]).batches).revenue, 0)
  assert.match(api.ledgerRisk(scope([order])).detail,/验收未完成/)
})
test('同组当月跨渠道占用不受价格、退款和规则影响，分组、分月不误拦', () => {
  const a = row(1), b = row(2), c = row(3)
  c.channel = '伙伴'
  c.contract.payments[0].refund = 120000
  c.contract.rule = api.enterpriseRule({ ...study, payer:'旧客户' })
  assert.match(api.ledgerRisk(scope([a,b,c])).detail,/跨渠道共享实施容量/)
  c.contract.stages[0].team = '实施 B'
  assert.equal(api.ledgerRisk(scope([a,b,c])), null)
  c.contract.stages[0].team = '实施 A'
  c.contract.stages[0].live = '2025-04-01'
  assert.equal(api.ledgerRisk(scope([a,b,c])), null)
  assert.match(api.projectBudgetIssue({ budget:'上限 10 万元' }, { budget:200000 }), /偏差/)
  assert.equal(api.projectBudgetIssue({ budget:'分两批 10 万元和 20 万元' }, { budget:200000 }), '')
})
test('运维到期统计独立于整仓，未知、零续、续签、全退和未到期分别处理', () => {
  const service = row(2,{ kind:'service', expires:'2025-05-01', renewal:'unknown', evidence:'' })
  const review = () => api.contractRenewal(scope([row(1),service]).batches, '2025-05-02')
  assert.match(review().risk,/尚未追踪/)
  service.contract.renewal = 'renewed'
  assert.throws(review,/同客凭据/)
  service.contract.evidence = '续约回访'
  assert.match(review().coverage,/已续费 1 份/)
  service.contract.renewal = 'lost'
  assert.match(review().risk,/零续费/)
  assert.match(api.contractRenewal(scope([service]).batches, '2025-04-01').coverage,/尚未到期/)
  service.contract.payments[0].refund = 120000
  assert.equal(review().coverage, undefined)
})
test('合同 CSV 按凭据幂等导入，拒绝冲突和不完整的分期或验收信息', () => {
  const csv = '2025-03-01,A1,企业甲,直签,正常价,是,合同甲,正式交付,整体交付,甲仓|组一|初验|2025-03-02|2025-03-02|仓储|U1;甲仓|组一|终验||2025-03-03|信息|U2,首付|36000|2025-03-01|36000|2025-03-01|0;尾款|84000|2025-03-05|84000|2025-03-05|4000,82000,4000,4000,否,,,,'
  const draft = (line, r = study) => api.receiptDraft('sales',api.enterpriseHeader + '\n' + line,plan,r)
  const imported = draft(csv)
  assert.equal(imported.added,1)
  const original = { ...study, ...imported.patch }
  assert.equal(draft(csv,original).updated,0)
  assert.equal(api.saleTotals(original.batches).balance,2600000)
  assert.equal(draft(csv.replace('|4000,','|5000,'),original).updated,1)
  assert.throws(() => draft(csv,{ ...original, payer:'代收方' }),/不符/)
  assert.throws(() => draft(csv.replace('终验','初验')), /顺序/)
  assert.throws(() => draft(csv.replace('|4000,','|90000,')), /退款/)
  assert.throws(() => draft(csv.replace('信息|U2','|')), /签收/)
  assert.throws(() => draft(csv.replace('2025-03-03','2025-02-30')), /日期/)
  assert.throws(() => draft(csv + '\n' + csv.replace('A1','A2')), /只能登记一次/)
  assert.throws(() => draft(csv.replace('整体交付','试用费')), /模块/)
})
