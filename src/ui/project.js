// A project can contain several saved designs. Only context follows a new design.
// Orders, quotes, acceptance data and decisions remain attributable to their original version.
function projectBranch(t, uid) {
  const parentId = uid || t.parentId
  const gates = gateCarry(t)
  const team = t.team && teamCarry(t)
  return {
    ...(parentId && { parentId, familyId: t.familyId || parentId }),
    ...(t.landscape && { landscape: structuredClone(t.landscape) }),
    ...(gates && { gates }),
    ...(team && { team }),
  }
}
function hasProjectWork(t) {
  return !!(t.gates || t.supply || t.landscape || t.technology || t.team || t.assets)
}
async function commitRD(patch, message) {
  if (!(await savePlan({ message, draft: { ...temp, ...patch } }))) {
    const warn = $('mcontent')?.querySelector('.rdError')
    if (warn) warn.textContent = '未保存。请检查表单、浏览器空间或另一页面对本方案的修改。'
    return false
  }
  if ($('modal').open) $('modal').close()
  return true
}
// A project hold or a known cash constraint limits recommended spending.
// Neither changes what was observed about demand, acceptance or actual transactions.
function recommendationHold(t, r) {
  if (!r || r.kind === 'internal' || r.kind === 'public' || (r.enterprise && !enterpriseRule(r))) return ''
  if (r.pyramid && pyramidStale(r)) return pyramidReview
  if (!t.commercial && !r.cohorts && !r.batches?.length) return ''
  const current = scopedSales(r, t)
  return ledgerRisk(current)?.detail || current.saleRestriction ||
    (r.cohorts && cohortsRisk(current,t)) || (t.commercial && trialRevision(t,current).hold) || ''
}
// Both G5 and the investment recommendation use the same accepted sample and supply evidence.
function pilotEvidence(sample, delivery, supply) {
  const stage = delivery?.pilot || delivery?.stage
  const pilot = stage ? sample?.stage === stage : ['小批试产', '量产确认'].includes(sample?.stage)
  return {
    target: pilot && supply ? 'supply' : 'sample',
    done: pilot && (!supply || supply.done),
    missingStage: pilot ? undefined : stage,
    detail: (pilot
      ? sample.name + ' · ' + sample.stage + '已验收。'
      : '请用当前规格的' + (stage || '小批试产或量产确认') + '验证交付。') +
      (supply ? ' ' + supply.detail : ''),
  }
}
function investmentLimit(t, r, { includePending = true } = {}) {
  if (!t) return null
  if (t.gates) {
    const { decision } = gateSummary(t, r)
    if (gatePaused(decision)) return ['gates', decision, gatesStatus(t, r).detail]
  }
  const upgrade = t.deviceUpdates?.length && deviceUpdateHold(t)
  if (upgrade) return ['sample', upgrade.label, upgrade.detail]
  const technology = t.technology?.selected && technologyStatus(t, r)
  if (technology?.blocked || technology?.stale)
    return ['technology', technology.stale ? '先复测技术路线' : '先处理技术验证失败', technology.detail]
  const supply = t.supply && supplyStatus(t, r)
  if (supply?.stale) return ['supply', '先复核供应与资金情境', supply.detail]
  if (supply?.blocked) return ['supply', '先处理供应与资金风险', supply.detail]
  const team = t.team && teamStatus(t, r)
  if (team?.blocked) return ['team', '先完成关键任务复核', team.detail]
  const protection = recommendationHold(t, r)
  if (protection) return [r?.pyramid && pyramidStale(r) ? 'research' : 'sales', '先复核经营依据', protection]
  const trial = trialLimit(t, undefined, r)
  if (trial?.blocked) return ['gates', '先复核实验结果', trial.detail]
  // In the workbench a missing step only takes priority once prerequisites are met.
  if (!includePending) return null
  if (technology && !technology.done) return ['technology', '先验证选定的技术路线', technology.detail]
  if (supply && !supply.done) return ['supply', '先核对首批资金安排', supply.detail]
  const comparison = mixLimit(t)
  if (comparison) return ['design', comparison.title, comparison.detail]
  if (trial) return ['gates', '先复核实验结果', trial.detail]
  if (versionedReview(r) && t.gates?.history.at(-1)?.stage === 7) {
    const state = gatesStatus(t, r)
    if (state.stale && gateChecks(t, { t: r.subject }, r)[7].done)
      return ['gates', '重新签署扩张决策', state.detail]
  }
  const sample = t.spec && currentSaleSample(t)
  if (physicalStages.includes(sample?.stage)) {
    const pilot = pilotEvidence(sample, null, supply || supplyStatus(t, r))
    if (!pilot.done)
      return [pilot.target, pilot.target === 'sample' ? '登记小批试产或量产确认' : '先核对首批资金安排', pilot.detail]
  }
  return null
}
function needsTrialReview(t, card) {
  if (card?.stage !== 7 || card.result?.outcome !== '达标' || !t.spec) return false
  const sample = currentSaleSample(t)
  return !!sample && card.integrationId !== sample.id &&
    !card.reviews?.some(x => x.integrationId === sample.id)
}
function trialLimit(t, stage, r) {
  const cards = (t.gates?.cards || []).filter(c => stage === undefined || c.stage === stage)
  const failed = cards.find(unresolvedTrial)
  if (failed)
    return { blocked: true, detail: '实验' + failed.result.outcome + ' · ' + failed.hypothesis + '。请在原实验卡按相同条件复测，达标后复核结案。' }
  if (versionedReview(r) && cards.some(c => needsTrialReview(t, c)))
    return { blocked: true, detail: '扩张实验仅在旧版达标，请在阶段决策中复核新版实验和适用凭证。' }
  const open = cards.filter((c) => !c.result).length
  return open ? { blocked: false, detail: '仍有 ' + open + ' 项实验未记录结果。请随本次评审复核。' } : null
}
function mixLimit(t) {
  if (!t.layers) return null
  if (!t.comparison) return { title: '先补组合对照', detail: '请按相同标准对照旧做法、单一版和组合版，再评估扩大投入。' }
  const result = contribution(t)
  return result.title ? result : null
}
const internalDecision = {
  resource: '进入阶段决策',
  why: '已记录多期使用和试点结果。',
  what: '在阶段决策中复核节省的工时与维护负担，决定是否继续使用。',
}
function projectJudgement(r, t) {
  const j = judge(scopedSales(r, t))
  const supported = j.items.every((x) => x.tag === '有支持')
  const limit = investmentLimit(t, r, { includePending: supported })
  if (r.kind === 'public' && t) {
    const steps = gateChecks(t, { t: r.subject }, r)
    for (const [i, state] of [[1, steps[6]], [2, steps[5]]]) {
      if (j.items[i].tag !== '有反证')
        Object.assign(j.items[i], {tag: state.done ? '有支持' : '待验证', why: state.detail})
    }
    const review = steps[7]
    const detail = limit ? limit[2] : review.detail
    return { ...j, resource: limit ? limit[1] : review.done ? '进入阶段决策' : review.label,
      why: detail, what: detail, gap: detail }
  }
  if (!limit && j.noncommercial && t?.spec && gateChecks(t, { t: r.subject }, r)[7].done)
    return { ...j, ...internalDecision }
  if (!limit || (!gatePaused(limit[1]) && !supported)) return j
  return {
    ...j,
    resource: limit[1],
    why: limit[2],
    gap: limit[2],
    what: {
      design: '回到方案推演，核对组合中的改动并复测。',
      gates: '先在阶段决策中复核项目状态。',
      sample: (t.deviceUpdates?.length && deviceUpdateHold(t)?.detail) || '到样品验收登记当前规格的小批试产或量产确认结果。',
      technology: '回到技术与工艺，按当前规格复测所选路线。',
      team: '核对交付内容，处理团队待复核的关键任务。',
      supply: '回到资金试算，核对资源投入与付款条件。',
      sales: '核对试销口径、产品线净增和跨期资金，补测后再决定。',
      research: '复核本次选择条件与金字塔依据。',
    }[limit[0]],
    goOn: '重新核实项目条件后再评估投入。',
    halt: '未复核前暂缓新增投入。',
  }
}

// The free-text observation window is kept verbatim. A month and a day within it
// can describe the same use. Require distinct months or distinct calendar days.
function repeatedUsage(usage) {
  const months = new Set()
  const days = new Set()
  for (const { when } of usage) {
    const text = (when || '').normalize('NFKC').trim()
    const match =
      text.match(/^(\d{4})年\s*(\d{1,2})月(?:\s*(\d{1,2})日)?$/) ||
      text.match(/^(\d{4})[-./](\d{1,2})(?:[-./](\d{1,2}))?$/)
    if (!match) continue
    const [, year, month, day] = match
    const date = year + '-' + month.padStart(2, '0') + (day ? '-' + day.padStart(2, '0') : '')
    if (!landDate(date)) continue
    months.add(date.slice(0, 7))
    if (day) days.add(date)
    if (months.size > 1 || days.size > 1) return true
  }
  return false
}

// G0–G7 report the current evidence independently of the team's chosen stage.
function gateChecks(t, m, study) {
  const r = scopedSales(study, t, m.t)
  const j = judge(r || { ev: [] })
  const landscape = landscapeStatus(t, study)
  const sample = latestSample(t)
  const delivery = m.delivery || deliveryProfile({ t: m.t || study?.subject, q: m.q || study?.q || '' })
  const acceptance = sampleStatus(t, delivery)
  const definition = specStatus(t, m.connected || study?.device)
  const supply = supplyStatus(t, study)
  const aid = r?.kind === 'public' && aidReview(t, study)
  const needsSupply = !!aid || (!j.noncommercial && !delivery) || !!t.supply
  const row = (target, state) => ({ target, ...state })
  const test = (target, done, pass, gap, detail, blocked = false) => ({
    target,
    done: !!done,
    blocked: !!blocked,
    label: done ? pass : gap,
    detail,
  })
  const demand = j.items[0]
  const proof = r?.ev?.find((e) => e.kind === 'market' && e.via?.trim() && e.text?.trim())
  const opportunity =
    proof && !landscape.done && !t.landscape?.idea && (!t.landscape || landState(t,study).current.length === t.landscape.rows.length)
      ? test('market', true, '有市场线索', '', proof.id + ' · ' + proof.via + '，仍需验证具体问题。')
      : row('landscape', landscape)
  const technical = !definition.blocked && acceptance.done && acceptanceStages(delivery).includes(sample?.stage)
  const acceptanceDetail = acceptance.done && !technical
    ? '当前为' + sample.stage + '，请补充' + acceptance.nextStage + '验收。'
    : acceptance.detail
  const pilot = pilotEvidence(technical ? sample : null, delivery, needsSupply && supply)
  const sales = salesStatus(r, j, delivery?.trading, m.connected)
  // All delivery types require an accepted current version, even with just one trial stage.
  const awaitingVersion = (delivery || t.spec?.deviceVersion) && t.spec && t.samples?.length && !technical
  if (
    !j.noncommercial &&
    !j.sales.ledgerIssue &&
    !j.items.some((x) => x.tag === '有反证') &&
    (awaitingVersion || (technical && pilot.missingStage))
  ) {
    sales.target = 'sample'
    sales.label = acceptance.done ? '待验收' + acceptance.nextStage : acceptance.label
    sales.detail = acceptanceDetail
    sales.done = false
    sales.blocked ||= acceptance.blocked
  }
  const salesGroup = j.sales.group
  const usage = j.items[1].plus.filter(e=>e.kind==='use' && (r?.subject!=='service' ||
    (technical && saleDate(e.when,new Date().toLocaleDateString('sv-SE')) && e.when>=sample.date)))
  const business = { ...sales }
  if (sales.done && salesGroup) {
    const amount = salesGroup.total
    const attendance = r.subject === 'venue'
      ? ' 单，实际到访 ' + salesGroup.rows.reduce((n, b) => n + (b.passUses ? venuePassBalance(b).used : b.seats || 0), 0) + ' 人次'
      : r.subject === 'event'
      ? ' 单，实际到场 ' + salesGroup.rows.reduce((n, b) => n + (b.seats || 0), 0) + ' 人次'
      : r.device ? ' 单硬件，合计 ' + salesGroup.rows.reduce((n, b) => n + deviceUnits(b), 0) + ' 台'
      : r.enterprise ? ' 单 · ' + enterpriseSummary(salesGroup.rows) : r.kind === 'platform' ? ' 单' : ' 人'
    business.detail =
      salesGroup.period +
      ' · ' +
      salesGroup.independent +
      ' 批独立交付，交付未退 ' +
      amount.retained +
      attendance +
      '，结余 ' +
      saleMoney(amount.balance) +
      '。' +
      sales.detail
  }
  if (t.supply && !supply.done && !sales.blocked) {
    business.done = false
    business.blocked = !!(supply.stale || supply.blocked)
    business.target = 'supply'
    business.label = supply.label
    business.detail = supply.detail + ' ' + business.detail
  }
  const commercial = j.noncommercial
    ? test(
        'research',
        usage.length && j.items[1].tag === '有支持',
        '已有实际使用',
        '核对实际使用',
        j.items[1].why,
        j.items[1].tag === '有反证',
      )
    : business
  if (t.commercial && !j.noncommercial) {
    // The forecast explains what to check. Only the separate ledger can satisfy G4.
    const revision = trialRevision(t,r)
    commercial.detail += ' 原试算（待复核）　' + routeSummary(t.commercial) + '。' +
      (revision.text || routeExperiment(t.commercial).threshold)
  }
  const renewal = sales.blocked ? {} : j.renewal
  const launch = j.noncommercial
    ? test(
        'research',
        commercial.done && repeatedUsage(usage),
        '已记录多期使用',
        '待持续使用观察',
        '核对不同日期的实际使用、维护成本与使用者留存。请填写完整日期或不同月份，如 2026-10-04 或 2026年11月。',
        commercial.blocked,
      )
    : test(
        renewal.risk ? 'sales' : sales.target,
        sales.done && j.sales.crossDay && !renewal.risk,
        isSubscription(r) || r?.device?.mode === 'bundle' ? '已记录到期续费' : r?.device ? '已有跨日首次同步' : '已有跨日交付',
        renewal.risk ? '待核实同客续费' : '待跨期验证',
        renewal.risk || (sales.done
          ? '同期核对的正常价批次覆盖 ' +
              salesGroup.deliveryDays +
              (r.enterprise ? ' 个合同验收日' : r.device ? ' 个首次同步日' : r.kind === 'platform' ? ' 个实际交接日' : r.subject === 'venue' ? ' 个实际到访日期' : r.subject === 'event' ? ' 个实际到场日期' : ' 个交易日期') +
              (r.device ? '。核对激活和同步覆盖率，硬件加购不计会员续费。' : '。按渠道检查复购、退款与获客条件，跨日交付仅作持续性线索。')
          : sales.detail),
        sales.blocked || (!!renewal.risk && !renewal.pending),
      )
  if (renewal.coverage) launch.detail += ' ' + renewal.coverage
  const linked = autoDemand(t, r)
  const rows = [
    opportunity,
    test('research', demand.tag === '有支持', demand.tag, demand.tag, demand.why + (linked.states.length || linked.warning || linked.old ? ' ' + demandReading(linked) : ''), demand.tag === '有反证'),
    row('spec', definition),
    test(
      'sample',
      technical,
      '已验收',
      '待验证功能',
      acceptanceDetail,
      acceptance.blocked,
    ),
    commercial,
    test(
      pilot.target,
      pilot.done,
      delivery ? '试点已有依据' : '试产已有依据',
      delivery ? '待复核试点' : '待复核试产',
      pilot.detail,
      acceptance.blocked || (needsSupply && (supply.blocked || supply.stale)),
    ),
    launch,
  ]
  if (aid) {
    rows[4] = aid.service
    rows[6] = aid.launch
  }
  if (study?.subject === 'service' && sample) {
    // Changing the payer, rate or study kind cannot discharge same-version obligations.
    const debt = (study.batches || []).filter(b => b.sampleId === sample.id && (j.noncommercial || !r.batches.includes(b)))
      .reduce((n,b) => n + pendingOrders(b), 0)
    const outstanding = study.aid?.visits.filter(v => v.sampleId === sample.id && aidPending(v) &&
      (!aid || !aid.current(v))).length
    if (debt || outstanding) rows[4] = rows[6] = test('sales', false, '', '待履约',
      [debt && debt + ' 单已付款未交付', outstanding && outstanding + ' 单原条件服务待履约'].filter(Boolean).join('，') +
      '，请核对原服务单。', true)
  }
  if (j.noncommercial) {
    const adverse = j.items.find(x => x.tag === '有反证')
    const legacy = r.subject === 'service' && !aid && (r.aid || publicService(r.q, r.plan))
    const risk = adverse ? test('research', false, '', '复核反证', adverse.why, true)
      : legacy ? test('research', false, '', '核实公益服务条件',
        '请在验证条件选择公益服务，按适用版本补录服务、排班与经费。', true) : null
    if (risk && !rows[4].blocked) rows[4] = rows[6] = risk
    if (supply.blocked || supply.stale) {
      const problem = { ...supply, target: 'supply', blocked: true }
      if (!rows[4].blocked || (legacy && rows[4] === risk)) rows[4] = problem
      if (technical) rows[5] = problem
    }
  }
  if (t.technology?.selected) {
    const tech = technologyStatus(t, study)
    const proof = rows[3]
    rows[3] = {
      target: proof.blocked || tech.done || (awaitingVersion && (tech.stale || t.spec?.deviceVersion)) ? 'sample' : 'technology',
      done: proof.done && tech.done,
      blocked: !!(proof.blocked || tech.blocked || tech.stale),
      label: proof.blocked || tech.done ? proof.label : tech.label,
      detail: proof.detail + ' ' + tech.detail,
    }
  }
  if (definition.blocked) rows[3] = row('spec', definition)
  const upgrade = t.deviceUpdates?.length && deviceUpdateHold(t)
  if (upgrade) {
    for (const i of [3, 6]) if (rows[i].done) rows[i] = row('sample', upgrade)
  }
  const critical = t.team ? teamOpenTasks(t).filter((x) => x.critical) : []
  function checkTasks(stage) {
    const todo = critical.filter((x) => x.stage === stage)
    if (!todo.length) return
    const current = rows[stage]
    rows[stage] = {
      target: stage === 3 && acceptance.blocked ? 'sample' : 'team',
      done: false,
      blocked: true,
      label: todo.length + ' 项关键任务未结',
      detail: todo.map((x) => x.title + ' · ' + x.status).join('、') + '。' + current.detail,
    }
  }
  for (let i = 0; i < rows.length; i++) {
    checkTasks(i)
    const issue = trialLimit(t, i, study)
    if (issue && !rows[i].blocked) {
      rows[i] = test('gates', false, '', issue.blocked ? '实验待复核' : '实验待记录',
        issue.detail + ' ' + rows[i].detail, issue.blocked)
    }
  }
  const comparison = mixLimit(t)
  const trial = trialLimit(t, undefined, study)
  // G4 already describes a blocked ledger. Do not promote the same warning above
  // an earlier failed pilot or an outstanding review for the current version.
  const hold = !sales.blocked && recommendationHold(t, study)
  // Surface the actual blocker before a routine missing step, including on the dashboard.
  const requirements = [
    hold && { target: study?.pyramid && pyramidStale(study) ? 'research' : 'sales', blocked: true, detail: hold },
    renewal.risk && launch,
    ...rows,
    trial?.blocked && row('gates', trial),
    comparison && { target: 'design', blocked: !!t.comparison, detail: comparison.detail },
    trial && !trial.blocked && row('gates', trial),
  ].filter(Boolean)
  const next = requirements.find((x) => x.blocked) || requirements.find((x) => !x.done)
  const review = next
    ? (next.label ? next.label + ' · ' : '') + next.detail
    : '已记录各阶段的主要依据。复核资金压力、产能、持续交付与反例，并单独判断是否投入品类教育。'
  rows.push(
    test(
      next?.target || 'review',
      !next,
      '可提交扩张评审',
      '仍需复核',
      [review, next !== launch && renewal.coverage, !comparison && t.comparison && contribution(t)?.rows.join(' '),
        next?.target !== 'design' && comparison?.detail, relationFeedback(t,linked)].filter(Boolean).join(' '),
      next?.blocked,
    ),
  )
  checkTasks(7)
  return rows
}

function projectAssignment(t, r) {
  const s = gateSummary(t, r)
  return [
    s.name,
    gateStage(s.stage),
    s.decision,
    s.owner && '负责人 ' + s.owner,
    s.deadline && '截止 ' + s.deadline,
    s.next,
  ]
    .filter(Boolean)
    .join(' · ')
}
function projectGroups(rows) {
  // Use the saved lineage, never an editable name. Distinct projects can share a product.
  const groups = new Map()
  const byUid = new Map(rows.map((z) => [z.uid, z]))
  for (const z of rows) {
    let id = z.temp.familyId || z.temp.parentId || z.uid
    const seen = new Set([z.uid])
    while (!seen.has(id) && byUid.has(id)) {
      seen.add(id)
      const t = byUid.get(id).temp
      id = t.familyId || t.parentId || id
    }
    if (!groups.has(id)) groups.set(id, [])
    groups.get(id).push(z)
  }
  return [...groups.values()]
}
function dashboardEntry(z, today) {
  const t = z.temp,
    m = model(z.brief, z.choice, t),
    r = linkName(t)
  const s = gateSummary(t, r)
  const stages = gateChecks(t, m, r)
  const { checks, title } = developmentState(t, m, stages)
  const state = checks.gates
  const cards = t.gates?.cards || []
  const pending = cards.filter((c) => !c.result)
  const tasks = teamOpenTasks(t)
  const paused = state.blocked
  const late =
    !paused &&
    ((!state.done && s.deadline && s.deadline < today) ||
      [...pending, ...tasks].some((c) => c.deadline < today))
  const risk = stages[7].blocked ? stages[7] : Object.values(checks).find((x) => x.blocked || x.stale)
  const subject = s.name || m.name
  const search = norm(
    [
      subject,
      m.name,
      z.brief.q,
      s.owner,
      s.next,
      ...pending.map((c) => c.owner),
      ...tasks.flatMap((c) => [c.title, c.owner, c.reviewer]),
    ].join(' '),
  )
  return {
    z,
    m,
    s,
    subject,
    search,
    title,
    warning: risk?.detail,
    pending,
    tasks,
    flags: {
      late: !!late,
      risk: !!risk && !paused,
      paused,
      open: !paused && !state.done,
      done: state.done && !(risk && r?.subject==='service'),
      trial: pending.length > 0,
      tasks: tasks.length > 0,
      approval: tasks.some((x) => x.status === '待复核'),
    },
  }
}
function projectDashboard() {
  const today = dayR()
  const groups = projectGroups(projects).map((group) => group.map((z) => dashboardEntry(z, today)))
  const filters = [
    ['', '全部状态'],
    ['open', '进行中'],
    ['late', '有逾期'],
    ['risk', '有风险'],
    ['trial', '实验待记录'],
    ['tasks', '任务待办'],
    ['approval', '交付待复核'],
    ['paused', '搁置或终止'],
    ['done', '完成一轮评审'],
  ]
  modal(
    '项目总览',
    `<div class="projectBoard"><div class="rdHead">
    <div><strong>${groups.length} 个项目 · ${projects.length} 份方案</strong>
    <p class="rdNote">同一项目按版本归组，优先显示最近保存的匹配方案。评审和实验按版本记录。</p></div>
    <button class="outlined" id="openCurrentProject">评审当前方案 →</button></div>
    <div class="projectTools">
      <input type="search" id="projectQuery" aria-label="搜索项目、方案或负责人" placeholder="搜索项目、方案或负责人">
      <select id="projectFilter" aria-label="项目状态">${option(filters, '')}</select>
      <select id="projectStage" aria-label="项目阶段">${option([['', '全部阶段'], ...gateNames.map((_, i) => [i, gateStage(i)])], '')}</select>
    </div><div id="projectList" aria-live="polite"></div></div>`,
  )
  function render() {
    const key = norm($('projectQuery').value)
    const state = $('projectFilter').value
    const stage = $('projectStage').value
    $('projectList').innerHTML =
      groups
        .map((group) => {
          const hit = group.find(
            (a) =>
              (!key || a.search.includes(key)) &&
              (!state || a.flags[state]) &&
              (!stage || String(a.s.stage) === stage),
          )
          if (!hit) return ''
          const { z, s, m, flags, pending, subject, title, warning, tasks } = hit
          const others = group.filter((x) => x !== hit)
          return `<section class="projectEntry">
        <div class="projectBrief"><div>
          <span class="stageTitle">${gateStage(s.stage)}</span>
          <small>　${safe(s.decision)}${flags.risk ? ' · <b class="risk">有风险</b>' : ''}</small>
          <h4>${safe(subject)}</h4>
          <small>${safe(m.name === subject ? z.brief.q : m.name)} · ${safe(z.date)}</small>
        </div><div>
          <b>${safe(s.owner || '待分配')}</b>　<small class="${flags.late ? 'late' : ''}">${safe(s.deadline || '期限待定')}${flags.late ? ' · 有逾期' : ''}</small>
          <div>${safe(s.next || title)}</div>
          ${s.next && s.next !== title ? '<div class="rdNote">' + safe(title) + '</div>' : ''}
          ${pending.length ? '<div class="rdNote">实验待记录 ' + pending.length + ' 项 · 最近截止 ' + safe(pending.map((c) => c.deadline).sort()[0]) + '</div>' : ''}
          ${tasks.length ? labButton('collaborate', '协作待办 ' + tasks.length + ' · 待复核 ' + tasks.filter((x) => x.status === '待复核').length + ' →', 'linkbtn', z.uid) : ''}
        </div><div class="rdActions">${labButton('stage', '阶段决策', 'outlined', z.uid)}${labButton('progress', '研发评审', 'linkbtn', z.uid)}</div></div>
        ${flags.risk ? '<p class="rdNote">' + safe(warning) + '</p>' : ''}
        ${
          others.length
            ? `<details><summary>同项目的其他方案 · ${others.length}</summary>${others
                .map(
                  (a) => `<div class="rdRow">
          <div>${safe(a.m.name)} · ${safe(a.z.date)}<br><small>${safe(projectAssignment(a.z.temp, linkName(a.z.temp)))}</small></div>
          <div class="rdActions">${labButton('load', '打开方案', 'linkbtn', a.z.uid)}${labButton('stage', '阶段决策', 'linkbtn', a.z.uid)}</div></div>`,
                )
                .join('')}</details>`
            : ''
        }
      </section>`
        })
        .join('') ||
      '<p class="rdNote">' +
        (groups.length
          ? '没有符合条件的项目。'
          : '在方案中保存一次研究、任务书或阶段安排，项目就会出现在这里。') +
        '</p>'
  }
  $('projectQuery').oninput = render
  $('projectStage').onchange = render
  $('projectFilter').onchange = render
  $('openCurrentProject').onclick = () => {
    $('modal').close()
    if ($('idea').value.trim() && norm($('idea').value) !== norm(brief.q)) runLab(false)
    switchDevelopment('gates')
  }
  render()
}
