// A route is a competing offer, not a list of changes to the saved single design.
// Keep the inputs for all contenders together. Never persist a rank or computed balance.
const routeNames = ['A · 渐进改善', 'B · 产品突破', 'C · 商业模式']
const businessFields = {
  price: '单价（元）', cost: '单位成本（元）', fee: '渠道费率（%）', volume: '预计销量',
  stock: '最低备量', capacity: '本期产能', fixed: '本期费用（元）',
}
const businessFormula = '经营结余 = 单价 × 销量 − 渠道费 − 单位成本 × 销量与最低备量中的较大值 − 本期费用。渠道费按总收入四舍五入到分。'
const businessScope = '按同一周期、同一计量单位比较。按单生产时最低备量填 0。滞销备量按全损计，配送、获客及分摊费用只计一次。未填入的支出不包含在内。'
function validCommercial(t, main) {
  const c = t.commercial
  const text = (s, max) => typeof s === 'string' && !!s.trim() && s.length <= max
  if (!teamKeys(c, ['index','routes','period','context', ...(c.portfolio !== undefined ? ['portfolio'] : [])]) ||
      !teamKeys(c.context,['scene','pain','old']) ||
      !Object.values(c.context).every(v => typeof v === 'string' && v.length <= 1800) || ![0,1,2].includes(c.index) || !text(c.period, 32) ||
      !Array.isArray(c.routes) || c.routes.length !== 3 || !t.alternative) return false
  const fields = [...Object.keys(routeFields), 'unit']
  const platform = c.routes.some(r => r?.billing !== undefined)
  const device = c.routes.some(r => r?.deviceMode !== undefined)
  if (device && (platform || c.routes.map(r => r?.deviceMode).join() !== 'hardware,hardware,bundle')) return false
  if (![...c.routes].every(r =>
      teamKeys(r, [...fields,'steps','row', ...(platform ? ['billing'] : []), ...(device ? ['deviceMode'] : [])]) &&
      (!platform || ['commission', 'subscription', 'ads'].includes(r.billing)) && fields.every(k => text(r[k], k === 'unit' ? 8 : 160)) &&
      validEconomics(r.row) && validRouteSteps(r.steps,main))) return false
  if ((platform && new Set(c.routes.map(r => r.billing)).size !== 3) ||
      new Set(c.routes.map(r => norm(r.title))).size !== 3 ||
      (c.portfolio !== undefined && !validLine(c.portfolio,c.routes))) return false
  const route = c.routes[c.index]
  return c.routes.every(r => r.unit === route.unit) && t.layers?.length === route.steps.length &&
    route.steps.every(({id,action},i) => id === t.layers[i] && t.moves?.[id] === action) &&
    !compareEconomics(c.routes.map(r => r.row)).results[c.index].reason
}
function selectedRoute(t) {
  return t.commercial?.routes[t.commercial.index]
}
function routeFactors(route) {
  return {
    layers: route.steps.map(s => s.id),
    moves: Object.fromEntries(route.steps.map(s => [s.id, s.action])),
  }
}
function routeThreshold(c, i, results) {
  const {unit, row} = c.routes[i]
  const x = results[i]
  if (x.reason) return x.reason
  const n = v => v === null ? '产能内不可达' : v + unit
  const extra = i && !results[0].reason ? ' · 超过 A 需 ' + n(x.beat) : ''
  const warning = (x.negative ?? negativeUnitMargin(row))
    ? ' · 超过备量后增售会亏损' : ''
  return (x.negative && x.breakEven===0 ? '零销量才保本，增加销量会亏损' : '保本 ' + n(x.breakEven)) +
    extra + warning + (x.limit < row.capacity ? ' · 按退款比例最多保留 '+n(x.limit) : '')
}
function routeVerdict(c, calc) {
  const {leaders, results} = calc
  const feasible = results.filter(x => !x.reason)
  if (!feasible.length) return '三条路径均无法履约，先核对资源和产能。'
  if (!leaders.length) return '可履约的路径全部亏损，先查单价、损耗和履约成本。'
  const names = leaders.map(i => c.routes[i].title).join('、')
  const best = results[leaders[0]].net
  if (!best) return names + ' 仅保本，尚无正结余。'
  if (leaders.length > 1) return names + ' 结余并列，先验证更难满足的条件。'
  const others = feasible.filter(x => x.net !== best)
  if (!others.length) return names + ' 是唯一可履约路径，先核实资源。'
  const gap = best - Math.max(...others.map(x => x.net))
  return names + ' 结余最高，多 ' + saleMoney(gap) + '。核对漏计支出是否会抵消差额。'
}
function routeExperiment(c) {
  const {index:i, routes} = c
  const r = routes[i]
  const {results} = compareEconomics(routes.map(r => r.row))
  const x = results[i]
  return {
    method: '先核实' + r.resource + '。' + r.test + '。按相同周期核对实际付款、履约与退款，另记损耗和费用。',
    metric: c.period + ' · 每' + r.unit + (r.billing ? '预计平台收入 ' : '报价 ') + r.row.price + ' 元，预计 ' + r.row.volume + r.unit +
      '，产能 ' + r.row.capacity + r.unit + '。记录实交量与实际结余。',
    threshold: '试算门槛（假设）　' + routeThreshold(c,i,results) +
      (x.net < 0 ? '。当前试算亏损，先修正成本或价格' : '') + '。缺少履约条件或实测亏损时暂停扩大。',
  }
}
function routeSummary(c) {
  const x = compareEconomics(c.routes.map(r => r.row)).results[c.index]
  const r = c.routes[c.index]
  return routeNames[c.index] + ' · ' + r.title + ' · ' + c.period + '试算结余 ' + saleMoney(x.net)
}
// Observations remain scoped to the current version. A sale is not necessarily
// one modeled unit, so do not subtract these totals from a hypothetical period.
function lossWarning(study) {
  return ledgerRisk(study)?.detail || study?.saleRestriction || ''
}
function commercialEvidence(t) {
  const own = linkName(t)
  const current = own && scopedSales(own,t)
  if (current?.kind === 'public') return '当前按实际服务、回访、排班与经费核对，原商业假设只作历史参考。'
  if (current?.kind === 'internal') return '当前按内部使用目标评估，原商业假设只作历史参考。'
  const rows = current?.batches || []
  const report = rows.length ? saleTotals(rows) : null
  const ledger = report?.valid ? '本版试销 ' + rows.length + ' 批（含特殊样本），交付未退 ' +
    report.retained + ' 单，合计结余 ' + saleMoney(report.balance) + '。周期和单量口径需另核对。'
    : rows.length ? '试销金额合计超限，分批核对。' : '暂无本版试销批次。'
  const status = salesStatus(current)
  const review = t.comparison && contribution(t)
  return [...new Set([ledger, lossWarning(current), status.blocked && status.detail, review?.title || review?.note,
    ...trialReviewLines(t,current), cohortsRisk(current,t), subscriptionRisk(current), pyramidSummary(effectiveNeeds(t,own))].filter(Boolean))].join('。')
}
function commercialDetails(c) {
  const {results} = compareEconomics(c.routes.map(r => r.row))
  return [
    'A 为经营试算基准。原单一版另作设计对照，不能用于推算撤去两项后的结果。',
    ...c.routes.map((r,i) => [
      routeNames[i] + ' · ' + r.title + (i === c.index ? '（已选）' : ''),
      r.customer + ' · ' + r.offer + ' · ' + r.channel + ' · ' + r.delivery,
      r.steps.map(s => s.id + ' ' + s.action).join(' → '),
      '单位　' + r.unit + '　' + Object.entries(businessFields).map(([k,label]) => label + ' ' + r.row[k]).join('，'),
      r.resource + (r.row.available ? '（假设可用）' : '（缺少）'),
      results[i].reason || '试算结余 ' + saleMoney(results[i].net) + ' · ' + routeThreshold(c,i,results),
      !results[i].reason && routeDrivers(c,i,results),
      '风险　' + r.risk + '。验证　' + r.test,
    ].filter(Boolean).join('\n')),
    c.portfolio ? lineReport(c) : '尚未输入老款与竞争情景，仅比较本品结余。',
    businessFormula, businessScope,
  ].filter(Boolean).join('\n\n')
}
function commercialReport(t) {
  const c = t.commercial
  return ['## 商业方案推演 · 假设，非实账', routeSummary(c), commercialDetails(c),
    marketContext(t,linkName(t),c), '本版复核　' + commercialEvidence(t)].filter(Boolean).join('\n\n')
}
function commercialReview(t) {
  if (!t.commercial) return ''
  const c = t.commercial, r = selectedRoute(t)
  const {results} = compareEconomics(c.routes.map(r => r.row))
  return `<div class="businessReview"><b>经营假设　${safe(routeSummary(c))}</b>
    <p>${safe(routeThreshold(c,c.index,results))}。先核实${safe(r.resource)}。</p>
    <p>本版复核　${safe(commercialEvidence(t))}</p>
    ${marketStrip(t,linkName(t),c)}
    <div class="rdActions">${rdButton('sales','查看试销与修订 →')}${rbutton('basis','核对需求金字塔','linkbtn','relations')}</div>
    <details><summary>复查三套经营假设</summary><div>${safe(commercialDetails(c))}</div></details>
    </div>`
}

// The comparison is a draft until one complete route is chosen. Editing any
// assumption forks a version, even if the set of actions stayed the same.
function businessDraft(check) {
  const m = model(brief, choice, temp)
  const study = linkName(temp)
  const previous = explorer.business
  const original = [m.user,m.scene,m.goal,m.pain,m.old]
  const facts = ['user','scene','task','pain','alt'].map((k,i) => study?.[k] || original[i])
  const [,scene,goal,pain,old] = facts
  const edited = facts.some((v,i) => v !== original[i]) || (!temp.layers && temp.goal && temp.goal !== m.job)
  const key = JSON.stringify([choice, m.plan, facts])
  if (previous?.key === key && previous.stage === check.stage) return previous
  const b = { ...brief, vals:[...facts,...brief.vals.slice(5)], custom: !!(brief.custom || edited) }
  const c = !edited && temp.commercial
  const routes = c ? structuredClone(c.routes) : commercialRoutes(b, choice, {stage:check.stage})
  const period = {app:'一个账期',event:'一场活动',content:'一期发行',solution:'一个试点周期'}
  const draft = { key, stage:check.stage, goal, context:{scene,pain,old}, routes,
    portfolio:structuredClone(c?.portfolio), period: c?.period || period[b.t] || '一个营业日' }
  draft.baseline = businessKey(draft)
  // New evidence can change the test protocol without changing the modeled quantities.
  if (previous?.key === key) {
    draft.period = previous.period
    draft.portfolio = previous.portfolio
    draft.open = previous.open
    draft.edited = previous.edited
    draft.routes = routes.map((r,i) => previous.edited?.includes(i) ? previous.routes[i] : {...r,row:previous.routes[i].row})
  }
  return (explorer.business = draft)
}
function businessBlocked(check) {
  if (check.j?.noncommercial) return '按内部使用目标验证，跳过经营排名。'
  if (gatePaused(gateSummary(temp).decision)) return '项目已搁置或终止，请先复核阶段决策。'
  if (mixBlocked(check)) return check.stage === 'pause' ? check.label : '组合未胜出，先精简设计。'
  return ''
}
function businessQuestion(route, i) {
  const d = autoDemand({ ...temp, alternative:true, ...routeFactors(route) }, linkName(temp))
  const x = d.state?.x
  const pair = d.pair?.map(j => route.steps[j].id)
  const question = pair
    ? pair.join(' 与 ') + ' · ' + d.state.title + '。' + d.state.method + ' 观察' + d.metric
    : x ? '待核对动作与需求的对应关系。' + d.state.method : d.warning
  return [
    '依赖　' + route.delivery + '。请先确认' + route.resource + '。',
    i === 0 ? '替代　保留原做法，观察谁真的改用。' : '替代　与 A 分组试卖，检查原订单是否只是转移。',
    '冲突风险　' + route.risk,
    question ? '关系复核　' + question : '互补与增强　检验 ' + route.steps[0].id + ' 和 ' + route.steps[1].id + ' 是否各有贡献。固定其他项，分别撤去再同时撤去，比较两次增量。',
  ]
}
function businessPanel(check) {
  if (aidPath()) return aidOptions()
  const stop = businessBlocked(check)
  if (stop) return `<p class="rdNote">${safe(stop)}</p>`
  const c = businessDraft(check)
  const unit = c.routes[0].unit
  const own = linkName(temp)
  const limits = [own?.device?.membership && '会员 ' + own.device.membership, own?.payer && '付款方 ' + own.payer, own?.budget && '预算 ' + own.budget, own?.price && '报价 ' + own.price].filter(Boolean)
  const heading = c.routes.map((r,i) => `<b>${routeNames[i].split(' · ')[0]}　${safe(r.title)}</b>`).join('')
  return `<section class="business" aria-label="商业方案推演">
    <div class="bizHead"><h3>商业方案推演</h3><span>${safe(c.context.scene)} · ${safe(c.goal)}</span><b>模拟假设 · 未验证</b></div>
    ${limits.length ? '<small>验证条件　' + safe(limits.join(' · ')) + '。请核对周期和单位后调整下方假设。</small>' : ''}
    ${c.routes[0].deviceMode ? '<small>按台比较硬件。将基础同步和售后支持计入硬件成本，另列会员收支和退款，汇总时不重复分摊。</small>' : ''}
    <div id="marketStrip">${marketStrip(temp,own,c)}</div>
    <div class="rdActions">${rbutton('basis','需求金字塔','linkbtn','relations')}${rdButton('landscape','核对市场报价')}${rdButton('sales','导入试销与自动复核')}</div>
    <div class="bizCards">${c.routes.map((r,i) => `<article data-business-route="${i}">
      <div class="bizType">${routeNames[i]}<span>${r.steps.length} 项联动</span></div>
      <h4>${safe(r.title)}</h4>
      <p>${safe(r.customer)} · ${safe(r.offer)}</p>
      <p>${safe(r.channel)} → ${safe(r.delivery)}</p>
      <details><summary>查看动作、关系与验证</summary>
        <ol>${r.steps.map(s => `<li>${s.id}　${safe(s.action)}</li>`).join('')}</ol>
        ${businessQuestion(r,i).map(q => '<p>' + safe(q) + '</p>').join('')}
        <p><b>先试</b>　${safe(r.test)}</p>
        <p data-drivers></p>
      </details>
      <div class="bizAssumption"><span data-model></span>${mixButton('editBusiness','调整方案',i)}</div>
      <div class="bizFigure"><span>试算结余</span><b data-net></b></div>
      <div data-limit></div>
      <label class="bizResource"><input type="checkbox" data-field="available" data-i="${i}" ${r.row.available ? 'checked' : ''}>${safe(r.resource)}可用</label>
      ${mixButton('route', '另存为验证方案', i, 'outlined')}
    </article>`).join('')}</div>
    <div id="bizResult" role="status"></div>
    <div id="bizPending" hidden>试算尚未存档。选定一路另存，或${mixButton('restoreBusiness','撤销试算修改')}。${temp.layers ? mixButton('reviewBusiness','返回已存方案复核') : ''}</div>
    <details class="bizEdit" ${c.open ? 'open' : ''}><summary>调整经营假设　<span>单价、销量、备量、产能与支出</span></summary>
      <div class="bizPeriod"><label>共同周期　<input id="bizPeriod" ${brief.t === 'venue' ? 'list="venuePeriods"' : ''} maxlength="32" value="${safe(c.period)}"></label>
        <span>计量单位　${safe(unit)}</span>${mixButton('restoreBusiness',temp.commercial ? '还原存档假设' : '恢复示例')}</div>
      ${brief.t === 'venue' ? `<datalist id="venuePeriods"><option value="一个营业日"></option><option value="一个预约时段"></option></datalist>
      <small>分时接待可选「一个预约时段」，按同一分区同时使用的席位核对。选「一个营业日」则合计全天到访人次。</small>` : ''}
      <div class="bizGrid"><span></span>${heading}
        ${Object.entries(businessFields).map(([k,label]) => `<span>${label}</span>` +
          c.routes.map((r,i) => `<input type="text" inputmode="${['volume','stock','capacity'].includes(k) ? 'numeric' : 'decimal'}" maxlength="16"
            aria-label="${safe(r.title)} · ${label}" data-field="${k}" data-i="${i}" value="${safe(r.row[k])}">`).join('')
        ).join('')}
      </div><small>${businessFormula} ${businessScope} 门槛为产能内首次达到的销量，未计需求随价格变化。A 为试算基准。</small>
    </details>
    ${linePanel(c)}
    <small>起始数字为演示假设，调整后也不计入实账。选定一路时保存三套假设和原单一版，另开版本验证，未选定的修改只在本页暂存。</small>
  </section>`
}
function refreshBusiness(c, check) {
  const scope = $('bizResult')
  if (!scope) return
  const draft = businessKey(c)
  const saved = temp.commercial
  const baseline = saved ? businessKey(saved) : c.baseline
  const pending = draft !== baseline
  $('bizPending').hidden = !pending
  // A comparison is meaningful only for the exact saved design.
  if (temp.layers) {
    for (const el of document.querySelectorAll('.mixReview [data-mix], .mixSteps [data-mix=compare], .mixSteps [data-mix=trim]'))
      el.disabled = pending || (el.dataset.mix === 'trim' && !temp.comparison)
  }
  const lineOK = !c.portfolio || validLine(c.portfolio,c.routes)
  const valid = lineOK && c.period.trim() && c.routes.every(r => validEconomics(r.row))
  const calc = valid && compareEconomics(c.routes.map(r => r.row))
  const limit = temp.comparison && contribution(temp)
  const current = scopedSales(linkName(temp),temp)
  const revision = !pending && saved ? trialRevision(temp,current) : {}
  const line = revision.line || (calc && productLine(c,calc))
  const leaders = revision.leaders || line?.leaders || calc?.leaders || []
  const caution = lossWarning(current) || revision.hold || subscriptionRisk(current) || (current?.cohorts && cohortsRisk(current,temp)) ||
    limit?.title || (check.stage === 'cost' || check.stage === 'repair' ? check.label : '')
  const verdict = revision.calc ? revision.text : line ? line.verdict : calc && routeVerdict(c,calc)
  scope.textContent = calc ? [...new Set([caution, c.period.trim() + ' · ' + verdict,line?.detail, current?.device && deviceRevenueSummary(current)].filter(Boolean))].join('。')
    : !lineOK ? '请补齐产品线基准与三条路径老款余单。跟进销量成对填写且不得超过产能，覆盖填 0–100。' :
      '请补齐周期和高亮输入。数量填非负整数，金额和费率最多两位小数，费率不超过 100%。'
  scope.classList.toggle('bizWarning', !calc || !!caution || !leaders.length)
  if (calc) $('marketStrip').innerHTML = marketStrip(temp,linkName(temp),c)
  document.querySelectorAll('.bizCards [data-business-route]').forEach((card,i) => {
    const x = calc && calc.results[i]
    const r = c.routes[i]
    card.querySelector('[data-model]').textContent = valid ? r.row.price + ' 元 / ' + r.unit + '　预计 ' + r.row.volume + r.unit : ''
    card.querySelector('[data-drivers]').textContent = x && !x.reason ?
      (revision.calc ? '原试算 · ' : '') + routeDrivers(c,i,calc.results) +
      (revision.calc && saved.index===i ? ' 试销实测 · '+revision.breakdown : '') : ''
    const leader = x && leaders.includes(i) && (line || x.net > 0) && !caution
    card.classList.toggle('leading', !!leader)
    const amount = line ? line.rows[i]?.weighted : x && (revision.calc || calc).results[i].net
    card.querySelector('.bizFigure span').textContent = line ? '产品线净增' : revision.calc && saved.index===i ? '实测结余' : '试算结余'
    card.querySelector('[data-net]').textContent = x && !x.reason && amount != null ? saleMoney(amount) : '—'
    card.querySelector('[data-limit]').textContent = x ? (line ? '本品 ' : '') + routeThreshold(c,i,(revision.calc||calc).results) : '输入待核对'
    const button = card.querySelector('[data-mix=route]')
    const current = saved?.index === i && !pending
    button.disabled = !!(!x || x.reason || current || c.busy)
    button.textContent = current ? '当前方案' : !x ? '先核对输入' : x.reason ? '暂不可执行' :
      x.net <= 0 ? '另存为成本复核方案' : '另存为验证方案'
    button.className = leader && !button.disabled ? 'primary' : 'outlined'
  })
}
function bindBusiness(check) {
  const box = document.querySelector('#explorer .business')
  if (!box) return
  const c = explorer.business
  for (const el of box.querySelectorAll('.bizGrid input[data-field]')) {
    if (typeof c.routes[el.dataset.i].row[el.dataset.field] !== 'number') el.setAttribute('aria-invalid', 'true')
  }
  box.querySelector('.bizEdit').ontoggle = e => { c.open = e.target.open }
  box.oninput = e => {
    const field = e.target
    const {field:k,i} = field.dataset
    if (field.id === 'lineEnabled' || field.dataset.line) readLineDraft(c)
    else if (field.id === 'bizPeriod') {
      c.period = field.value
      field.setAttribute('aria-invalid', String(!c.period.trim()))
    } else if (k === 'available') c.routes[i].row.available = field.checked
    else if (Object.hasOwn(businessFields,k)) {
      const value = field.value.trim()
      const pattern = ['volume','stock','capacity'].includes(k) ? /^\d+$/ : /^\d+(\.\d{1,2})?$/
      const ok = pattern.test(value) && Number(value) <= economicsLimits[k]
      c.routes[i].row[k] = ok ? Number(value) : value
      field.setAttribute('aria-invalid', String(!ok))
      field.title = ok ? '' : '请核对格式，上限为 ' + economicsLimits[k]
    }
    refreshBusiness(c,check)
  }
  refreshBusiness(c,check)
}
async function chooseBusiness(index) {
  const state = explorer
  const c = state.business
  const check = currentNeed()
  if (state.mode !== 'business' || !c || c.busy || businessBlocked(check) || c !== businessDraft(check)) return
  const commercial = {index, period:c.period.trim(), routes:structuredClone(c.routes), context:c.context}
  if (c.portfolio) {
    if (!validLine(c.portfolio,c.routes)) return
    commercial.portfolio = structuredClone(c.portfolio)
  }
  const r = commercial.routes[index]
  if (!r || !commercial.period || !commercial.routes.every(x => validEconomics(x.row))) return
  if (temp.commercial?.index === index && $('bizPending').hidden) return
  const {results} = compareEconomics(commercial.routes.map(x => x.row))
  if (results[index].reason) return
  const editor = temp
  const uid = () => crypto.randomUUID().replaceAll('-','')
  const control = active || uid()
  const draft = {
    name: (brief.q + ' · ' + r.title).slice(0,80), goal:c.goal,
    plan: [r.offer, ...r.steps.map(s => s.action), r.channel + ' → ' + r.delivery].join('\n'),
    opp: r.customer + ' · ' + r.channel + '。核对能否替代「' + c.context.old + '」，重点排查' + r.risk + '。',
    trial: [check.stage === 'cost' || check.stage === 'repair' ? check.label : '',r.test,
      '整套方案与旧做法、原单一版分组比较，再在同一路径内逐项撤去。'].filter(Boolean).join('。'),
    screening:check.label, alternative:true, commercial, ...routeFactors(r),
    base:singleControl(control),
    ...priorReference(brief.q), ...projectBranch(temp,control),
  }
  const date = new Date().toLocaleDateString('zh-CN')
  const version = {uid:uid(), brief:structuredClone(brief), choice, temp:draft, date}
  const parent = {uid:control, brief:version.brief, choice, temp:structuredClone(temp), date}
  // One transaction guards both the design control and the evidence revision.
  const plans = [version, parent, ...projects.filter(z => z.uid !== control)]
  c.busy = true
  refreshBusiness(c,check)
  try {
    if (!await saveWorkspace({plans, linked:temp.review, priorId:priorStudy(temp)?.uid})) return
    if (temp !== editor || explorer !== state || state.mode !== 'business' || c !== state.business ||
        businessKey(c) !== businessKey(commercial)) {
      toast('验证方案已另存。当前页面未切换。')
      return
    }
    active = version.uid
    temp = structuredClone(draft)
    demo = false
    labStart()
    $('explorer').scrollIntoView({block:'start'})
    toast('已另存验证方案。经营假设未计入实账。')
  } finally {
    c.busy = false
    if (state === explorer) refreshBusiness(c,check)
  }
}

// Edit the commercial assumptions before committing. A matrix method is an
// index to a testable action, not a substitute for specifying the action.
const routeFields = {
  title: '路径名称', customer: '目标顾客与付款方', offer: '交付承诺', channel: '交易渠道',
  delivery: '履约方式', resource: '必要资源', risk: '主要风险', test: '先做什么实验',
}
function editBusiness(index) {
  const c = explorer.business
  const r = c?.routes[index]
  if (!r || c.busy) return
  const options = full.filter(a => a.r !== byid.get(choice).r).map(a => [a.id, a.id + ' · ' + safe(methodTag(brief,a))])
  modal('调整' + routeNames[index], `<form id="bizForm" class="editor">
    <div class="fields">${Object.entries(routeFields).map(([k,label]) =>
      `<label>${label}<textarea name="${k}" maxlength="160" rows="2" required>${safe(r[k])}</textarea></label>`).join('')}</div>
    <h4>可分别验证的动作</h4><small>按实际依赖保留 2 至 5 项，每个维度选一次。删除动作前核对交付承诺、必要资源和实验是否仍成立。</small>
    <div id="bizSteps"></div>
    <button type="button" class="linkbtn" id="bizAdd">＋ 添加动作</button>
    <div class="rdError" role="alert"></div>
    <button class="primary">更新试算草稿</button>
    <small>选定路径后才会存档，调整后请重新核价。</small></form>`)
  const f = $('bizForm')
  const group = $('bizSteps')
  function update() {
    $('bizAdd').disabled = group.children.length >= maxMethods - 1
    const used = [...group.querySelectorAll('select')].map(s => s.value.slice(0,2))
    for (const line of group.children) {
      line.querySelector('button').disabled = group.children.length <= 2
      const select = line.querySelector('select')
      for (const o of select.options) o.disabled = o.value.slice(0,2) !== select.value.slice(0,2) && used.includes(o.value.slice(0,2))
    }
  }
  function add(id = '', action = '') {
    const line = document.createElement('div')
    line.innerHTML = `<div class="mixLine"><select required aria-label="动作维度">${option([['','选择方法'],...options],id)}</select>
      <button class="linkbtn" type="button">移除动作</button></div>
      <textarea required maxlength="100" rows="2" aria-label="具体动作">${safe(action)}</textarea>`
    line.querySelector('select').onchange = update
    line.querySelector('button').onclick = () => { line.remove(); update() }
    group.append(line)
    update()
  }
  for (const s of r.steps) add(s.id,s.action)
  $('bizAdd').onclick = () => add()
  f.onsubmit = e => {
    e.preventDefault()
    const warn = f.querySelector('.rdError')
    if (c !== explorer.business || c.busy || businessBlocked(currentNeed()))
      return (warn.textContent = '当前方案已变化，请重新打开。')
    const fields = Object.fromEntries([...new FormData(f)].map(([k,v]) => [k,v.trim()]))
    const steps = [...group.children].map(line => ({
      id:line.querySelector('select').value, action:line.querySelector('textarea').value.trim(),
    }))
    if (c.routes.some((other,i) => i !== index && norm(fields.title) === norm(other.title)))
      return (warn.textContent = '请给不同的路径起不同名称。')
    if (!Object.values(fields).every(Boolean) || !validRouteSteps(steps,choice))
      return (warn.textContent = '请填齐各项，检查动作或维度是否重复。')
    c.routes[index] = {...r, ...fields, steps}
    c.edited = unique([...(c.edited || []),index])
    c.open = true
    $('modal').close()
    renderExplorer()
    document.querySelector('.bizEdit').scrollIntoView({block:'center'})
  }
}
function validRouteSteps(steps,main) {
  if (!Array.isArray(steps) || steps.length < 2 || ![...steps].every(s =>
    teamKeys(s,['id','action']) && typeof s.action === 'string' && s.action.trim() && s.action.length <= 100)) return false
  const ids = [main,...steps.map(s=>s.id)]
  return validSet(ids) && new Set(ids.map(id => byid.get(id).r)).size === ids.length &&
    new Set(steps.map(s => norm(s.action))).size === steps.length
}

// Reconcile the exact change with A. Deriving the commission as the residual
// preserves the period-level cent rounding used by the projection.
function routeDrivers(c,i,results) {
  function parts(j) {
    const r = c.routes[j].row
    const gross = saleCents(r.price)*r.volume
    const delivered = saleCents(r.cost)*r.volume
    const waste = saleCents(r.cost)*Math.max(0,r.stock-r.volume)
    const fixed = saleCents(r.fixed)
    const fees = gross - delivered - waste - fixed - results[j].net
    return [gross, -fees, -delivered, -waste, -fixed]
  }
  const base = parts(0)
  const names = ['销售收入','渠道费','售出成本','滞销损耗','本期费用']
  const compare = i && !results[0].reason
  const numbers = parts(i).map((v,j) => compare ? v - base[j] : v)
  return (compare ? '相对 A 的结余变化　' : '结余拆解　') +
    numbers.map((v,j) => names[j] + ' ' + (v > 0 ? '+' : '') + saleMoney(v)).join('，') +
    '，合计 ' + saleMoney(numbers.reduce((a,b) => a+b,0)) + '。'
}
