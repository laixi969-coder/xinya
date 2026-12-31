// Source records are indexed when the library opens. Only a user's own notes
// and explicitly cited snapshots are stored with the current version.
const assetKinds = {
  knowledge: '经验卡',
  failure: '失败复盘',
  landscape: '品类机会',
  evidence: '需求与反证',
  sample: '样品整改',
  supply: '供应风险',
  sale: '试销记录',
  gate: '阶段决策',
  experiment: '实验复盘',
  technology: '技术工艺',
}
const assetLimits = { title: 200, body: 8000, source: 500, tags: 300 }
const assetWarning = '知识卡和跨方案引用仅供参考。不会计入当前方案的需求、验收、交易或阶段判断。'
const assetString = (s, n, optional = false) =>
  typeof s === 'string' && s.length <= n && (optional || !!s.trim())
function assetPayload(c) {
  const { title, body, source, tags } = c
  return {
    title,
    body: [body, c.lesson && '教训与做法　' + c.lesson, c.scope && '适用范围　' + c.scope]
      .filter(Boolean)
      .join('\n'),
    source,
    tags,
  }
}
function validAssets(value) {
  if (value === undefined) return true
  if (!Array.isArray(value?.cards) || !Array.isArray(value.refs)) return false
  const keys = new Set()
  function common(x, key) {
    if (
      !x ||
      keys.has(key) ||
      typeof x.type !== 'string' ||
      !Object.hasOwn(assetKinds, x.type) ||
      !Object.entries(assetLimits).every(([k, n]) => assetString(x[k], n, k === 'tags')) ||
      typeof x.date !== 'string' ||
      !/^\d{4}-\d\d-\d\d$/.test(x.date) ||
      !Number.isFinite(Date.parse(x.date)) ||
      new Date(x.date).toISOString().slice(0, 10) !== x.date ||
      x.date > new Date().toLocaleDateString('sv-SE')
    )
      return false
    keys.add(key)
    return true
  }
  for (const c of value.cards) {
    if (
      !c ||
      typeof c.id !== 'string' ||
      !/^[\w-]{1,64}$/.test(c.id) ||
      !common(c, 'card:' + c.id) ||
      !['knowledge', 'failure'].includes(c.type) ||
      !assetString(c.lesson, 1000, c.type === 'knowledge') ||
      !assetString(c.scope, 600, c.type === 'knowledge') ||
      assetPayload(c).body.length > assetLimits.body
    )
      return false
  }
  for (const a of value.refs) {
    if (
      !a ||
      typeof a.uid !== 'string' ||
      !/^\w{1,100}$/.test(a.uid) ||
      !assetString(a.id, 240) ||
      !common(a, 'ref:' + a.uid + ':' + a.id) ||
      !assetString(a.plan, 240) ||
      !assetString(a.category, 160) ||
      typeof a.negative !== 'boolean' ||
      !assetString(a.reason, 600)
    )
      return false
  }
  return true
}
function assetExcerpt(value, n) {
  const s = String(value || '').trim()
  return s.length <= n ? s : s.slice(0, n - 8) + '…详见原记录'
}
// A source is addressed within a saved plan, not by its editable name. Never
// re-index citations: a copied reference cannot turn into independent evidence.
function assetRecords(t, r) {
  const out = []
  const add = (type, id, title, parts, source, tags, negative = false) => {
    const body = Array.isArray(parts) ? parts.filter(Boolean).join('\n') : parts
    out.push({
      type,
      id: type + ':' + id,
      negative,
      title: assetExcerpt(title, 200),
      body: assetExcerpt(body, 8000),
      source: assetExcerpt(source, 500),
      tags: assetExcerpt(tags, 300),
    })
  }
  for (const c of t.assets?.cards || []) {
    out.push({
      ...assetPayload(c),
      type: c.type,
      id: 'card:' + c.id,
      manual: c.id,
      negative: c.type === 'failure',
      date: c.date,
    })
  }
  const a = t.landscape?.idea
  if (a) {
    const current = landscapeDraft(t, r).problem
    add(
      'landscape',
      'idea',
      a.problem,
      [
        a.context,
        a.scene,
        '原做法　' + a.alternative,
        '比较标准　' + a.oldStandard + ' → ' + a.standard,
        '复验　' + a.test,
      ],
      current ? '品类研究 · 机会假设' : '品类研究 · 旧依据已变动，待复核',
      [a.old, a.channel].join('、'),
    )
  }
  if (t.category?.definition && t.category.mode === 'explore') {
    const d = t.category.definition,
      state = categoryStatus(t)
    add(
      'landscape',
      'category',
      d.name,
      [...categoryDescription(d), state.label + ' · ' + state.detail],
      '新品类对照 · 假设第 ' + d.rev + ' 版',
      d.direction + '、' + d.old,
    )
  }
  for (const e of r?.ev || []) {
    const adverse = ['noNeed', 'reject', 'unsustainable'].includes(e.kind)
    if (!adverse && !['old', 'commit', 'use', 'sale', 'paid', 'cycle'].includes(e.kind)) continue
    add(
      'evidence',
      r.uid + ':' + e.id,
      reqTypes[e.kind] + ' · ' + e.id,
      [e.text, e.limit && '局限　' + e.limit],
      [e.when, e.via, e.id].filter(Boolean).join(' · '),
      [reqTypes[e.kind], biases[e.bias]].filter(Boolean).join('、'),
      adverse,
    )
  }
  for (const s of t.samples || []) {
    const failed = s.checks.flatMap((x, i) =>
      x.result === 'fail'
        ? [s.spec.items[i].metric + '　目标 ' + s.spec.items[i].target + '，实测 ' + x.actual]
        : [],
    )
    if (!failed.length) continue
    add(
      'sample',
      s.id,
      s.name + ' · 验收未通过',
      ['原因记录　' + s.reason, '整改计划　' + s.fix, ...failed],
      s.date + ' · 规格 V' + s.spec.revision + ' · ' + s.source,
      s.stage + '、整改',
      true,
    )
  }
  for (const q of t.supply?.quotes || []) {
    if (q.qc === 'fail')
      add('supply', 'qc:' + q.id, q.name + ' · 品控未通过', q.qualityNote, q.reference, '供应商、品控', true)
  }
  for (const s of t.supply?.scenarios || []) {
    const result = supplyCalc(s.quote, s)
    if (!result?.risks.length) continue
    add(
      'supply',
      'scenario:' + s.id,
      s.name + (s.quote.capacity ? ' · 交付容量风险' : ' · 首批投产风险'),
      [
        supplyCurrent(t, s) ? '情境估算，非真实支出。' : '原报价或规格已变动，仅为历史估算。',
        s.quote.capacity
          ? '预留容量 ' + s.production + ' 份，预计交付 ' + s.sales + ' 单。'
          : '计划投产 ' + s.production + ' 件，预计销售 ' + s.sales + ' 件。',
        ...result.risks,
      ],
      s.quote.name + ' · ' + s.quote.reference,
      s.quote.capacity ? '预留容量、现金、履约' : '起订量、现金、试产',
      true,
    )
  }
  for (const b of r?.batches || []) {
    const totals = saleTotals([b])
    add(
      'sale',
      r.uid + ':' + b.id,
      b.channel + ' · ' + saleLabel(b),
      saleSummary(b, r),
      b.date + ' · ' + b.proof,
      [saleConditions[b.bias], b.source].join('、'),
      !!b.refunded || !totals.retained || totals.balance <= 0 ||
        !!b.trade?.disputes || (r.kind === 'platform' && !b.trade),
    )
  }
  for (const [i, d] of (t.gates?.history || []).entries()) {
    add(
      'gate',
      i,
      gateStage(d.stage) + ' · ' + d.decision,
      reviewEntry(d),
      d.date + ' · 阶段评审 ' + (i + 1),
      d.decision,
      d.risk || !['继续投入', '恢复项目'].includes(d.decision),
    )
  }
  for (const [i, c] of (t.gates?.cards || []).entries()) {
    if (!c.result || c.result.outcome === '达标') continue
    add(
      'experiment',
      i,
      c.result.outcome + ' · ' + c.hypothesis,
      gateCardLines(c, i),
      c.result.date + ' · 实验 ' + (i + 1),
      gateStage(c.stage) + '、' + c.result.outcome,
      true,
    )
  }
  const mix = t.comparison && contribution(t)
  if (mix?.title)
    add(
      'experiment',
      'mix',
      mix.title,
      [compareResult(t.comparison), ...mix.rows],
      t.comparison.source,
      '精简设计、对照',
      true,
    )
  for (const tech of technologyAssets(t)) {
    const role = t.technology?.selected === tech.id ? '已选路线' : '备选路线'
    add(
      'technology',
      tech.id,
      tech.title,
      tech.body,
      tech.source,
      [role, tech.tags].filter(Boolean).join('、'),
    )
  }
  for (const c of t.technology?.checks || []) {
    if (c.result === 'fail')
      add(
        'experiment',
        'technology:' + c.id,
        c.name + ' · 技术验证未通过',
        [techCheckLine(t, c), '达标条件　' + c.target, '验证方法　' + c.method],
        c.date + ' · ' + c.proof,
        '技术、复测',
        true,
      )
  }
  return out
}
function assetVersion(z, m, r) {
  const plan = assetExcerpt(m.name || z.brief.q, 240),
    category = assetExcerpt(z.brief.q, 160)
  return assetRecords(z.temp, r).map((item) => ({ ...item, uid: z.uid, plan, category }))
}
function assetSnapshot(item, reason, date) {
  const { uid, id, type, title, body, source, tags, negative, plan, category } = item
  return { uid, id, type, title, body, source, tags, negative, plan, category, reason, date }
}
function assetRefState(ref, source) {
  if (!source) return '原记录已移除'
  return ['uid', 'id', 'type', 'title', 'body', 'source', 'tags', 'negative', 'plan', 'category'].some(
    (k) => source[k] !== ref[k],
  )
    ? '原记录已更新'
    : ''
}
// Review and export read only this version. Source reconciliation runs in the
// library, never while building another project's review or dashboard.
function assetsStatus(t, r) {
  const n = t.assets?.cards.length || 0,
    refs = t.assets?.refs.length || 0
  return {
    label: n || refs ? '已有经验记录' : '待整理',
    detail:
      n || refs
        ? n + ' 张手工卡 · ' + refs + ' 条引用。请在资产库核对来源变化。'
        : '可记录教训与适用条件，或借鉴其他项目的经验。',
    done: !!(n || refs),
    blocked: false,
  }
}
function assetsText(t, m, r) {
  const own = t.assets?.cards || [],
    refs = t.assets?.refs || []
  if (!own.length && !refs.length) return ''
  const lines = ['## 创新资产与失败复盘', assetWarning]
  for (const c of own)
    lines.push(
      '### ' + assetKinds[c.type] + ' · ' + c.title,
      c.date + ' · ' + c.source,
      assetPayload(c).body,
      c.tags && '标签　' + c.tags,
    )
  for (const x of refs)
    lines.push(
      '### 引用快照 · ' + x.title,
      '按引用时内容保存，使用前请到资产库核对来源。',
      x.category + ' · ' + x.plan + ' · ' + x.uid,
      '引用日期　' + x.date + ' · ' + x.source,
      x.body,
      x.tags && '标签　' + x.tags,
      '本版如何验证　' + x.reason,
    )
  return lines.filter(Boolean).join('\n\n')
}
function assetIndex(t, m, r) {
  const current = { uid: active, temp: t, brief, choice }
  const groups = projectGroups([current, ...projects.filter((z) => z.uid !== active)])
  const records = [],
    owners = new Map()
  for (const group of groups) {
    const first = group[0]
    const topic = first.temp.gates?.name || first.temp.name || first.brief.q
    const project = first.uid || '@current'
    for (const z of group) {
      const rows = assetVersion(
        z,
        z === current ? m : model(z.brief, z.choice, z.temp),
        z === current ? r : linkName(z.temp),
      )
      const items = rows.map((x) => ({ ...x, project, topic, current: z === current }))
      records.push(...items)
      owners.set(z.uid, new Map(items.map((x) => [x.id, x])))
    }
  }
  const refs = (t.assets?.refs || []).map((x) => {
    const live = owners.get(x.uid)?.get(x.id)
    if (live) live.cited = true
    return {
      ...x,
      ref: true,
      live,
      stale: assetRefState(x, live),
      project: live?.project || x.uid,
      topic: live?.topic || x.plan,
    }
  })
  return [...refs, ...records]
}
const assetNorm = (s) => s.normalize('NFKC').toLowerCase().replace(/\s/g, '')
function assetMatches(x, query) {
  const { scope, project, category, type, key } = query
  if (
    (project && project !== x.project) ||
    (category && category !== x.category) ||
    (type && type !== x.type)
  )
    return false
  if (
    (scope === 'negative' && !x.negative) ||
    (scope === 'refs' && !x.ref) ||
    (scope === 'current' && !x.ref && !x.current) ||
    (scope === 'stale' && !x.stale)
  )
    return false
  if (!key) return true
  const haystack = assetNorm(
    [x.title, x.topic, x.plan, x.body, x.source, x.tags, x.category, x.reason, assetKinds[x.type]].join(' '),
  )
  return key
    .trim()
    .split(/\s+/)
    .every((term) => haystack.includes(assetNorm(term)))
}
const assetToken = (x) => JSON.stringify([x.uid, x.id, !!x.ref])
function assetButton(action, label, css = 'linkbtn', extra = '') {
  return `<button type="button" class="${css}" data-asset="${action}" ${extra}>${label}</button>`
}
function assetItem(x) {
  const own = x.current && x.manual
  const source = !x.current && (!x.ref || x.live || projects.some((z) => z.uid === x.uid))
  let actions = ''
  if (x.ref) {
    if (x.live)
      actions += assetButton('review', x.stale ? '复核原记录' : '编辑引用', x.stale ? 'outlined' : 'linkbtn')
    actions += assetButton('unref', '移除引用', 'subtle')
  } else if (own) {
    actions += assetButton('edit', '编辑') + assetButton('remove', '移除', 'subtle')
  } else if (x.current) {
    actions += assetButton('capture', x.negative ? '写失败复盘' : '整理成经验卡', 'outlined')
  } else {
    actions += x.cited
      ? '<span class="rdNote">已引用</span>'
      : assetButton('cite', '引用到本方案', 'outlined')
  }
  if (source) actions += labButton('load', '打开原方案 ↗', 'linkbtn', x.uid)
  if (!x.stale)
    actions +=
      assetButton('problem', '从问题推演') +
      assetButton('technology', '转为技术草稿') +
      assetButton('share', '分享卡片', 'linkbtn', 'data-asset-share="' + safe(assetToken(x)) + '"')
  return `<article class="assetItem" data-asset-key="${safe(assetToken(x))}">
    <div class="assetMeta"><b class="${x.negative ? 'assetRisk' : ''}">${assetKinds[x.type]}</b>
      ${x.current ? '当前方案 · ' : x.ref ? '引用快照 · ' : ''}${safe([...new Set([x.topic, x.category, x.plan])].join(' / '))}
      ${x.date ? ' · ' + safe(x.date) : ''}</div>
    <h4>${safe(x.title)}</h4>
    ${x.stale ? '<p class="rdError">' + x.stale + '。保留原引用，当前不可继续转用。</p>' : ''}
    ${x.body.length > 320 ? '<details><summary>查看全文 · ' + x.body.length + ' 字</summary><p class="assetBody">' + safe(x.body) + '</p></details>' : ''}
    <p class="assetBody">${safe(x.body.length > 320 ? x.body.slice(0, 300) + '…' : x.body)}</p>
    <p class="rdNote">来源　${safe(x.source)}${x.tags ? '　 /　' + safe(x.tags) : ''}</p>
    ${x.ref ? '<p><b>本版如何验证</b>　' + safe(x.reason) + '</p>' : ''}
    <div class="rdActions">${actions}</div></article>`
}
function assetResults(items, query = {}, limit = 20) {
  const rows = items.filter((x) => assetMatches(x, query))
  const refs = rows.filter((x) => x.ref).length
  return `<p class="rdNote" role="status">原记录 ${rows.length - refs} 条（含失败或风险 ${rows.filter((x) => x.negative && !x.ref).length} 条） · 引用快照 ${refs} 条</p>
  ${rows.slice(0, limit).map(assetItem).join('') || '<p class="rdSection">暂无匹配。可先记录一次失败或经验，也可以回到原方案补充观察。</p>'}
  ${rows.length > limit ? assetButton('more', '再显示 ' + Math.min(20, rows.length - limit) + ' 条', 'outlined', 'data-limit="' + (limit + 20) + '"') : ''}`
}
function assetsPanel(t, m, r) {
  const items = assetIndex(t, m, r)
  const owners = new Map(items.map((x) => [x.project, x.topic]))
  const categories = [...new Set(items.map((x) => x.category))]
  const select = (name, label, opts) =>
    `<select name="${name}" aria-label="${label}"><option value="">${label}</option>${opts.map(([k, s]) => '<option value="' + safe(k) + '">' + safe(s) + '</option>').join('')}</select>`
  const stale = items.filter((x) => x.stale).length
  const projectOptions = [...owners].map(([key, name], i) => [key, i + 1 + ' · ' + name])
  return `<div class="rdHead"><div><h3>创新资产与失败复盘</h3>
    <p>汇集本浏览器里各项目的研发记录。更改原方案后，引用快照保留原文。</p></div>
    <div class="rdActions">${assetButton('add', '新建经验卡', 'primary')}${assetButton('failure', '写失败复盘', 'outlined')}
    <button type="button" class="linkbtn" data-exchange="inbox">接收卡片</button></div></div>
    <p class="rdNote">${assetWarning} 风险含供应估算、退款和未达标实验，需结合条件复核。</p>
    ${stale ? '<p class="rdError">' + stale + ' 条引用的原记录有变化。' + assetButton('stale', '查看待复核') + '</p>' : ''}
    <form id="assetFilters" role="search">
      <input type="search" name="key" aria-label="搜索创新资产" placeholder="搜索问题、原因、工艺或标签" maxlength="180">
      ${select('project', '全部项目', projectOptions)}
      ${select(
        'category',
        '全部品类',
        categories.map((c) => [c, c]),
      )}
      ${select('type', '全部类型', Object.entries(assetKinds))}
      ${select('scope', '全部记录', [
        ['negative', '失败与风险'],
        ['current', '本方案'],
        ['refs', '引用快照'],
        ['stale', '待复核'],
      ])}
      ${assetButton('reset', '清除筛选')}
    </form><div id="assetResults">${assetResults(items)}</div>`
}
function refreshAssets(limit = 20) {
  const filters = $('assetFilters')
  if (!filters) return
  const items = assetIndex(temp, model(brief, choice, temp), linkName(temp))
  $('assetResults').innerHTML = assetResults(items, Object.fromEntries(new FormData(filters)), limit)
}
function assetForm(title, html, label, submit) {
  const plan = temp
  modal(
    title,
    `<form id="assetForm" class="rdForm"><p class="rdNote">${assetWarning}</p>${html}
    <div class="rdError" role="alert"></div><div class="rdActions">
      <button type="submit" class="primary">${label}</button>${assetButton('cancel', '取消', 'outlined')}</div></form>`,
  )
  const f = $('assetForm')
  f.onsubmit = (e) => {
    e.preventDefault()
    const error = f.querySelector('.rdError')
    if (temp !== plan) {
      error.textContent = '当前方案已更改，请重新打开。'
      return
    }
    const fields = Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, v.trim()]))
    const next = submit(temp.assets || { cards: [], refs: [] }, fields)
    if (typeof next === 'string') error.textContent = next
    else if (!validAssets(next)) error.textContent = '请核对日期、来源、标签和正文长度。'
    else commitRD({ assets: next }, '已保存创新资产')
  }
  return f
}
function assetField(key, label, value, max, hint, rows = 0, required = false) {
  const attrs = `name="${key}" maxlength="${max}" placeholder="${safe(hint)}" ${required ? 'required' : ''}`
  return (
    '<label>' +
    label +
    (rows
      ? `<textarea ${attrs} rows="${rows}">${safe(value)}</textarea>`
      : `<input ${attrs} value="${safe(value)}">`) +
    '</label>'
  )
}
function openAssetForm(seed = {}, existing = '', type = 'knowledge') {
  const f = assetForm(
    existing ? '编辑知识卡' : type === 'failure' ? '记录失败复盘' : '新建经验卡',
    `<div class="fields"><label>卡片类型<select name="type">${option(
      [
        ['knowledge', '经验卡'],
        ['failure', '失败复盘'],
      ],
      type,
    )}</select></label>
    ${assetField('tags', '标签（选填）', seed.tags, 300, '如注塑、密封、退货')}</div>
    ${assetField('title', '核心问题或经验', seed.title, 200, '例如，常温密封合格的瓶盖在运输后渗漏', 0, true)}
    ${assetField('body', '尝试、结果与原因', seed.body, 8000, '记录预期、实际结果和反例，区分已证实的原因与待排查的猜想。', 4, true)}
    ${assetField('source', '来源与凭据', seed.source, 500, '注明方案、日期、样品或原始凭据索引，勿含个人信息。', 0, true)}
    <div class="fields">${assetField('lesson', '教训与下次做法', seed.lesson, 1000, '应避免什么，怎样整改和复测？', 3)}
    ${assetField('scope', '适用范围与例外', seed.scope, 600, '适用于哪些用户、材料、批次和条件？', 3)}</div>
    <p class="rdNote">失败复盘需填写教训和适用范围。保存日期为今天。来自他人的卡片请保留原出处。</p>`,
    '保存知识卡',
    (data, fields) => {
      if (!fields.title || !fields.body || !fields.source) return '请填齐问题、结果与来源。'
      if (fields.type === 'failure' && (!fields.lesson || !fields.scope))
        return '失败复盘需记录下次做法和适用范围。'
      if (assetPayload(fields).body.length > assetLimits.body)
        return '正文含教训和适用范围合计超过 8000 字。请精简后再保存。'
      const payload = assetPayload(fields)
      if (
        data.cards.some(
          (c) =>
            c.id !== existing &&
            assetNorm(c.title) === assetNorm(payload.title) &&
            assetNorm(c.source) === assetNorm(payload.source) &&
            assetNorm(assetPayload(c).body) === assetNorm(payload.body),
        )
      )
        return '本方案已有相同记录，请编辑原卡片。'
      const card = { ...fields, id: existing || crypto.randomUUID(), date: dayR() }
      return { ...data, cards: [card, ...data.cards.filter((c) => c.id !== card.id)] }
    },
  )
  f.elements.type.onchange = () => {
    const required = f.elements.type.value === 'failure'
    f.elements.lesson.required = required
    f.elements.scope.required = required
  }
  f.elements.type.onchange()
}
function assetReferencePreview(x) {
  return `<div class="assetPreview"><p class="rdNote">${safe(x.category)} / ${safe(x.plan)}</p>
    <b>${safe(x.title)}</b><p class="assetBody">${safe(x.body)}</p>
    <p class="rdNote">${safe(x.source)}${x.tags ? ' · ' + safe(x.tags) : ''}</p></div>`
}
function assetReferenceForm(item) {
  const next = item.ref ? item.live : item
  if (!next || next.uid === active) return
  const previous = item.stale
    ? `<div class="rdGrid"><div><b>已存快照</b>${assetReferencePreview(item)}</div>
    <div><b>原方案现在的记录</b>${assetReferencePreview(next)}</div></div>`
    : assetReferencePreview(next)
  assetForm(
    item.stale ? '核对引用变化' : item.ref ? '编辑引用' : '引用到当前方案',
    previous +
      `<p>引用到「${safe(model(brief, choice, temp).name)}」。${item.stale ? '确认后以右侧或下方的新内容更新快照。' : '原记录变化时会提示复核。'}</p>` +
      assetField('reason', '本版如何验证', item.reason, 600, '哪些前提相同，哪些条件需要重新验证？', 3, true),
    item.stale ? '确认更新快照' : '保存引用',
    (data, { reason }) => {
      if (!reason) return '请说明本方案需要重新核实的条件。'
      const same = (a) => a.uid === next.uid && a.id === next.id
      if (!item.ref && data.refs.some(same)) return '本方案已有该引用，请编辑原快照。'
      return { ...data, refs: [assetSnapshot(next, reason, dayR()), ...data.refs.filter((a) => !same(a))] }
    },
  )
}
function assetRemove(item) {
  assetForm(
    item.ref ? '移除这条引用？' : '移除这张知识卡？',
    assetReferencePreview(item) +
      '<p>' +
      (item.ref ? '原方案保留，当前方案移除这份快照。' : '其他方案中已有的引用副本将保留，并提示复核。') +
      '</p>',
    '确认移除',
    (data) =>
      item.ref
        ? { ...data, refs: data.refs.filter((x) => x.id !== item.id || x.uid !== item.uid) }
        : { ...data, cards: data.cards.filter((c) => c.id !== item.manual) },
  )
}
document.addEventListener('submit', (e) => {
  if (e.target.id === 'assetFilters') e.preventDefault()
})
document.addEventListener('input', (e) => {
  if (e.target.closest('#assetFilters')) refreshAssets()
})
document.addEventListener('click', (e) => {
  const el = e.target.closest('button[data-asset]')
  if (!el || el.disabled) return
  const action = el.dataset.asset
  if (action === 'cancel') return $('modal').close()
  if (action === 'add' || action === 'failure')
    return openAssetForm({}, '', action === 'failure' ? 'failure' : 'knowledge')
  if (action === 'more') return refreshAssets(Number(el.dataset.limit))
  if (action === 'reset' || action === 'stale') {
    $('assetFilters').reset()
    if (action === 'stale') $('assetFilters').elements.scope.value = 'stale'
    return refreshAssets()
  }
  const token = el.closest('[data-asset-key]')?.dataset.assetKey
  const item = assetIndex(temp, model(brief, choice, temp), linkName(temp)).find(
    (x) => assetToken(x) === token,
  )
  if (!item) return refreshAssets()
  if (action === 'review' || action === 'cite') return assetReferenceForm(item)
  if (action === 'unref' || action === 'remove') return assetRemove(item)
  if (action === 'edit') {
    const card = temp.assets.cards.find((c) => c.id === item.manual)
    return openAssetForm(card, card.id, card.type)
  }
  if (item.stale) return toast('请先复核引用。')
  const seed = assetPayload(item)
  if (action === 'capture') return openAssetForm(seed, '', item.negative ? 'failure' : 'knowledge')
  if (action === 'share') {
    const origin = item.current ? temp : projects.find((z) => z.uid === item.uid)?.temp
    const manual = item.manual && origin?.assets?.cards.find((x) => x.id === item.manual)
    return shareAsset(manual || { ...seed, type: item.negative ? 'failure' : 'knowledge' })
  }
  if (action === 'problem' || action === 'technology') return openAssetDraft(action, seed)
})
