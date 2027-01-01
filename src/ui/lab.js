function flow(x) {
  return (
    '<span class="sequence" aria-label="案例三步图解">' +
    steps[x.id].map((s, i) => '<span><i>0' + (i + 1) + '</i><b>' + safe(s) + '</b></span>').join('') +
    '</span>'
  )
}
function photo(x, cl = '') {
  const d = pics[x.id]
  return d
    ? '<img class="real ' +
        cl +
        '" src="' +
        d[2] +
        '" loading="eager" decoding="async" alt="' +
        safe(x.brand + ' · ' + x.product + ' · ' + d[1]) +
        '">'
    : ''
}
function sourcePic(x) {
  let [u, t] = pics[x.id]
  return (
    '<span class="credit"><span>' +
    safe(t) +
    '</span><a href="' +
    safe(u) +
    '" target="_blank" rel="noopener noreferrer">图源 ↗</a></span>'
  )
}
function visual(x, mode = 'case') {
  const has = pics[x.id]
  if (mode === 'thumb') return has ? photo(x, 'timg') : flow(x)
  const image = has ? btn('zoom', photo(x) + '<i>⤢</i>', 'pic', x.id) + sourcePic(x) : ''
  return '<div class="visual ' + mode + '">' + image + (mode === 'pair' && has ? '' : flow(x)) + '</div>'
}
function zoom(x) {
  modal(x.brand + ' · ' + x.product, '<div class="zoom">' + photo(x) + sourcePic(x) + flow(x) + '</div>')
}
const labKey = 'category-room/ideas-v1',
  emptyBrief = (q, manual = '', context = '') => ({
    ...identify(q, manual, context),
    manual,
    focus: -1,
    signal: '',
    source: '',
    from: '',
    custom: false,
    hot: '',
  })
let projects = [],
  brief = emptyBrief('咖啡'),
  choice = choose(brief).ids[0],
  active = '',
  demo = true,
  temp = {},
  checked = [],
  storageOK = true
function readPlan(z) {
  const b = z?.brief
  if (
    !b ||
    typeof b.q !== 'string' ||
    typeof b.t !== 'string' ||
    !Object.hasOwn(types, b.t) ||
    !Array.isArray(b.vals) ||
    b.vals.length !== 10 ||
    !b.vals.every((x) => typeof x === 'string') ||
    typeof z.uid !== 'string' ||
    !/^\w+$/.test(z.uid) ||
    !byid.has(z.choice) ||
    !z.temp ||
    typeof z.temp !== 'object' ||
    Array.isArray(z.temp) ||
    ['name', 'plan', 'goal', 'trial', 'opp', 'proof', 'verdict'].some(
      (key) => z.temp[key] != null && typeof z.temp[key] !== 'string',
    )
  )
    throw Error()
  if (
    isHot(byid.get(z.choice)) ||
    (z.temp.layers != null &&
      (!Array.isArray(z.temp.layers) ||
        !validSet([z.choice, ...z.temp.layers]) ||
        !['name', 'plan', 'goal', 'scene', 'old'].every((k) => typeof z.temp.base?.[k] === 'string'))) ||
    (z.temp.base?.metric !== undefined &&
      (typeof z.temp.base.metric !== 'string' || !z.temp.base.metric.trim() || z.temp.base.metric.length > 4000)) ||
    ['acceptance', 'deviceTarget', 'user', 'pain'].some(k => z.temp.base?.[k] !== undefined &&
      (typeof z.temp.base[k] !== 'string' || z.temp.base[k].length > 4000)) ||
    (z.temp.gap != null && (typeof z.temp.gap !== 'string' || z.temp.gap.length > 160)) ||
    (z.temp.gapEdited !== undefined && z.temp.gapEdited !== true) ||
    (z.temp.relationChoice !== undefined &&
      (!z.temp.layers || typeof z.temp.relationChoice?.uid !== 'string' ||
        !/^[\w-]+$/.test(z.temp.relationChoice.uid) || typeof z.temp.relationChoice.id !== 'string' ||
        !/^[\w-]{5,64}$/.test(z.temp.relationChoice.id))) ||
    (z.temp.moves != null &&
      (!z.temp.layers ||
        typeof z.temp.moves !== 'object' ||
        !z.temp.layers.every((id) => typeof z.temp.moves[id] === 'string' && z.temp.moves[id].trim()))) ||
    (z.temp.comparison != null &&
      (!z.temp.layers || !compareResult(z.temp.comparison, z.temp.layers.length))) ||
    !validAlternative(z.temp) ||
    (z.temp.commercial !== undefined && !validCommercial(z.temp, z.choice)) ||
    (z.temp.retention != null && (!z.temp.comparison || typeof z.temp.retention !== 'string')) ||
    (z.temp.refinedFrom != null &&
      (typeof z.temp.refinedFrom !== 'string' || !/^\w+$/.test(z.temp.refinedFrom))) ||
    (b.start !== undefined && !validStart(b.start)) ||
    (z.temp.parentId != null && (typeof z.temp.parentId !== 'string' || !/^\w+$/.test(z.temp.parentId))) ||
    (z.temp.familyId != null && (typeof z.temp.familyId !== 'string' || !/^\w+$/.test(z.temp.familyId))) ||
    (z.temp.landscape !== undefined && !validLandscape(z.temp.landscape)) ||
    (z.temp.supply !== undefined && !validSupply(z.temp.supply)) ||
    (z.temp.gates !== undefined && !validGates(z.temp.gates)) ||
    (z.temp.team !== undefined && !validTeam(z.temp.team)) ||
    (z.temp.technology !== undefined && !validTechnology(z.temp.technology)) ||
    (z.temp.assets !== undefined && !validAssets(z.temp.assets)) ||
    !validSpecData(z.temp) ||
    (z.temp.deviceUpdates !== undefined && !validDeviceUpdates(z.temp)) ||
    (z.temp.category !== undefined && !validCategory(z.temp.category)) ||
    !Number.isInteger(b.focus) ||
    b.focus < -1 ||
    b.focus >= needs.length ||
    (b.from && (!byid.has(b.from) || isHot(byid.get(b.from)))) ||
    (b.hot && !isHot(byid.get(b.hot))) ||
    (b.lens != null && (!Number.isInteger(b.lens) || !lenses[b.lens])) ||
    (b.i != null && (!Number.isInteger(b.i) || !profiles[b.i])) ||
    (b.signal != null && typeof b.signal !== 'string') ||
    (z.temp.experiment && (!Array.isArray(z.temp.experiment) || z.temp.experiment.length !== 7)) ||
    (z.temp.experimentUnit !== undefined &&
      (!['site','device','service'].includes(z.temp.experimentUnit) ||
       !(z.temp.experimentUnit === 'service' ? z.temp.experiment?.some(Boolean) : z.temp.experiment?.[0]) || !experimentStats(z.temp.experiment, z.temp.experimentUnit).ok))
  )
    throw Error()
  return z
}
const projectShelf = recordStore(labKey, readPlan)
projects = projectShelf.rows
storageOK = !projectShelf.damaged
const labButton = (act, txt, cl = '', id = '') =>
  '<button type="button" class="' +
  cl +
  '" data-lab="' +
  act +
  '" data-id="' +
  safe(id) +
  (act === 'forget' ? '" data-version="' + Number(projectShelf.version(id)) : '') +
  '">' +
  txt +
  '</button>'
const option = (a, value) =>
  a
    .map(
      ([k, v]) =>
        '<option value="' +
        k +
        '" ' +
        (String(value) === String(k) ? 'selected' : '') +
        '>' +
        v +
        '</option>',
    )
    .join('')
function labStart() {
  const b = brief
  $('lab').innerHTML =
    `<div class="labtitle"><h1>创新推演</h1><div class="rdActions"><button type="button" class="linkbtn" data-exchange="inbox">协作收件</button>${labButton('projects', '项目总览', 'linkbtn')}${labButton('archive', '我的方案　' + projects.length, 'outlined', '')}</div></div>
 <form id="brief">${entryChoices()}<div class="inputline"><div class="entry"><label for="idea">创新对象</label><input id="idea" type="search" maxlength="60" autocomplete="off" required placeholder="如 咖啡店、订餐 App、咖啡课" value="${demo ? '' : safe(b.q)}"></div>
 <label class="focus objectKind"><span>类型</span><select id="kind" aria-label="创新对象类型">${option([['', '自动识别'], ...Object.entries(types).map(([k, v]) => [k, physicalTypes.includes(k) && k !== 'other' ? '实物 · ' + v[0] : k === 'app' ? '数字应用 · App' : v[0]])], b.manual || '')}</select></label>
 <label class="focus"><span>优先需求</span><select id="focus">${option([[-1, '综合推演'], ...needs.map((n, i) => [i, n.label])], b.focus)}</select></label><button type="submit" class="primary">开始推演　→</button></div>
 <div class="examples"><span>试试</span>${['咖啡', '香水', '保温杯', '猫砂', '记账 App', '便利店', '零食超市', '生鲜超市', '上门保洁'].map((q) => labButton('sample', q, '', q)).join('')}${labButton('index', '浏览品类与示例 ↗', 'linkbtn')}${b.from ? labButton('unforce', '已指定 ' + (b.hot || b.from) + ' ×', 'forced') : ''}</div>
 <div id="lensRow">${lensOptions()}</div>
 <details id="extra" ${b.signal ? 'open' : ''}><summary>补充场景与观察 <small>选填</small></summary>
 <div class="fields"><label>真实观察或用户原话<textarea id="observed" maxlength="800" rows="2" placeholder="例如，送礼怕选错香味，先买了三支小样。">${safe(b.signal)}</textarea></label>
 <label>来源、日期与样本范围<textarea id="origin" maxlength="300" rows="2" placeholder="日期、来源、样本量，请隐去个人信息。">${safe(b.source)}</textarea></label></div>
 <div class="fieldhead"><span id="matched"></span></div><div id="attributes" class="fields"></div>
 <div class="fieldhead"><button class="outlined" type="submit">重新推演</button></div></details></form>
 <div id="labResult"></div>`
  $('idea').oninput = () => {
    const changed = norm($('idea').value) !== norm(brief.q)
    if (!$('kind').dataset.picked) $('kind').value = changed ? '' : brief.manual || ''
    syncProfile(!changed && !$('kind').dataset.picked)
    if (!demo && changed && $('observed').value === brief.signal && $('origin').value === brief.source) {
      $('observed').value = ''
      $('origin').value = ''
    }
  }
  $('extra').ontoggle = () => {
    if ($('extra').open && demo && !$('idea').value) $('idea').value = brief.q
  }
  $('kind').onchange = () => {
    const q = $('idea').value.trim()
    const manual = $('kind').value
    if (!q) {
      $('kind').dataset.picked = 'true'
      syncProfile()
      return
    }
    // A manual change has the same effect as submitting the form. If only the
    // auto/manual flag changed, keep the active design and its edited fields.
    const next = identify(q, manual)
    if (!demo && norm(q) === norm(brief.q) && next.t === brief.t) {
      brief = { ...brief, manual, uncertain: next.uncertain }
      delete $('kind').dataset.picked
      const warning = document.querySelector('#labResult .kindCorrection')
      if (warning || next.uncertain) renderLab()
      return
    }
    // A saved observation belongs to the original object. Keep newly typed input.
    if (
      active &&
      next.t !== brief.t &&
      $('observed').value === brief.signal &&
      $('origin').value === brief.source
    ) {
      $('observed').value = ''
      $('origin').value = ''
    }
    syncProfile()
    runLab(false)
  }
  $('brief').onsubmit = (e) => {
    e.preventDefault()
    const q = $('idea').value.trim()
    if (
      !$('kind').value &&
      q !== brief.q &&
      /没地方|不方便|每次.+都|不知道怎么|很难|怎么办|无法|总是|找不到/.test(q)
    )
      return openStart('problem', q)
    runLab()
  }
  $('focus').onchange = () => {
    if (lenses[brief.lens] || brief.from) {
      brief = { ...brief, lens: null, from: '', hot: '' }
      $('lensRow').innerHTML = lensOptions()
      document.querySelector('.forced')?.remove()
    }
    if (!$('idea').value.trim() && demo) $('idea').value = b.q
    if ($('idea').value.trim()) runLab(false)
  }
  syncProfile(true)
  renderLab()
}
function syncProfile(useExisting = false) {
  const q = $('idea').value.trim()
  const auto = identify(q || brief.q)
  const m = useExisting ? brief : $('kind').value ? identify(q || brief.q, $('kind').value) : auto
  $('kind').options[0].textContent = q
    ? auto.uncertain
      ? '待确认 · 综合方案'
      : '自动 · ' + auto.label
    : '自动识别'
  $('matched').textContent = (m.match || '自定义场景') + ' / ' + types[m.t][0]
  const fields = {
    venue: ['核心区域', '分区与动线', '配套设施与导视', '试点场所'],
    service: ['核心服务流程', '可选服务', '配套与交接', '服务触点'],
    app: ['核心功能', '可选功能', '配套工具', '使用入口'],
    content: ['核心篇章', '拓展与练习', '索引与辅助资料', '阅读或收听入口'],
    event: ['核心环节', '场次与互动', '入场与现场支持', '参与地点'],
    solution: ['关键步骤与验收', '可选模块', '分工与支持', '试行场景'],
  }[m.t]
  $('attributes').innerHTML = (fields ? [...labels.slice(0, 5), ...fields, labels[9]] : labels)
    .map(
      (l, i) =>
        '<label>' + l + '<input class="factval" maxlength="160" value="' + safe(m.vals[i]) + '"></label>',
    )
    .join('')
}
function runLab(scroll = true, force = false) {
  let q = $('idea').value.trim()
  if (!q) {
    toast('请输入要推演的创新对象')
    $('idea').focus()
    return
  }
  const manual = $('kind').value,
    m = identify(q, manual),
    vals = Array.from(document.querySelectorAll('.factval'), (e, i) => e.value.trim() || m.vals[i])
  const previous = brief
  delete $('kind').dataset.picked
  const sameName = norm(previous.q) === norm(q)
  const sameSubject = sameName && previous.t === m.t
  const start = sameSubject ? previous.start : undefined
  brief = {
    ...m,
    evidenceOrigin:
      sameSubject && $('observed').value.trim() === brief.signal ? brief.evidenceOrigin : undefined,
    manual,
    start,
    custom: !!start || vals.some((x, i) => x !== m.vals[i]),
    vals,
    signal: $('observed').value.trim(),
    source: $('origin').value.trim(),
    focus: Number($('focus').value),
    from: brief.from,
    hot: brief.hot,
    lens: brief.lens,
  }
  const same =
    !force &&
    !demo &&
    active &&
    ['q', 't', 'manual', 'from', 'hot', 'lens', 'focus', 'signal', 'source'].every(
      (k) => previous[k] === brief[k],
    ) &&
    previous.vals.every((v, i) => v === vals[i])
  if (same) brief = previous
  else {
    // Keep the unsaved topic text when naming it or correcting its type.
    // Only an unchanged subject can carry project history.
    const topic = !active && !temp.layers && choice === brief.from && (sameName || demo) ? temp : null
    choice = choose(brief).ids[0]
    demo = false
    temp = sameSubject
      ? {
          ...priorReference(q),
          ...(hasProjectWork(temp) && projectBranch(temp, active)),
        }
      : {}
    if (topic?.plan) temp.plan = topic.plan
    if (topic?.trial) temp.trial = topic.trial
    active = ''
  }
  $('extra').open = false
  renderLab()
  if (scroll) $('labResult').scrollIntoView({ block: 'start' })
}
function card(a, b) {
  const r = design(b, a.id)
  return `<button class="pick" data-lab="pick" aria-pressed="${choice === a.id}" data-id="${a.id}"><span class="letter">${a.id}</span><span><small>${methodTag(b, a)}</small><b>${safe(r.title)}</b><em>${r.action ? '方法参考 · ' : ''}${a.short}</em></span></button>`
}
function renderLab() {
  document.querySelector('[data-page=studio]').textContent = studioTitle(brief)
  rdView = 'design'
  for (const node of document.querySelectorAll('.startOptions [data-start]'))
    node.setAttribute('aria-pressed', String(node.dataset.start === (brief.start?.kind || 'product')))
  resetExplorer()
  const b = brief,
    rs = choose(b),
    ids = rs.ids.includes(choice) ? rs.ids : [choice, ...rs.ids.slice(0, 5)]
  const corrected = active && !b.manual && !b.start && identify(b.q, '', [temp.plan, temp.trial].join(' '))
  const mismatch = corrected && corrected.t !== b.t
  $('labResult').innerHTML =
    `${b.uncertain && !b.manual ? '<div class="kindCorrection">仅凭名称还无法确定类型。先按综合方案推演，可在上方「类型」中指定交付形式。</div>' : ''}${mismatch ? '<div class="kindCorrection">原方案按「' + types[b.t][0] + '」保存。' + labButton('reclassify', '按「' + corrected.label + '」重新推演，保留原稿 →', 'linkbtn') + '</div>' : ''}<div id="basis" class="rline"></div><section id="req" hidden aria-label="当前方案的推演依据"></section>
 <div id="rdNav" role="group" aria-label="研发流程"></div><section id="rdPanel" hidden aria-label="产品研发"></section>
 <div id="rdDesign"><section id="explorer" aria-label="探索模式"></section><div class="worktable"><section class="alternatives"><div class="lhead"><b>探索方向</b>${labButton('all', '全部 96 种 ↗', 'linkbtn')}</div><div class="choices">${ids.map((id) => card(byid.get(id), b)).join('')}</div></section><article id="plan"></article></div></div>`
  drawPlan()
  const track = document.querySelector('.choices'),
    selected = track.querySelector('[aria-pressed=true]')
  if (selected && track.scrollWidth > track.clientWidth)
    track.scrollLeft = selected.offsetLeft - track.firstElementChild.offsetLeft
}
function related(b, id) {
  const profile = !isConnectedDevice(b.q, b.t) && profiles[b.i]
  let a = !b.custom && profile?.[14] === id ? kit.similar[b.i] : null,
    ids = [b.hot, a?.[0], b.similar, types[b.t][14], profile?.[14], '01C', '04A'].filter(
      (x) => byid.has(x) && x !== id,
    )
  let ref = byid.get(ids[0])
  return [ref, ref && ref.id === a?.[0] ? a[1] : '']
}
function evidence(x, desc, secondary = false) {
  return `<section class="ev ${secondary ? 'other' : ''}"><div class="elabel">${secondary ? '补充参照' : '方法来源'}　${x.id} · ${x.market}</div><h4>${x.brand} <span>${x.product}</span></h4>${visual(x, 'inside')}<p><b>${isHot(x) ? '热度记录' : x.src}</b>　${safe(x.origin || x.metric)}</p>${x.proof ? '<p>' + safe(x.proof) + '</p>' : ''}<p><b>产品做法</b>　${safe(x.design)}</p><p><b>${desc ? '可比之处与局限' : '借鉴方法'}</b>　${safe(desc || x.way)}</p>${refs(x)}</section>`
}
function phase(i, label, body) {
  return '<section class="phase"><h3><span>0' + i + '</span>' + label + '</h3>' + body + '</section>'
}
function model(b, c, ed = {}) {
  // A saved task sheet takes precedence over the control snapshot and the
  // matrix suggestion. Keep authored proposals and test instructions intact.
  const criterion = ed.spec?.items[0]
  const delivery = deliveryProfile(b)
  const connected = isConnectedDevice(b.q, b.t)
  const device = connected || (b.t === 'app' && appTask(b.q) === 'device')
  // Older saved plans can contain an unedited watch example. Never carry
  // its audience or timing experiment into a pairing or sync brief.
  const original = profiles[b.i]
  if (device && !b.custom && original && b.vals.every((v, i) => v === original[i + 2]))
    b = { ...b, vals: deviceBrief(b.q) }
  const solution = b.t === 'solution'
  const study = (device || solution || b.t === 'service') && ed.review && linkName(ed)
  if (study || ((device || solution) && ed.base)) {
    const vals = b.vals.slice()
    vals[0] = study?.user || ed.spec?.user || ed.base?.user || vals[0]
    vals[1] = study?.scene || ed.base?.scene || ed.spec?.scene || vals[1]
    vals[3] = study?.pain || ed.base?.pain || vals[3]
    vals[4] = study?.alt || ed.base?.old || vals[4]
    b = { ...b, vals }
  }
  const deviceTest = device && !ed.layers && ed.trial && /配对|绑定|同步|补传|固件|激活|重连|计步|去重|升级/.test(ed.trial)
  const deviceTarget = device ? criterion?.target || ed.base?.deviceTarget || (deviceTest ? ed.trial : '') : ''
  // Keep the team's stated matching or handover criterion verbatim. The
  // target field still requires a separate decision before acceptance.
  const tradingTest = delivery?.trading && !b.custom && !ed.layers && ed.trial &&
    /交接|交付|验收|面交|匹配|撮合|成交|争议|纠纷/.test(ed.trial)
  const acceptance = solution ? ed.spec?.items.map(i => i.target).join('。') || ed.base?.acceptance ||
    (!ed.layers && /验收|联签|签收|达标|不超过|分钟内|至少|不低于|≤|≥/.test(ed.trial || '') ? ed.trial : '') : ''
  const serviceTarget = b.t === 'service' && (study?.kind === 'public' || publicService(b.q, ed.plan))
    ? ed.spec?.items.map(i => i.target).join('。') || (/[0-9０-９]/.test(ed.trial || '') ? ed.trial : '') : ''
  const measure = criterion?.metric || (serviceTarget && serviceTarget.split(/[，。；]/)[0].slice(0,240)) || (acceptance && acceptance.slice(0, 240)) || ed.base?.metric || (tradingTest || deviceTest ? ed.trial.slice(0, 240) : undefined)
  let d = design(b, c, measure),
    a = byid.get(c),
    n = d.n,
    [user, scene, job, pain, old, part, option, pair, channel, metric] = b.vals,
    [ref, desc] = related(b, c),
    focus = choose(b).focus
  if (d.second) {
    const s = kit.second[b.i]
    ;[user, scene, job, pain, old] = s.slice(3, 8)
    metric = s[10]
    channel = s[11]
  }
  if (measure) metric = measure
  else if (!b.custom && d.metric) metric = d.metric
  const firstPair = device && isFirstPair(b, metric, deviceTarget, ed.goal)
  let name = ed.name || d.title,
    goal = ed.goal || criterion?.promise || job,
    plan = ed.plan || d.what,
    trial = ed.trial || d.trial,
    opp =
      ed.opp ||
      '尝试把「' +
        name +
        '」作为独立的' +
        d.category +
        '。' +
        d.opportunity +
        '，让顾客在它和「' +
        old +
        '」之间做选择。',
    proof = ed.proof || '',
    verdict = ed.verdict || '尚未实测'
  let prioritise = !d.featured
  let why =
    b.start?.method === c
      ? '先请目标用户复现「' + pain + '」，再验证这个方向。'
      : d.second
        ? '这个场景中，「' + job + '」也许和基础功能一样重要。'
        : prioritise
          ? n.hyp + '。'
          : '用户可能愿意为「' + job + '」单独改变现有做法。'
  let guide = d.second
    ? '访谈后再用实际的选择和复用来核对动机。'
    : prioritise
      ? n.doit + '。'
      : '先保留能改善「' + metric + '」的部分，其他改动等试用后再决定。'
  if (ed.commercial) {
    const route = selectedRoute(ed)
    user = study?.user || route.customer
    scene = study?.scene || ed.commercial.context.scene
    old = study?.alt || ed.commercial.context.old
    pain = study?.pain || ed.commercial.context.pain
    channel = route.channel
    d = { ...d, mock: route.delivery }
    why = '观察「' + user + '」是否愿意为「' + goal + '」改变现有做法。'
    guide = '优先排查' + route.risk + '。'
  }
  const methods = methodsOf(c, ed)
  if (methods.includes(ref)) {
    ref = null
    desc = ''
  }
  return {
    t: b.t,
    connected,
    device,
    firstPair,
    deviceTarget,
    publicService: study?.kind === 'public',
    serviceTarget,
    acceptance,
    firstVisit: firstVisit(b),
    delivery,
    methods,
    d,
    a,
    n,
    user,
    scene,
    job,
    pain: study?.pain || ed.gap || pain,
    old,
    part,
    option,
    pair,
    channel,
    metric,
    ref,
    desc,
    name,
    goal,
    plan,
    trial,
    opp,
    proof,
    verdict,
    why,
    guide,
  }
}
function singleControl(uid) {
  if (temp.base) return temp.base
  const { name, plan, goal, old, scene, trial, opp, metric, device, deviceTarget, user, pain, acceptance, t } = model(brief, choice, temp)
  return { name, plan, goal, old, scene, trial, opp, metric, uid, ...(device && { deviceTarget, user, pain }), ...(t === 'solution' && { acceptance: acceptance.slice(0, 4000), user, pain }) }
}
function drawPlan() {
  const b = brief,
    m = model(b, choice, temp),
    {
      d,
      a,
      n,
      user,
      scene,
      pain,
      old,
      channel,
      metric,
      ref,
      desc,
      name,
      goal,
      plan,
      trial,
      opp,
      proof,
      verdict,
    } = m
  const result = $('plan')
  if (!result) return
  $('basis').innerHTML = basisBar()
  const selected = document.querySelector('.choices [data-id="' + choice + '"] b')
  if (selected && !temp.layers) selected.textContent = name
  result.innerHTML = `<div class="ptop"><span>${methodLine(m.methods, b)}　/　${n.label}</span><small>待验证概念</small></div>
 <div class="feature"><div><h2>${safe(name)}</h2><p class="focusline">${safe(user)}，${safe(scene)}，希望${safe(goal)}。</p><p class="planSteps">${safe(plan)}</p></div>
 <div class="cover">${planCover(m)}</div></div>
 <div class="tools2">${labButton('edit', '编辑方案', 'outlined')}${labButton('save', active ? '更新方案' : '保存方案', 'primary')}${labButton('export', '导出方案 ↓', 'outlined')}<button type="button" class="outlined toBrand" data-art="enter">${studioTitle(b)} ↗</button></div>
 ${mixReview()}${planLink()}${sessionNonce ? innovationUI() : ''}
 ${phase(
   1,
   '需求假设',
   `
 ${b.start ? '<p><b>机会假设</b>　' + safe(startText(b)) + '　<button type="button" data-start="' + b.start.kind + '" class="linkbtn">重选方向</button></p>' : ''}
 ${b.signal ? '<div class="quote"><b>用户观察</b><p>“' + safe(b.signal) + '”</p><small>' + safe(b.source || '来源待补充') + '</small></div>' : ''}
 <p>${safe(pain)}</p><p><b>现有替代</b>　${safe(old)}</p>
 <details id="sourceDeck"><summary>案例与来源 · ${m.methods.map((x) => x.short).join(' / ')}${ref ? ' / ' + ref.brand : ''}</summary>
 ${researchNote(b)}<div class="egrid">${m.methods.map((x) => evidence(x, '')).join('')}${ref ? evidence(ref, desc, true) : ''}</div></details>`,
 )}
 ${phase(
   2,
   '品类机会',
   `<p>${safe(opp)}</p><div class="rdActions">${rdButton('technology', m.delivery ? '查实施方法、拆解技术矛盾 →' : '查工艺、拆解技术矛盾 →')}${rdButton('assets', '参考历史项目 →')}</div><p><b>${d.action ? '试点原型' : '打样'}</b>　${safe(d.mock)}</p><p><b>试点渠道</b>　${safe(channel)}</p>`,
 )}
 ${phase(
   3,
   '验证方案',
   `<p>${safe(trial)}</p>${validationStep(temp, m, linkName(temp))}<p><b>指标</b>　${safe(metric)}${d.action ? '' : '、' + n.metric}</p>
 <div class="record"><b>${safe(verdict)}</b>${expShow(temp.experiment, temp.experimentUnit)}${proof ? '<p>' + safe(proof) + '</p>' : ''}<div>${labButton('experiment', '录入小试数据', 'linkbtn')} 　 ${labButton('edit', '记录结果', 'linkbtn')}</div></div>`,
 )}
 <div class="rdFoot" id="planFoot"></div>`
  renderExplorer()
  renderDevelopment(m)
}
function pickLab(id) {
  if (!byid.has(id)) return
  $('modal').close()
  if (id === choice && !temp.layers) {
    if (small.matches) $('plan').scrollIntoView({ block: 'start' })
    return
  }
  choice = id
  temp = { ...priorReference(brief.q), ...(hasProjectWork(temp) && projectBranch(temp, active)) }
  active = ''
  renderLab()
  const y = $('labResult').getBoundingClientRect().top
  if (small.matches) $('plan').scrollIntoView({ block: 'start' })
  else if (y < 75) $('labResult').scrollIntoView({ block: 'start' })
}
function allLab() {
  modal(
    brief.q + ' · 全部方向',
    `<div class="picker"><div class="fieldhead"><select id="lrow" aria-label="创新角度">${option([['', '全部角度'], ...rows.map((r, i) => [i, r])], '')}</select><select id="lcol" aria-label="创新动作">${option([['', '全部动作'], ...cols.map((r, i) => [i, r])], '')}</select><b id="total"></b></div><div class="lookup"></div></div>`,
  )
  function update() {
    const r = $('lrow').value,
      c = $('lcol').value,
      set = full.filter((a) => (!r || a.r === +r) && (!c || a.c === +c))
    $('total').textContent = set.length + ' 种'
    document.querySelector('.lookup').innerHTML = set.map((a) => card(a, brief)).join('')
  }
  $('lrow').onchange = $('lcol').onchange = update
  update()
}
const edits = [
  ['name', '方案名称'],
  ['goal', '用户要完成的事'],
  ['plan', '产品设计与关键细节'],
  ['opp', '品类定义与替代对象'],
  ['trial', '验证实验和放弃条件'],
  ['proof', '实测记录 · 日期、样本、对照与反例'],
]
function editPlan() {
  const m = model(brief, choice, temp)
  modal(
    '编辑方案与验证记录',
    '<div class="editor">' +
      edits
        .map(
          ([k, label], i) =>
            '<label>' +
            label +
            '<textarea id="edit-' +
            k +
            '" maxlength="' +
            (i ? 1800 : 80) +
            '" rows="' +
            (i < 2 ? 1 : 3) +
            '">' +
            safe(m[k]) +
            '</textarea></label>',
        )
        .join('') +
      '<p class="rdNote">实测记录会同步为真需求验证中的待核实线索。改写或清空记录只影响仍与方案同步的线索，已在研究中编辑或归类的材料会保留。</p>' +
      (temp.commercial || temp.spec || temp.review || temp.category || hasProjectWork(temp)
        ? '<p class="rdNote">修改方案名称、用户任务或设计会另存新版，新版保留品类研究、成员和项目基本信息。经营试算、技术记录、验收、交易、任务和决策留在原版本。</p>'
        : '') +
      '<label>当前判断　<select id="verdict">' +
      option(
        ['尚未实测', '正在验证', '继续小试', '修改后重试', '暂时放弃'].map((x) => [x, x]),
        m.verdict,
      ) +
      '</select></label><div class="rdError" role="alert"></div><div class="tools2">' +
      labButton('edited', '保存方案', 'primary') +
      labButton('cancel', '取消', 'outlined') +
      '</div></div>',
  )
}
async function savePlan({ message = '已保存到「我的方案」', research, draft = temp, proofOnly = false } = {}) {
  const editor = temp
  const q = {
    uid: active || crypto.randomUUID().replaceAll('-', ''),
    choice,
    brief: structuredClone(brief),
    temp: structuredClone(draft),
    date: new Date().toLocaleDateString('zh-CN'),
  }
  const plans = [q, ...projects.filter((x) => x.uid !== active)]
  if (!(await saveWorkspace({ plans, research, linked: draft.review, proofOnly }))) return false
  // A type or focus change can start another design while this save is queued.
  // The commit belongs in the archive, but cannot resume actions in the new editor.
  if (temp !== editor) {
    toast('原方案已保存。当前方案请另行保存。')
    return false
  }
  active = q.uid
  temp = draft
  drawPlan()
  toast(message)
  return true
}
function archive() {
  checked = checked.filter((uid) => projects.some((x) => x.uid === uid))
  modal(
    '我的方案 · ' + projects.length,
    `<p class="muted">${storageOK ? '保存在当前浏览器。勾选两份方案，可对比需求依据、设计和验证结果。' : '本地保存不可用，请及时导出副本。'}</p>
 <div class="tools2">${labButton('contrast', '对比所选 ' + checked.length + ' / 2', 'primary')}${projects.length ? labButton('allfiles', '导出全部 ↓', 'outlined') : ''}</div>
 ${
   projects
     .map((z) => {
       let m = model(z.brief, z.choice, z.temp)
       return (
         '<div class="summary"><label><input type="checkbox" data-check="' +
         z.uid +
         '" ' +
         (checked.includes(z.uid) ? 'checked' : '') +
         '> ' +
         safe(m.name) +
         '</label><small>' +
         safe(z.brief.q) +
         '　/　' +
         methodLine(m.methods, z.brief) +
         '　/　' +
         safe(m.verdict) +
         '　/　' +
         safe(z.date) +
         '</small><div>' +
         labButton('load', '打开方案', 'linkbtn', z.uid) +
         labButton('progress', '研发评审', 'linkbtn', z.uid) +
         labButton('stage', '阶段决策', 'linkbtn', z.uid) +
         labButton('onefile', '导出 ↓', 'subtle', z.uid) +
         labButton('forget', '移除', 'subtle', z.uid) +
         '</div></div>'
       )
     })
     .join('') || '<div class="empty">先选一个方向，点击「保存方案」。</div>'
 }`,
  )
}
function contrast() {
  if (checked.length !== 2) return
  const pair = checked.map((uid) => projects.find((x) => x.uid === uid)),
    ms = pair.map((z) => model(z.brief, z.choice, z.temp))
  const lines = [
    ['创新方向', (m, i) => methodLine(m.methods, pair[i].brief)],
    ['经营假设', (m, i) => pair[i].temp.commercial ? routeSummary(pair[i].temp.commercial) : '—'],
    ['组合对照', (m, i) => compareResult(pair[i].temp.comparison) || '—'],
    [
      '设计取舍',
      (m, i) => {
        const t = pair[i].temp
        return [...reviewLines(t, pair[i].brief), t.retention, t.iteration].filter(Boolean).join(' / ') || '—'
      },
    ],
    ['面向人群', 'user'],
    ['触发场景', 'scene'],
    ['需求假设', 'why'],
    [
      '推演依据',
      (m, i) => {
        const r = linkName(pair[i].temp)
        return r
          ? basisStatus(r, pair[i].temp) + ' · ' + judge(scopedSales(r, pair[i].temp)).gap
          : '当前版本待验证'
      },
    ],
    [
      '实际线索',
      (m, i) => [pair[i].brief.signal, pair[i].brief.source].filter(Boolean).join(' · ') || '尚无一手线索',
    ],
    ['设计方案', 'plan'],
    ['品类机会', 'opp'],
    ['研发进度', (m, i) => developmentText(pair[i].temp, m)],
    ['当前机会', (m, i) => landscapeDraft(pair[i].temp, linkName(pair[i].temp)).problem || '待提炼'],
    ['项目安排', (m, i) => projectAssignment(pair[i].temp, linkName(pair[i].temp))],
    ['案例依据', (m) => m.methods.map((x) => x.brand + ' · ' + x.design).join(' / ')],
    ['验证实验', 'trial'],
    ['观察指标', 'metric'],
    ['验证记录', (m, i) => m.verdict + '　' + m.proof + ' ' + experimentStats(pair[i].temp.experiment, pair[i].temp.experimentUnit).text],
  ]
  modal(
    '比较两个方案',
    labButton('archive', '← 我的方案', 'linkbtn') +
      '<div class="two compareplan">' +
      ms.map((m) => '<div><h3>' + safe(m.name) + '</h3>' + visual(m.a, 'pair') + '</div>').join('') +
      '</div>' +
      lines
        .map(
          ([l, k]) =>
            '<div class="comrow"><div class="label">' +
            l +
            '</div><div class="two">' +
            ms.map((m, i) => '<p>' + safe(typeof k === 'string' ? m[k] : k(m, i)) + '</p>').join('') +
            '</div></div>',
        )
        .join('') +
      labButton('pairfile', '导出两份方案 ↓', 'primary'),
  )
}
function exportPlans(items) {
  const rows = items
    .map(({ brief: b, choice: c, temp: t }) => {
      const m = model(b, c, t),
        { n, ref, desc } = m
      const src = (x) =>
        [
          x.id + ' ' + x.brand + ' · ' + x.product + '（' + x.market + '）',
          steps[x.id].join(' → '),
          (x.src || '热度数据') + '　' + (x.origin || x.metric),
          x.proof || '',
          x.design,
          '方法　' + x.way,
          ...x.refs.map(([label, url]) => '[' + label + '](' + url + ')'),
          pics[x.id] ? '[案例图源](' + pics[x.id][0] + ')' : '',
        ]
          .filter(Boolean)
          .join('\n\n')
      return [
        '# ' + m.name,
        b.q + ' · ' + types[b.t][0] + ' · ' + methodLine(m.methods, b) + ' · ' + n.label,
        t.layers ? '组合前　' + t.screening + '\n\n单一版　' + t.base.name + ' · ' + t.base.plan : '',
        t.gap ? '单一版待解决　' + t.gap : '',
        t.commercial ? commercialReport(t) : '',
        automaticText(t, m, linkName(t)),
        t.layers ? '组合复核　' + needCheck(scopedSales(linkName(t), t), t.comparison).label : '',
        t.comparison ? compareResult(t.comparison) + '　' + t.comparison.source : '',
        t.comparison ? '## 组合贡献验证' : '',
        ...reviewLines(t, b),
        t.retention ? '上次取舍　' + t.retention : '',
        startText(b),
        developmentText(t, m),
        '## 需求与证据',
        '用户与场景　' + m.user + '，' + m.scene,
        '目标　' + m.goal,
        '痛点假设　' + m.pain,
        '现有替代　' + m.old,
        '用户输入　' + (b.signal || '暂无直接用户证据'),
        '线索来源　' + (b.source || '未填写'),
        '待验证推断　' + m.why + ' ' + m.guide,
        '## 产品与品类方案',
        m.plan,
        m.opp,
        '首版　' + m.d.mock,
        '触点　' + m.channel,
        '## 验证与决策',
        '访谈　' + n.ask,
        m.trial,
        '观察　' + m.metric + (m.d.action ? '' : '、' + n.metric),
        '商业验证　给出能兑现的价格。跟踪真实预约或付费、每单贡献与下一次主动选择。',
        '品类判断　用户能否独立说出新用途、指出被替代的选择，并在下一次同类场景里主动再选？',
        experimentStats(t?.experiment, t?.experimentUnit).text,
        '当前判断　' + m.verdict,
        m.proof || '暂无实验记录',
        ...(lensOf(b)
          ? [lensOf(b).pagesText, lensOf(b).name + '　' + lensOf(b).material, lensOf(b).move, lensOf(b).check]
          : []),
        landscapeText(t, m, linkName(t)),
        technologyText(t, m, linkName(t)),
        specText(t, m),
        supplyText(t, m, linkName(t)),
        gatesText(t, m, linkName(t)),
        teamText(t, m, linkName(t)),
        assetsText(t, m, linkName(t)),
        categoryText(t),
        t?.brandPack ? packText(t.brandPack, b, m) : '',
        t.iteration || '',
        t.refinementNotes ? '精简前逐项结果　' + t.refinementNotes : '',
        linkName(t)
          ? reportText(linkName(t), t, false)
          : priorStudy(t)
            ? t.originRev === priorStudy(t).rev
              ? '## 前版参考，需重新验证\n' + reportText(priorStudy(t))
              : '前版依据已变化，暂停引用。'
            : '',
        '## 可追溯的参考案例',
        ...m.methods.map(src),
        ref ? src(ref) : '',
        desc,
        '以上概念来自本地推演或模型建议与用户输入。案例表现无法证明本方案有需求，实际效果须另行验证。',
      ]
        .filter(Boolean)
        .join('\n\n')
    })
    .join('\n\n---\n\n')
  downloadR(
    rows,
    '创新方案-' +
      (items.length === 1
        ? items[0].brief.q.replace(/[^a-z0-9\u4e00-\u9fff]/gi, '') + '-' + items[0].choice
        : '合集') +
      '.md',
  )
}
document.addEventListener('change', (e) => {
  let id = e.target.dataset.check
  if (!id) return
  if (e.target.checked && checked.length === 2) {
    e.target.checked = false
    return
  }
  checked = checked.includes(id) ? checked.filter((i) => i !== id) : [...checked, id]
  const el = document.querySelector('[data-lab=contrast]')
  el.textContent = '对比所选 ' + checked.length + ' / 2'
  el.disabled = checked.length !== 2
})
document.addEventListener('click', async (e) => {
  let el = e.target.closest('button')
  if (!el || el.disabled) return
  let { lab, id, act } = el.dataset
  if (act === 'zoom') {
    zoom(byid.get(id))
    return
  }
  if (act === 'apply') {
    const x = byid.get(id),
      draft = saved[id] || {},
      q = draft.target?.trim(),
      signal = draft.signal?.trim(),
      plan = draft.change?.trim(),
      trial = draft.test?.trim()
    if (q || signal || plan || trial) {
      // A written topic starts its own study, even if another product shares its name.
      brief = emptyBrief(q || brief.q, '', [plan, trial].join(' '))
      brief.signal = signal || ''
      brief.source = signal ? '我的选题 · ' + id : ''
      demo = !q
      temp = {}
      if (plan) temp.plan = plan
      if (trial) temp.trial = trial
    } else temp = priorReference(brief.q)
    brief = { ...brief, lens: null, focus: -1, from: x.near?.[0] || id, hot: isHot(x) ? id : '' }
    choice = brief.from
    active = ''
    go('lab')
    $('idea').focus({ preventScroll: true })
    return
  }
  if (!lab) return
  const z = projects.find((x) => x.uid === id)
  // An autosave may have accepted a removal while the list was open.
  if ((!z && ['load', 'collaborate', 'stage', 'progress', 'onefile'].includes(lab)) ||
      (['contrast', 'pairfile'].includes(lab) && checked.some((uid) => !projects.some((p) => p.uid === uid)))) {
    archive()
    toast('方案已移除，请重新选择。')
    return
  }
  switch (lab) {
    case 'experiment':
      experimentForm()
      break
    case 'applydata':
      applyExperiment()
      break
    case 'contrastLens':
      contrastLens(+id)
      break
    case 'lenslist':
      lensList()
      break
    case 'lens':
    case 'normal': {
      $('modal').close()
      if (!$('idea').value.trim()) $('idea').value = brief.q
      brief = { ...brief, from: '', hot: '', lens: lab === 'lens' ? +id : null }
      $('focus').value = '-1'
      runLab(false, true)
      labStart()
      if (lab === 'lens') $('labResult').scrollIntoView({ block: 'start' })
      break
    }
    case 'index':
      modal(
        '选择创新对象',
        '<p class="muted">输入名称或选择已有场景。可在名称旁调整类型，再补充用户与使用条件。</p>' +
          Object.entries(types)
            .map(([k, v]) => {
              const examples = {
                content: ['电子书', '在线课程', '播客'],
                event: ['咖啡节', '行业展会', '马拉松'],
                solution: ['门店数字化解决方案', '软硬一体化方案'],
              }
              const group = profiles
                .filter((p) => p[1] === k)
                .map((p) => p[0].split('|')[0])
                .concat(examples[k] || [])
              return group.length
                ? '<section class="pindex"><h3>' +
                    v[0] +
                    '</h3>' +
                    group.map((p) => labButton('sample', safe(p), 'outlined', p)).join('') +
                    '</section>'
                : ''
            })
            .join(''),
      )
      break
    case 'reclassify':
      $('idea').value = brief.q
      $('kind').value = ''
      syncProfile()
      runLab(true, true)
      break
    case 'sample':
      $('modal').close()
      $('idea').value = id
      $('kind').value = ''
      $('observed').value = ''
      $('origin').value = ''
      syncProfile()
      runLab(false)
      break
    case 'unforce':
      brief = { ...brief, hot: '', from: '' }
      el.remove()
      if (!$('idea').value) $('idea').value = brief.q
      runLab(false, true)
      break
    case 'revise':
      switchDevelopment('design', false)
      $('extra').open = true
      if (demo && !$('idea').value) $('idea').value = brief.q
      $('brief').scrollIntoView({ block: 'start' })
      break
    case 'pick':
      if (explorer.mode === 'mix') {
        $('modal').close()
        const ids = explorer.ids
        if (id === choice) return toast('请先在单一创新中切换主方向')
        if (ids.includes(id)) ids.splice(ids.indexOf(id), 1)
        else if (ids.length < maxMethods) ids.push(id)
        else return toast('最多选择 6 个方向')
        renderExplorer()
        break
      }
      pickLab(id)
      break
    case 'all':
      if (explorer.mode === 'mix') return chooseLayer(null)
      allLab()
      break
    case 'edit':
      editPlan()
      break
    case 'cancel':
      $('modal').close()
      break
    case 'edited': {
      const old = model(brief, choice, temp)
      const before = { temp, active }
      temp = { ...temp, ...Object.fromEntries(edits.map(([k]) => [k, $('edit-' + k).value.trim()])) }
      const changed =
        ['plan', 'goal', 'name'].some((k) => old[k] !== temp[k]) || (temp.category && old.opp !== temp.opp)
      const detached = temp.alternative && (temp.plan !== old.plan || temp.goal !== old.goal)
      if (changed && gatePaused(gateSummary(temp).decision)) {
        temp = before.temp
        $('mcontent').querySelector('.rdError').textContent = '当前版本已暂停，恢复后再修改设计。仍可单独保存验证记录。'
        return
      }
      if (changed && temp.brandPack) {
        temp.artId = crypto.randomUUID()
        if (temp.brandPack.label === old.name.slice(0, 28))
          temp.brandPack = { ...temp.brandPack, label: temp.name.slice(0, 28) }
      }
      if (
        changed &&
        (temp.alternative ||
          temp.spec ||
          hasProjectWork(temp) ||
          temp.category ||
          temp.review ||
          temp.comparison ||
          temp.experiment ||
          old.proof ||
          old.verdict !== '尚未实测')
      ) {
        if (temp.review) Object.assign(temp, priorReference(brief.q))
        if (detached) {
          if (temp.trial === old.trial) temp.trial = '按修改后的目标重新定义验收条件，另取样本核对实际选择与交付成本。'
          if (temp.opp === old.opp) temp.opp = '新设计的目标顾客、替代对象和渠道待核对。'
          for (const key of ['commercial','alternative','base','layers','moves','gap','gapEdited','relationChoice','screening'])
            delete temp[key]
        }
        delete temp.spec
        delete temp.samples
        delete temp.deviceUpdates
        delete temp.category
        const inherited = projectBranch(temp, active)
        delete temp.gates
        delete temp.supply
        delete temp.technology
        delete temp.assets
        delete temp.team
        Object.assign(temp, inherited)
        delete temp.review
        delete temp.experiment
        delete temp.experimentUnit
        delete temp.comparison
        delete temp.retention
        active = ''
        if (old.proof === temp.proof) temp.proof = ''
        temp.verdict = '尚未实测'
      } else temp.verdict = $('verdict').value
      const proofOnly = temp.proof !== old.proof && temp.verdict === old.verdict &&
        edits.every(([key]) => key === 'proof' || old[key] === temp[key])
      const review = linkName(temp)
      const changes = review && proofChanges(review, old.proof, temp.proof)
      const next = changes && revisedStudy(review, changes)
      if ((!changes || next) && await savePlan({ proofOnly, research: next && withStudy(next) })) {
        if (next && study === review) {
          study = linkName(temp)
          renderR()
        }
        if (detached) renderLab()
        $('modal').close()
      }
      else {
        ;({ temp, active } = before)
        drawPlan()
        $('mcontent').querySelector('.rdError').textContent = '未保存。' + (studyWarning || '请检查存储空间或其他页面的修改后重试。')
      }
      break
    }
    case 'save':
      savePlan()
      break
    case 'export':
      exportPlans([{ brief, choice, temp }])
      break
    case 'onefile':
      exportPlans([z])
      break
    case 'allfiles':
      exportPlans(projects)
      break
    case 'pairfile':
      exportPlans(checked.map((k) => projects.find((x) => x.uid === k)))
      break
    case 'projects':
      projectDashboard()
      break
    case 'archive':
      archive()
      document.querySelector('[data-lab=contrast]').disabled = checked.length !== 2
      break
    case 'contrast':
      contrast()
      break
    case 'collaborate':
    case 'stage':
    case 'progress':
    case 'load':
      ;({ brief, choice, temp, uid: active } = structuredClone(z))
      demo = false
      $('modal').close()
      labStart()
      if (lab === 'collaborate') switchDevelopment('team')
      else if (lab === 'stage') switchDevelopment('gates')
      else if (lab === 'progress') switchDevelopment('review')
      else $('labResult').scrollIntoView({ block: 'start' })
      break
    case 'forget':
      el.textContent = '确认移除？'
      el.dataset.lab = 'erase'
      break
    case 'erase': {
      if (Number(el.dataset.version) !== projectShelf.version(id)) {
        archive()
        toast('方案已变化，未移除。请重新核对。')
        break
      }
      if (!(await saveWorkspace({ plans: projects.filter((x) => x.uid !== id), removing: { plan: id } }))) break
      if (active === id) active = ''
      archive()
      drawPlan()
      break
    }
  }
})
