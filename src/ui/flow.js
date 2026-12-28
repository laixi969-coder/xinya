// A review belongs to one version. Its predecessor can inform a design,
// but its transactions and verdicts must never count for a new version.
function linkName(t) {
  return rBank.find((r) => r.uid === t?.review)
}
function priorStudy(t) {
  return rBank.find((r) => r.uid === t?.originStudy)
}
function priorReference(q) {
  const own = linkName(temp)
  const prior = priorStudy(temp)
  const r = own && (own.ev.length || own.pyramid || own.relations?.length || own.batches?.length || !prior) ? own : prior
  if (!r || (r === prior && temp.originRev !== r.rev) || (r.subject && r.subject !== brief.t)) return {}
  return norm(q) === norm(r.q) ? { originStudy: r.uid, originRev: r.rev } : {}
}
function inResearch() {
  return view === 'lab' && !!study && study.uid === temp.review && !!$('rDoc') && !$('req').hidden
}
function basisStatus(r, t = temp) {
  const market = r.ev.filter((e) => e.kind === 'market').length
  return `市场 ${market} · 记录 ${r.ev.length - market} · ${projectJudgement(r, t).resource}`
}
function basisBar() {
  const b = brief,
    r = linkName(temp)
  const adjust =
    lenses[b.lens] || b.from || b.focus >= 0
      ? labButton('normal', '恢复综合推演', 'linkbtn')
      : labButton('revise', b.match || b.custom ? '修改条件' : '通用方案 · 补充条件', 'linkbtn')
  return `<div class="basisText"><div class="resultTitle"><h2>${demo ? '<small>示例</small>' : ''}${safe(b.q)}</h2><small>${types[b.t][0]}</small>${adjust}</div>
 ${r ? '<span>' + safe(basisStatus(r)) + '</span>' : ''}</div>
 <div class="rbuttons">${rbutton('basis', '市场分析', 'outlined', 'market')}${rbutton('fromPlan', '真需求验证')}${rbutton('basis', '需求金字塔', 'linkbtn', 'relations')}${rbutton('basis', '成本测算', 'outlined', 'cost')}${rbutton('history', '历史依据', 'linkbtn')}</div>`
}
function planLink() {
  const r = linkName(temp),
    prior = priorStudy(temp)
  const changed = prior && temp.originRev != null && prior.rev !== temp.originRev
  const origin = prior
    ? `<p><b>前版参照</b>　${safe(prior.title || prior.q)}${changed ? ' · 依据已更新' : ''} ${rbutton('open', '查看原稿', 'linkbtn', prior.uid)}</p>`
    : ''
  const parent = projects.find((z) => z.uid === temp.parentId)
  if (!r && !prior && !temp.iteration && !parent) return ''
  const j = r && projectJudgement(r, temp)
  const quote = (name, e) =>
    e
      ? `<p><b>${name}</b>　${rbutton('showEvidence', e.id, 'cite', e.id)} ${safe(e.text.slice(0, 110))}</p>`
      : ''
  const source = projects.find((z) => z.uid === temp.refinedFrom)
  return `<section class="basisNote">
 ${parent ? labButton('load', '查看改动前方案', 'linkbtn', parent.uid) : ''}
 ${temp.iteration ? '<p>' + safe(temp.iteration) + '</p>' : ''}
 ${temp.refinementNotes ? '<details><summary>取舍依据</summary><p>' + safe(temp.refinementNotes) + '</p></details>' : ''}
 ${source ? labButton('load', '查看精简前方案', 'linkbtn', source.uid) : ''}${origin}
 ${
   r
     ? `<b>${safe(j.resource)}</b> · ${safe(j.gap)}
 ${quote(
   '市场参照',
   r.ev.find((e) => e.kind === 'market'),
 )}${quote('支持线索', j.support)}${quote('反向观察', j.against)}
 <div class="rbuttons">${rbutton('iterate', '推演下一版', 'primary')}${rbutton('fromPlan', '查看依据', 'linkbtn')}</div>`
     : '<small>新版待验证</small>'
 }</section>`
}
async function ensureStudy(changes) {
  const existing = linkName(temp)
  if (existing) {
    if (study !== existing) selectStudy(existing)
    return !changes || storeR(changes)
  }
  const next = revisedStudy(fromPlan(demo && choice === '10A'), changes || {})
  if (!next || !(await savePlan({ research: withStudy(next), draft: { ...temp, review: next.uid } }))) return false
  selectStudy(next)
  return true
}
async function jumpStudy(tab = 'records') {
  if ($('idea').value.trim() && norm($('idea').value) !== norm(brief.q)) runLab(false)
  if (!(await ensureStudy())) return
  rTab = tab
  openStudy()
  renderExplorer()
  $('req').scrollIntoView({ block: 'start' })
}
function closeResearch() {
  $('req').hidden = true
  $('req').replaceChildren()
  drawPlan()
  $(rdView === 'design' ? 'explorer' : 'rdNav').scrollIntoView({ block: 'start' })
}
async function resumeStudy(r) {
  if (!r) return
  if (r.uid === temp.review) {
    $('idea').value = brief.q
    return jumpStudy()
  }
  const savedPlan = projects.find((z) => z.temp.review === r.uid)
  if (savedPlan) ({ brief, choice, temp, uid: active } = structuredClone(savedPlan))
  else {
    brief = emptyBrief(r.q || r.title || '未命名产品', r.subject)
    const values = [r.user, r.scene, r.task, r.pain, r.alt]
    values.forEach((v, i) => {
      if (v) brief.vals[i] = v
    })
    brief.custom = values.some(Boolean)
    choice = full.find((a) => a.id === r.method)?.id || choose(brief).ids[0]
    active = ''
    temp = {
      review: r.uid,
      name: r.title,
      goal: r.task,
      plan: r.plan,
      trial: r.trial || judge(scopedSales(r, null)).what,
    }
  }
  demo = false
  labStart()
  if (!active) {
    if (!rBank.includes(r)) {
      r = revisedStudy(r, {})
      if (!r || !(await savePlan({ research: withStudy(r) }))) return
    } else if (!(await savePlan())) return
  }
  selectStudy(r)
  return jumpStudy()
}
// Pick the first applicable constraint. For each constraint try one changed
// mechanism, never the method being compared against.
function nextDirection(r, d, previous) {
  const j = judge(scopedSales(r, temp)),
    markets = r.ev.filter((e) => e.kind === 'market')
  const pick = (ids, reason) => ({ id: ids.find((id) => id !== previous), reason, j })
  if (!j.noncommercial && (j.sales.risk || j.items[2].tag === '有反证' || j.cost.loss || j.cost.low || j.cost.over))
    return pick(['15F', '16D'], '交付或成本风险')
  if (j.items[0].tag === '有反证') return pick(['01A', '02A'], '需求反证，缩小人群或场景')
  const sample = latestSample(temp)
  if (sample && sampleVerdict(sample) === 'fail') {
    const { ids, inferred } = choose({ ...d, signal: sample.reason + ' ' + sample.fix })
    d.focus = inferred
    return pick(
      ids,
      '前版「' + sample.name + '」未通过验收。' + sample.reason + '。整改与复测　' + sample.fix,
    )
  }
  const clues = unique(
    [j.against, j.support, ...r.ev.filter((e) => e.kind !== 'market'), ...markets].filter(Boolean),
  )
  const price = marketSignals(r)[0]?.[1][0]
  for (const e of clues) {
    if (e.kind === 'market' && j.against) break
    if (e.kind === 'market' && price) return pick(['14A', '14E'], '前版 ' + price.id + ' · 市场价格线索')
    const result = choose({ ...d, signal: e.text })
    if (result.inferred < 0 && result.ids[0] === choose(d).ids[0]) continue
    const keyword = result.inferred >= 0 ? e.text.match(needs[result.inferred].re)[0] : '使用限制'
    d.focus = result.inferred
    return pick(result.ids, `${e.id} · ${reqTypes[e.kind]}「${keyword}」`)
  }
  if (j.against) return pick(['05C', '03C'], '前版出现弃用')
  return pick([pivotFor(r).id, ...choose(d).ids], '备选设计')
}
async function iterate(ai = false) {
  const r = linkName(temp)
  if (!r) return
  const a = r.ai
  if (ai && (!a || r.rev !== a.rev)) return
  const d = {
    ...brief,
    custom: true,
    vals: [...brief.vals],
    signal: '',
    source: '',
    evidenceOrigin: undefined,
    from: '',
    hot: '',
    lens: null,
    focus: -1,
  }
  ;[r.user, r.scene, r.task, r.pain, r.alt].forEach((v, i) => {
    if (v) d.vals[i] = v
  })
  const next = nextDirection(r, d, choice),
    j = next.j
  const id = ai && a.axis ? a.axis : next.id
  const draft = design(d, id)
  const iteration = (ai ? 'AI 提案' : next.reason) + ' → ' + byid.get(id).tag
  const edit = {
    originStudy: r.uid,
    originRev: r.rev,
    iteration,
    trial: j.what + ' ' + draft.trial + ' ' + j.halt,
  }
  if (ai)
    Object.assign(edit, {
      name: a.texts[4],
      plan: a.texts[5],
      goal: a.texts[0],
      opp: a.texts[3],
      aiDraft: true,
      ideaModel: a.model,
    })
  if (!rStored) return toast(studyWarning || '请先备份未保存的依据')
  if (!(await savePlan())) return
  Object.assign(edit, projectBranch(temp, active))
  d.from = id
  brief = d
  choice = id
  active = ''
  temp = edit
  demo = false
  labStart()
  savePlan()
  $('labResult').scrollIntoView({ block: 'start' })
}
function innovationBasis() {
  const current = linkName(temp),
    r = current || priorStudy(temp)
  if (!r || (!current && temp.originRev != null && temp.originRev !== r.rev)) return {}
  const ev = r.ev.filter((e) => e.include === true)
  const j = judge({ ...r, ev, batches: [] })
  const excerpt = (e) =>
    e
      ? `${e.id} ${reqTypes[e.kind]} · ${e.text.slice(0, 290)}（${[e.via, e.when, e.limit].filter(Boolean).join(' ').slice(0, 130)}）`
      : ''
  const analysis = (a) =>
    a && a.rev === r.rev && a.used.every((id) => ev.some((e) => e.id === id))
      ? a.texts.slice(0, 4).join(' / ')
      : ''
  return {
    依据范围: current ? '当前方案的勾选材料' : '前版的勾选材料，仅作参照，不能证明新版需求',
    市场参照: ev
      .filter((e) => e.kind === 'market')
      .map(excerpt)
      .join('\n')
      .slice(0, 1800),
    支持线索: excerpt(j.support),
    反证: excerpt(j.against),
    其他观察: ev
      .filter((e) => e.kind !== 'market' && e !== j.against && e !== j.support)
      .map(excerpt)
      .join('\n')
      .slice(0, 1800),
    待验证问题: j.gap,
    验证条件: [r.price, r.budget, r.deadline].filter(Boolean).join(' / '),
    市场假设: analysis(r.marketAI),
    需求假设: analysis(r.ai),
  }
}
