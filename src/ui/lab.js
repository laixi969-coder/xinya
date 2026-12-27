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
  emptyBrief = (q) => ({
    ...identify(q),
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
const projectShelf = recordStore(labKey, (z) => {
  const b = z?.brief
  if (
    !b ||
    typeof b.q !== 'string' ||
    !Object.hasOwn(types, b.t) ||
    !Array.isArray(b.vals) ||
    b.vals.length !== 10 ||
    !b.vals.every((x) => typeof x === 'string') ||
    typeof z.uid !== 'string' ||
    !/^\w+$/.test(z.uid) ||
    !byid.has(z.choice) ||
    !z.temp ||
    typeof z.temp !== 'object'
  )
    throw Error()
  if (
    isHot(byid.get(z.choice)) ||
    (z.temp.layers != null &&
      (!Array.isArray(z.temp.layers) ||
        !validSet([z.choice, ...z.temp.layers]) ||
        !['name', 'plan', 'goal', 'scene', 'old'].every((k) => typeof z.temp.base?.[k] === 'string'))) ||
    (z.temp.gap != null && (typeof z.temp.gap !== 'string' || z.temp.gap.length > 160)) ||
    (z.temp.moves != null &&
      (!z.temp.layers ||
        typeof z.temp.moves !== 'object' ||
        !z.temp.layers.every((id) => typeof z.temp.moves[id] === 'string' && z.temp.moves[id].trim()))) ||
    (z.temp.comparison != null &&
      (!z.temp.layers || !compareResult(z.temp.comparison, z.temp.layers.length))) ||
    (z.temp.retention != null && (!z.temp.comparison || typeof z.temp.retention !== 'string')) ||
    (z.temp.refinedFrom != null &&
      (typeof z.temp.refinedFrom !== 'string' || !/^\w+$/.test(z.temp.refinedFrom))) ||
    !Number.isInteger(b.focus) ||
    b.focus < -1 ||
    b.focus >= needs.length ||
    (b.from && (!byid.has(b.from) || isHot(byid.get(b.from)))) ||
    (b.hot && !isHot(byid.get(b.hot))) ||
    (b.lens != null && (!Number.isInteger(b.lens) || !lenses[b.lens])) ||
    (b.i != null && (!Number.isInteger(b.i) || !profiles[b.i])) ||
    (b.signal != null && typeof b.signal !== 'string') ||
    (z.temp.experiment && (!Array.isArray(z.temp.experiment) || z.temp.experiment.length !== 7))
  )
    throw Error()
  return z
})
projects = projectShelf.rows
storageOK = !projectShelf.damaged
const labButton = (act, txt, cl = '', id = '') =>
  '<button type="button" class="' +
  cl +
  '" data-lab="' +
  act +
  '" data-id="' +
  safe(id) +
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
    `<div class="labtitle"><h1>创新推演</h1>${labButton('archive', '我的方案　' + projects.length, 'outlined', '')}</div>
 <form id="brief"><div class="inputline"><div class="entry"><label for="idea">产品或品类</label><input id="idea" type="search" maxlength="60" autocomplete="off" required placeholder="例如 护手霜、宠物食品、健身房" value="${demo ? '' : safe(b.q)}"></div>
 <label class="focus"><span>优先需求</span><select id="focus">${option([[-1, '综合推演'], ...needs.map((n, i) => [i, n.label])], b.focus)}</select></label><button type="submit" class="primary">开始推演　→</button></div>
 <div class="examples"><span>试试</span>${['咖啡', '香水', '保温杯', '猫砂', '记账 App', '便利店'].map((q) => labButton('sample', q, '', q)).join('')}${labButton('index', '浏览 ' + profiles.length + ' 个品类 ↗', 'linkbtn')}${b.from ? labButton('unforce', '已指定 ' + (b.hot || b.from) + ' ×', 'forced') : ''}</div>
 <div id="lensRow">${lensOptions()}</div>
 <details id="extra" ${b.signal ? 'open' : ''}><summary>补充场景与观察 <small>选填</small></summary>
 <div class="fields"><label>真实观察或用户原话<textarea id="observed" maxlength="800" rows="2" placeholder="例如，送礼怕选错香味，先买了三支小样。">${safe(b.signal)}</textarea></label>
 <label>来源、日期与样本范围<textarea id="origin" maxlength="300" rows="2" placeholder="日期、来源、样本量，请隐去个人信息。">${safe(b.source)}</textarea></label></div>
 <div class="fieldhead"><label>产品类型　<select id="kind">${option([['', '自动识别'], ...Object.entries(types).map(([k, v]) => [k, v[0]])], b.manual || '')}</select></label><span id="matched"></span></div><div id="attributes" class="fields"></div>
 <div class="fieldhead"><button class="outlined" type="submit">重新推演</button></div></details></form>
 <div id="labResult"></div>`
  $('idea').oninput = () => {
    const changed = norm($('idea').value) !== norm(brief.q)
    if (changed) $('kind').value = ''
    else $('kind').value = brief.manual || ''
    syncProfile(!changed)
    if (!demo && changed && $('observed').value === brief.signal && $('origin').value === brief.source) {
      $('observed').value = ''
      $('origin').value = ''
    }
  }
  $('extra').ontoggle = () => {
    if ($('extra').open && demo && !$('idea').value) $('idea').value = brief.q
  }
  $('kind').onchange = () => syncProfile()
  $('brief').onsubmit = (e) => {
    e.preventDefault()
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
  const m = useExisting ? brief : identify($('idea').value.trim() || '新产品', $('kind').value)
  $('matched').textContent = m.match ? m.match + ' / ' + m.label : '通用 · ' + m.label
  $('attributes').innerHTML = labels
    .map(
      (l, i) =>
        '<label>' + l + '<input class="factval" maxlength="160" value="' + safe(m.vals[i]) + '"></label>',
    )
    .join('')
}
function runLab(scroll = true, force = false) {
  let q = $('idea').value.trim()
  if (!q) {
    toast('请输入产品或品类')
    $('idea').focus()
    return
  }
  const manual = $('kind').value,
    m = identify(q, manual),
    vals = Array.from(document.querySelectorAll('.factval'), (e, i) => e.value.trim() || m.vals[i])
  const previous = brief
  brief = {
    ...m,
    evidenceOrigin: $('observed').value.trim() === brief.signal ? brief.evidenceOrigin : undefined,
    manual,
    custom: vals.some((x, i) => x !== m.vals[i]),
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
    ['q', 't', 'from', 'hot', 'lens', 'focus', 'signal', 'source'].every((k) => previous[k] === brief[k]) &&
    previous.vals.every((v, i) => v === vals[i])
  if (same) brief = previous
  else {
    choice = choose(brief).ids[0]
    demo = false
    active = ''
    temp = priorReference(q)
  }
  $('extra').open = false
  renderLab()
  if (scroll) $('labResult').scrollIntoView({ block: 'start' })
}
function card(a, b) {
  const r = design(b, a.id)
  return `<button class="pick" data-lab="pick" aria-pressed="${choice === a.id}" data-id="${a.id}"><span class="letter">${a.id}</span><span><small>${a.tag}</small><b>${safe(r.title)}</b><em>${a.short}</em></span></button>`
}
function renderLab() {
  resetExplorer()
  const b = brief,
    rs = choose(b),
    ids = rs.ids.includes(choice) ? rs.ids : [choice, ...rs.ids.slice(0, 5)]
  $('labResult').innerHTML =
    `<div id="basis" class="rline"></div><section id="req" hidden aria-label="当前方案的推演依据"></section>
 <section id="explorer" aria-label="探索模式"></section><div class="worktable"><section class="alternatives"><div class="lhead"><b>探索方向</b>${labButton('all', '全部 96 种 ↗', 'linkbtn')}</div><div class="choices">${ids.map((id) => card(byid.get(id), b)).join('')}</div></section><article id="plan"></article></div>`
  drawPlan()
  const track = document.querySelector('.choices'),
    selected = track.querySelector('[aria-pressed=true]')
  if (selected && track.scrollWidth > track.clientWidth)
    track.scrollLeft = selected.offsetLeft - track.firstElementChild.offsetLeft
}
function related(b, id) {
  let a = !b.custom && profiles[b.i]?.[14] === id ? kit.similar[b.i] : null,
    ids = [b.hot, a?.[0], b.similar, types[b.t][14], profiles[b.i]?.[14], '01C', '04A'].filter(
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
  let d = design(b, c),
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
  let name = ed.name || d.title,
    goal = ed.goal || job,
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
  let why = d.second
    ? '这个场景中，「' + job + '」也许和基础功能一样重要。'
    : prioritise
      ? n.hyp + '。'
      : '用户可能愿意为「' + job + '」单独改变现有做法。'
  let guide = d.second
    ? '访谈后再用实际的选择和复用来核对动机。'
    : prioritise
      ? n.doit + '。'
      : '先保留能改善「' + metric + '」的部分，其他改动等试用后再决定。'
  const methods = methodsOf(c, ed)
  if (methods.includes(ref)) {
    ref = null
    desc = ''
  }
  return {
    methods,
    d,
    a,
    n,
    user,
    scene,
    job,
    pain: ed.gap || pain,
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
  result.innerHTML = `<div class="ptop"><span>${methodLine(m.methods)}　/　${n.label}</span><small>待验证概念</small></div>
 <div class="feature"><div><h2>${safe(name)}</h2><p class="focusline">${safe(user)}，${safe(scene)}，希望${safe(goal)}。</p><p class="planSteps">${safe(plan)}</p></div>
 <div class="cover">${planCover()}</div></div>
 <div class="tools2">${labButton('edit', '编辑方案', 'outlined')}${labButton('save', active ? '更新方案' : '保存方案', 'primary')}${labButton('export', '导出方案 ↓', 'outlined')}<button type="button" class="outlined toBrand" data-art="enter">品牌与包装 ↗</button></div>
 ${mixReview()}${planLink()}${sessionNonce ? innovationUI() : ''}
 ${phase(
   1,
   '需求假设',
   `
 ${b.signal ? '<div class="quote"><b>用户观察</b><p>“' + safe(b.signal) + '”</p><small>' + safe(b.source || '来源待补充') + '</small></div>' : ''}
 <p>${safe(pain)}</p><p><b>现有替代</b>　${safe(old)}</p>
 <details id="sourceDeck"><summary>案例与来源 · ${m.methods.map((x) => x.short).join(' / ')}${ref ? ' / ' + ref.brand : ''}</summary>
 ${researchNote(b)}<div class="egrid">${m.methods.map((x) => evidence(x, '')).join('')}${ref ? evidence(ref, desc, true) : ''}</div></details>`,
 )}
 ${phase(
   2,
   '品类机会',
   `<p>${safe(opp)}</p><p><b>打样</b>　${safe(d.mock)}</p><p><b>试点渠道</b>　${safe(channel)}</p>`,
 )}
 ${phase(
   3,
   '验证方案',
   `<p>${safe(trial)}</p><p><b>指标</b>　${safe(metric)}、${n.metric}</p>
 <div class="record"><b>${safe(verdict)}</b>${expShow(temp.experiment)}${proof ? '<p>' + safe(proof) + '</p>' : ''}<div>${labButton('experiment', '录入小试数据', 'linkbtn')} 　 ${labButton('edit', '记录结果', 'linkbtn')}</div></div>`,
 )}
 <div class="tools2">${labButton('archive', '方案对比 ↗', 'linkbtn')}</div>`
  renderExplorer()
}
function pickLab(id) {
  if (!byid.has(id)) return
  $('modal').close()
  if (id === choice && !temp.layers) {
    if (small.matches) $('plan').scrollIntoView({ block: 'start' })
    return
  }
  choice = id
  active = ''
  temp = priorReference(brief.q)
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
      '<label>当前判断　<select id="verdict">' +
      option(
        ['尚未实测', '正在验证', '继续小试', '修改后重试', '暂时放弃'].map((x) => [x, x]),
        m.verdict,
      ) +
      '</select></label><div class="tools2">' +
      labButton('edited', '保存方案', 'primary') +
      labButton('cancel', '取消', 'outlined') +
      '</div></div>',
  )
}
function persist() {
  const res = projectShelf.save(projects)
  storageOK = !res.error
  if (storageOK) projects = res.rows
  else toast(res.error)
  const counter = document.querySelector('.labtitle button')
  if (counter) counter.textContent = '我的方案　' + projects.length
}
function savePlan() {
  if (!active) active = Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7)
  const q = {
    uid: active,
    choice,
    brief: structuredClone(brief),
    temp: structuredClone(temp),
    date: new Date().toLocaleDateString('zh-CN'),
  }
  projects = [q, ...projects.filter((x) => x.uid !== active)]
  persist()
  drawPlan()
  if (storageOK) toast('已保存到「我的方案」')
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
         methodLine(m.methods) +
         '　/　' +
         safe(m.verdict) +
         '　/　' +
         safe(z.date) +
         '</small><div>' +
         labButton('load', '打开方案', 'linkbtn', z.uid) +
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
    ['创新方向', (m) => methodLine(m.methods)],
    ['组合对照', (m, i) => compareResult(pair[i].temp.comparison) || '—'],
    [
      '设计取舍',
      (m, i) => {
        const t = pair[i].temp
        return [...reviewLines(t), t.retention, t.iteration].filter(Boolean).join(' / ') || '—'
      },
    ],
    ['面向人群', 'user'],
    ['触发场景', 'scene'],
    ['需求假设', 'why'],
    [
      '推演依据',
      (m, i) => {
        const r = linkName(pair[i].temp)
        return r ? basisStatus(r) + ' · ' + judge(r).gap : '当前版本待验证'
      },
    ],
    [
      '实际线索',
      (m, i) => [pair[i].brief.signal, pair[i].brief.source].filter(Boolean).join(' · ') || '尚无一手线索',
    ],
    ['设计方案', 'plan'],
    ['品类机会', 'opp'],
    ['案例依据', (m) => m.methods.map((x) => x.brand + ' · ' + x.design).join(' / ')],
    ['验证实验', 'trial'],
    ['观察指标', 'metric'],
    ['验证记录', (m, i) => m.verdict + '　' + m.proof + ' ' + experimentStats(pair[i].temp.experiment).text],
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
        b.q + ' · ' + methodLine(m.methods) + ' · ' + n.label,
        t.layers ? '组合前　' + t.screening + '\n\n单一版　' + t.base.name + ' · ' + t.base.plan : '',
        t.gap ? '单一版待解决　' + t.gap : '',
        t.layers ? '组合复核　' + needCheck(linkName(t), t.comparison).label : '',
        t.comparison ? compareResult(t.comparison) + '　' + t.comparison.source : '',
        ...reviewLines(t),
        t.retention ? '上次取舍　' + t.retention : '',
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
        '观察　' + m.metric + '；' + n.metric,
        '商业验证　给出能兑现的价格。跟踪真实预约或付费、每单贡献与下一次主动选择。',
        '品类判断　用户能否独立说出新用途、指出被替代的选择，并在下一次同类场景里主动再选？',
        experimentStats(t?.experiment).text,
        '当前判断　' + m.verdict,
        m.proof || '暂无实验记录',
        ...(lensOf(b)
          ? [lensOf(b).pagesText, lensOf(b).name + '　' + lensOf(b).material, lensOf(b).move, lensOf(b).check]
          : []),
        t?.brandPack ? packText(t.brandPack) : '',
        t.iteration || '',
        t.refinementNotes ? '精简前逐项结果　' + t.refinementNotes : '',
        linkName(t)
          ? reportText(linkName(t))
          : priorStudy(t)
            ? '## 前版参考，需重新验证\n' + reportText(priorStudy(t))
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
document.addEventListener('click', (e) => {
  let el = e.target.closest('button')
  if (!el || el.disabled) return
  let { lab, id, act } = el.dataset
  if (act === 'zoom') {
    zoom(byid.get(id))
    return
  }
  if (act === 'apply') {
    let x = byid.get(id),
      draft = saved[id] || {},
      q = draft.target?.trim()
    if (q || draft.signal) {
      brief = emptyBrief(q || brief.q)
      brief.signal = draft.signal || ''
      brief.source = draft.signal ? '我的选题 · ' + id : ''
      demo = !q
    }
    brief = { ...brief, lens: null, focus: -1, from: x.near?.[0] || id, hot: isHot(x) ? id : '' }
    choice = brief.from
    active = ''
    temp = priorReference(brief.q)
    go('lab')
    $('idea').focus({ preventScroll: true })
    return
  }
  if (!lab) return
  let z = projects.find((x) => x.uid === id)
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
        '选择产品或品类',
        '<p class="muted">可直接输入产品名称，也可以从以下场景开始。已包含常用别名，未匹配时可自定义产品类型与使用条件。</p>' +
          Object.entries(types)
            .map(([k, v]) => {
              let group = profiles.filter((p) => p[1] === k)
              return group.length
                ? '<section class="pindex"><h3>' +
                    v[0] +
                    '</h3>' +
                    group
                      .map((p) =>
                        labButton('sample', safe(p[0].split('|')[0]), 'outlined', p[0].split('|')[0]),
                      )
                      .join('') +
                    '</section>'
                : ''
            })
            .join(''),
      )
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
      temp = { ...temp, ...Object.fromEntries(edits.map(([k]) => [k, $('edit-' + k).value.trim()])) }
      const changed = ['plan', 'goal', 'name'].some((k) => old[k] !== temp[k])
      if (changed && temp.brandPack) {
        temp.artId = crypto.randomUUID()
        if (temp.brandPack.label === old.name.slice(0, 28)) temp.brandPack.label = temp.name.slice(0, 28)
      }
      if (
        changed &&
        (temp.review || temp.comparison || temp.experiment || old.proof || old.verdict !== '尚未实测')
      ) {
        if (temp.review) Object.assign(temp, priorReference(brief.q))
        delete temp.review
        delete temp.experiment
        delete temp.comparison
        delete temp.retention
        active = ''
        if (old.proof === temp.proof) temp.proof = ''
        temp.verdict = '尚未实测'
      } else temp.verdict = $('verdict').value
      $('modal').close()
      savePlan()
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
    case 'archive':
      archive()
      document.querySelector('[data-lab=contrast]').disabled = checked.length !== 2
      break
    case 'contrast':
      contrast()
      break
    case 'load':
      ;({ brief, choice, temp, uid: active } = structuredClone(z))
      demo = false
      $('modal').close()
      labStart()
      $('labResult').scrollIntoView({ block: 'start' })
      break
    case 'forget':
      el.textContent = '确认移除？'
      el.dataset.lab = 'erase'
      break
    case 'erase': {
      const before = projects
      projects = projects.filter((x) => x.uid !== id)
      persist()
      if (!storageOK) {
        projects = before
        break
      }
      if (active === id) active = ''
      archive()
      drawPlan()
      break
    }
  }
})
