// A trial row may stand for one full operating period only when the team has
// confirmed the target, offer, reporting period and inclusion of all costs.
// Version and sample isolation happen in scopedSales before any calibration.
function trialScope(c) {
  const r = c.routes[c.index]
  return { index: c.index, period: c.period, unit: r.unit, customer: r.customer }
}
function scopeCaption(t) {
  const r = selectedRoute(t)
  return `<b>对照 ${'ABC'[t.commercial.index]} · ${safe(r.title)}</b>
    <p>${safe(r.channel)} · ${safe(r.customer)} · ${safe(t.commercial.period)} · 每${safe(r.unit)} ${saleMoney(saleCents(r.row.price))}</p>`
}
function saleScopeFields(b, t) {
  const c = t.commercial
  if (!c) return ''
  const checked = b?.scope && scopeMatches(c, b)
  const confirmation = brief.t === 'venue'
    ? '同一分区各批合计覆盖完整周期，本批已分摊费用且无重复'
    : sessionPeriod(brief.t, c)
      ? '同场各批合计覆盖完整场次，本批已分摊费用且无重复'
      : '本批覆盖该客群的完整一期，费用含渠道和报损、无重复分摊，可按此口径复算'
  const note = brief.t === 'solution' && linkName(t)?.enterprise
    ? '按本笔约定范围和验收站点核实单价，分期款合并，运维单列。以本笔最后一个站点验收日核对周期。'
    : selectedRoute(t).billing
    ? '按平台收费订单计量。商品成交价用于计算佣金，复算采用退款后平台实收。每个完整周期核实渠道和费用。'
    : brief.t === 'venue'
    ? '填写实际渠道和未退名额。团体按整单价入账。同一分区各渠道共用容量，同一周期内各批分摊费用，不重复计算。'
    : '填实际渠道和未退总量。一单多件按整单价入账。' +
      (brief.t === 'event' ? '场次编号按实填报，各场核对一次固定费用。' : '日期取期末，同一期请先合并，无法对齐时只记账。')
  return `<div class="trialScope">${scopeCaption(t)}
    ${c.portfolio ? '<label>同期老款实际单量（未测留空）<input type="number" min="0" max="1000000" name="oldOrders" value="' + safe(b?.oldOrders) + '"></label>' : ''}
    <label class="saleCheck"><input type="checkbox" name="fullPeriod" ${checked ? 'checked' : ''}>${confirmation}</label>
    <small>${note}</small></div>`
}
function captureSaleScope(form, t) {
  const fields = form.elements
  const value = fields.oldOrders?.value
  return {
    scope: t.commercial && fields.fullPeriod?.checked ? trialScope(t.commercial) : undefined,
    oldOrders: value ? Number(value) : undefined,
  }
}
function scopeMatches(c, b) {
  const expected = trialScope(c)
  return b.scope && Object.keys(expected).every((k) => b.scope[k] === expected[k])
}
function sessionPeriod(subject, c) {
  if (subject === 'venue') {
    const period = saleKey(c.period).replace(/\([^)]+\)$/, '')
    return /^(?:一|1|每|按|单)?个?(?:预约|开放|营业|入场|到访)?(?:时段|场次|场)$/.test(period)
  }
  return subject === 'event' && /^(?:一|1|单|每|按)?场(?:次|活动|赛事)?$/.test(c.period)
}

// Occupancy is shared by every channel, including promotions and return
// visits. Keep the original receipts separate for price and cost checks.
function trialWindows(current, c) {
  const { subject } = current
  // Keep recurring service fees outside per-device price, volume and capacity.
  const batches = current.enterprise ? (current.batches || []).filter(b => contractMatches(b, current.enterprise)) :
    current.device ? (current.batches || []).filter(b => b.device?.kind === 'hardware') : current.batches || []
  const venue = subject === 'venue'
  const route = c.routes[c.index]
  if (current.enterprise && enterpriseDefaults(c.index).mode !== current.enterprise.mode)
    return { issue: '合同范围与所选商业路径不一致，请先复核交付模式。' }
  if (route.deviceMode && batches.length && route.deviceMode !== current.device?.mode)
    return { issue: '当前硬件与会员收费方式与商业路径不符，请按对应路径复核。' }
  if (route.billing && batches.length) {
    if (route.billing !== current.platform?.model)
      return { issue: '本版付款方式与原商业路径不符，请选用对应平台收费路径后复核。' }
    // A platform sells a fee-bearing service. Preserve merchandise units in
    // the ledger, but use the observed net fees and order count in the trial.
    const periods = new Map()
    for (const batch of batches) {
      const date = batch.date
      if (!periods.has(date)) periods.set(date, { date, rows: [] })
      periods.get(date).rows.push({ ...batch, units: batch.delivered - batch.refunded })
    }
    return { periods: [...periods.values()] }
  }
  if (venue || subject === 'event') {
    const { sessions, issue } = deliverySessions(subject, batches)
    if (issue) return { issue }
    if (sessionPeriod(subject, c))
      return { periods: [...sessions.values()], peaks: venue ? venuePeaks(sessions) : sessions.values() }
    if (venue) {
      // Daily offers still share one allowance across successive slots.
      const days = new Map()
      for (const s of sessions.values()) {
        const key = JSON.stringify([saleReferenceKey(s.resource), s.date])
        if (!days.has(key)) days.set(key, { date: s.date, resource: s.resource, seats: 0, rows: [] })
        const day = days.get(key)
        day.seats += s.seats
        day.rows.push(...s.rows)
      }
      return { periods: [...days.values()] }
    }
  }
  return { periods: batches.map((b) => ({ rows: [b], date: b.contract ? contractCompletion(b) : b.attendedOn || b.date, name: b.session })) }
}

// A pending row can stay outside a comparable period only if its timing,
// channel, price and actual deliveries allow that distinction.
function assessBusinessScope(current, t, windows) {
  if (!t.commercial || !current.batches?.length) return ''
  const c = t.commercial,
    r = selectedRoute(t)
  const venue = current.subject === 'venue'
  const { periods, issue, peaks } = windows || trialWindows(current, c)
  const shared = r.billing && current.platform?.shared
  if (issue) return issue
  for (const s of peaks || []) {
    if (s.seats > r.row.capacity)
      return (venue ? '时段' : '场次') + '「' + s.name + '」各渠道合计到场 ' + s.seats +
        ' 人次，超过原产能 ' + r.row.capacity + ' 人次，先核实追加资源与成本。'
  }
  const channel = saleReferenceKey(r.channel)
  const byResource = new Map()
  let regular = false, complete = false
  for (const period of periods) {
    const sales = period.rows.filter((b) => b.bias === 'regular' && !deliverySupplement(b) &&
      (!shared || saleReferenceKey(b.channel) === channel))
    for (const b of sales) {
      if (saleReferenceKey(b.channel) !== channel)
        return '选择的渠道与原方案不符，交易另列，不能验证原路径。'
      if ((b.scope && !scopeMatches(c, b)) || b.units == null)
        return '请核对客群、完整周期和交付未退商品总量，不能从首单人数推算销量。'
      if (pendingOrders(b) || !b.units) return '未完成交付或没有保留销量，无法校准原路径。'
      if (
        r.billing !== 'commission' &&
        BigInt(saleCents(b.price)) * BigInt(b.delivered - b.refunded) !==
        BigInt(saleCents(r.row.price)) * BigInt(b.units)
      )
        return '单价或每单件数与原方案不符，请另存改价方案，原路径待验证。'
      if (b.units % (b.delivered - b.refunded)) return '首单件数不一致，请拆分规格后核对。'
    }
    regular ||= sales.length > 0
    complete ||= sales.some((b) => b.scope)
    if (peaks) continue
    const key = saleReferenceKey(period.resource)
    if (!byResource.has(key)) byResource.set(key, [])
    byResource.get(key).push({ ...period, sales })
  }
  if (shared && !regular && current.batches.some(b => b.bias === 'regular')) return '缺少原路径渠道的实际交付，合作渠道只能用于核对共享容量。'
  if (regular && !complete) return '请先确认至少一个完整周期和对应费用。'
  return peaks ? '' : calendarScopeIssue(current.subject, c, r, byResource, shared)
}

// Sort within each resource. Calendar capacity counts delivered units, while
// the separate cost audit counts orders over its entire reconciliation window.
function calendarScopeIssue(subject, c, r, byResource, shared) {
  const venue = subject === 'venue'
  const onsite = venue || subject === 'event'
  const channel = saleReferenceKey(r.channel)
  const month = /^(?:一个?|1个?|每|按|当|本|单)?(?:自然)?月(?:度)?$/.test(c.period)
  const week = /^(?:一个?|1个?|每|按|当|本|单)?(?:自然)?(?:周|星期)$/.test(c.period)
  const day = /^(?:一个?|1个?|每|按|当|本|单)?(?:自然|营业)?(?:天|日)$/.test(c.period)
  const days = week ? 7 : day ? 1 : Number(c.period.match(/^(\d+)\s*(?:个)?(?:自然)?(?:天|日)$/)?.[1] ?? 0)
  const overlaps = (a, b) => month
    ? a.date.slice(0, 7) === b.date.slice(0, 7)
    : a.date === b.date || Date.parse(b.date) - Date.parse(a.date) < days * 86400000
  let peak = { units: 0n }
  for (const group of byResource.values()) {
    group.sort((a, b) => a.date.localeCompare(b.date))
    const ends = new Set(group.filter((p) => p.sales.some((b) => b.scope)).map((p) => p.date))
    const quantities = []
    let start = 0, total = 0n, prev
    for (const period of group) {
      if (period.sales.length) {
        if (prev && (ends.has(prev.date) || ends.has(period.date))) {
          if (prev.date === period.date) return '同一期有多批试销，请先去重并合并，不重复扣除固定成本。'
          if ((!ends.has(prev.date) || !ends.has(period.date)) && !month && !days)
            return '自定义周期含未确认批次，无法排除重叠，请先核对完整周期。'
          if (overlaps(prev, period)) return '试销期末存在重叠，请先按同一完整周期去重。'
        }
        prev = period
      }
      let used = BigInt(period.seats || 0)
      for (const b of period.rows) {
        if (!b.delivered || (!onsite && !shared && saleReferenceKey(b.channel) !== channel)) continue
        if (b.scope && (b.scope.unit !== r.unit || b.scope.period !== c.period))
          return '同渠道交付单位或周期与原方案不符，请先核对产能。'
        if (!month && !days && !b.scope && !ends.has(period.date))
          return '自定义周期无法对齐，请核对同渠道各批次的期末和交付总量。'
        if (venue) continue
        if (r.billing) {
          used += BigInt(b.delivered)
          continue
        }
        const retained = b.delivered - b.refunded
        if (!onsite && (b.units == null || !retained || (b.refunded && b.units % retained)))
          return '请核对同渠道各批次的交付总量与退款前每单件数，不能从订单数推算产能。'
        used += onsite ? BigInt(b.seats) : (BigInt(b.units) * BigInt(b.delivered)) / BigInt(retained)
      }
      while (start < quantities.length && !overlaps(group[start], period)) total -= quantities[start++]
      quantities.push(used)
      total += used
      if (total > peak.units) peak = { units: total, date: period.date, resource: period.resource }
    }
  }
  if (peak.units > BigInt(r.row.capacity)) {
    const unit = venue ? '人次' : r.unit
    return `截至 ${peak.date}，${venue ? peak.resource + '各渠道' : '同期'}含促销、特殊样本和退款订单共交付 ${peak.units} ${unit}，超过原产能 ${r.row.capacity} ${unit}，先核实追加资源与成本。`
  }
  return ''
}

// A usable comparison can coexist with a restriction on expansion. Never
// remove pending rows from the ledger used for costs, risk or reconciliation.
function trialPeriods(current, t) {
  if (!t.commercial) return {}
  const windows = trialWindows(current, t.commercial)
  const issue = assessBusinessScope(current, t, windows)
  if (issue) return { restriction: issue }
  let latest,
    count = 0,
    pending = 0
  // Several payment batches can evidence the same session. Recalculate
  // once from their exact receipts, never from a synthetic average price.
  for (const period of windows.periods) {
    const rows = period.rows.filter((b) => b.bias === 'regular' &&
      (!current.platform?.shared || saleReferenceKey(b.channel) === saleReferenceKey(selectedRoute(t).channel)))
    const sales = rows.filter((b) => !deliverySupplement(b))
    if (!sales.length) continue
    const missing = sales.filter((b) => !b.scope).length
    if (missing) {
      pending += missing
      continue
    }
    const old = new Set(sales.map((b) => b.oldOrders).filter((n) => n != null))
    if (old.size > 1) return { restriction: '同一周期填写了不同的同期老款单量，请先核实。' }
    count++
    const { date, endTime = '' } = period
    if (!latest || latest.date + latest.endTime < date + endTime) latest = {
      rows, date, endTime, oldOrders: [...old][0],
      session: current.subject === 'venue' && endTime
        ? period.resource + ' ' + period.startTime + '–' + endTime : period.name,
      units: sales.reduce((n, b) => n + b.units, 0),
      stockouts: rows.reduce((n, b) => n + (b.stockouts || 0), 0),
    }
  }
  const restriction = pending
    ? pending + ' 批未确认完整周期，未用于复算，仍计入台账与风险复核，暂缓扩量'
    : ''
  return { latest, count, restriction }
}

// A scenario is a change against the same business-as-usual period and fixed
// opportunity set. Lost legacy orders are counted once, never per new buyer.
const responseTypes = {
  induced: '我方推出才引起跟进',
  independent: '对手本来就会行动',
  uncertain: '两种都可能，按较低净增比较',
}
const lineFields = {
  remaining: '老款余单',
  reply: '对手行动后本品销量',
  replyOld: '对手行动后老款余单',
  alone: '仅对手行动时我方产品线结余（元）',
}
const lineInputs = {
  base: '原本品结余（元）',
  old: '原老款单量',
  margin: '老款单笔贡献（元）',
  share: '跟进覆盖（%）',
}
function validLine(p, routes) {
  const integer = (n) => Number.isInteger(n) && n >= 0 && n <= 1e6
  const money = (n, max) => Number.isFinite(n) && Math.abs(n) <= max && saleCents(n) / 100 === n
  return (
    teamKeys(p, [...Object.keys(lineInputs), 'response', 'rows']) &&
    typeof p.response === 'string' &&
    Object.hasOwn(responseTypes, p.response) &&
    integer(p.old) &&
    money(p.base, 1e9) &&
    money(p.margin, 1e6) &&
    money(p.share, 100) &&
    p.share >= 0 &&
    Array.isArray(p.rows) &&
    p.rows.length === 3 &&
    [...p.rows].every(
      (x, i) =>
        teamKeys(x, Object.keys(lineFields)) &&
        integer(x.remaining) &&
        (x.alone === null || money(x.alone, 1e12)) &&
        ((x.reply === null && x.replyOld === null) ||
          (integer(x.reply) && integer(x.replyOld) && x.reply <= routes[i].row.capacity)),
    )
  )
}
function linePanel(c) {
  const p = c.portfolio
  const field = (name, value, label) =>
    `<input inputmode="decimal" aria-label="${safe(label)}" data-line="${name}" maxlength="15" value="${safe(value ?? '')}">`
  return `<details class="lineEdit"${p ? ' open' : ''}><summary>产品线净增与竞争跟进　<span>计入老款损益</span></summary>
  <label class="saleCheck"><input type="checkbox" id="lineEnabled" ${p ? 'checked' : ''}>按同一市场、同一周期比较产品线增量</label>
  <div id="lineData" ${p ? '' : 'hidden'}>
    <p class="rdNote">原本品结余不含老款。各路径本品结余已扣本期费用，请勿再扣一次。覆盖填受对手行动影响的机会占比。尚未考虑竞争时填 0。若本期实销已含竞争影响，请勿重复扣减。</p>
    <label>竞争情景　<select data-line="response">${Object.entries(responseTypes)
      .map(
        ([k, label]) =>
          '<option value="' + k + '" ' + (k === p?.response ? 'selected' : '') + '>' + label + '</option>',
      )
      .join('')}</select></label>
    <div class="lineInputs">${Object.entries(lineInputs)
      .map(([k, v]) => `<label>${v}${field(k, p?.[k], v)}</label>`)
      .join('')}</div>
    <div class="bizGrid"><span></span>${['A', 'B', 'C'].map((letter) => '<b>' + letter + '</b>').join('')}
    ${Object.entries(lineFields)
      .map(
        ([k, v]) =>
          '<span>' +
          v +
          '</span>' +
          c.routes.map((r, i) => field(i + '.' + k, p?.rows[i]?.[k], 'ABC'[i] + ' · ' + v)).join(''),
      )
      .join('')}</div>
    <p class="rdNote">最后一行仅用于独立行动的对照，含老款贡献。对手不动和行动时采用同一单价与成本结构。净变化不能推断个人转移。未知情景留空。</p>
  </div></details>`
}
function readLineDraft(c) {
  const enabled = $('lineEnabled').checked
  $('lineData').hidden = !enabled
  if (!enabled) {
    delete c.portfolio
    return
  }
  const p = { rows: [{}, {}, {}] }
  for (const input of $('lineData').querySelectorAll('[data-line]')) {
    const [a, b] = input.dataset.line.split('.')
    const raw = input.value.trim()
    if (a === 'response') {
      p.response = raw
      continue
    }
    const n = !raw && b && b !== 'remaining' ? null : /^-?\d+(\.\d{1,2})?$/.test(raw) ? Number(raw) : NaN
    if (b) p.rows[a][b] = n
    else p[a] = n
    input.setAttribute('aria-invalid', String(Number.isNaN(n)))
  }
  c.portfolio = p
}
function productLine(c, calc, observation) {
  const p = c.portfolio
  if (!p) return null
  const responding = c.routes.map(({ row }, i) => ({
    ...row,
    volume: p.rows[i].reply ?? (observation?.index === i ? observation.units : row.volume),
  }))
  const reply = compareEconomics(responding, observation)
  const units = saleCents(p.margin),
    base = saleCents(p.base),
    share = saleCents(p.share)
  const rows = p.rows.map((x, i) => {
    if (calc.results[i].reason) return null
    const net = calc.results[i].net - base + (x.remaining - p.old) * units
    const invalid = reply.results[i].reason
    const total = x.reply === null || invalid ? null : reply.results[i].net + x.replyOld * units
    // Both arms contain the same fixed costs. A rival's independent move
    // changes the no-launch alternative as well as the launch outcome.
    const induced = total === null ? null : total - base - p.old * units
    const independent = total === null || x.alone === null ? null : total - saleCents(x.alone)
    const after =
      p.response === 'induced'
        ? induced
        : p.response === 'independent' || independent === null
          ? independent
          : Math.min(induced, independent)
    const weighted =
      after === null && share
        ? null
        : roundFraction(BigInt(net) * BigInt(10000 - share) + BigInt(after || 0) * BigInt(share), 10000n)
    return { net, after, weighted, invalid, induced, independent }
  })
  const missing = rows.some((x) => x && x.weighted === null)
  const best = Math.max(0, ...rows.map((x) => x?.weighted ?? 0))
  const leaders = missing || !best ? [] : rows.flatMap((x, i) => (x?.weighted === best ? [i] : []))
  const verdict = missing
    ? '跟进情景不全，暂不排名'
    : leaders.length
      ? leaders.map((i) => 'ABC'[i]).join('、') + ' 产品线净增最高 ' + saleMoney(best)
      : '产品线无正增量，先保留现状'
  const notes = []
  const flip = (a, b, label) => {
    if (a * b < 0) notes.push(label + '约 ' + ((100 * a) / (a - b)).toFixed(1) + '%')
  }
  const amount = (x) => (x === null ? '未测' : saleMoney(x))
  const detail = rows
    .map((x, i) => {
      const name = 'ABC'[i]
      if (!x) return name + ' 产能或资源不足'
      if (x.after !== null) {
        flip(x.net, x.after, name + ' 净增归零时覆盖')
        for (let j = 0; j < i; j++)
          if (rows[j]?.after != null)
            flip(rows[j].net - x.net, rows[j].after - x.after, 'ABC'[j] + ' 与 ' + name + ' 排名互换时共同覆盖')
      }
      return (
        name +
        ' 对手不动 ' +
        saleMoney(x.net) +
        '，' +
        (x.invalid ? '对手行动后' + x.invalid : '诱发 ' + amount(x.induced) + '，独立 ' + amount(x.independent)) +
        '，加权 ' +
        (x.weighted === null ? '待核' : saleMoney(x.weighted))
      )
    })
    .concat(notes)
    .join('　')
  return { rows, leaders, verdict, detail, missing }
}

// The forecast is derived, not a replacement for the immutable plan. Replaying
// a correction, deletion, or a restored backup cannot leave a stale ranking.
function trialRevision(t, current) {
  const c = t.commercial
  if (!c || ['internal', 'public'].includes(current?.kind)) return {}
  const i = c.index,
    r = c.routes[i]
  const orig = c.routes.map((x) => x.row)
  const baseline = compareEconomics(orig)
  const { latest: b, count, restriction } = current?.trialPeriods ||
    (current?.saleRestriction ? { restriction: current.saleRestriction } : trialPeriods(current || {}, t))
  const forecast = productLine(c, baseline)
  const lineHold = (line) =>
    line && (line.missing || !(line.rows[i]?.weighted > 0)) ? '产品线未证明正增量，核实老款损失与竞争跟进。' : ''
  if (!b) return { text: restriction, hold: restriction || lineHold(forecast), line: forecast }
  const totals = saleTotals(b.rows)
  if (!totals.valid) return { hold: '试销金额超限，暂停复核。' }
  const observation = { index: i, units: b.units, totals }
  const rows = orig.map((row, j) => (j === i ? { ...row, volume: b.units } : row))
  const calc = compareEconomics(rows, observation)
  const x = calc.results[i]
  const adjusted = c.portfolio && b.oldOrders != null ? structuredClone(c) : c
  if (adjusted !== c) adjusted.portfolio.rows[i].remaining = b.oldOrders
  const line = productLine(adjusted, calc, observation)
  const delta = x.net - baseline.results[i].net
  const breakdown =
    '净收入 ' +
    saleMoney(totals.revenue) +
    '，变动 ' +
    saleMoney(totals.variable) +
    '，获客 ' +
    saleMoney(totals.spend) +
    '，固定 ' +
    saleMoney(totals.fixed) +
    (i && !calc.results[0].reason ? '，相对 A 的差额 ' + saleMoney(x.net - calc.results[0].net) : '')
  const threshold = '复算门槛（本品）　' + routeThreshold(c, i, calc.results)
  const ranking = line || calc
  const below = !ranking.leaders.includes(i) || ranking.leaders.length !== 1
  const hold =
    ledgerRisk(current)?.detail ||
    restriction ||
    lineHold(line) ||
    (line && b.oldOrders == null ? '缺少同期老款实销，请核实产品线增量。' : '') ||
    (below
      ? '试销复算未独立领先，先复测可行对照。'
      : b.units > 1 && totals.retained === 1
        ? '本期仅一位付款人，先验证独立客源。'
        : '')
  const period = b.session ? (current.subject === 'venue' ? ' 时段「' : ' 场次「') + b.session + '」，' : ' 期末，'
  const text = [
    '试销修订 · ' + b.date + period + count + ' 个正常价完整周期，以最近完整一期重算',
    totals.retained +
      ' 单 / ' +
      b.units +
      (current.subject === 'venue' && r.unit === '单' ? '人次' : r.unit) +
      '，结余 ' +
      saleMoney(x.net) +
      '，比原试算 ' +
      saleMoney(delta),
    threshold,
    b.stockouts && '有 ' + b.stockouts + ' 人因缺货或满额未付，当前销量受供应限制，补足供给后再测',
    buyerOrigins(b.rows),
    line && (b.oldOrders == null ? '老款沿用假设' : '同期老款实销 ' + b.oldOrders + ' 单'),
    line ? line.verdict : routeVerdict(c, calc),
    restriction,
    hold !== restriction && hold,
  ]
    .filter(Boolean)
    .join('。')
  return {
    text,
    hold,
    threshold,
    calc,
    line,
    observation,
    units: b.units,
    delta,
    breakdown,
    leaders: ranking.leaders,
  }
}
function trialReviewLines(t, current) {
  const review = trialRevision(t, current)
  return [
    review.text,
    review.breakdown,
    current?.device && deviceRevenueSummary(current),
    review.line?.verdict,
    review.line?.detail,
    review.calc &&
      '条件试算沿用本期实际收支，保持退款比例和每单件数，净收入按保留销量、含渠道与损耗的变动支出按备量和总交付较高者同比例调整，获客与固定费按期不变。其余路径未实测，先复核一次性费用与真实对照。',
  ].filter(Boolean)
}

function businessKey(c) {
  return JSON.stringify([c.period.trim(), c.context, c.routes, c.portfolio])
}
function lineReport(c) {
  const p = c.portfolio,
    line = productLine(c, compareEconomics(c.routes.map((x) => x.row)))
  return [
    '产品线情景 · ' + line.verdict,
    Object.entries(lineInputs)
      .map(([k, v]) => v + ' ' + p[k])
      .join('，'),
    ...p.rows.map(
      (x, i) =>
        'ABC'[i] +
        '　' +
        Object.entries(lineFields)
          .map(([k, v]) => v + ' ' + (x[k] ?? '未测'))
          .join('，'),
    ),
    line.detail,
    responseTypes[p.response] + '，按跟进覆盖加权。原本品结余不含老款。',
  ].join('\n')
}
function effectiveNeeds(t, own) {
  if (own?.pyramid) return own
  const prior = t.originStudy && priorStudy(t)
  return prior?.pyramid &&
    prior.rev === t.originRev &&
    (!own || (prior.q === own.q && prior.subject === own.subject))
    ? prior
    : own
}
function priceStress(c, i, prices) {
  if (!c.routes.every((r) => validEconomics(r.row))) return '请先核对经营假设'
  const route = c.routes[i]
  const year = new Date().toLocaleDateString('sv-SE').slice(0, 4)
  const rows = prices.filter(
    (x) =>
      landNorm(x.channel) === landNorm(route.channel) &&
      landNorm(x.unit) === landNorm(route.unit) &&
      x.date.slice(0, 4) === year,
  )
  if (!rows.length) return '无同年同渠道同单位报价'
  const values = rows.map((x) => saleCents(Number(x.price)))
  const p = saleCents(route.row.price)
  const low = Math.min(...values),
    high = Math.max(...values)
  const note = p > high ? '高于样本，验证溢价' : p < low ? '低于样本，复查漏项' : '落在样本范围，待测成交'
  const at = (price) => {
    const variant = { ...route.row, price: price / 100 }
    if (!validEconomics(variant)) return '超出试算范围'
    const result = compareEconomics(c.routes.map((r, j) => (j === i ? variant : r.row))).results[i]
    return result.reason || saleMoney(result.net)
  }
  const stress = [...new Set([low, high])].map((v) => saleMoney(v) + ' 时 ' + at(v)).join('，')
  return (
    note +
    '。按原销量试算本品结余，' +
    stress +
    '（' +
    rows[0].source +
    '，' +
    rows[0].date +
    '等共 ' +
    rows.length +
    ' 条）'
  )
}
function marketContext(t, own, c) {
  const { current, sorted } = landState(t, own)
  const prices = current.filter((x) => x.topic === 'competitor' && x.price)
  const notes = []
  if (sorted.length !== current.length) notes.push('已排除来源发生变化的市场观察。')
  if (prices.length) {
    const bands = landPrices(prices)
    notes.push(
      '货架报价 · ' +
        bands
          .slice(0, 3)
          .map((b) => b.title + ' ' + b.range)
          .join('；') +
        (bands.length > 3 ? ' 等 ' + bands.length + ' 组' : '') +
        '。仅供对照，核实促销、地区和包装。',
    )
    c.routes.forEach((route, i) => notes.push('ABC'[i] + ' ' + priceStress(c, i, prices)))
  } else if (landMarkets(own).length) notes.push('已有市场线索，尚无同口径报价。请在品类研究中核实规格与渠道。')
  return notes.join('　')
}
function marketStrip(t, own, c) {
  const need = effectiveNeeds(t, own)
  const headline = pyramidSummary(need)
  const market = marketContext(t, own, c)
  return [headline && (need === own ? '需求复核' : '前版需求参考') + ' · ' + headline, market]
    .filter(Boolean)
    .map((x) => '<p class="marketNote">' + safe(x) + '</p>')
    .join('')
}
function salesExtras(r, t, current) {
  const c = t.commercial
  const lines = c && !['internal', 'public'].includes(current?.kind) ? trialReviewLines(t, current) : []
  const latest = lines.length
    ? `<div class="revision"><b>原假设　${safe(routeSummary(c))}</b>
    ${lines.map((x) => '<p>' + safe(x) + '</p>').join('')}${rdButton('design', '复查三条商业路径 →')}</div>`
    : ''
  return `<div class="rdActions"><button type="button" class="outlined" data-receipt="sales">导入试销 CSV</button>
    <span class="rdNote">按凭据去重，校正后自动复核</span></div>${latest}${cohortsPanel(current, t)}`
}
