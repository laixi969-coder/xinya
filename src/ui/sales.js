// One row covers one first-order cohort. Repeat purchases are follow-up observations,
// never extra first orders. Amounts are yuan at the boundary, integer cents in sums.
const saleConditions = { regular: '正常价', discount: '促销或补贴', friend: '熟人样本', other: '其他限制' }
const saleCounts = {
  reach: '收到报价',
  paid: '首次付款',
  delivered: '已交付',
  refunded: '交付后全退',
  repeat: '已复购（选填）',
}
const saleAmounts = {
  price: '每单成交价',
  variable: '变动成本合计',
  spend: '获客支出合计',
  fixed: '分摊固定费用',
}
const saleOrigins = {
  newUse: '原来不买',
  switched: '跨品类替代',
  competitor: '同类竞品转入',
  own: '自家旧品转入',
}
const saleSources = { source: '客源', channel: '渠道', proof: '凭据索引' }
const saleKey = (s) => s.normalize('NFKC').replace(/\s/g, '').toLowerCase()
// Existing ledgers remain readable so the user can resolve ambiguous references.
const saleReferenceKey = (s = '') => saleKey(s.replace(/[\s\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}]/gu, ''))
function saleProofCounts(rows) {
  const counts = new Map()
  for (const b of rows) {
    const key = saleReferenceKey(b.proof)
    counts.set(key, (counts.get(key) || 0) + 1)
  }
  return counts
}
function saleReferenceIssue(rows, counts = saleProofCounts(rows)) {
  for (const b of rows) {
    const proof = saleReferenceKey(b.proof)
    if (!proof || !saleReferenceKey(b.source)) return '请填写可辨认的客源和凭据索引。'
    if (counts.get(proof) > 1) return '凭据索引重复，请核对订单范围和不可见字符。'
  }
  return ''
}
const saleCents = (n) => Math.round(n * 100)
// Round nonnegative integer cents without a floating quotient crossing the half-cent boundary.
function averageCents(total, count) {
  const remainder = total % count
  return (total - remainder) / count + Number(remainder * 2 >= count)
}
function saleMoney(cents) {
  const digits = String(Math.abs(cents)).padStart(3, '0')
  return '¥' + (cents < 0 ? '-' : '') + digits.slice(0, -2) + '.' + digits.slice(-2)
}

function readBatches(rows = []) {
  if (!Array.isArray(rows) || rows.length > 1000) throw Error('每个方案最多记录 1000 个批次。')
  if (!rows.length) return []
  const ids = new Set(),
    proofs = new Set(),
    names = new Map()
  const today = new Date().toLocaleDateString('sv-SE')
  return rows.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw Error('批次格式有误。')
    const { id, date, sampleId, sampleName, bias, independent } = item
    const key = (x) => typeof x === 'string' && /^[a-zA-Z0-9_-]{5,64}$/.test(x)
    if (!key(id) || ids.has(id)) throw Error('批次编号无效或重复。')
    ids.add(id)
    if (
      typeof date !== 'string' ||
      !/^\d{4}-\d\d-\d\d$/.test(date) ||
      !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date ||
      date > today
    )
      throw Error('填写已发生的有效试销日期。')
    if (
      !(sampleId === '' && sampleName === '') &&
      !(key(sampleId) && typeof sampleName === 'string' && sampleName.trim() && sampleName.length <= 240)
    )
      throw Error('请核对样品信息。')
    if (names.has(sampleId) && names.get(sampleId) !== sampleName) throw Error('同一个样品编号对应多个名称。')
    names.set(sampleId, sampleName)
    if (typeof bias !== 'string' || !Object.hasOwn(saleConditions, bias) || typeof independent !== 'boolean')
      throw Error('请核对样本条件。')
    const row = { id, date, sampleId, sampleName, bias, independent }
    for (const [k, label] of Object.entries(saleSources)) {
      if (typeof item[k] !== 'string' || !item[k].trim() || item[k].length > 120)
        throw Error('请填写' + label + '，限 120 字。')
      row[k] = item[k].trim()
    }
    const proof = saleKey(row.proof)
    if (proofs.has(proof)) throw Error('凭据索引重复。同一账单的不同批次请注明各自的订单范围。')
    proofs.add(proof)
    for (const [k, label] of Object.entries(saleCounts)) {
      const n = item[k]
      if (!(k === 'repeat' && n === null) && (!Number.isInteger(n) || n < 0 || n > 999999999))
        throw Error(label + '应为非负整数。')
      row[k] = n
    }
    if (
      !row.reach ||
      row.reach < row.paid ||
      row.paid < row.delivered ||
      row.delivered < row.refunded ||
      row.repeat > row.delivered - row.refunded
    )
      throw Error('至少触达 1 人。付款、交付人数不能超过上一步，复购不能超过交付未退人数。')
    for (const [k, label] of Object.entries(saleAmounts)) {
      const n = item[k]
      if (
        typeof n !== 'number' ||
        !Number.isFinite(n) ||
        n < 0 ||
        n > 999999999 ||
        n !== saleCents(n) / 100 ||
        (k === 'price' && !n)
      )
        throw Error('请核对' + label + '，单价须大于零，金额最多两位小数。')
      row[k] = n
    }
    let known = 0
    for (const k of Object.keys(saleOrigins)) {
      if (item[k] === undefined || item[k] === null) continue
      if (!Number.isInteger(item[k]) || item[k] < 0 || item[k] > 999999999)
        throw Error('购买来源人数应为非负整数。')
      known += item[k]
      row[k] = item[k]
    }
    if (known > row.delivered - row.refunded)
      throw Error('购买来源合计不能超过交付未退人数，每人只选一个原有做法。')
    if (!saleTotals([row]).valid) throw Error('金额合计超出精确到分的范围，请拆分批次。')
    return row
  })
}

function saleTotals(rows) {
  let orders = 0,
    retained = 0,
    buyers = 0,
    revenue = 0,
    variable = 0,
    spend = 0,
    fixed = 0
  for (const b of rows) {
    orders += b.delivered
    retained += b.delivered - b.refunded
    buyers += b.paid
    revenue += saleCents(b.price) * (b.delivered - b.refunded)
    variable += saleCents(b.variable)
    spend += saleCents(b.spend)
    fixed += saleCents(b.fixed)
  }
  const balance = revenue - variable - spend - fixed
  const valid = [revenue, variable, spend, fixed, balance].every(Number.isSafeInteger)
  return { orders, retained, buyers, revenue, variable, spend, fixed, balance, valid }
}

// Compare like with like. A second channel is unnecessary if separately recruited
// cohorts have distinct dates, voucher references and a confirmed lack of overlap.
function salesGroups(r) {
  const groups = new Map()
  const proofCounts = r?.proofCounts || saleProofCounts(r?.batches || [])
  for (const b of r?.batches || []) {
    if (b.bias !== 'regular') continue
    const k = b.sampleId + '/' + b.price
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k).push(b)
  }
  return Array.from(groups.values(), (rows) => {
    const dates = rows.map((b) => b.date).sort(),
      start = dates[0],
      end = dates.at(-1)
    const period = start === end ? start : start + ' 至 ' + end
    const delivered = rows.filter((b) => b.independent && b.delivered > b.refunded)
    const independent = saleReferenceIssue(delivered, proofCounts)
      ? 0
      : new Set(delivered.map((b) => b.date + '/' + saleReferenceKey(b.source))).size
    const total = saleTotals(rows)
    const { orders, revenue, buyers, variable, spend, fixed } = total
    const ready =
      total.valid &&
      orders > 0 &&
      orders <= 999999999 &&
      buyers <= 999999999 &&
      Math.max(averageCents(variable, orders), fixed, spend) <= 99999999900
    const cost = ready
      ? {
          revenue: averageCents(revenue, orders) / 100,
          variable: averageCents(variable, orders) / 100,
          spend: spend / 100,
          fixed: fixed / 100,
          orders,
          buyers,
        }
      : null
    const month = r.period?.trim().match(/^(\d{4})\s*(?:年|-)\s*(\d{1,2})\s*月?$/)
    const samePeriod =
      r.period === period ||
      (month &&
        start.slice(0, 7) === end.slice(0, 7) &&
        start.slice(0, 7) === month[1] + '-' + month[2].padStart(2, '0'))
    const aligned =
      !!cost &&
      !!samePeriod &&
      Object.entries(cost).every(([k, n]) => r.cost?.[k] !== '' && Number(r.cost?.[k]) === n)
    const repeatable =
      independent >= 2 &&
      rows.every(
        (b) =>
          b.independent && b.delivered > b.refunded && b.paid === b.delivered && saleTotals([b]).balance > 0,
      )
    return { rows, period, independent, total, cost, aligned, repeatable }
  })
}

// A study can be opened from the lab, a saved project or a standalone backup.
// Only the latest sample of the active specification can support scaling.
function salesPlan(r) {
  if (!r?.uid) return
  if (typeof temp !== 'undefined' && temp.review === r.uid) return temp
  if (typeof projects !== 'undefined') return projects.find((p) => p.temp.review === r.uid)?.temp
}
function currentSaleSample(t) {
  const latest = latestSample(t)
  return latest && sampleVerdict(latest) === 'pass' ? latest : null
}
function scopedSales(r, t, type) {
  if (!r?.batches?.length) return r
  // A detached study (e.g. a research-only backup) has no sample to verify a binding against.
  if (!t?.spec) return { ...r, batches: r.batches.filter((b) => !b.sampleId) }
  const sample = currentSaleSample(t)
  const batches = (r.batches || []).filter(
    (b) => sample && b.sampleId === sample.id && b.sampleName === sample.name && b.date >= sample.date,
  )
  if (!batches.length) return { ...r, batches }
  // Keep provisional sales for costing. Only a deliverable version supports scaling.
  // Older studies may not specify the product type, but still name the sample stage.
  if (!type && typeof temp !== 'undefined' && temp === t && typeof brief !== 'undefined') type = brief?.t
  if (!type && typeof projects !== 'undefined') type = projects.find((p) => p.temp === t)?.brief?.t
  const subject = type || r.subject
  const profile = deliveryProfiles[subject]
  const stages = profile
    ? [profile.pilot || profile.stage]
    : subject
      ? physicalStages
      : [...physicalStages, ...Object.values(deliveryProfiles).map((p) => p.pilot || p.stage)]
  const expected = profile?.pilot || profile?.stage || '功能样或相应交付版本'
  const saleRestriction = stages.includes(sample.stage)
    ? ''
    : `当前为${sample.stage}，仅供试销核算。评估扩量前，请验收${expected}并记录对应批次。`
  // A proof must be unique across the original ledger, including archived samples.
  return { ...r, batches, saleRestriction, proofCounts: r.proofCounts || saleProofCounts(r.batches) }
}

function salesEvidence(r) {
  const rows = r.batches || []
  const paid = rows.some((b) => b.delivered > b.refunded)
  const sold = rows.some((b) => b.paid > b.delivered)
  if (r.saleRestriction) return { paid, sold, complete: false, summary: r.saleRestriction }
  const groups = salesGroups(r)
  const complete = groups.some((g) => g.rows[0].sampleId && g.repeatable && g.aligned)
  const summary = !rows.length
    ? '请按独立批次补录试销，自报多批交付只作线索。'
    : !rows.some((b) => b.sampleId)
      ? '未绑定样品的试销可核算收入和成本。评估扩量前，请先验收样品或对应试点，再核实对应批次。'
      : !groups.length
        ? '只有特殊样本，需补正常价交付。'
        : !groups.some((g) => g.independent >= 2)
          ? saleReferenceIssue(rows, r.proofCounts) || '同一样品、同一价格至少需要两批独立客源的正常价交付。同日同客源按一批核对。'
          : !groups.some((g) => g.repeatable)
            ? '请复核独立客源、未交付、全退或未获正结余的批次。'
            : !complete
              ? '核对试销与实账的周期、实收、订单和支出。周期填下方日期范围或对应月份，也可从试销带入测算。'
              : '已匹配独立试销批次。还需核实付款方、产能和同期实账。'
  return { paid, sold, complete, summary }
}

function salesStatus(r, j = judge(r || { ev: [] })) {
  if (j.noncommercial) return { label: '按使用目标评估', detail: j.items[2].why, done: false, blocked: false }
  const blocked =
    j.items.some((x) => x.tag === '有反证') || j.cost.conflict || j.cost.loss || j.cost.low || j.cost.over
  const done = j.items.every((x) => x.tag === '有支持')
  return {
    label: done
      ? '已核对多批交付'
      : blocked
        ? '暂停扩量'
        : r?.batches?.length
          ? r.batches.length + ' 批待复核'
          : '待试销',
    detail: blocked ? j.why : j.items[2].why,
    done,
    blocked,
  }
}

function saleLabel(b) {
  return [b.sampleName || '未绑定样品', saleMoney(saleCents(b.price))].join(' · ')
}
function buyerOrigins(rows) {
  let unknown = rows.reduce((sum, x) => sum + x.delivered - x.refunded, 0)
  const parts = []
  for (const [k, label] of Object.entries(saleOrigins)) {
    if (!rows.some((x) => x[k] != null)) continue
    const value = rows.reduce((sum, x) => sum + (x[k] ?? 0), 0)
    unknown -= value
    parts.push(label + ' ' + value + ' 人')
  }
  return parts.length ? [...parts, '未核实 ' + unknown + ' 人'].join(' · ') : ''
}
function saleSummary(b) {
  const total = saleTotals([b])
  const rate = (n, d) => (n === null || !d ? '未测' : ((100 * n) / d).toFixed(1) + '%')
  return [
    [b.date, b.source, b.channel, saleConditions[b.bias], b.independent ? '独立招募' : '客源待核'].join(
      ' · ',
    ),
    Object.entries(saleCounts)
      .map(([k, label]) => label.replace('（选填）', '') + ' ' + (b[k] ?? '未追踪'))
      .join(' / '),
    '报价后交付未退 ' +
      rate(total.retained, b.reach) +
      '　交付后全退 ' +
      rate(b.refunded, b.delivered) +
      '　交付未退者复购 ' +
      rate(b.repeat, total.retained),
    '净收入 ' +
      saleMoney(total.revenue) +
      '　变动成本 ' +
      saleMoney(total.variable) +
      '　获客 ' +
      saleMoney(total.spend) +
      '　固定 ' +
      saleMoney(total.fixed) +
      '　结余 ' +
      saleMoney(total.balance),
    buyerOrigins([b]),
    '凭据 ' + b.proof,
  ].filter(Boolean)
}
function salesReport(r, t = salesPlan(r)) {
  if (!r?.batches?.length) return ''
  const current = scopedSales(r, t)
  return [
    '## 试销台账 · 本版',
    salesStatus(current).detail,
    '首单一人一单。交付含交付后全退，复购单独追踪。金额单位为元，按用户所填凭据核对。',
    ...r.batches.map((b, i) =>
      [
        '第 ' +
          (i + 1) +
          ' 批 · ' +
          saleLabel(b) +
          (current.batches.includes(b) ? '' : ' · 历史参照，未计入判断'),
        ...saleSummary(b),
      ].join('\n'),
    ),
  ].join('\n\n')
}

function saleButton(action, text, id = '', cls = 'linkbtn') {
  return (
    '<button type="button" data-sale="' +
    action +
    '" data-batch="' +
    safe(id) +
    '" class="' +
    cls +
    '">' +
    text +
    '</button>'
  )
}
function salesPanel(r) {
  const rows = r?.batches || []
  const current = scopedSales(r, temp)
  const sample = currentSaleSample(temp)
  const status = salesStatus(current)
  const groups = salesGroups(current)
  return `<div class="rdHead"><div><h3>试销台账</h3><p>${safe(status.detail)}</p></div>
    ${saleButton('add', '＋ 记录试销', '', 'primary')}</div>
    ${temp.spec ? '<p class="rdNote">' + (sample ? '仅采用当前验收通过的样品「' + safe(sample.name) + '」自登记日起的批次。' : '本版尚无通过验收的最新样品，已录批次仅供参照。') + '</p>' : ''}
    <p class="rdNote">按客源分批记录本版首单。只汇总同一样品、同一价格的正常价批次，复购另记。凭据留在本机，不随模型材料发送。</p>
    ${
      rows.length
        ? `<div class="rdList">${rows
            .map(
              (b, i) => `
      <div class="rdRow"><div class="saleLine"><strong>第 ${i + 1} 批 · ${safe(saleLabel(b))}${current.batches.includes(b) ? '' : ' · 历史参照'}</strong>
      ${saleSummary(b)
        .map((s) => '<p class="rdNote">' + safe(s) + '</p>')
        .join('')}</div>
      <div class="rdActions">${saleButton('edit', '编辑', b.id)}${saleButton('remove', '移除', b.id)}</div></div>`,
            )
            .join('')}</div>`
        : ''
    }
    ${groups
      .map(
        (
          g,
        ) => `<div class="rdSection"><div class="rdHead"><div><strong>${safe(saleLabel(g.rows[0]))} · 正常价</strong>
      <p>${g.period}　${g.independent} 批独立交付 · ${g.total.retained} 人交付未退 · ${g.total.valid ? '合计结余 ' + saleMoney(g.total.balance) : '金额超限'}</p>
      <p class="rdNote">${g.aligned ? '已与测算数值匹配。' : !g.cost ? '请核对交付单量与金额。' : ''}
        ${r.actual ? '已保留实账，请在成本测算中核对。' : '带入后需核实产能、付款方及实账。'}</p></div>
      ${g.cost && !r.actual && !g.aligned ? saleButton('cost', '带入成本测算', g.rows[0].id, 'outlined') : ''}</div></div>`,
      )
      .join('')}
    <div class="rdActions"><button type="button" data-rd="cost" class="outlined">成本测算 →</button>
      <button type="button" data-rd="supply" class="linkbtn">用试销数据模拟首批资金 →</button>
      <button type="button" data-rd="research" class="linkbtn">核实需求与付款方</button></div>`
}
function saleForm(b) {
  const sample = currentSaleSample(temp)
  const samples = b?.sampleId ? [{ id: b.sampleId, name: b.sampleName }] : sample ? [sample] : []
  const opts = (list, value) =>
    list
      .map(
        ([id, name]) =>
          '<option value="' +
          safe(id) +
          '"' +
          (id === value ? ' selected' : '') +
          '>' +
          safe(name) +
          '</option>',
      )
      .join('')
  const numbers = (labels, unit, money) =>
    Object.entries(labels)
      .map(
        ([k, label]) =>
          `<label>${label}（${unit}）<input type="number" name="${k}" min="${k === 'reach' ? 1 : k === 'price' ? '0.01' : 0}" step="${money ? '0.01' : '1'}" max="999999999" value="${safe(b?.[k])}" ${k === 'repeat' || labels === saleOrigins ? '' : 'required'}></label>`,
      )
      .join('')
  modal(
    b ? '编辑试销批次' : '记录试销批次',
    `<form class="rdForm" id="saleForm">
    <div class="fields"><label>试销日期<input type="date" name="date" value="${b?.date || dayR()}" max="${dayR()}" required></label>
    <label>样品<select name="sampleId">${opts([...(b?.sampleId ? [] : [['', '未绑定样品']]), ...samples.map((s) => [s.id, s.name])], b?.sampleId ?? sample?.id ?? '')}</select></label></div>
    <div class="fields"><label>客源<input name="source" required maxlength="120" placeholder="如园区 A 栋员工" value="${safe(b?.source)}"></label>
    <label>渠道<input name="channel" required maxlength="120" placeholder="如午间快闪店" value="${safe(b?.channel)}"></label></div>
    <label>凭据索引<input name="proof" required maxlength="120" placeholder="订单编号范围或对账单定位，勿含顾客隐私" value="${safe(b?.proof)}"></label>
    <label>样本条件<select name="bias">${opts(Object.entries(saleConditions), b?.bias || 'regular')}</select></label>
    <label class="saleCheck"><input type="checkbox" name="independent" ${b?.independent ? 'checked' : ''}>已核实这批新客与其他批次没有重复</label>
    <p class="rdNote">一人一笔首单。交付含交付后全退，付款未交付请跟进结清。复购只填交付未退者中再次购买的人数，未追踪请留空。</p>
    <div class="fields">${numbers(saleCounts, '人', false)}</div>
    <details><summary>顾客原来的选择（选填）</summary>
      <p class="rdNote">只计交付未退的首单，每人按主要替代对象归入一类。没问过请留空，剩余人数列为未核实。</p>
      <div class="fields">${numbers(saleOrigins, '人', false)}</div></details>
    <p class="rdNote">同一成交价单列。收入按交付扣全退计算。成本含退款损耗，获客、固定费用分开记，避免重复分摊。没有支出请填 0。</p>
    <div class="fields">${numbers(saleAmounts, '元', true)}</div>
    <div class="rdError" role="alert"></div><div class="rdActions"><button class="primary" type="submit">保存批次</button>
      ${saleButton('close', '取消')}</div></form>`,
  )
  $('saleForm').onsubmit = (e) => {
    e.preventDefault()
    const form = e.currentTarget
    const data = Object.fromEntries(new FormData(form))
    data.id = b?.id || crypto.randomUUID()
    data.sampleName = samples.find((s) => s.id === data.sampleId)?.name || ''
    if (sample && sample.id === data.sampleId && data.date < sample.date) {
      form.querySelector('.rdError').textContent = '试销日期应在样品登记日（' + sample.date + '）或之后。'
      return
    }
    data.independent = form.elements.independent.checked
    for (const k of [...Object.keys(saleCounts), ...Object.keys(saleAmounts), ...Object.keys(saleOrigins)])
      data[k] = data[k] === '' ? null : Number(data[k])
    const rows = linkName(temp)?.batches || []
    let batches
    try {
      batches = readBatches(b ? rows.map((x) => (x.id === b.id ? data : x)) : [...rows, data])
      const key = saleReferenceKey(data.proof)
      const issue = saleReferenceIssue(batches.filter((x) => saleReferenceKey(x.proof) === key))
      if (issue) throw Error(issue)
    } catch (error) {
      form.querySelector('.rdError').textContent = error.message
      return
    }
    saveSales({ batches }, '已保存试销批次')
  }
}
function saleDraft(r, group) {
  if (!group?.cost || r.actual) return null
  const cost = { ...r.cost }
  for (const [k, value] of Object.entries(group.cost)) cost[k] = String(value)
  if (r.period !== group.period) delete cost.capacity
  return {
    cost,
    period: group.period,
    book: '试销台账 · ' + saleLabel(group.rows[0]) + ' · ' + group.rows.length + ' 批',
    actual: false,
  }
}
async function saveSales(changes, message) {
  if (!(await ensureStudy(changes))) {
    const alert = $('mcontent').querySelector('.rdError')
    if (alert) alert.textContent = studyWarning
    return
  }
  $('modal').close()
  drawPlan()
  if (inResearch()) renderR()
  toast(message)
}

if (typeof document !== 'undefined')
  document.addEventListener('click', (e) => {
    const button = e.target.closest('[data-sale]')
    if (!button || button.disabled) return
    const { sale, batch } = button.dataset
    if (sale === 'close') return $('modal').close()
    if (sale === 'add') return saleForm()
    const r = linkName(temp)
    const row = r?.batches?.find((b) => b.id === batch)
    if (!row) return toast('找不到该批次，请刷新后重试。')
    if (sale === 'edit') return saleForm(row)
    if (sale === 'remove') {
      button.textContent = '确认移除？'
      button.dataset.sale = 'confirmRemove'
    } else if (sale === 'confirmRemove') {
      saveSales({ batches: r.batches.filter((b) => b.id !== batch) }, '已移除该批次，原成本记录单独保留')
    } else if (sale === 'cost' || sale === 'confirmCost') {
      const g = salesGroups(scopedSales(r, temp)).find((item) => item.rows[0].id === batch)
      const draft = saleDraft(r, g)
      if (!draft) return toast('请先核对原实账和试销数据。')
      if (sale === 'confirmCost') return saveSales(draft, '已带入情景测算，请核对产能与实账')
      modal(
        '核对试销测算',
        `<div class="rdForm"><strong>${safe(saleLabel(row))} · ${g.period}</strong>
      <p>${Object.entries(g.cost)
        .map(([k, n]) => reqNum[k] + ' ' + n)
        .join('　')}</p>
      <p class="rdNote">以已交付单量分摊净收入和全部变动成本，单均四舍五入至分，可能有尾差。将替换当前情景的周期、出处及以上数值，周期变化时清空产能。保留现金和月净消耗，实账需另行核实。</p>
      <div class="rdError" role="alert"></div><div class="rdActions">${saleButton('confirmCost', '确认带入', batch, 'primary')}${saleButton('close', '取消')}</div></div>`,
      )
    }
  })
