// One line is one customer's contracted scope, with its own handovers and cash schedule.
// Trial costs and service revenue belong to the project, never to the implementation cohort.
const deliveryModes = { whole: '整体交付', pilot: '单点试行', module: '模块化交付', partner: '伙伴代交付' }
const contractKinds = { ...deliveryModes, service: '运维服务' }
const contractStages = { trial: '试用验收', module: '模块验收', initial: '初验', final: '终验' }
const renewalStates = { unknown: '未追踪', lost: '未续费', renewed: '已续费' }
const enterpriseFields = {
  scope: '交付范围与计价单位', budgetOwner: '预算负责人', buyer: '采购决策方', approver: '验收责任方', terms: '分期与结算规则',
}
function enterpriseDefaults(index) {
  return { mode: ['pilot', 'module', 'partner'][index] || 'whole', rate: '',
    ...Object.fromEntries(Object.keys(enterpriseFields).map(k => [k, ''])) }
}
function contractMoney(x) {
  return typeof x === 'number' && x >= 0 && x <= 999999999 && saleCents(x) / 100 === x
}
function readEnterprise(raw) {
  if (!raw || typeof raw.mode !== 'string' || !Object.hasOwn(deliveryModes, raw.mode) ||
      (raw.rate !== '' && !(contractMoney(raw.rate) && raw.rate > 0)))
    throw Error('请核对交付模式和每站点报价。')
  const config = { mode: raw.mode, rate: raw.rate }
  for (const k of Object.keys(enterpriseFields)) {
    if (typeof raw[k] !== 'string' || raw[k].length > 200) throw Error('请核对' + enterpriseFields[k] + '。')
    config[k] = raw[k].trim()
  }
  return config
}
function enterpriseRule(r) {
  if (!r?.enterprise || r.kind !== 'business') return ''
  const { mode, rate, ...facts } = readEnterprise(r.enterprise)
  const roles = [r.user, r.payer, r.price, ...Object.values(facts)]
  if (!rate || roles.some(s => typeof s !== 'string' || !s.trim() || s.length > 1800)) return ''
  return JSON.stringify([mode, rate, ...roles.map(x => x.trim())])
}
function readContractRule(rule) {
  let list
  try { list = typeof rule === 'string' && rule.length < 40000 && JSON.parse(rule) } catch {}
  if (!Array.isArray(list)) throw Error('合同计价依据无效。')
  const [mode, rate, user, payer, price, ...values] = list
  const enterprise = { mode, rate, ...Object.fromEntries(Object.keys(enterpriseFields).map((k, i) => [k, values[i]])) }
  if (enterpriseRule({ kind: 'business', user, payer, price, enterprise }) !== rule)
    throw Error('请核对原合同角色、交付与结算条件。')
  return { ...enterprise, user, payer, price }
}
function enterpriseTerms(r) {
  const e = r.enterprise
  return [deliveryModes[e.mode], '每站点报价 ' + (e.rate ? saleMoney(saleCents(e.rate)) : '待确认'),
    ...Object.entries(enterpriseFields).map(([k, name]) => name + ' ' + (e[k] || '待确认'))].join(' · ')
}
function contractCash(c, today = new Date().toLocaleDateString('sv-SE')) {
  let amount = 0, received = 0, refund = 0, overdue = 0
  for (const p of c.payments) {
    amount += saleCents(p.amount)
    received += saleCents(p.received)
    refund += saleCents(p.refund)
    if (p.due < today) overdue += saleCents(p.amount) - saleCents(p.received)
  }
  return { amount, received, refund, net: received - refund, open: amount - received, overdue }
}
function contractSites(c) {
  const sites = new Map()
  for (const v of c.stages) {
    const key = saleReferenceKey(v.site)
    const prior = sites.get(key)
    if (!prior || (v.date && (!prior.date || prior.date <= v.date))) sites.set(key, v)
  }
  return [...sites.values()]
}
function contractCompletion(b) {
  return contractSites(b.contract).map(v => v.date).sort().at(-1) || b.date
}
function completedSite(v, kind) {
  return !!v.date && (v.stage === 'final' || (kind === 'pilot' && v.stage === 'trial') ||
    (kind === 'module' && v.stage === 'module'))
}
// Derive the legacy funnel and totals once at the boundary. Do not trust duplicated
// payment, delivery or repeat counters from a backup or CSV.
function contractCounts(c) {
  const cash = contractCash(c)
  const sites = contractSites(c)
  const delivered = Number(sites.every(v => completedSite(v, c.kind)))
  const refunded = Number(delivered && cash.received > 0 && !cash.net)
  return {
    reach: 1, paid: Number(cash.received > 0), delivered, refunded,
    units: delivered && !refunded ? sites.length : 0, price: cash.amount / 100,
    partial: delivered && !refunded ? cash.refund / 100 : 0, repeat: null,
  }
}
function readContract(raw, date, today) {
  const text = (x, optional = false) => typeof x === 'string' && x.length <= 160 &&
    x === x.trim() && (optional || !!saleReferenceKey(x))
  const array = a => Array.isArray(a) && a.length > 0 && a.length <= 100
  if (!raw || typeof raw.kind !== 'string' || !Object.hasOwn(contractKinds, raw.kind) || !text(raw.number) || !text(raw.module) ||
      !text(raw.negotiated, true) || !array(raw.stages) || !array(raw.payments))
    throw Error('请核对合同编号、模块、验收和收款计划。')
  const { number, module, kind, rule, negotiated } = raw
  readContractRule(rule)
  const seen = new Map()
  const stages = raw.stages.map(v => {
    if (!v || !text(v.site) || !text(v.team) || typeof v.stage !== 'string' || !Object.hasOwn(contractStages, v.stage) ||
        !(v.date === '' || (saleDate(v.date, today) && v.date >= date && text(v.signer) && text(v.proof))) ||
        !(v.live === '' || (saleDate(v.live, today) && v.live >= date)) ||
        (!v.date && (v.proof !== '' || v.signer !== '')))
      throw Error('请核对站点、实施组、上线日及验收日期。已验收须有签收方与凭证，未验收请留空。')
    const key = saleReferenceKey(v.site)
    const old = seen.get(key)
    if (old && (!old.date || (v.date && old.date > v.date) ||
        Object.keys(contractStages).indexOf(old.stage) >= Object.keys(contractStages).indexOf(v.stage) ||
        saleReferenceKey(old.team) !== saleReferenceKey(v.team)))
      throw Error('同一站点按实际顺序登记各阶段，实施组须一致，终验后不可重复登记。')
    const stage = { site: v.site, team: v.team, stage: v.stage, live: v.live || old?.live || '',
      date: v.date, signer: v.signer, proof: v.proof }
    seen.set(key, stage)
    return stage
  })
  const payments = raw.payments.map(p => {
    if (!p || !text(p.label) || !saleDate(p.due, '9999-12-31') || p.due < date ||
        ![p.amount, p.received, p.refund].every(contractMoney) || !p.amount ||
        p.received > p.amount || p.refund > p.received ||
        !(p.received ? saleDate(p.on, today) && p.on >= date : p.on === ''))
      throw Error('核对各期应收、到期日和实际到账日。实收不能超过应收，退款不能超过实收。')
    return { label: p.label, amount: p.amount, due: p.due, received: p.received, on: p.on, refund: p.refund }
  })
  const c = { number, module, kind, rule, negotiated, stages, payments }
  if (kind === 'service') {
    const { expires, renewal, evidence } = raw
    if (!saleDate(expires, '9999-12-31') || expires < date || typeof renewal !== 'string' || !Object.hasOwn(renewalStates, renewal) ||
        !text(evidence, renewal === 'unknown') || (renewal === 'lost' && expires > today))
      throw Error('请核对运维到期日和续费结果。已追踪须有同客凭据，未到期不能判为流失。')
    Object.assign(c, { expires, renewal, evidence })
  }
  return c
}

function contractMatches(b, e) {
  return b.contract.kind === e.mode &&
    (saleCents(b.price) === saleCents(e.rate) * contractSites(b.contract).length || !!b.contract.negotiated)
}
function contractRenewal(rows = [], today = new Date().toLocaleDateString('sv-SE')) {
  const service = rows.filter(b => b.contract?.kind === 'service' && b.delivered > b.refunded)
  if (!service.length) return {}
  const due = service.filter(b => b.contract.expires <= today)
  const tracked = due.filter(b => b.contract.renewal !== 'unknown')
  const renewed = tracked.filter(b => b.contract.renewal === 'renewed')
  const coverage = '运维续费覆盖率 · 到期 ' + due.length + ' 份，已追踪 ' + tracked.length +
    ' / ' + due.length + '，已续费 ' + renewed.length + ' 份。'
  if (!due.length) return { coverage: coverage + '尚未到期，续费待验证。' }
  const pending = tracked.length < due.length
  const risk = pending ? '到期运维尚未追踪完毕。' : !renewed.length ? '到期运维零续费，先复核运维方案。' : ''
  return { coverage, pending, risk: risk && risk + coverage }
}
function implementationPeak(rows, active = rows) {
  const current = new Set(active)
  const groups = new Map()
  for (const row of rows) {
    const c = row.contract
    if (!c || c.kind === 'service') continue
    for (const v of contractSites(c)) {
      const date = v.live || v.date
      if (!date) continue
      const month = date.slice(0, 7)
      const key = JSON.stringify([saleReferenceKey(v.team), month])
      const group = groups.get(key) || { team: v.team, month, count: 0 }
      if (current.has(row)) group.active = true
      group.count++
      groups.set(key, group)
    }
  }
  return [...groups.values()].filter(g => g.active).sort((a, b) => b.count - a.count)[0]
}
function enterpriseRisk(r) {
  const rows = r.batches
  const peak = implementationPeak(r.sharedContracts || rows, rows)
  const cap = r.cost?.capacity
  if (peak && cap !== '' && cap != null && peak.count > Number(cap))
    return { target: 'cost', detail: '跨渠道共享实施容量 · ' + peak.team + ' 在 ' + peak.month + ' 合计实施 ' +
      peak.count + ' 个站点，超过每组月上限 ' + cap + ' 个。请先核对增援与费用。' }
  for (const b of rows) {
    const cash = contractCash(b.contract)
    const prefix = '合同 ' + b.contract.number + ' · '
    if (cash.overdue) return { target: 'sales', detail: prefix + '逾期未收 ' + saleMoney(cash.overdue) + '，先复核回款。' }
    if (!b.delivered) return { target: 'sales', detail: prefix + '分阶段验收未完成，请补齐约定站点验收。' }
    if (!cash.received) return { target: 'sales', detail: prefix + '已验收未收款，请跟踪应收与回款。' }
  }
  if (!rows.some(b => contractMatches(b, r.enterprise)))
    return { target: 'sales', detail: '尚无符合本次交付范围和报价的合同。试用、其他模块及运维收入不能替代目标交付。' }
}


function contractSummary(b) {
  const c = b.contract
  const cash = contractCash(c)
  const rule = readContractRule(c.rule)
  const total = saleTotals([b])
  return [
    b.date + ' · ' + b.source + ' · ' + c.number + ' · ' + c.module + ' · ' + b.channel + ' · 凭据 ' + b.proof,
    '签约时　' + deliveryModes[rule.mode] + ' · ' + rule.scope + ' · 每站点 ' + saleMoney(saleCents(rule.rate)) +
      ' · ' + rule.payer + ' · ' + rule.price + ' · ' + rule.terms,
    c.negotiated && '议价复核　' + c.negotiated,
    ...c.stages.map(v => [v.site, v.team, v.live && '上线 ' + v.live, contractStages[v.stage], v.date || '待验收', v.signer, v.proof].filter(Boolean).join(' · ')),
    ...c.payments.map(p => [p.label, p.due + ' 应收 ' + saleMoney(saleCents(p.amount)),
      p.received && p.on + ' 到账 ' + saleMoney(saleCents(p.received)), p.refund && '退款 ' + saleMoney(saleCents(p.refund))].filter(Boolean).join(' · ')),
    '尚未收回 ' + saleMoney(cash.open) + ' · 逾期 ' + saleMoney(cash.overdue) + ' · 已验收净实收 ' +
      saleMoney(total.revenue) + ' · 变动成本 ' + saleMoney(total.variable) + ' · 获客 ' + saleMoney(total.spend) +
      ' · 固定 ' + saleMoney(total.fixed) + ' · 结余 ' + saleMoney(total.balance),
    c.expires && '运维到期 ' + c.expires + ' · ' + renewalStates[c.renewal] + ' ' + c.evidence,
  ].filter(Boolean)
}
function enterpriseSummary(rows) {
  const delivery = rows.filter(b => b.contract.kind !== 'service')
  const service = rows.filter(b => b.contract.kind === 'service')
  const customers = new Set(delivery.map(b => saleReferenceKey(b.source)))
  const contracts = new Set(delivery.map(b => JSON.stringify([b.source, b.contract.number].map(saleReferenceKey))))
  const sites = new Set()
  for (const b of delivery) for (const v of contractSites(b.contract))
    if (completedSite(v, b.contract.kind)) sites.add(JSON.stringify([b.source, v.site].map(saleReferenceKey)))
  return customers.size + ' 家企业 · ' + contracts.size + ' 份实施合同 · ' + sites.size + ' 个已验收站点 · 实施净实收 ' +
    saleMoney(saleTotals(delivery).revenue) + ' · 运维净实收 ' + saleMoney(saleTotals(service).revenue)
}
function contractNotices(t, r, current) {
  const messages = []
  const rows = r.batches?.filter(b => b.contract) || []
  for (const b of rows) {
    const c = contractCash(b.contract)
    const history = !current.batches.includes(b)
    if (!c.open && !c.refund && b.delivered) continue
    messages.push([history ? '历史合同' : '回款核对', b.contract.number, '应收 ' + saleMoney(c.amount),
      '到账 ' + saleMoney(c.received), '退款 ' + saleMoney(c.refund), '待收 ' + saleMoney(c.open),
      c.overdue && '逾期 ' + saleMoney(c.overdue), !b.delivered && '待验收'].filter(Boolean).join(' · '))
  }
  const funding = t.supply?.scenarios.find(v => v.id === t.supply.selected)
  const peak = implementationPeak(rows, current.batches || [])
  const cap = r.cost?.capacity
  if (funding) {
    const reserved = supplyCalc(funding.quote, funding).good
    if ((cap != null && cap !== '' && Number(cap) !== reserved) || (peak && peak.count > reserved))
      messages.push('实施容量偏差 · 预留可用 ' + reserved + ' 个站点，核账每组月上限 ' + (cap || '待核') +
        (peak ? '，跨渠道峰值 ' + peak.count + ' 个。请核对增援与费用。' : '。'))
    const budget = projectBudgetIssue(r, funding)
    if (budget) messages.push(budget)
  }
  const review = contractRenewal(current.batches)
  if (review.coverage) messages.push(review.risk || review.coverage)
  const prior = contractRenewal(rows.filter(b => !current.batches.includes(b)))
  if (prior.risk) messages.push('历史合同 · ' + prior.risk)
  return messages
}
// A free-text budget can describe multiple periods. Compare only an unambiguous amount.
function projectBudgetIssue(r, funding, label = '情境可用现金') {
  const text = (r.budget || '').normalize('NFKC').replace(/[,，\s]/g, '')
  const found = [...text.matchAll(/(\d+(?:\.\d+)?)(万)?(?:元|人民币|$)/g)]
  if (found.length !== 1 || (text.match(/\d+(?:\.\d+)?/g) || []).length !== 1) return ''
  const limit = saleCents(Number(found[0][1]) * (found[0][2] ? 10000 : 1))
  return saleCents(funding.budget) > limit ? '预算与资金方案偏差 · 项目上限 ' + saleMoney(limit) +
    '，' + label + ' ' + saleMoney(saleCents(funding.budget)) + '。请核对适用周期和追加预算。' : ''
}

function enterpriseSaleForm(b, r) {
  const c = b?.contract
  const rule = c?.rule || enterpriseRule(r)
  if (!rule) return toast('请先确认企业合同条件。')
  const terms = readContractRule(rule)
  const sample = b?.sampleId ? { id: b.sampleId, name: b.sampleName } : currentSaleSample(temp)
  if (!sample) return toast('请先验收交付版本，再登记合同。')
  const input = (k, label, value, type = 'text', required = true) =>
    '<label>' + label + '<input name="' + k + '" type="' + type + '" value="' + safe(value) + '" ' +
    (required ? 'required ' : '') + (type === 'number' ? 'min="0" max="999999999" step="0.01"' :
      type === 'date' ? '' : 'maxlength="' + (['source', 'proof'].includes(k) ? 120 : 160) + '"') + '></label>'
  const select = (k, label, list, value) =>
    '<label>' + label + '<select name="' + k + '">' + option(Object.entries(list), value) + '</select></label>'
  const stage = (v = {}) => '<div class="fields" data-contract="stage">' +
    input('site', '站点 / 仓库', v.site) + input('team', '实施组', v.team) +
    select('stage', '交付节点', contractStages, v.stage || 'final') +
    input('live', '实际上线日（选填）', v.live, 'date', false) +
    input('accepted', '验收日期', v.date, 'date', false) + input('signer', '实际签收方', v.signer, 'text', false) +
    input('receipt', '验收凭证', v.proof, 'text', false) + '<button type="button" class="linkbtn" data-drop>移除此节点</button></div>'
  const payment = (p = {}) => '<div class="fields" data-contract="payment">' +
    input('label', '款项（如质保金）', p.label || '验收款') + input('amount', '应收（元）', p.amount, 'number') +
    input('due', '到期日', p.due, 'date') + input('received', '累计实收（元）', p.received ?? 0, 'number') +
    input('on', '实际到账日', p.on, 'date', false) + input('refund', '已退金额（元）', p.refund ?? 0, 'number') +
    '<button type="button" class="linkbtn" data-drop>移除此款项</button></div>'
  modal(b ? '核对合同与回款' : '登记企业合同',
    '<form id="saleForm" class="rdForm"><p class="rdNote">' + safe(sample.name + ' · ' + deliveryModes[terms.mode] +
      ' · ' + terms.scope + ' · 每站点 ' + saleMoney(saleCents(terms.rate)) + ' · ' + terms.terms) +
    '。一条记录对应一份合同的一个交付范围。运维单列，企业标识保持一致。历史账单保留原约定。</p><div class="fields">' +
    input('date', '签约日期', b?.date || dayR(), 'date') + input('source', '客户企业标识', b?.source) +
    input('number', '合同编号', c?.number) + input('module', '交付模块 / 服务期', c?.module) +
    select('income', '本笔收入类型', contractKinds, c?.kind || terms.mode) +
    input('channel', '渠道', b?.channel || selectedRoute(temp)?.channel) + input('proof', '独立订单凭据', b?.proof) +
    select('bias', '样本条件', saleConditions, b?.bias || 'regular') +
    input('negotiated', '同范围议价复核依据（选填）', c?.negotiated, 'text', false) +
    '</div><label class="saleCheck"><input type="checkbox" name="independent" ' + (b?.independent ? 'checked' : '') +
    '>独立采购客户，已核实合同范围与实际报价</label><div id="serviceFields" class="fields">' +
    input('expires', '本期运维到期日', c?.expires, 'date', false) +
    select('renewal', '同客续费', renewalStates, c?.renewal) +
    input('evidence', '跟踪凭据', c?.evidence, 'text', false) +
    '</div><h4>按站点登记上线和验收</h4><small>待验收时留空日期、签收方和凭证。分期验收请按顺序添加节点。共用团队请填写同一实施组。</small>' +
    '<div id="contractStages">' + (c ? c.stages.map(stage).join('') : stage()) +
    '</div><button type="button" id="addStage" class="outlined">＋ 站点或验收节点</button>' +
    '<h4>按期核对回款</h4><small>每期单列。拆分收款请拆分相应应收，未收填 0。未验收的预收款不计入收入。</small>' +
    '<div id="contractPayments">' + (c ? c.payments.map(payment).join('') : payment({ amount: terms.rate })) +
    '</div><button type="button" id="addPayment" class="outlined">＋ 分期款项</button><div class="fields">' +
    ['variable','spend','fixed'].map(k => input(k, saleAmounts[k] + '（元）', b?.[k], 'number')).join('') +
    '</div>' + saleScopeFields(b, temp) + '<div class="rdError" role="alert"></div><div class="rdActions">' +
    '<button type="submit" class="primary">保存合同</button>' + saleButton('close', '取消') + '</div></form>')
  const form = $('saleForm')
  const f = form.elements
  const updateRemove = () => {
    for (const button of form.querySelectorAll('[data-drop]'))
      button.hidden = button.parentElement.parentElement.children.length === 1
  }
  updateRemove()
  f.income.onchange = () => { $('serviceFields').hidden = f.income.value !== 'service' }
  f.income.onchange()
  if (c) f.income.disabled = true
  $('addStage').onclick = () => $('contractStages').insertAdjacentHTML('beforeend', stage())
  $('addPayment').onclick = () => $('contractPayments').insertAdjacentHTML('beforeend', payment())
  form.onclick = e => {
    const row = e.target.closest('[data-drop]')?.parentElement
    if (row && row.parentElement.children.length > 1) row.remove()
    if (row || e.target.id === 'addStage' || e.target.id === 'addPayment') updateRemove()
  }
  form.onsubmit = e => {
    e.preventDefault()
    const collect = type => [...form.querySelectorAll('[data-contract=' + type + ']')].map(row =>
      Object.fromEntries([...row.querySelectorAll('input,select')].map(x =>
        [x.name, x.type === 'number' ? x.valueAsNumber : x.value.trim()])))
    const data = Object.fromEntries(new FormData(form))
    const line = {
      id: b?.id || crypto.randomUUID(), sampleId: sample.id, sampleName: sample.name,
      date: data.date, source: data.source, channel: data.channel, proof: data.proof,
      independent: f.independent.checked, bias: data.bias, variable: Number(data.variable),
      spend: Number(data.spend), fixed: Number(data.fixed), ...captureSaleScope(form, temp),
      contract: {
        rule, kind: f.income.value, number: data.number.trim(), module: data.module.trim(),
        negotiated: data.negotiated.trim(), expires: data.expires, evidence: data.evidence.trim(), renewal: data.renewal,
        stages: collect('stage').map(v => ({ ...v, date: v.accepted, proof: v.receipt })), payments: collect('payment'),
      },
    }
    try {
      if (sample.date && data.date < sample.date) throw Error('签约早于本版试点，请核实版本。')
      const rows = r.batches || []
      const batches = readBatches(b ? rows.map(v => v.id === b.id ? line : v) : [...rows, line])
      return saveSales({ batches }, '已保存企业合同')
    } catch (err) { form.querySelector('.rdError').textContent = err.message }
  }
}
