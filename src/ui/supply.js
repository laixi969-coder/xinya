// Quote values are per input unit, except one-time fees and freight per shipment.
// A scenario freezes the quote used at the time. It never writes back to the study.
const supplyQuoteFields = {
  moq: ['最低起订量（件）', 1, 1000000, 1],
  yieldPct: ['预计良率（%）', 0.01, 100],
  unit: ['单件物料（元）'],
  processing: ['单件加工与包装（元）'],
  mold: ['模具与工装（元）'],
  testing: ['打样与检测（元）'],
  freight: ['单件发货物流（元）'],
  storage: ['首批仓储及其他（元）'],
  sampleDays: ['打样与送检周期（天）', 0, 3650, 1],
  lead: ['样检后生产交期（天）', 0, 3650, 1],
  deposit: ['生产款预付（%）', 0, 100],
  balanceDays: ['交货后付尾款（天）', 0, 3650, 1],
}
// One part per million distinguishes one refund at the largest supported volume.
const returnScale = 1000000
const supplyPlanFields = {
  production: ['计划投产（件）', 1, 1000000, 1],
  sales: ['计划售出（件）', 0, 1000000, 1],
  price: ['每件售价（元）', 0.01],
  returns: ['预计全退率（%）', 0, 100, 100 / returnScale],
  fee: ['渠道扣点（%）', 0, 100],
  cac: ['每单获客支出（元）'],
  days: ['交货至售完计划量（天）', 0, 3650, 1],
  collection: ['销售结束至回款（天）', 0, 3650, 1],
  budget: ['本批可用现金（元）', 0, 999999999],
}
// The first quote fixes the basis for the entire comparison, including archived quotes.
// Older quotes intentionally keep their original manufacturing basis.
function supplyCapacity(data, delivery) {
  return data?.quotes.length ? !!data.quotes[0].capacity : !!delivery
}
const capacityLabels = {
  moq: '最低预留量（份）',
  yieldPct: '有效容量占比（%）',
  unit: '每份预留资源（元）',
  processing: '每份预留人工（元）',
  mold: '筹备支出（元）',
  testing: '试点支出（元）',
  freight: '逐单履约费（元）',
  storage: '本期其他固定支出（元）',
  sampleDays: '筹备与试点周期（天）',
  lead: '试点后至开放交付（天）',
  deposit: '预留费用预付（%）',
  balanceDays: '开放交付后付尾款（天）',
  production: '计划预留容量（份）',
  sales: '预计实际交付（单）',
  price: '每单价格（元）',
  days: '开放至完成交付（天）',
  collection: '交付结束至回款（天）',
  budget: '本期可用现金（元）',
}
function supplyFields(fields, capacity) {
  if (!capacity) return fields
  return Object.fromEntries(
    Object.entries(fields).map(([key, [label, ...limits]]) => [
      key,
      [capacityLabels[key] || label, ...limits],
    ]),
  )
}
const supplyQC = { pending: '待核实', pass: '已核实通过', fail: '未通过' }
const supplyAssumptions =
  '假设一单一件。良品向下取整，退货向上取整并全退，退回件不再出售。扣点按扣退后的货款计，物流和获客按发出件数计。模具、样检与预付款下单即付，仓储、物流和获客在交货时预留，货款集中回收，同日先付后收。库存未变现，全批支出计入现金结余。未另计税费、融资和其他未列支出。'
const capacityAssumptions =
  '一份有效容量可交付一单。按计划预留与最低预留量中的较大值支付资源和人工费用。有效容量向下取整，实际交付不超过有效容量，退款单数向上取整并全退。渠道扣点按扣退后收入计，履约费和获客支出按实际交付计。筹备、试点和预付款在期初支付，开放交付时预留其他固定支出、履约费和获客费用。集中回款，同日先付后收。闲置容量不计收入。未另计税费、融资和其他未列支出。'
function supplyBasis(data, delivery) {
  const capacity = supplyCapacity(data, delivery)
  if (data?.quotes.length && capacity !== !!delivery)
    return (
      '沿用已有报价的' +
      (capacity ? '容量预留' : '实物投产') +
      '口径，历史金额未换算。若需按新口径测算，请在没有报价的新方案中录入。'
    )
  return capacity ? '按' + delivery.unit + '计一份。' + delivery.cost : ''
}
const supplyMoney = (cents) => '¥' + (cents / 100).toFixed(2)
const supplyId = (id) => typeof id === 'string' && /^[\w-]{1,64}$/.test(id)
const supplyString = (value, max) => typeof value === 'string' && !!value.trim() && value.length <= max
function supplyNumbers(obj, fields) {
  return Object.entries(fields).every(([k, [, low = 0, high = 9999999.99, step = 0.01]]) => {
    const n = obj?.[k]
    const scale = 1 / step
    return Number.isFinite(n) && n >= low && n <= high && Math.round(n * scale) / scale === n
  })
}
function validSupplyQuote(q) {
  return (
    supplyId(q?.id) &&
    (q.capacity === undefined || typeof q.capacity === 'boolean') &&
    (q.integrationId === undefined || supplyId(q.integrationId)) &&
    (q.specId === '' || supplyId(q.specId)) &&
    supplyString(q.name, 100) &&
    supplyString(q.reference, 240) &&
    supplyString(q.qualityNote, 400) &&
    typeof q.qc === 'string' &&
    Object.hasOwn(supplyQC, q.qc) &&
    supplyNumbers(q, supplyQuoteFields)
  )
}
function validSupply(data) {
  if (data === undefined) return true
  if (
    !Array.isArray(data?.quotes) ||
    !Array.isArray(data?.scenarios) ||
    data.quotes.length > 100 ||
    data.scenarios.length > 200
  )
    return false
  const ids = new Set()
  for (const q of data.quotes) {
    if (!validSupplyQuote(q) || ids.has(q.id) || !!q.capacity !== supplyCapacity(data)) return false
    ids.add(q.id)
  }
  for (const s of data.scenarios) {
    if (
      !supplyId(s?.id) ||
      ids.has(s.id) ||
      !supplyString(s.name, 100) ||
      typeof s.source !== 'string' ||
      s.source.length > 400 ||
      !supplyNumbers(s, supplyPlanFields) ||
      !validSupplyQuote(s.quote) ||
      !!s.quote.capacity !== supplyCapacity(data) ||
      !data.quotes.some((q) => q.id === s.quote.id && q.specId === s.quote.specId)
    )
      return false
    ids.add(s.id)
  }
  return data.selected === '' || data.scenarios.some((s) => s.id === data.selected)
}

// All sums are integer cents. Split multiplication before applying a percentage
// so a large batch never exceeds Number.MAX_SAFE_INTEGER in the intermediate step.
function supplyCalc(q, s) {
  if (!supplyNumbers(q, supplyQuoteFields) || !supplyNumbers(s, supplyPlanFields)) return null
  const cents = (n) => Math.round(n * 100)
  const portion = (amount, pct) =>
    Math.floor(amount / 10000) * cents(pct) + Math.round(((amount % 10000) * cents(pct)) / 10000)
  const produced = Math.max(q.moq, s.production)
  const good = Math.floor((produced * cents(q.yieldPct)) / 10000)
  const sold = Math.min(good, s.sales)
  const returned = Math.ceil((sold * Math.round(s.returns * (returnScale / 100))) / returnScale)
  const goods = produced * (cents(q.unit) + cents(q.processing))
  const advance = portion(goods, q.deposit)
  const upfront = cents(q.mold) + cents(q.testing) + advance
  const reserve = cents(q.storage) + sold * (cents(q.freight) + cents(s.cac))
  const tail = goods - advance
  const shipDay = q.sampleDays + q.lead
  const tailDay = shipDay + q.balanceDays
  const payDay = shipDay + s.days + s.collection
  const gross = (sold - returned) * cents(s.price)
  const channel = portion(gross, s.fee)
  const income = gross - channel
  const total = upfront + reserve + tail
  const balance = income - total
  const before = upfront + reserve + (tailDay <= payDay ? tail : 0)
  const peak = Math.max(before, -balance)
  const gap = Math.max(0, peak - cents(s.budget))
  const risks = []
  const capacity = q.capacity
  if (gap)
    risks.push(
      '资金缺口 ' +
        supplyMoney(gap) +
        (capacity
          ? '，先降低最低预留量、分期预留或协商延付尾款。'
          : '，先降起订量、分批下单或协商延付尾款。'),
    )
  if (q.qc === 'fail') risks.push(capacity ? '履约核验未通过，先整改并复验。' : '品控未通过，先整改并复验。')
  if (s.production < q.moq)
    risks.push(
      capacity
        ? '计划低于最低预留量，已按 ' + produced + ' 份计费，请核实保底费用。'
        : '投产不足起订量，已按 ' + produced + ' 件计费，先确认可否拆单。',
    )
  if (s.sales > good)
    risks.push(
      capacity
        ? '有效容量不足，最多交付 ' + good + ' 单，请调整预留量或履约安排。'
        : '良品少于计划销量，按 ' + good + ' 件发货，先核实良率与交期。',
    )
  if (balance <= 0)
    risks.push(
      capacity
        ? '本期现金未获正结余，请核对价格、履约成本和闲置容量。'
        : '本批现金未获正结余，复核售价、销路和未售库存。',
    )
  return {
    produced,
    good,
    sold,
    returned,
    stock: good - sold,
    goods,
    upfront,
    reserve,
    tail,
    shipDay,
    tailDay,
    payDay,
    gross,
    channel,
    income,
    total,
    balance,
    before,
    peak,
    gap,
    risks,
  }
}

function supplyCurrent(t, scenario) {
  const q = scenario.quote
  if (q.specId !== (t.spec?.id || '')) return false
  const current = t.supply.quotes.find((x) => x.id === q.id)
  return (
    !!current &&
    current.integrationId === q.integrationId &&
    !!current.capacity === !!q.capacity &&
    ['name', 'reference', 'qualityNote', 'qc', ...Object.keys(supplyQuoteFields)].every(
      (k) => q[k] === current[k],
    )
  )
}
function supplyStatus(t, r) {
  const baseline = quoteStatus(t, r)
  if (r?.kind !== 'public' || baseline.blocked || baseline.stale) return baseline
  return aidReview(t,r).resource
}
function quoteStatus(t,r) {
  const data = t.supply
  const s = data?.scenarios.find((x) => x.id === data.selected)
  const wait = (label, detail) => ({ label, detail, blocked: false, done: false })
  if (!s) {
    if (!data?.quotes.length) return wait('待询价', '记录报价、最低承诺量和账期，测算现金需求。')
    return wait(
      '待试算',
      supplyCapacity(data) ? '选择本版报价并保存容量预留与交付情境。' : '选择本版报价并保存首批投产情境。',
    )
  }
  if (r?.enterprise) {
    const version = latestSample(t)
    if (version && s.quote.integrationId !== version.id)
      return { ...wait('报价待复核', '试点版本已变化，请在当前版本核实报价和履约依据，保存后重做资金试算。'), stale: true }
    const issue = projectBudgetIssue(r, s)
    if (issue) return { ...wait('资金待复核', issue), blocked: true }
  }
  if (!supplyCurrent(t, s))
    return { ...wait('待复核', '规格或报价已更新。旧情境只供参照，请用当前报价重新试算。'), stale: true }
  const x = supplyCalc(s.quote, s)
  if (x.risks.length)
    return {
      label: x.gap ? '资金有缺口' : '需调整',
      detail: s.name + ' · ' + x.risks.join(' '),
      blocked: true,
      done: false,
    }
  if (s.quote.qc !== 'pass')
    return s.quote.capacity
      ? wait('待核履约', '账面现金可覆盖，请核实履约能力与试点记录。')
      : wait('待核品控', '账面现金可覆盖，请核实品控与检测记录。')
  return {
    label: '预算可覆盖',
    detail:
      s.name +
      ' · 峰值占用 ' +
      supplyMoney(x.peak) +
      '，预计结余 ' +
      supplyMoney(x.balance) +
      '。仅为情境推算。',
    blocked: false,
    done: true,
  }
}

function supplyFacts(x, capacity) {
  return [
    ['回款前峰值支出', supplyMoney(x.before)],
    ['资金缺口', supplyMoney(x.gap)],
    ['全程峰值占用', supplyMoney(x.peak)],
    [capacity ? '本期现金结余' : '首批现金结余', supplyMoney(x.balance)],
    capacity ? ['有效容量', x.good + ' 份'] : ['预计可售良品', x.good + ' 件'],
    capacity ? ['闲置容量', x.stock + ' 份'] : ['未售库存', x.stock + ' 件'],
  ]
}
function supplyEvents(q, x) {
  const items = [
    [0, q.capacity ? '筹备、试点与预付款' : '下单与样检', -x.upfront],
    [x.shipDay, q.capacity ? '开放交付，预留固定支出、履约与获客' : '交货，预留履约与获客', -x.reserve],
    [x.tailDay, q.capacity ? '付预留尾款' : '付生产尾款', -x.tail],
    [x.payDay, '扣退和渠道费后回款', x.income],
  ]
  let net = 0
  return items
    .sort((a, b) => a[0] - b[0])
    .map(([day, title, amount]) => {
      net += amount
      return (
        '第 ' +
        day +
        ' 天　' +
        title +
        ' ' +
        (amount > 0 ? '+' : '') +
        supplyMoney(amount) +
        '　累计净流入 ' +
        supplyMoney(net)
      )
    })
}
function supplyDetail(q, x) {
  return [
    (q.capacity
      ? `预留 ${x.produced} 份，预计实际交付 ${x.sold} 单，预计退款 ${x.returned} 单。预留费用 `
      : `投产 ${x.produced} 件，发出 ${x.sold} 件，预计退货 ${x.returned} 件。生产款 `) +
      supplyMoney(x.goods) +
      '，总支出 ' +
      supplyMoney(x.total) +
      '，渠道扣费 ' +
      supplyMoney(x.channel) +
      '。',
    ...supplyEvents(q, x),
    ...x.risks,
    ...(q.qc === 'pending' ? [q.capacity ? '履约能力待核实。' : '检测情况待核实。'] : []),
    ...(!x.risks.length
      ? [
          '预留峰值现金并核对账期。' +
            (x.stock ? (q.capacity ? '复核闲置容量，按需调整预留量。' : '先安排余货去向，再考虑补单。') : ''),
        ]
      : []),
  ]
}

function supplyQuoteLines(q) {
  const inputCost = q.moq * (Math.round(q.unit * 100) + Math.round(q.processing * 100))
  const initialCost =
    inputCost + Math.round(q.mold * 100) + Math.round(q.testing * 100) + Math.round(q.storage * 100)
  if (q.capacity)
    return [
      ['来源', q.reference],
      ['最低预留量', q.moq + ' 份'],
      ['有效容量占比', q.yieldPct + '%'],
      ['最低投入（含固定支出，未含逐单履约与获客）', supplyMoney(initialCost)],
      ['每份资源 / 人工', '¥' + q.unit + ' / ¥' + q.processing],
      ['筹备 / 试点', '¥' + q.mold + ' / ¥' + q.testing],
      ['逐单履约费 / 其他固定支出', '¥' + q.freight + ' / ¥' + q.storage],
      ['筹备试点 / 至开放交付', q.sampleDays + ' 天 / ' + q.lead + ' 天'],
      ['预付款 / 尾款', q.deposit + '% / 开放交付后 ' + q.balanceDays + ' 天'],
      ['履约核验', supplyQC[q.qc] + ' · ' + q.qualityNote],
    ]
  return [
    ['来源', q.reference],
    ['起订量', q.moq + ' 件'],
    ['良率', q.yieldPct + '%'],
    ['起订投入（含仓储，未含发货与获客）', supplyMoney(initialCost)],
    ['物料 / 加工', '¥' + q.unit + ' / ¥' + q.processing],
    ['模具 / 样检', '¥' + q.mold + ' / ¥' + q.testing],
    ['单件物流 / 仓储总额', '¥' + q.freight + ' / ¥' + q.storage],
    ['打样送检 / 生产交期', q.sampleDays + ' 天 / ' + q.lead + ' 天'],
    ['预付款 / 尾款', q.deposit + '% / 交货后 ' + q.balanceDays + ' 天'],
    ['品控', supplyQC[q.qc] + ' · ' + q.qualityNote],
  ]
}
function supplyText(t, m, r) {
  if (!t.supply?.quotes.length) return ''
  const { quotes, scenarios, selected } = t.supply
  const capacity = supplyCapacity(t.supply)
  const quoteText = (q) =>
    supplyQuoteLines(q)
      .map(([k, v]) => k + '　' + v)
      .join('\n')
  return [
    (capacity ? '## 容量预留与履约资金 · ' : '## 供应链与首批资金 · ') + m.name,
    ...[supplyBasis(t.supply, m.delivery)].filter(Boolean),
    supplyStatus(t, r).detail,
    capacity ? capacityAssumptions : supplyAssumptions,
    ...quotes.map(
      (q) =>
        '### ' + q.name + (q.specId === (t.spec?.id || '') ? ' · 当前' : ' · 历史报价') + '\n' + quoteText(q),
    ),
    ...scenarios.map((s) => {
      const current = supplyCurrent(t, s),
        x = supplyCalc(s.quote, s)
      return [
        '### ' + s.name + (current ? (s.id === selected ? ' · 已选' : '') : ' · 历史情境，需复核'),
        '报价 ' + s.quote.name,
        quoteText(s.quote),
        s.source,
        ...Object.entries(supplyFields(supplyPlanFields, capacity)).map(
          ([k, [label]]) => label + '　' + s[k],
        ),
        ...supplyFacts(x, capacity).map((row) => row.join('　')),
        ...supplyDetail(s.quote, x),
      ]
        .filter(Boolean)
        .join('\n')
    }),
  ].join('\n\n')
}

function supplyButton(action, label, id = '', style = 'linkbtn') {
  return `<button type="button" data-supply="${action}" data-sid="${safe(id)}" class="${style}">${safe(label)}</button>`
}
function supplyComparison(quotes) {
  if (!quotes.length) return '<p class="rdNote">先记录一份本版报价，第二份可与它并排比较。</p>'
  const lines = quotes.map(supplyQuoteLines)
  return `<div class="supplyCompare" tabindex="0" aria-label="报价横向比较"><table><thead><tr><th>供应商</th>
    ${quotes.map((q) => '<th scope="col">' + safe(q.name) + '</th>').join('')}</tr></thead><tbody>
    ${lines[0].map(([label], i) => '<tr><th scope="row">' + label + '</th>' + lines.map((rows) => '<td>' + safe(rows[i][1]) + '</td>').join('') + '</tr>').join('')}
    <tr><th>操作</th>${quotes.map((q) => '<td><div class="rdActions">' + supplyButton('editQuote', '编辑报价', q.id) + supplyButton('simulate', '用此报价试算', q.id) + '</div></td>').join('')}</tr>
    </tbody></table></div>`
}
function supplyResults(q, s) {
  const x = supplyCalc(q, s)
  if (!x) return '<p class="rdNote">填全有效数字后，这里会实时显示资金缺口和收支日程。</p>'
  return `<div class="supplyFacts">${supplyFacts(x, q.capacity)
    .map(
      ([k, v]) =>
        '<div><small>' +
        k +
        '</small><b class="' +
        ((k === '资金缺口' && x.gap) || (k.endsWith('现金结余') && x.balance <= 0) ? 'rdError' : '') +
        '">' +
        safe(v) +
        '</b></div>',
    )
    .join('')}</div>
    ${supplyDetail(q, x)
      .map(
        (v, i) =>
          '<p class="' + (i > 4 && x.risks.includes(v) ? 'rdError' : 'rdNote') + '">' + safe(v) + '</p>',
      )
      .join('')}`
}
function supplyPanel(t, m, r) {
  const { quotes = [], scenarios = [], selected = '' } = t.supply || {}
  const current = quotes.filter((q) => q.specId === (t.spec?.id || ''))
  const archived = quotes.filter((q) => !current.includes(q))
  const state = supplyStatus(t, r)
  const capacity = supplyCapacity(t.supply, m.delivery)
  const basis = supplyBasis(t.supply, m.delivery)
  return `<div class="rdHead"><div><h3>${capacity ? '容量报价与履约资金' : '供应商报价与首批资金'}</h3><p>${safe(state.detail)}</p></div>
    <div class="rdActions">${supplyButton('quote', '＋ 录入报价', '', 'outlined')}${current.length ? supplyButton('scenario', '＋ 新建情境', '', 'primary') : ''}</div></div>
    <p class="rdNote">${t.spec ? '任务书 V' + t.spec.revision + ' · 只将匹配当前规格与报价的情境用于评审。' : '可先按假设询价。保存任务书后，请按新规格复核报价。'} 试算不会改写实账。</p>
    ${basis ? '<p class="rdNote">' + safe(basis) + '</p>' : ''}
    ${supplyComparison(current)}
    ${
      archived.length
        ? '<details class="rdSection"><summary>历史报价 · ' +
          archived.length +
          '</summary>' +
          archived
            .map(
              (q) =>
                '<div class="rdRow"><b>' +
                safe(q.name) +
                '</b>' +
                supplyButton('copyQuote', '复核为本版报价', q.id) +
                '</div>',
            )
            .join('') +
          '</details>'
        : ''
    }
    <div class="rdSection"><h4>${capacity ? '预留与交付情境' : '投产情境'}</h4>
    ${
      scenarios.length
        ? scenarios
            .map((s) => {
              const active = s.id === selected,
                valid = supplyCurrent(t, s),
                x = supplyCalc(s.quote, s)
              return `<div class="supplyCase"><div class="rdRow"><div><b>${safe(s.name)} · ${safe(s.quote.name)}</b>
      ${valid ? (active ? '　已选' : '') : '　历史参照，需复核'}
      <p class="rdNote">${capacity ? `计划预留 ${s.production} 份 · 预计交付 ${s.sales} 单` : `计划投产 ${s.production} 件 · 售出 ${s.sales} 件`} · 可用 ¥${s.budget} · 缺口 ${supplyMoney(x.gap)} · 结余 ${supplyMoney(x.balance)}</p></div>
      <div class="rdActions">${valid && !active ? supplyButton('choose', '用于评审', s.id, 'outlined') : ''}
      ${valid ? supplyButton('editScenario', '调整', s.id) : ''}
      ${current.length ? supplyButton('copyScenario', valid ? '另存试算' : '按新报价复核', s.id) : ''}</div></div>
      <details ${active ? 'open' : ''}><summary>现金占用与回款日程</summary>
      <p class="rdNote">${safe(s.source)}　${Object.entries(supplyFields(supplyPlanFields, capacity))
        .map(([k, [label]]) => label + ' ' + s[k])
        .join(' · ')}</p>
      ${supplyResults(s.quote, s)}</details></div>`
            })
            .join('')
        : '<p class="rdNote">比较不同报价、订单量与账期。保存后，选中的情境会进入研发评审。</p>'
    }
    <details class="rdSection"><summary>怎么算${capacity ? '履约' : '首批'}资金</summary><p class="rdNote">${capacity ? capacityAssumptions : supplyAssumptions}</p></details>
    <div class="rdActions">${rdButton('spec', m.delivery ? '查看任务书与资源 →' : '查看任务书与物料 →')}${rdButton('sales', '查看试销台账 →')}${rdButton('cost', '查看成本测算 →')}</div></div>`
}

function supplyInputs(fields, values) {
  return (
    '<div class="fields">' +
    Object.entries(fields)
      .map(
        ([k, [label, low = 0, high = 9999999.99, step = 0.01]]) =>
          `<label>${label}<input type="number" name="${k}" min="${low}" max="${high}" step="${step}" required value="${safe(values[k])}"></label>`,
      )
      .join('') +
    '</div>'
  )
}
function supplyFooter(label) {
  return `<div class="rdError" role="alert"></div><div class="rdActions"><button type="submit" class="primary">${label}</button>${supplyButton('close', '取消')}</div>`
}
function supplyValues(form, fields) {
  return Object.fromEntries(Object.keys(fields).map((k) => [k, form.elements[k].valueAsNumber]))
}
function saveSupply(data, message) {
  if (!validSupply(data)) {
    $('modal').querySelector('.rdError').textContent =
      '请核对必填内容和金额，最多可存 100 份报价和 200 个情境。'
    return
  }
  return commitRD({ supply: data }, message)
}
function supplyQuoteForm(data, old, copy) {
  const prior = copy ? null : old
  const delivery = deliveryProfile(brief)
  const capacity = supplyCapacity(data, delivery)
  const basis = supplyBasis(data, delivery)
  const values = old || {
    processing: 0,
    freight: 0,
    storage: 0,
    mold: 0,
    testing: 0,
    sampleDays: 0,
    deposit: 100,
    balanceDays: 0,
    yieldPct: 100,
  }
  const bom = capacity === !!delivery && temp.spec?.bom?.length ? specCost(temp.spec.bom) : null
  modal(
    copy ? '复核历史报价' : (prior ? '编辑' : '录入') + (capacity ? '容量报价' : '供应商报价'),
    `<form id="supplyQuote" class="rdForm"><div class="fields">
    <label>供应商 / 报价方案<input name="name" maxlength="100" required value="${safe(old?.name)}" placeholder="${capacity ? '如合作方 · 按月预留' : '如甲厂 · 直采'}"></label>
    <label>报价依据与日期<input name="reference" maxlength="240" required value="${safe(old?.reference)}" placeholder="报价编号、日期或估算依据"></label></div>
    ${basis ? '<p class="rdNote">' + safe(basis) + '</p>' : ''}
    <p class="rdNote">${capacity ? '资源与人工按预留份数计，逐单履约费只按实际交付计。合并报价请将已含费用填 0。' : '物料与加工按投产件数计，若采用含料包工价，请只填写一次并将另一项设为 0。'}默认数值均为假设，保存前请逐项核对。</p>
    ${bom != null ? '<div class="rdActions">' + supplyButton('bom', (capacity ? '带入资源清单 ¥' : '带入物料清单 ¥') + bom.toFixed(2), '', 'outlined') + '</div>' : ''}
    ${supplyInputs(supplyFields(supplyQuoteFields, capacity), values)}
    <label>${capacity ? '履约核验状态' : '品控与检测状态'}<select name="qc">${Object.entries(supplyQC)
      .map(
        ([k, v]) =>
          '<option value="' + k + '"' + (!copy && values.qc === k ? ' selected' : '') + '>' + v + '</option>',
      )
      .join('')}</select></label>
    <label>${capacity ? '履约标准、试点情况与依据' : '抽检方法、检测认证事项与依据'}<textarea name="qualityNote" rows="2" required maxlength="400" placeholder="${capacity ? '服务标准、验收记录或待补项目' : '抽检标准、报告编号或待补项目'}">${safe(copy ? '' : old?.qualityNote)}</textarea></label>
    ${linkName(temp)?.enterprise && latestSample(temp) ? '<p class="rdNote">本报价将按试点「' + safe(latestSample(temp).name) +
      '」核实。保存后需重新试算。</p>' : ''}
    ${prior ? '<p class="rdNote">修改后，使用旧报价保存的情境需重新复核。</p>' : ''}
    ${supplyFooter('保存报价')}</form>`,
  )
  const f = $('supplyQuote')
  f.onsubmit = (e) => {
    e.preventDefault()
    const v = Object.fromEntries(new FormData(f))
    const q = {
      id: prior?.id || crypto.randomUUID(),
      ...(capacity ? { capacity: true } : {}),
      specId: temp.spec?.id || '',
      ...(linkName(temp)?.enterprise && latestSample(temp) && { integrationId: latestSample(temp).id }),
      name: v.name.trim(),
      reference: v.reference.trim(),
      qc: v.qc,
      qualityNote: v.qualityNote.trim(),
      ...supplyValues(f, supplyQuoteFields),
    }
    const quotes = prior ? data.quotes.map((x) => (x.id === prior.id ? q : x)) : [...data.quotes, q]
    saveSupply({ ...data, quotes }, capacity ? '已保存容量报价' : '已保存供应商报价')
  }
}
// A per-unit production scenario only models full returns. A group with
// partial refunds or multi-item orders cannot be recovered from order averages.
function needsSupplyConversion(b) {
  return b.partial > 0 || (b.units != null && b.units !== b.delivered - b.refunded)
}
function supplyPresets(t, r) {
  const capacity = supplyCapacity(t.supply)
  const presets = []
  const current = scopedSales(r, t)
  for (const group of salesGroups(current)) {
    const { orders, retained, spend } = group.total
    if (!group.total.valid || !orders || orders > supplyPlanFields.sales[2] || group.rows.some(needsSupplyConversion)) continue
    // Use the platform's retained fee before applying the scenario's return ratio.
    const commission = group.rows[0].trade?.model === 'commission'
    if (commission && !retained) continue
    const price = commission ? averageCents(group.total.revenue, retained) / 100 : group.rows[0].price
    presets.push({
      label: '试销 ' + group.period + ' · ' + (group.rows[0].channel || '渠道待核') + ' · ¥' + price + ' · ' + orders + ' 单',
      values: {
        price,
        sales: orders,
        returns: Math.floor(((orders - retained) * returnScale) / orders) / (returnScale / 100),
        cac: averageCents(spend, orders) / 100,
      },
    })
  }
  // Do not reintroduce an incompatible group via the rounded cost fields.
  if (current?.batches?.some(needsSupplyConversion)) return presets
  if (r?.kind === 'platform' && !current.actual) return presets
  const c = r?.cost || {}
  const values = {}
  if (Number(c.revenue) > 0) {
    values.price = Number(c.revenue)
    values.returns = 0
    values.fee = 0
  }
  if (Number(c.orders) > 0) values.sales = Number(c.orders)
  if (values.sales && c.spend !== '' && c.spend != null)
    values.cac = averageCents(saleCents(Number(c.spend)), values.sales) / 100
  if (c.cash !== '' && c.cash != null) values.budget = Number(c.cash)
  if (Object.keys(values).length)
    presets.push({
      label:
        '成本测算 · ' +
        (r.period || '未填周期') +
        (values.price ? ' · 净实收口径，' + (capacity ? '退款率' : '退货率') + '与扣点归零' : ''),
      values,
    })
  return presets
}
function supplyScenarioForm(data, old, preferred, copy) {
  const quotes = data.quotes.filter((q) => q.specId === (temp.spec?.id || ''))
  const quote = quotes.find((q) => q.id === (preferred || old?.quote.id)) || quotes[0]
  if (!quote) return toast('请先补充当前规格的报价')
  const capacity = !!quote.capacity
  const study = linkName(temp)
  const presets = supplyPresets(temp, study)
  const conversion = scopedSales(study, temp)?.batches?.some(needsSupplyConversion)
  const initial = old || { production: quote.moq, returns: 0, fee: 0, cac: 0, days: 0, collection: 0 }
  modal(
    capacity
      ? old && !copy
        ? '调整交付情境'
        : '容量与履约试算'
      : old && !copy
        ? '调整投产情境'
        : '首批投产试算',
    `<form class="rdForm" id="supplyScenario"><div class="fields">
    <label>情境名称<input name="name" required maxlength="100" value="${safe(old ? old.name + (copy ? ' · 复核' : '') : '')}" placeholder="${capacity ? '如首月预留 100 份' : '如首批 1000 件'}"></label>
    <label>供应商报价<select name="quoteId">${quotes.map((q) => '<option value="' + safe(q.id) + '"' + (quote.id === q.id ? ' selected' : '') + '>' + safe(q.name) + (capacity ? ' · 最低预留 ' + q.moq + ' 份' : ' · 起订 ' + q.moq + ' 件') + '</option>').join('')}</select></label></div>
    <p class="rdNote" id="supplyTerms"></p>
    ${conversion ? '<p class="rdNote">有部分退款或一单多件的批次，未带入这些组和单均测算。请按商品明细核对实收、退货件数与逐件履约成本。</p>' : ''}
    ${presets.length ? '<div class="rdActions"><label>带入参考数据<select id="supplyPreset">' + presets.map((p, i) => '<option value="' + i + '">' + safe(p.label) + '</option>').join('') + '</select></label>' + supplyButton('preset', '填入参考值', '', 'outlined') + '</div><p class="rdNote">只替换已有参考值，不改写原记录。试销全退率按百分比向下保留四位小数，退款单数向上取整。成本净实收不重复扣退和渠道费。获客支出按已交付单量分摊，每单四舍五入至分，合计可能有尾差。</p>' : ''}
    ${supplyInputs(supplyFields(supplyPlanFields, capacity), initial)}
    <label>数据来源与假设（选填）<input maxlength="400" name="source" value="${safe(old?.source)}" placeholder="订单依据或特殊合同条款"></label>
    <div id="supplyLive" aria-live="polite"></div>
    <details><summary>计算假设</summary><p class="rdNote">${capacity ? capacityAssumptions : supplyAssumptions}</p></details>
    ${supplyFooter('保存并用于评审')}</form>`,
  )
  const form = $('supplyScenario')
  const selected = () => quotes.find((q) => q.id === form.elements.quoteId.value)
  function recalc() {
    const q = selected()
    $('supplyTerms').textContent =
      (capacity ? '每份预留资源与人工 ¥' : '每件物料与加工 ¥') +
      (q.unit + q.processing).toFixed(2) +
      (capacity ? ' · 有效容量占比 ' : ' · 预计良率 ') +
      q.yieldPct +
      (capacity ? '% · 含筹备试点共 ' : '% · 含打样送检共 ') +
      (q.sampleDays + q.lead) +
      (capacity ? ' 天 · 开放交付后 ' : ' 天 · 交货后 ') +
      q.balanceDays +
      ' 天付尾款。'
    $('supplyLive').innerHTML = supplyResults(q, supplyValues(form, supplyPlanFields))
  }
  const apply = form.querySelector('[data-supply=preset]')
  if (apply)
    apply.onclick = () => {
      const p = presets[+$('supplyPreset').value]
      for (const [k, n] of Object.entries(p.values)) form.elements[k].value = n
      form.elements.source.value = p.label.slice(0, 400)
      recalc()
    }
  form.oninput = recalc
  form.onchange = recalc
  recalc()
  form.onsubmit = (e) => {
    e.preventDefault()
    const id = old && !copy ? old.id : crypto.randomUUID()
    const item = {
      id,
      name: form.elements.namedItem('name').value.trim(),
      quote: { ...selected() },
      source: form.elements.source.value.trim(),
      ...supplyValues(form, supplyPlanFields),
    }
    const scenarios =
      old && !copy ? data.scenarios.map((x) => (x.id === id ? item : x)) : [...data.scenarios, item]
    saveSupply(
      { ...data, scenarios, selected: id },
      capacity ? '已保存交付情境，不影响实账' : '已保存投产情境，不影响实账',
    )
  }
}
if (typeof document !== 'undefined')
  document.addEventListener('click', (e) => {
    const button = e.target.closest('[data-supply]')
    if (!button || button.disabled) return
    const { supply: op, sid } = button.dataset
    const data = temp.supply || { quotes: [], scenarios: [], selected: '' }
    const q = data.quotes.find((x) => x.id === sid),
      s = data.scenarios.find((x) => x.id === sid)
    switch (op) {
      case 'quote':
        return supplyQuoteForm(data)
      case 'editQuote':
        if (q) supplyQuoteForm(data, q)
        break
      case 'copyQuote':
        if (q) supplyQuoteForm(data, q, true)
        break
      case 'scenario':
        return supplyScenarioForm(data)
      case 'simulate':
        if (q) supplyScenarioForm(data, null, q.id)
        break
      case 'editScenario':
        if (s) supplyScenarioForm(data, s)
        break
      case 'copyScenario':
        if (s) supplyScenarioForm(data, s, '', true)
        break
      case 'choose':
        if (s && supplyCurrent(temp, s)) saveSupply({ ...data, selected: s.id }, '已切换评审情境')
        break
      case 'bom':
        $('supplyQuote').elements.unit.value = specCost(temp.spec.bom).toFixed(2)
        break
      case 'close':
        $('modal').close()
        break
    }
  })
