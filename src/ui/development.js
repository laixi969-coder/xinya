// The plan owns design, spec and category revisions. Trading evidence stays with its linked study.
let rdView = 'design'
const rdSections = {
  design: '方案推演',
  landscape: '品类研究',
  technology: '技术与工艺',
  spec: '研发任务书',
  sample: '样品验收',
  supply: '供应链与资金',
  sales: '试销台账',
  category: '品类开创',
  review: '研发评审',
  gates: '阶段决策',
  team: '团队协作',
  assets: '创新资产库',
}
function developmentSections(m) {
  if (m.publicService) return {...rdSections,sample:'试点验收',sales:'公益服务台账',supply:'排班与经费'}
  return m.delivery ? { ...rdSections, sample: '试点验收', supply: '容量与资金' } : rdSections
}
function developmentState(t, m, stages) {
  const study = linkName(t)
  const r = scopedSales(study, t, m.t)
  const j = judge(r || { ev: [], user: m.user, scene: m.scene, alt: m.old, title: m.name })
  const need = j.items[0]
  const checks = {
    landscape: landscapeStatus(t, study),
    research: {
      label: need.tag,
      detail: need.why,
      done: need.tag === '有支持',
      blocked: need.tag === '有反证',
    },
    technology: technologyStatus(t, study),
    spec: specStatus(t, m.connected),
    sample: sampleStatus(t, m.delivery),
    supply: supplyStatus(t, study),
    sales: salesStatus(r, j, m.delivery?.trading, m.connected),
    category: categoryStatus(t),
    gates: gatesStatus(t, study, stages),
    team: teamStatus(t, study),
    assets: assetsStatus(t, study),
  }
  if (study?.kind === 'public') checks.sales = aidReview(t, study).service
  const { research, spec, sample, sales } = checks
  // Category work is optional. A stronger name cannot offset a failed sample or a losing order.
  function next() {
    const limit = investmentLimit(t, study, { includePending: sales.done })
    if (limit && gatePaused(limit[1])) return limit
    if (r?.enterprise && !enterpriseRule(r) && study.batches?.length) return [sales.target, sales.title, sales.detail]
    if (research.blocked) return ['research', '暂停当前需求假设', j.items[0].why]
    if (spec.blocked) return ['spec', spec.label, spec.detail]
    if (sample.blocked) return ['sample', m.delivery ? '先整改试点问题' : '先整改样品', sample.detail]
    const pilot = sample.done && m.delivery && pilotEvidence(latestSample(t), m.delivery)
    const needsVersion = r?.saleRestriction && (!r.batches.length || pilot?.missingStage)
    const acceptance = [
      'sample',
      sample.title || '按当前任务书验收' + (m.delivery ? sample.nextStage : '样品'),
      sample.detail,
    ]
    const saleStep = [sales.target, sales.title, sales.detail]
    // Switching versions archives current orders. Resolve actual ledger problems first.
    if (j.noncommercial && study?.subject === 'service' && sample.done) {
      const steps = stages || gateChecks(t, m, study)
      const review = steps[7]
      if (review.blocked || (review.target === 'research' && !review.done)) {
        const reason = steps.find(x => x.blocked && x.target === review.target)
        return [review.target, reason?.label || review.label, review.detail]
      }
      if (study.kind === 'public' && !checks.supply.done)
        return ['supply', checks.supply.label, checks.supply.detail]
      if (study.kind === 'public' && review.target === 'sales' && !review.done) {
        const issue = steps[4].done ? steps[6] : steps[4]
        return ['sales', issue.label, issue.detail]
      }
    }
    if (sales.blocked && (j.sales.ledgerIssue || j.items.some((x) => x.tag === '有反证'))) return saleStep
    // A route that cites the old version can only be retested against the new one.
    if (t.spec && !sample.done && t.samples?.length &&
        (t.spec.deviceVersion || (m.delivery && checks.technology.stale)))
      return acceptance
    if (sales.blocked) {
      if (!needsVersion && !r?.trialPeriods?.restriction) return saleStep
      if (limit && limit[0] !== 'sales') return limit
      if (r.trialPeriods?.restriction) return saleStep
    } else {
      if (limit) return limit
      if (!research.done) return ['research', '先核实用户付出的代价', j.what]
    }
    const mix = t.comparison && mixLimit(t)
    if (mix) return ['design', mix.title, mix.detail]
    if (!spec.done) return ['spec', '把承诺写成验收标准', spec.detail]
    if (!sample.done) return acceptance
    if (t.technology?.selected && !checks.technology.done)
      return ['technology', '先验证选定的技术路线', checks.technology.detail]
    if (pilot?.missingStage) return ['sample', '登记' + pilot.missingStage + '结果', pilot.detail]
    if (j.noncommercial) {
      const review = (stages || gateChecks(t, m, study))[7]
      if (review.done && study?.kind==='public') return ['gates','进入阶段决策','核对服务成效、可用人手与经费后决定是否扩区。']
      if (review.done) return ['gates', internalDecision.resource, internalDecision.what]
      return [review.target, review.label, review.detail]
    }
    if ((r?.enterprise && !enterpriseRule(r)) || (r?.kind === 'platform' && !platformRule(r)) || (isDeviceStudy(r) && !deviceRule(r))) return saleStep
    if (!sales.done && !r?.batches?.length)
      return [
        'sales',
        m.delivery ? '记录当前版本的真实交易' : '记录当前样品的真实试销',
        study?.batches?.length
          ? '旧版本和未绑定的批次只留作参考。当前版本还没有对应的试销记录。'
          : '按报价、付款、交付和退款分开登记。问卷意向、体验和品类实验不能代替交易。',
      ]
    if (sales.done) {
      if (j.renewal.risk) return ['sales', j.resource, j.renewal.risk]
      const reason = [j.what, j.halt, j.renewal.coverage].filter(Boolean).join(' ')
      return [j.sales.crossDay ? 'gates' : 'sales', j.resource, reason]
    }
    return saleStep
  }
  const [target, title, reason] = next()
  return { checks, target, title, reason, current: r }
}
function developmentText(t, m) {
  const sections = developmentSections(m)
  const { checks, title, reason } = developmentState(t, m)
  return [
    '研发评审 · ' + title,
    reason,
    ...Object.entries(checks).map(
      ([key, v]) => (sections[key] || '真实需求') + '　' + v.label + ' · ' + v.detail,
    ),
  ].join('\n\n')
}
function rdButton(key, label, style = 'linkbtn') {
  return `<button type="button" class="${style}" data-rd="${key}">${safe(label)}</button>`
}
function renderDevelopment(m) {
  const r = linkName(temp)
  const { checks, target, title, reason, current } = developmentState(temp, m)
  const nav = $('rdNav')
  const panel = $('rdPanel')
  const atPlan = rdView === 'design'
  const sections = developmentSections(m)
  const names = { ...sections, research: '真需求验证', cost: '成本测算' }
  const tone = (x) => (x?.blocked || x?.stale ? 'risk' : x?.done ? 'ok' : '')
  nav.innerHTML = Object.entries(sections)
    .map(([key, name]) => {
      const state = key === 'design' ? checks.research : checks[key]
      return `<button type="button" data-rd="${key}" class="${tone(state)}" aria-pressed="${rdView === key}">
      ${safe(name)}${state?.done || state?.blocked || state?.stale ? `<small>${state.done ? '✓' : '!'}</small>` : ''}</button>`
    })
    .join('')
  $('rdDesign').hidden = !atPlan
  panel.hidden = atPlan
  const action = rdView === target
    ? rdButton('review', '查看评审依据 →')
    : rdButton(target, '去' + names[target] + ' →', 'outlined')
  const next = `<div class="rdNext"><span class="rdNote">下一步</span><b>${safe(title)}</b>${action}</div>`
  if (atPlan) {
    panel.replaceChildren()
    $('planFoot').innerHTML = labButton('archive', '方案对比 ↗', 'linkbtn') + next
    return
  }
  const section = {
    landscape: () => landscapePanel(temp, m, r),
    technology: () => technologyPanel(temp, m, r),
    team: () => teamPanel(temp, m, r),
    assets: () => assetsPanel(temp, m, r),
    gates: () => gatesPanel(temp, m, r),
    supply: () => (r?.aid ? aidPanel(temp,r,true) : '') +
      (r?.kind!=='public' || temp.supply ? supplyPanel(temp,m,r) : ''),
    spec: () => specPanel(temp, m, r),
    sample: () => samplePanel(temp, m, r),
    sales: () => (r?.aid ? aidPanel(temp,r,false) : '') +
      (r?.kind!=='public' || r.batches?.length ? salesPanel(r,current) : ''),
    category: () => {
      const origins = buyerOrigins(current?.batches || [])
      return (
        categoryPanel(temp, m, r) +
        (r?.batches?.length || r?.cohorts ? `<div class="rdSection"><b>复购与新增消费复核</b><p>${safe(cohortsSummary(current,temp))}</p>${rdButton('sales','核对各期对照 →')}</div>` : '') +
        (origins
          ? `<div class="rdSection"><b>试销时顾客原来的选择</b><p>${safe(origins)}</p>
          <p class="rdNote">按当前版本各批首单汇总，包含特殊样本，可能跨批重复。用来找访谈对象，不能单独证明品类增量。</p>
          ${rdButton('sales', '回看试销来源 →')}</div>`
          : '')
      )
    },
    review: () => `<div class="rdHead"><div><h3>${safe(title)}</h3><p>${safe(reason)}</p></div>
      ${rdButton(target, '去' + names[target] + ' →', 'primary')}</div>
      ${temp.comparison ? contributionPanel(temp) : ''}
      ${linkedDemandPanel(temp, r)}
      ${temp.commercial ? commercialReview(temp) : ''}
      <div class="rdList">${Object.entries(checks)
        .map(
          ([key, x]) =>
            `<div class="rdRow verdictRow"><b>${names[key]}</b><strong class="${tone(x)}">${safe(x.label)}</strong>
        <span>${safe(x.detail)}</span>${rdButton(key, '查看 →')}</div>`,
        )
        .join('')}</div>
      <p class="rdNote">品类判断与产品投入分开。验收取当前规格的最新版本，订单按绑定版本核对。记录来自团队自报，请保留原始凭据。</p>
      ${m.proof ? '<p class="rdSection"><b>团队记录</b>　' + safe(m.proof) + '</p>' : ''}
      <div class="rdActions">${rdButton('gates', '记录阶段决策 →', 'primary')}${labButton('edit', '记录取舍', 'outlined')}
        ${r ? rbutton('iterate', '推演下一版', 'outlined') : ''}
        <button type="button" data-art="enter" class="linkbtn">${studioTitle(brief)} ↗</button></div>`,
  }
  const parent = projects.find((z) => z.uid === temp.parentId)
  const notices = r?.enterprise && ['sales', 'review', 'gates', 'supply'].includes(rdView) ? contractNotices(temp, r, current) : []
  if (r?.aid && ['sales', 'review', 'gates', 'supply'].includes(rdView)) {
    const notes = aidReview(temp, r).notes
    if (r.kind === 'public') notices.push(...notes)
    else if (r.aid.visits.some(aidPending)) notices.push(notes[1])
  }
  const followUp = ['sales', 'review', 'gates'].includes(rdView) && saleFollowUp(r, current)
  const notice = ['sales', 'review', 'gates', 'supply'].includes(rdView) && deliveryCapacityNotice(temp, current)
  const coverage = ['sales', 'review', 'gates'].includes(rdView) &&
    (current?.device ? deviceCoverage(current.batches) : current?.kind === 'platform' && platformCoverage(current.batches))
  const balance = current?.subject === 'venue' && ['sales', 'review', 'gates', 'supply'].includes(rdView) && venuePassNotice(current.batches)
  panel.innerHTML = `<div class="rdContext"><b>${safe(m.name)}</b>
      ${parent ? labButton('load', '查看改动前方案', 'linkbtn', parent.uid) : ''}
      <span>${safe(checks[rdView]?.label || '团队判断 · ' + m.verdict)}</span></div>
    ${notices.map(text => {
      const target = /^(预算|排班|经费)/.test(text) ? 'supply' : 'sales'
      return `<aside class="saleReminder">${safe(text)}
        ${rdView === target ? '' : rdButton(target, '核对记录 →')}</aside>`
    }).join('')}
    ${followUp ? `<aside class="saleReminder"><b>${safe(followUp.message)}</b>
      ${saleButton('followUp', '查看待交付批次 →', followUp.first)}</aside>` : ''}
    ${notice ? `<aside class="saleReminder">${safe(notice)}
      ${rdView === 'sales' ? rdButton('supply', '核对预留 →') : rdButton('sales', current.kind === 'platform' || current.subject === 'service' ? '核对各渠道 →' : current.subject === 'venue' ? '核对时段 →' : '核对场次 →')}</aside>` : ''}
    ${coverage ? `<aside class="saleReminder">${safe(coverage)}
      ${rdView === 'sales' ? '' : rdButton('sales', current.device ? '核对激活与同步 →' : '核对撮合 →')}</aside>` : ''}
    ${balance ? `<aside class="saleReminder">${safe(balance)}
      ${rdView === 'sales' ? '' : rdButton('sales', '核对次卡 →')}</aside>` : ''}
    ${section[rdView]()}
    <div class="rdFoot">
      ${labButton('export', '导出完整方案 ↓', 'outlined')}
      ${next}
    </div>`
}
function switchDevelopment(key, scroll = true) {
  if (key === 'market' || key === 'research' || key === 'cost')
    return jumpStudy(key === 'research' ? 'records' : key)
  if (!Object.hasOwn(rdSections, key)) return
  if (inResearch()) {
    $('req').hidden = true
    $('req').replaceChildren()
    renderExplorer()
  }
  rdView = key
  renderDevelopment(model(brief, choice, temp))
  if (scroll) $('labResult').scrollIntoView({ block: 'start' })
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-rd]')
  if (!b || b.disabled) return
  if (b.closest('#rdNav') && $('idea').value.trim() && norm($('idea').value) !== norm(brief.q)) runLab(false)
  if (b.dataset.rd === 'gates' && rdView === 'gates' && b.closest('#rdPanel')) {
    const cards = temp.gates?.cards || []
    const relevant = card => !b.dataset.stage || b.dataset.stage === '7' || card.stage === Number(b.dataset.stage)
    const failed = cards.findIndex(card => relevant(card) && unresolvedTrial(card))
    const index = failed >= 0 ? failed : cards.findIndex(card => relevant(card) && !card.result)
    const target = document.querySelector('#rdPanel [data-trial="' + index + '"]') || $('gateExperiments')
    target.focus({ preventScroll: true })
    return target.scrollIntoView({ block: 'center' })
  }
  const fromResearch = rdView === 'landscape' && b.dataset.rd === 'category' && b.closest('#rdPanel')
  switchDevelopment(b.dataset.rd)
  if (fromResearch) categoryDefinitionForm(true)
})
