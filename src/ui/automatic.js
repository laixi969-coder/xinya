// Read-through links. Only user overrides are persisted. Never put derived text
// in the observed evidence, model input, approved specification or sales ledger.
function matchingLayers(x, t) {
  const layers = t.layers || []
  if (!layers.length) return []
  const key = (s) =>
    s
      .normalize('NFKC')
      .replace(/[\s，。·、]/g, '')
      .toLowerCase()
  const locate = (text) => {
    const term = key(text)
    const hits = layers.filter((id) => {
      const move = key(t.moves?.[id] || '')
      return (
        new RegExp('(?:^|[^0-9A-Za-z])' + id + '(?![0-9A-Za-z])', 'i').test(text) ||
        (term.length >= 2 && move.includes(term))
      )
    })
    return hits.length === 1 ? layers.indexOf(hits[0]) : -1
  }
  const a = locate(x.a),
    b = locate(x.b)
  if (a === b) return []
  return [a, b].filter((i) => i >= 0)
}
function autoDemand(t, own, prior = t.originStudy ? priorStudy(t) : undefined) {
  const collect = (r) => {
    if (!r) return []
    const inferred = inferredRelations(r)
    return relationStates(inferred.length ? { ...r, relations: [...(r.relations || []), ...inferred] } : r)
  }
  let source = own
  let states = collect(own)
  const outdated =
    !!prior &&
    (t.originRev !== prior.rev ||
      (own?.subject && prior.subject && own.subject !== prior.subject) ||
      (own?.q && prior.q && own.q !== prior.q))
  if (!states.length && prior && !outdated) {
    source = prior
    states = collect(source)
  }
  // A relationship between two design features cannot automatically follow
  // an independent offer that contains neither feature.
  const usable = states.filter(s => !s.stale &&
    (!t.alternative || s.x.level !== 'design' || matchingLayers(s.x,t).length > 0))
  const selected = t.relationChoice
  const pinned = selected && selected.uid === source?.uid && usable.find((s) => s.x.id === selected.id)
  // A tie across unrelated contexts must not be resolved by creation order.
  const candidates = usable
    .filter((s) => !s.context)
    .map((s) => ({ s, matches: matchingLayers(s.x, t).length }))
    .sort((a, b) => b.matches - a.matches || Number(!!a.s.x.inferred) - Number(!!b.s.x.inferred))
  const [first, next] = candidates
  const ambiguous = next && first.matches === next.matches && !!first.s.x.inferred === !!next.s.x.inferred
  const state = selected ? pinned || null : first && !ambiguous ? first.s : null
  const x = state?.x
  const matched = x ? matchingLayers(x, t) : []
  const pair = matched.length === 2 ? matched : null
  const fromPrior = !!source && source !== own
  const warning =
    selected && !pinned
      ? '所选关系已变化，需重新核对。'
      : !states.length && outdated
        ? '前版依据已变化，暂停引用。'
        : !state && states.length
          ? ambiguous
            ? '多条关系同样适用，可指定本次要验证的一条。'
            : '已有关系待复核，暂不自动采用。'
          : ''
  const scope = x
    ? [fromPrior && '前版参考', x.inferred ? '从证据推测' : '团队假设', state.refs]
        .filter(Boolean)
        .join(' · ')
    : ''
  const metric = x ? x.metric + (x.guard ? '，同时检查' + x.guard : '') : ''
  const layers = t.layers || []
  const unit = own?.enterprise || t.base?.acceptance ? '站点' : '人'
  const names = layers.map((id) => id + (t.moves?.[id] ? ' ' + t.moves[id].slice(0, 26) : ''))
  const old =
    !states.length &&
    !layers.length &&
    !outdated &&
    own?.alt &&
    own?.title &&
    own.alt.trim() !== own.title.trim() &&
    own.ev?.find((e) => e.kind === 'old' && observedEvidence(e))
  const needs = own?.pyramid ? own : !outdated && prior?.pyramid ? prior : null
  const priority = needs ? (needs !== own ? '前版参考，按新客群复测。' : '') + pyramidFocus(needs) : ''
  const revision = t.commercial && !['internal', 'public'].includes(own?.kind) && own?.batches?.length ?
    trialRevision(t,scopedSales(own,t)) : null
  const horizon = (own?.batches?.length && (isSubscription(own) || own.device?.mode === 'bundle') && subscriptionRisk(scopedSales(own,t))) ||
    (own?.cohorts?.length ? cohortsRisk(scopedSales(own,t),t) : '')
  const gap = x
    ? '待验证 · ' + state.title + '。观察' + metric
    : old
      ? '待核对 ' +
        old.id +
        ' · 「' +
        own.title.slice(0, 45) +
        '」能接手「' +
        own.alt.slice(0, 45) +
        '」的哪些任务？'
      : layers.length === 1
        ? '在单一版上增加「' + names[0] + '」，能让更多' + unit + '达标吗？'
        : layers.length === 2
          ? '「' + names[0] + '」和「' + names[1] + '」一起做，比只留一项多多少' + unit + '达标？'
          : layers.length
            ? '分别撤去 ' + layers.join('、') + '，哪些改动会影响达标' + unit + '数？'
            : ''
  return {
    source, priority, revision, horizon,
    priceTest: t.commercial && t.landscape && !['internal', 'public'].includes(own?.kind) ?
      priceStress(t.commercial,t.commercial.index,landState(t,own).current.filter(x=>x.topic==='competitor' && x.price)) : '',
    kind: own?.kind ?? source?.kind,
    salesWarning: !['internal', 'public'].includes(own?.kind) && [...new Set([
      t.commercial && lossWarning(scopedSales(own,t)), revision?.hold, horizon,
    ].filter(Boolean))].join('。'),
    states,
    usable,
    state,
    fromPrior,
    warning,
    pair,
    scope,
    metric,
    old,
    // An intentionally empty question is a saved override, too.
    gap: t.gap || (t.gapEdited ? '' : (gap || priority).slice(0, 160)),
  }
}
function demandReading(d) {
  const s = d.state
  if (!s) return d.warning || d.gap
  return d.scope + '　' + s.title + '。' + (s.caution || s.action + '。') + '观察' + d.metric + '。'
}
function relationExperiment(s) {
  const x = s.x
  return {
    stage: x.step === 'return' ? 6 : 1,
    hypothesis: s.scope + '。' + s.title,
    method: [s.caution, s.method, x.alternative && '其他解释　' + x.alternative, s.refs]
      .filter(Boolean)
      .join('\n')
      .slice(0, 800),
    metric: x.metric + (x.guard ? '。同时检查　' + x.guard : ''),
    threshold: '改判条件　' + x.test,
  }
}
function nextExperiment(t, m, d) {
  const s = d.state
  const hypothesis = s && relationExperiment(s)
  const trading = m.delivery?.trading
  const handover = trading && '分开记录卖家有效供给、买家有效需求与撮合数，按同一凭据复核双方确认交接、退款与未结争议。'
  const goal = m.deviceTarget || (trading && t.spec?.items[0].target)
  const pairing = m.device && (m.firstPair ? firstPairProtocol : '按相同设备版本核对重连结果，同一设备可重复测试。')
  if (!t.layers) {
    if (m.acceptance && !t.relationChoice) return {
      stage: 3, hypothesis: m.goal.slice(0, 800), metric: m.metric.slice(0, 800),
      method: ('各站点按同一口径记录联调、异常和签收凭证。对照旧做法　' + m.old).slice(0, 800),
      threshold: m.acceptance.slice(0, 800),
    }
    if (m.device && !t.relationChoice)
      return {
        stage: 3,
        hypothesis: m.goal.slice(0, 800),
        method: [
          pairing, '记录硬件、固件、App 和手机系统版本，核实离线恢复后的同步耗时、丢失和重复记录。',
          d.old && '以「' + m.old + '」为对照，核对旧做法记录 ' + d.old.id + '。', d.horizon, d.priority, hypothesis?.method,
        ].filter(Boolean).join(' ').slice(0, 800),
        metric: [m.metric, d.metric].filter(Boolean).join('。另观察　').slice(0, 800),
        threshold: (goal || '先约定设备样本量、配对与同步时限、记录完整性和通过条件。').slice(0, 800),
      }
    if (trading && !t.relationChoice)
      return {
        stage: 6,
        hypothesis: '卖家和买家能按约定完成撮合与交接，争议有记录可复核。',
        method: [d.horizon, handover, d.old?.id, d.priority, hypothesis?.method].filter(Boolean).join(' ').slice(0, 800),
        metric: [m.metric, d.metric].filter(Boolean).join('。另观察　').slice(0, 800),
        threshold: (goal || '先约定观察期、有效供需分母、交接达标数和争议上限。只有单边记录时继续核实。').slice(0, 800),
      }
    if (d.old)
      return {
        stage: 1,
        hypothesis: d.gap,
        method:
          ('针对旧做法记录 ' + d.old.id + ' 复现同一任务，允许沿用旧办法或放弃，再观察切换后的任务去向。' + (d.priority||'')).slice(0,800),
        metric: '实际切换人数、仍沿用旧办法的人数和两版各自完成的任务量。',
        threshold: '如果原有任务与投入没有转移，先核实是否只是额外使用。',
      }
    if (!hypothesis) return d.priority ? {stage:1,hypothesis:d.priority.slice(0,800),
      method:'同一人同一次选择，记录不买、替代以及缺少单项时能否补偿。',metric:'同人同时要求、实际放弃、付款率和新增贡献。',
      threshold:'与可行简化版和现状复测，优势不足以覆盖投入就暂缓。'} : null
    if (d.priority) hypothesis.method = (d.priority+' '+hypothesis.method).slice(0,800)
    if (d.fromPrior) hypothesis.hypothesis = '前版参考，需重新验证。' + hypothesis.hypothesis
    return hypothesis
  }
  const c = t.comparison && contribution(t)
  const business = t.commercial && !['internal', 'public'].includes(d.kind) && routeExperiment(t.commercial)
  if (business && d.revision?.calc) {
    business.threshold = d.revision.threshold + '。原方案已保留，复测销量与实际支出，未胜过对照前暂停扩大。'
    business.metric = t.commercial.period + ' · 最近完整一期实交未退 ' + d.revision.units +
      selectedRoute(t).unit + '，同口径复测实际结余、退款与获客。'
  }
  const control = t.base?.metric ? t.base : m
  const measure = [
    business?.metric,
    d.priceTest && '市场对照 · '+d.priceTest+'。单独验证价格变化后的真实销量。',
    business && t.commercial.portfolio && '同一周期跟踪老款、竞品、未购买及全产品线净增，记录竞争者是否跟进。',
    control.goal && '原目标　' + control.goal,
    control.metric,
    m.metric && m.metric !== control.metric && '本版指标　' + m.metric,
    d.metric,
    m.acceptance ? '记录达标站点数 / 受测站点数。逐项验收　' + m.acceptance : m.firstPair ? '按组记录达标设备数 / 参与设备数，另核算新增投入。' : '按同一标准记录达标人数 / 参与人数，另核算新增投入。',
    t.comparison?.secondary,
  ]
  const compare =
    t.layers.length === 1
      ? '对照旧做法、单一版和完整版。'
      : '固定其余条件，分别撤去 ' + t.layers.join('、') + '，与单一版及完整版对照。'
  const paired =
    d.pair && (t.alternative || t.layers.length > 2) && !t.comparison?.pair
      ? '再同时撤去 ' + d.pair.map((i) => t.layers[i]).join('、') + '，其余项保持不变。'
      : ''
  const prior = c
    ? [
        c.rows[0],
        relationFeedback(t, d),
        '另换一批，固定价格和其余设计。',
        '前次依据　' + t.comparison.source,
      ]
    : [compare]
  const focus = c ? '相比「' + c.best.label + '」，完整版多带来的收益能否覆盖新增投入？' :
    m.firstPair ? '相同设备条件下，组合版能否提高首次配对与同步达标率？' : d.gap
  return {
    stage: c ? 7 : (hypothesis?.stage ?? (m.firstPair && !business ? 3 : 1)),
    hypothesis: focus ? [focus, s && (c || t.gap) && s.title, s && d.scope].filter(Boolean).join('　').slice(0, 800) : '',
    method: [pairing, d.salesWarning, handover, d.priority, m.firstVisit && '首次到访者随机独立分组，每人只体验一种方案。', business?.method, t.alternative && '整套方案的差异不能归因于单项。交互检验需实测同时撤去两项的基线。', ...prior, paired, s?.caution, !c && s?.method, s?.x.alternative]
      .filter(Boolean)
      .join(' ')
      .slice(0, 800),
    metric: [...new Set(measure.filter(Boolean))].join('　').slice(0, 800),
    threshold: [goal, d.horizon, business?.threshold, '若未胜过对照，或新增贡献无法覆盖额外投入，先精简并复测。', hypothesis?.threshold]
      .filter(Boolean)
      .join(' ').slice(0, 800),
  }
}
function suggestedExperiment(t, m, r) {
  const suggestion = nextExperiment(t, m, autoDemand(t, r))
  if (!suggestion || t.gates?.cards.some((card) => sameGatePlan(suggestion, card))) return null
  return suggestion
}
function automaticText(t, m, r) {
  const d = autoDemand(t, r)
  const test = nextExperiment(t, m, d)
  if (!test && !d.warning) return ''
  return [
    '## 自动关联 · 待验证',
    d.state || d.warning ? demandReading(d) : '',
    test?.hypothesis,
    test?.method,
    test?.metric,
    test?.threshold,
  ]
    .filter(Boolean)
    .join('\n\n')
}
function linkedDemandPanel(t, r) {
  const d = autoDemand(t, r)
  if (!d.states.length && !d.warning && !d.old) return ''
  const s = d.state
  return `<div class="rdSection"><h4>需求关系 · 自动关联</h4><p>${safe(demandReading(d))}</p>
    ${s ? `<p>${safe(s.method)} 改判条件　${safe(s.x.test)}</p>` : ''}
    ${r && !d.old && !d.fromPrior ? rbutton('basis', '查看需求关系 →', 'linkbtn', 'relations') : ''}</div>`
}
// A measured interaction is relevant only when both factor identities match.
// A difference in aggregate counts cannot clear a requirement or a guard metric.
function relationFeedback(t, d) {
  const s = d.state
  if (!s || !t.comparison) return ''
  if (s.x.kind === 'conflict') return '还需单独核对「' + s.x.guard + '」，达标总数无法说明是否受损。'
  if (s.x.kind !== 'complement') return s.method
  if (!d.pair) return '改动与两个对象尚未一一对应，先核对名称，再判断互补。'
  const p = t.comparison.pair
  if (!p) return '先核对四组的可比条件，再判断互补。'
  if (!d.pair.includes(p.a) || !d.pair.includes(p.b)) return '本次测的是另一对改动，原互补假设仍需单独验证。'
  const c = contribution(t)
  if (c.pair.interaction <= 0n) return '本次样本未支持正向互补，复测两项各自的增量。'
  if (c.delta <= 0) return '交互为正，完整版仍未胜过最佳已测对照。优先复测简化版。'
  return '本次样本支持继续复测互补，需换组核对新增成本和最终效果。'
}
function validationStep(t, m, r) {
  const d = autoDemand(t, r)
  const draft = nextExperiment(t, m, d)
  if (!draft) return ''
  return `<p><b>下一次验证</b>　${safe(draft.hypothesis)} ${safe(draft.method)}</p>
    <p>${safe(draft.threshold)}</p>`
}
