// The last append-only review determines the team's current stage. A review
// records what the team saw, never changes the underlying evidence or accounts.
const gateNames = [
  '机会发现',
  '需求验证',
  '产品定义',
  '技术验证',
  '商业验证',
  '试产与试点验证',
  '上市验证',
  '扩张决策',
]
const gateChoices = ['继续投入', '修改复测', '暂时搁置', '终止项目']
const gateOutcomes = ['达标', '未达标', '无法判断']
const gatePlanFields = ['hypothesis', 'method', 'metric', 'threshold']
const gateStage = (n) => 'G' + n + ' ' + gateNames[n]
const gatePaused = (decision) => decision === '暂时搁置' || decision === '终止项目'
const gateDate = (s) =>
  typeof s === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s

function gateSummary(t, r) {
  const g = t.gates,
    latest = g?.history.at(-1)
  return {
    name: g?.name || t.name || r?.title || '',
    owner: g?.owner ?? t.spec?.owner ?? '',
    deadline: g?.deadline ?? (gateDate(t.spec?.deadline) ? t.spec.deadline : ''),
    next: g?.next || '',
    stage: latest?.to ?? 0,
    decision: latest?.decision || '待评审',
  }
}
function gateCarry(t) {
  if (!t.gates) return undefined
  const { name, owner } = t.gates
  return { name, owner, deadline: '', next: '', history: [], cards: [] }
}
// These decisions and their expansion trials are scoped to one accepted pilot.
function versionedReview(r) {
  return !!r?.enterprise || (r?.subject === 'service' && ['public', 'business'].includes(r.kind))
}
function decisionRule(r) {
  if (r?.enterprise) return enterpriseRule(r)
  if (r?.subject !== 'service') return ''
  return r.kind === 'public' ? aidRule(r) : serviceRule(r)
}
function gatesStatus(t, r, checks) {
  const { stage, decision, next } = gateSummary(t, r)
  const approved = t.gates?.history.at(-1)?.stage === 7 && decision === '继续投入'
  // Signed decisions stay in history. Changed evidence can invalidate their use today.
  if (approved) {
    const current = (checks || gateChecks(t, {t:r?.subject}, r))[7]
    const signed = t.gates.history.at(-1)
    if (current.done && (versionedReview(r) || signed.contractRule) &&
        (signed.integrationId !== latestSample(t)?.id || signed.contractRule !== decisionRule(r))) {
      const changed = r?.subject === 'service' ? '服务版本或资助条件' : '集成版本或合同条件'
      return { label:'原评审待复核', detail:changed + '已变化，请按本版证据重新签署 G7。', done:false, blocked:false, stale:true }
    }
    if (!current.done) return {label:'原评审待复核', detail:current.detail, done:false, blocked:false, stale:true}
  }
  const done = approved
  return {
    label: done ? '已完成一轮评审' : gateStage(stage) + ' · ' + decision,
    detail:
      next || (gatePaused(decision) ? '暂缓新增投入，恢复前请先复核条件。' : '请确定负责人和下一步行动。'),
    done,
    blocked: gatePaused(decision),
  }
}
function sameGatePlan(a, b) {
  return a.stage === b.stage && gatePlanFields.every((key) => a[key] === b[key])
}
function unresolvedTrial(card) {
  return card.result && card.result.outcome !== '达标' && !card.resolution
}
function gateOutcome(card) {
  const closed = card.resolution
  return (card.result?.outcome || '待记录') + (closed ? ' · 已结案（复测实验 ' + (closed.retestIndex + 1) + '）' : '')
}
// Cards are append-only within one design. A later pass is evidence for a review,
// never an automatic replacement for the original result.
function passingRetest(original, candidate) {
  return (
    candidate?.result?.outcome === '达标' &&
    original.date <= original.result.date &&
    original.result.date <= candidate.date &&
    candidate.date <= candidate.result.date &&
    sameGatePlan(original, candidate)
  )
}
function availableRetests(cards, i) {
  const used = new Set(cards.map((card) => card.resolution?.retestIndex))
  return cards.flatMap((card, j) =>
    j > i && !used.has(j) && passingRetest(cards[i], card) ? [j] : [],
  )
}
function validGates(g) {
  if (g === undefined) return true
  const text = (s, n = 800, optional = false) =>
    typeof s === 'string' && s.length <= n && (optional || !!s.trim())
  const stage = (n) => Number.isInteger(n) && n >= 0 && n < gateNames.length
  const assignment = (x, optional = false) =>
    text(x.owner, 100, optional) &&
    text(x.next, 500, optional) &&
    (gateDate(x.deadline) || (optional && x.deadline === ''))
  if (
    !g ||
    !text(g.name, 120) ||
    !assignment(g, true) ||
    !Array.isArray(g.history) ||
    !Array.isArray(g.cards)
  )
    return false
  for (const c of g.cards) {
    if (
      !c ||
      !stage(c.stage) ||
      (c.integrationId !== undefined && !text(c.integrationId, 64)) ||
      (c.reviews !== undefined && (!Array.isArray(c.reviews) || c.stage !== 7 || c.result?.outcome !== '达标' ||
        !c.reviews.every(x => x && text(x.integrationId, 64) && text(x.version, 240) &&
          text(x.reviewer, 100) && text(x.evidence) && gateDate(x.date)))) ||
      !gateDate(c.date) ||
      !text(c.owner, 100) ||
      !gateDate(c.deadline) ||
      !gatePlanFields.every((k) => text(c[k]))
    )
      return false
    const a = c.result
    if (
      a !== undefined &&
      (!a || !gateDate(a.date) || !text(a.actual) || !text(a.evidence) || !gateOutcomes.includes(a.outcome))
    )
      return false
  }
  // Validate references only once every card and its dates have been parsed.
  const used = new Set()
  for (const [i, card] of g.cards.entries()) {
    const review = card.resolution
    if (review === undefined) continue
    if (!card.result || card.result.outcome === '达标' || !review) return false
    if (!gateDate(review.date) || !text(review.reviewer, 100) || !text(review.reason)) return false
    const index = review.retestIndex
    if (!Number.isInteger(index) || index <= i || used.has(index)) return false
    const pass = g.cards[index]
    if (!passingRetest(card, pass) || review.date < pass.result.date) return false
    used.add(index)
  }
  let current = 0,
    paused = false
  for (const d of g.history) {
    if (
      !d ||
      !stage(d.to) ||
      (d.integrationId !== undefined && !text(d.integrationId, 64)) ||
      (d.contractRule !== undefined && !text(d.contractRule, 40000)) ||
      d.stage !== current ||
      !gateDate(d.date) ||
      !text(d.reason) ||
      !assignment(d, d.decision === '终止项目') ||
      !text(d.owner, 100) ||
      !text(d.snapshot, 4000) ||
      typeof d.risk !== 'boolean'
    )
      return false
    if (paused) {
      if (d.decision !== '恢复项目' || d.to !== current) return false
    } else if (d.decision === '回到前阶') {
      if (d.to >= current) return false
    } else if (
      !gateChoices.includes(d.decision) ||
      d.to !== (d.decision === '继续投入' ? Math.min(7, current + 1) : current)
    )
      return false
    current = d.to
    paused = gatePaused(d.decision)
  }
  return true
}

function gateSnapshot(checks, stage, cards) {
  const current = checks[stage]
  const gaps = checks.slice(0, stage).flatMap((c, i) => (!c.done || c.blocked ? [gateStage(i)] : []))
  const experiments = cards.flatMap((c, i) =>
    c.stage === stage ? ['实验 ' + (i + 1) + ' · ' + gateOutcome(c)] : [],
  )
  const warnings = [
    (!current.done || current.blocked) && '本阶段仍需核对「' + current.label + '」',
    gaps.length && '前序待复核阶段包括 ' + gaps.join('、'),
    cards.some((c) => c.stage === stage && (!c.result || unresolvedTrial(c))) && '本阶段有实验待记录或未确认达标',
  ].filter(Boolean)
  const summary = [
    current.label + ' · ' + current.detail,
    gaps.length && '前序待核对　' + gaps.join('、'),
    experiments.length && experiments.join('，'),
  ]
    .filter(Boolean)
    .join('\n')
  return {
    risk: warnings.length > 0,
    warning: warnings.join('。') + '。',
    snapshot: summary.length > 4000 ? summary.slice(0, 3999) + '…' : summary,
  }
}
function reviewEntry(d) {
  return [
    d.date +
      '　' +
      gateStage(d.stage) +
      ' · ' +
      d.decision +
      (d.to === d.stage ? '' : ' → ' + gateStage(d.to)),
    '理由　' + d.reason,
    '负责人　' + d.owner,
    d.next && '下一步　' + d.next,
    d.deadline && '截止　' + d.deadline,
    '评审时的证据摘要' + (d.risk ? ' · 存在风险或缺口' : '') + '\n' + d.snapshot,
  ].filter(Boolean)
}
function gateCardLines(c, index) {
  const a = c.result
  const review = c.resolution
  return [
    '实验 ' + (index + 1) + ' · ' + gateStage(c.stage) + ' · ' + gateOutcome(c),
    c.date + ' 计划　' + c.owner + '　截止 ' + c.deadline,
    '假设　' + c.hypothesis,
    '方法　' + c.method,
    '指标　' + c.metric,
    '通过条件　' + c.threshold,
    ...(a ? [a.date + ' 实测　' + a.actual, '依据　' + a.evidence] : []),
    ...(c.reviews || []).map(x => x.date + ' 换版复核　' + x.version + ' · ' + x.reviewer + ' · ' + x.evidence),
    ...(review ? [review.date + ' 复核人　' + review.reviewer, '结案理由　' + review.reason] : []),
  ]
}
function gatesText(t, m, r) {
  const g = t.gates
  if (!g) return ''
  const s = gateSummary(t, r)
  const checks = gateChecks(t, m, r)
  const state = gatesStatus(t, r, checks)
  const check = checks[s.stage]
  return [
    '## 阶段评审 · ' + s.name,
    '团队进度　' + state.label,
    '当前证据　' + check.label + ' · ' + check.detail,
    '负责人　' + (s.owner || '待分配') + '　截止 ' + (s.deadline || '待定'),
    s.next && '下一步　' + s.next,
    '评审与实验均由团队填写。历史判断仅对应当时的记录，不代替样品验收或试销实账。',
    g.history.length && '### 决策历史',
    ...g.history.map((d) => reviewEntry(d).join('\n')),
    g.cards.length && '### 实验计划与结果',
    ...g.cards.map((c, i) => gateCardLines(c, i).join('\n')),
  ]
    .filter(Boolean)
    .join('\n\n')
}

function gateButton(action, label, cls = 'outlined', index = '') {
  return `<button type="button" class="${cls}" data-gate="${action}" data-index="${index}">${label}</button>`
}
function gatesPanel(t, m, r) {
  const s = gateSummary(t, r),
    checks = gateChecks(t, m, r),
    state = gatesStatus(t, r, checks),
    paused = gatePaused(s.decision),
    current = checks[s.stage]
  const { cards = [], history = [] } = t.gates || {}
  const { risk, warning } = gateSnapshot(checks, s.stage, cards)
  const automatic = !paused && suggestedExperiment(t,m,r)
  const stageLinks = checks
    .map(
      (c, i) => `<li><button type="button" data-rd="${safe(c.target)}" data-stage="${i}"
      ${i === s.stage ? 'aria-current="step"' : ''} title="${safe(c.label + ' · ' + c.detail)}">
      <span>G${i}　${c.blocked ? '风险' : c.done ? '已记录' : '待核'}</span>${gateNames[i]}</button></li>`,
    )
    .join('')
  const cardList = cards
    .map((c, i) => {
      const lines = gateCardLines(c, i)
      let action = ''
      if (!paused && versionedReview(r) && needsTrialReview(t, c))
        action = gateButton('verifyVersion', '复核新版实验', 'outlined', i)
      if (!paused && !c.result) action = gateButton('result', '记录结果', 'outlined', i)
      if (!paused && unresolvedTrial(c)) {
        action = availableRetests(cards, i).length
          ? gateButton('resolve', '复核结案', 'primary', i)
          : gateButton('retest', '同条件复测', 'outlined', i)
      }
      return `<div class="rdRow" data-trial="${i}" tabindex="-1"><div><b>${safe(lines[0])}</b><p>${safe(c.hypothesis)}</p>
      <p class="rdNote">${safe(lines[1])}</p><details><summary>方法与通过条件${c.result ? '、实测结果' : ''}${c.resolution ? '与复核记录' : ''}</summary>
      <p class="gateReading">${safe(lines.slice(3).join('\n'))}</p></details></div>${action}</div>`
    })
    .reverse()
    .join('')
  const log = history
    .map((d) => {
      const lines = reviewEntry(d)
      return `<details class="gateHistory"><summary>${safe(lines[0])}</summary>
      <p class="gateReading">${safe(lines.slice(1).join('\n'))}</p></details>`
    })
    .reverse()
    .join('')
  return `<div class="rdHead"><div><h3>${safe(s.name || m.name)}</h3>
    <p>负责人　${safe(s.owner || '待分配')}　截止　${safe(s.deadline || '待定')}</p>
    ${s.next ? '<p>下一步　' + safe(s.next) + '</p>' : ''}</div>
    ${gateButton('project', t.gates ? '编辑项目' : '设置项目')}</div>
    <ol class="gatePath">${stageLinks}</ol>
    <div class="rdSection"><div class="rdHead"><div><h4>${gateStage(s.stage)} · 团队评审</h4>
    <p>本阶段依据　${safe(current.label)} · ${safe(current.detail)}</p>
    <p class="rdNote">上方各阶段可查看对应资料。调整团队进度不会改变实测判断。</p></div>
    <div class="rdActions">
      ${paused ? gateButton('resume', '恢复项目', 'primary') : gateButton('decide', state.done ? '再次评审' : '记录决策', 'primary')}
      ${!paused && s.stage > 0 ? gateButton('back', '回到前阶', 'linkbtn') : ''}
      ${rdButton(current.target, '核对依据 →')}</div></div>
      ${risk ? '<p class="gateWarning">' + safe(warning) + '</p>' : ''}
    </div>
    <div class="rdActions">${rdButton('team', '分派任务与复核 →')}${rdButton('assets', '沉淀经验与教训 →')}</div>
    <div class="rdSection" id="gateExperiments"><div class="rdHead"><div><h4>实验卡 · ${cards.length}</h4>
      <p>先约定指标和通过条件，再分开记录实测与来源。</p></div>
      ${!paused ? gateButton('plan', '＋ 制定实验') : ''}</div>
      ${automatic ? `<div class="relationGuide"><b>自动关联 · ${gateStage(automatic.stage)} · 草稿</b>
        <p>${safe(automatic.hypothesis || '采用后请补充要验证的假设。')}</p><p>${safe(automatic.method)}</p>
        <p>观察　${safe(automatic.metric)}</p>
        ${gateButton('autoPlan', '采用实验草稿', 'outlined')}</div>` : ''}
      ${cards.length ? '<div class="rdList">' + cardList + '</div>' : ''}</div>
    <div class="rdSection"><h4>决策历史 · ${history.length}</h4>
      ${log || '<p class="rdNote">记录第一项决策时，会同时留下当时的依据与风险。</p>'}</div>`
}

function gateForm(title, body, button, apply) {
  const context = temp
  modal(
    title,
    `<form id="gateForm" class="rdForm">${body}
    <div role="alert" class="rdError"></div>
    <div class="rdActions"><button type="submit" class="primary">${button}</button>
    ${labButton('cancel', '取消', 'outlined')}</div></form>`,
  )
  const f = $('gateForm')
  f.onsubmit = (e) => {
    e.preventDefault()
    const error = f.querySelector('.rdError')
    if (context !== temp) return (error.textContent = '当前方案已更新，请重新打开表单。')
    const values = Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, v.trim()]))
    const gates = apply(values)
    if (!validGates(gates))
      return (error.textContent = '请填写有效的日期与非空内容，核对项目、评审和实验信息。')
    commitRD({ gates }, '已保存 · ' + title)
  }
  return f
}
function gateArea(key, title, hint, value = '', max = 800, required = true) {
  return `<label>${title}<textarea name="${key}" maxlength="${max}" rows="2" placeholder="${safe(hint)}" ${required ? 'required' : ''}>${safe(value)}</textarea></label>`
}
function gateAssignment(g, required = true) {
  return `<div class="fields"><label>负责人<input name="owner" maxlength="100" value="${safe(g.owner)}" required></label>
    <label>截止日期<input type="date" name="deadline" value="${safe(g.deadline)}" ${required ? 'required' : ''}></label></div>`
}
function gateSelect(k, title, items, current) {
  return `<label>${title}<select name="${k}">${option(
    items.map((s, i) => [k === 'stage' || k === 'to' ? i : s, s]),
    current,
  )}</select></label>`
}
function gateProjectForm(g) {
  gateForm(
    '项目设置',
    `<label>项目名<input required name="name" maxlength="120" value="${safe(g.name)}"></label>
    ${gateAssignment(g, false)}
    ${gateArea('next', '下一步行动', '例如在两处办公楼招募试用者', g.next, 500, false)}`,
    '保存项目',
    (v) => ({ ...g, ...v }),
  )
}
function gateDecisionForm(op, g, s, m, r) {
  const stage = s.stage
  const { snapshot, risk } = gateSnapshot(gateChecks(temp, m, r), stage, g.cards)
  const review = op === 'decide'
  const title = review ? '记录决策' : op === 'back' ? '回到前阶' : '恢复项目'
  const choices = review
    ? gateSelect('decision', '本次决策', gateChoices, risk ? '修改复测' : '继续投入')
    : op === 'back'
      ? gateSelect(
          'to',
          '回到哪个阶段',
          gateNames.slice(0, stage).map((_, i) => gateStage(i)),
          stage - 1,
        )
      : ''
  const form = gateForm(
    title,
    `
    <div><b>${gateStage(stage)} · 当前依据</b><p class="gateReading rdNote">${safe(snapshot)}</p></div>
    ${choices}<p id="gateEffect" class="rdNote"></p>
    ${risk && review ? '<div class="gateWarning" id="gateAck"><label><input type="checkbox" name="ack"> 我已核对证据缺口与风险。继续投入只代表团队决定。</label></div>' : ''}
    ${gateArea('reason', '判断理由与分歧', '哪些证据支持这项决定，还存在哪些风险？')}
    ${gateAssignment(g)}
    ${gateArea('next', '下一步行动', '具体动作、范围和预算边界', g.next, 500)}
    <small class="rdNote">决策将作为历史记录保留，后续变更请另做一次评审。</small>`,
    review ? '保存决策' : '确认' + title,
    (v) => {
      const { owner, deadline, next } = v,
        decision = review ? v.decision : title
      const to = op === 'back' ? Number(v.to) : decision === '继续投入' ? Math.min(stage + 1, 7) : stage
      const contractRule = stage === 7 && decisionRule(r)
      const entry = {
        ...(contractRule && latestSample(temp) && { integrationId: latestSample(temp).id, contractRule }),
        stage,
        to,
        decision,
        owner,
        deadline,
        next,
        reason: v.reason,
        date: dayR(),
        snapshot,
        risk,
      }
      return { ...g, owner, deadline, next, history: [...g.history, entry] }
    },
  )
  function preview() {
    const decision = review ? form.elements.decision.value : title
    const go = decision === '继续投入'
    if ($('gateAck')) {
      $('gateAck').hidden = !go
      form.elements.ack.required = go
    }
    const stop = decision === '终止项目'
    form.elements.deadline.required = form.elements.next.required = !stop
    $('gateEffect').textContent = go
      ? stage === 7
        ? '完成本轮评审。新一轮投入仍需核实资金、产能及真实交付。'
        : '团队进度将进入 ' + gateStage(stage + 1) + '。'
      : op === 'back'
        ? '仅调整项目进度。已登记的样品、试销与评审历史都会保留。'
        : stop
          ? '项目将停止推进。下一步与期限可留空，可从历史恢复项目。'
          : decision === '暂时搁置'
            ? '暂停推进，请约定复核日期及恢复条件。'
            : '在 ' + gateStage(stage) + ' 继续工作。'
  }
  form.onchange = preview
  preview()
}
function gatePlanForm(g, stage, draft = {}) {
  gateForm(
    '制定实验',
    `
    <p class="rdNote">计划保存后锁定测试条件。需要更换指标时新建实验，保留原始约定。</p>
    ${gateSelect(
      'stage',
      '关联阶段',
      gateNames.map((_, i) => gateStage(i)),
      stage,
    )}
    ${gateArea('hypothesis', '要验证的假设', '谁会在什么情境下改变原来的做法？', draft.hypothesis)}
    ${gateArea('method', '测试方法', '招募范围、对照版本与条件', draft.method)}
    <div class="fields">
    ${gateArea('metric', '观察指标', '定义分母、单位和观察周期', draft.metric)}
    ${gateArea('threshold', '通过条件', '什么结果支持继续，什么结果应停止？', draft.threshold)}</div>
    ${gateAssignment(g)}`,
    '保存实验计划',
    (v) => ({ ...g, cards: [...g.cards, { ...v, stage: Number(v.stage), date: dayR() }] }),
  )
}
function gateResultForm(g, i) {
  const card = g.cards[i]
  if (!card || card.result) return
  gateForm(
    '记录实验结果',
    `
    <p class="gateReading">${safe(gateCardLines(card, i).join('\n'))}</p>
    ${gateArea('actual', '实际结果', '按原指标记录结果，包括未达标、未完成与反例')}
    ${gateArea('evidence', '证据与来源', '记录编号、观察时间、样本与限制')}
    ${gateSelect('outcome', '团队判断', gateOutcomes, '无法判断')}
    <p class="rdNote">结果仅随评审归档。请在对应的需求、样品或试销页面分别核实原始数据。</p>`,
    '保存结果',
    (v) => {
      const cards = g.cards.slice()
      const sample = card.stage === 7 && versionedReview(linkName(temp)) && currentSaleSample(temp)
      cards[i] = { ...card, ...(sample && { integrationId: sample.id }), result: { ...v, date: dayR() } }
      return { ...g, cards }
    },
  )
}
function gateRetestForm(g, i) {
  const card = g.cards[i]
  if (!card || !unresolvedTrial(card)) return
  const { stage, hypothesis, method, metric, threshold } = card
  gateForm(
    '同条件复测',
    `<p class="gateReading">${safe(gateCardLines(card, i).join('\n'))}</p>
    <p class="rdNote">新实验沿用原阶段、假设、方法、指标和通过条件。达标后请回到实验 ${i + 1} 复核结案。</p>
    ${gateAssignment({ owner: card.owner, deadline: g.deadline || card.deadline })}`,
    '保存复测计划',
    ({ owner, deadline }) => {
      const plan = { stage, hypothesis, method, metric, threshold, owner, deadline, date: dayR() }
      return { ...g, cards: [...g.cards, plan] }
    },
  )
}
function gateResolveForm(g, i) {
  const card = g.cards[i]
  if (!card || !unresolvedTrial(card)) return
  const candidates = availableRetests(g.cards, i)
  if (!candidates.length) return
  const choices = candidates.map((j) => [j, '实验 ' + (j + 1) + ' · ' + g.cards[j].result.date])
  if (choices.length > 1) choices.unshift(['', '选择同条件达标的复测'])
  const form = gateForm(
    '复核结案',
    `<p class="gateReading">${safe(gateCardLines(card, i).join('\n'))}</p>
    <label>达标复测<select name="retestIndex" required>${option(choices, '')}</select></label>
    <p class="gateReading" id="retestProof"></p>
    <label>复核人<input name="reviewer" maxlength="100" required></label>
    ${gateArea('reason', '结案理由', '核对测试条件与复测依据，说明原问题如何解决')}
    <p class="rdNote">仅解除实验 ${i + 1} 的风险。两次实测和原评审历史都会保留，所选复测不能重复用于结案。</p>`,
    '确认结案',
    ({ retestIndex, reviewer, reason }) => {
      const cards = g.cards.slice()
      cards[i] = { ...card, resolution: { retestIndex: Number(retestIndex), reviewer, reason, date: dayR() } }
      return { ...g, cards }
    },
  )
  const select = form.elements.retestIndex
  function showProof() {
    const result = g.cards[select.value]?.result
    $('retestProof').textContent = result ? '复测结果　' + result.actual + '\n依据　' + result.evidence : ''
  }
  select.onchange = showProof
  showProof()
}
if (typeof document !== 'undefined')
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-gate]')
    if (!b || b.disabled) return
    const op = b.dataset.gate
    const m = model(brief, choice, temp),
      r = linkName(temp),
      s = gateSummary(temp, r)
    const g = temp.gates || {
      name: (s.name || m.name).trim().slice(0, 120),
      owner: s.owner.slice(0, 100),
      next: '',
      deadline: s.deadline,
      history: [],
      cards: [],
    }
    const paused = gatePaused(s.decision)
    if (op === 'project') return gateProjectForm(g)
    if (paused && op !== 'resume') return toast('请先恢复项目再制定实验')
    if (op === 'verifyVersion') {
      const i = Number(b.dataset.index)
      const card = g.cards[i]
      const sample = currentSaleSample(temp)
      if (!versionedReview(r) || !sample || !needsTrialReview(temp, card)) return
      return gateForm('复核新版实验',
        '<p class="rdNote">' + safe(sample.name + ' · ' + (sample.integration || sample.change)) + '</p>' +
        '<p>' + safe(card.hypothesis + ' · ' + card.threshold) + '</p>' +
        gateArea('reviewer', '复核人', '负责复核新版的人员', '', 100) +
        gateArea('evidence', '新版实测与复核凭证', '核实新版符合原条件。未达标请另建实验记录风险。'),
        '确认本版达标', v => {
          const cards = g.cards.slice()
          const review = { ...v, integrationId: sample.id, version: sample.name, date: dayR() }
          cards[i] = { ...card, reviews: [...(card.reviews || []), review] }
          return { ...g, cards }
        })
    }
    if (op === 'result') return gateResultForm(g, Number(b.dataset.index))
    if (op === 'retest') return gateRetestForm(g, Number(b.dataset.index))
    if (op === 'resolve') return gateResolveForm(g, Number(b.dataset.index))
    if (op === 'autoPlan' || (op === 'contribution' && temp.comparison)) {
      const draft = op === 'autoPlan' ? suggestedExperiment(temp,m,r) : nextExperiment(temp,m,autoDemand(temp,r))
      if (!draft) return
      switchDevelopment('gates')
      return gatePlanForm(g, draft.stage, draft)
    }
    if (op === 'relation') {
      const x = r?.relations?.find(x => x.id === b.dataset.index)
      if (!x) return
      const row = relationState(r, x)
      if (row.stale) return toast('先核对引用再制定实验')
      const draft = relationExperiment(row)
      switchDevelopment('gates')
      return gatePlanForm(g, draft.stage, draft)
    }
    if (op === 'plan') return gatePlanForm(g, s.stage)
    if (op === 'decide' || (op === 'resume' && paused) || (op === 'back' && s.stage > 0))
      gateDecisionForm(op, g, s, m, r)
  })
