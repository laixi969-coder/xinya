// A dated observation can inform a hypothesis but never changes the demand or sales ledger.
const landTopics = {
  origin: ['品类起源', '最早为谁解决什么问题？查当时的实物、目录或报道，注明年代。'],
  evolution: ['演化节点', '哪种产品形态、交付方式或购买理由发生了变化？'],
  habit: ['消费习惯', '顾客上次何时购买和使用，之后怎样替换或补充？'],
  standard: ['主流标准', '顾客或渠道通常按什么比较？把原话和你的解释分开。'],
  tension: ['长期矛盾', '为了得到什么，需要反复牺牲什么？另找不同时期的独立来源。'],
  convention: ['行业惯例', '行业通常怎样生产、定价或分销？哪些约束已经可以改变？'],
  change: ['外部变化', '技术、成本、渠道或人群发生了什么新变化？影响哪个环节？'],
  boundary: ['品类边界', '顾客把哪些产品归在一起？什么时候改用其他品类，甚至不买？'],
  competitor: ['竞品与价格', '记录具体型号、渠道和同规格到手价。未核实的金额留空。'],
  need: ['未满足需求', '什么任务依然没解决？实际付出的代价、放弃的原因和反例是什么？'],
}
const landIdeaFields = {
  problem: ['待解决的问题', 160],
  context: ['为什么现在有机会', 160],
  scene: ['谁在什么情况下选择', 300],
  alternative: ['要替代的旧做法', 300],
  old: ['现有品类', 80],
  channel: ['优先试点渠道', 240],
  oldStandard: ['旧的比较标准', 240],
  standard: ['建议测试的新标准', 240],
  benefit: ['希望交付的结果', 240],
  test: ['如何验证，何时放弃', 400],
}
const landLimits = { source: 300, text: 1800, gap: 160, product: 100, channel: 100, unit: 60, url: 2400 }
const landNorm = (x) => x.normalize('NFKC').toLowerCase().replace(/\s/g, '')
function landDate(date) {
  if (typeof date !== 'string' || !/^[1-9]\d{3}(-\d\d(-\d\d)?)?$/.test(date)) return false
  const day = (date + '-01-01').slice(0, 10)
  return (
    Number.isFinite(Date.parse(day)) &&
    new Date(day).toISOString().slice(0, 10) === day &&
    day <= new Date().toLocaleDateString('sv-SE')
  )
}
function landRowError(x) {
  if (!x || typeof x.topic !== 'string' || !Object.hasOwn(landTopics, x.topic)) return '请选择观察主题。'
  if (!landDate(x.date)) return '填写已发生的日期，可精确到年、月或日，例如 2020、2020-05、2020-05-18。'
  if (
    !Object.entries(landLimits).every(([k, n]) => typeof x[k] === 'string' && x[k].length <= n) ||
    !x.text.trim() ||
    !x.source.trim()
  )
    return '请核对来源和观察内容，不能只填空格。'
  if (x.url && !/^https?:\/\/[^\s/?#]+[^\s]*$/i.test(x.url)) return '原文链接须以 http 或 https 开头。'
  if (typeof x.price !== 'string' || (x.price && !/^\d{1,8}(\.\d{1,2})?$/.test(x.price)))
    return '请填非负人民币金额，最多两位小数。价格不详请留空。'
  if (x.price && (!x.product.trim() || !x.channel.trim() || !x.unit.trim()))
    return '比较价格时需填写产品、渠道和可比规格。'
  if (
    x.market != null &&
    !(
      typeof x.market.study === 'string' &&
      /^[\w-]{1,64}$/.test(x.market.study) &&
      typeof x.market.id === 'string' &&
      /^E[1-9]\d{0,6}$/.test(x.market.id) &&
      typeof x.market.basis === 'string' &&
      x.market.basis.length > 0 &&
      x.market.basis.length <= 100000
    )
  )
    return '市场资料引用无效。'
  return ''
}
const landKey = (x) =>
  JSON.stringify([x.date, x.topic, x.source, x.text, x.product, x.channel, x.unit].map(landNorm))
function validLandscape(value) {
  if (!Array.isArray(value?.rows)) return false
  const ids = new Set(),
    keys = new Set()
  const ref = (x) =>
    typeof x?.id === 'string' && /^[\w-]{1,64}$/.test(x.id) && Number.isSafeInteger(x.rev) && x.rev > 0
  for (const x of value.rows) {
    if (!ref(x) || ids.has(x.id) || landRowError(x) || keys.has(landKey(x))) return false
    ids.add(x.id)
    keys.add(landKey(x))
  }
  const a = value.idea
  if (a === undefined) return true
  // Missing or revised observations leave the saved idea visible for review.
  if (
    !Array.isArray(a?.refs) ||
    !a.refs.length ||
    !a.refs.every(ref) ||
    new Set(a.refs.map((x) => x.id)).size !== a.refs.length
  )
    return false
  return Object.entries(landIdeaFields).every(
    ([k, [, max]]) => typeof a[k] === 'string' && a[k].length <= max && a[k].trim().length > 0,
  )
}
function landMarkets(r) {
  return (r?.ev || []).filter((x) => x.kind === 'market')
}
function landBasis(r, x) {
  return JSON.stringify([r.uid, x.via, x.when, x.text, x.url, x.limit])
}
function landReference(ref, r) {
  const origin =
    ref.study === r?.uid ? r : typeof rBank !== 'undefined' && rBank.find((s) => s.uid === ref.study)
  const item = origin?.ev?.find((x) => x.id === ref.id && x.kind === 'market')
  return !!item && ref.basis === landBasis(origin, item)
}
function landState(t, r) {
  const { rows, idea } = t.landscape || { rows: [] }
  const sorted = [...rows].sort((a, b) => b.date.localeCompare(a.date))
  const current = sorted.filter((x) => !x.market || landReference(x.market, r))
  const versions = new Map(current.map((x) => [x.id, x.rev]))
  const stale = !!idea && idea.refs.some((ref) => versions.get(ref.id) !== ref.rev)
  return { sorted, current, versions, idea, stale }
}
function landscapeStatus(t, r) {
  const { sorted, current, idea, stale } = landState(t, r)
  const status = (label, detail, done = false) => ({ label, detail, done, blocked: false })
  if (stale) return status('机会待复核', '引用的观察已变更或移除，重新核对依据后再用于推演。')
  if (sorted.length !== current.length)
    return status('市场资料已变动', '请编辑标记的观察，重新选择来源。旧摘录已排除。')
  if (idea) return status('已有机会假设', '根据选定观察提出，需用真实选择和反例检验。', true)
  if (!current.length) return status('待补观察', '从顾客原来的做法、竞品与过去的行业标准开始。')
  return status(
    current.length + ' 条观察',
    new Set(current.map((x) => x.date)).size < 2
      ? '补录另一时期的材料，比较哪些标准改变、哪些代价依然存在。'
      : '对照不同时期的观察，找出仍未解决的问题及可改变的条件。',
  )
}
function landscapeDraft(t, r) {
  const { idea, stale } = landState(t, r)
  if (!idea || stale) return {}
  return Object.fromEntries(
    Object.keys(landIdeaFields)
      .filter((k) => k !== 'test')
      .map((k) => [k, idea[k]]),
  )
}
// Price ranges describe quoted samples, only within one year, channel and unit.
// Changes to one SKU alone cannot establish a gap in the competitive range.
function landPrices(rows) {
  const groups = new Map()
  for (const x of rows) {
    if (!x.price) continue
    const key = JSON.stringify([x.date.slice(0, 4), landNorm(x.channel), landNorm(x.unit)])
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(x)
  }
  const money = (cents) => '¥' + (cents / 100).toFixed(2)
  return [...groups.values()].map((list) => {
    const head = list[0]
    const prices = [...new Set(list.map((x) => Math.round(Number(x.price) * 100)))].sort((a, b) => a - b)
    const products = new Set(list.map((x) => landNorm(x.product))).size
    let gap = 0,
      interval = ''
    if (products > 1)
      for (let i = 1; i < prices.length; i++) {
        const diff = prices[i] - prices[i - 1]
        if (diff > 1 && diff > gap) {
          gap = diff
          interval = '区间内暂无样本　' + money(prices[i - 1]) + ' 与 ' + money(prices[i]) + ' 之间'
        }
      }
    const quotes = [...list]
      .sort((a, b) => Number(a.price) - Number(b.price))
      .map((x) => x.product + ' ' + money(Math.round(Number(x.price) * 100)) + '（' + x.date + '）')
      .join(' · ')
    const title = [head.date.slice(0, 4), head.channel, head.unit, products + ' 款'].join(' / ')
    const range = money(prices[0]) + (prices.length > 1 ? ' – ' + money(prices.at(-1)) : '')
    return { title, range, quotes, interval }
  })
}
function landGaps(rows) {
  const byGap = new Map()
  for (const x of rows) {
    const issue = x.gap || (['need', 'tension'].includes(x.topic) ? x.text : '')
    if (!issue) continue
    const key = landNorm(issue)
    if (!byGap.has(key)) byGap.set(key, { issue, dates: new Set(), sources: new Set() })
    const group = byGap.get(key)
    group.dates.add(x.date.slice(0, 4))
    group.sources.add(landNorm(x.source))
  }
  return [...byGap.values()].map(
    ({ issue, dates, sources }) =>
      (dates.size > 1 ? '跨年重复线索' : '待追查') +
      ' · ' +
      [...dates].sort().join('、') +
      ' / ' +
      sources.size +
      ' 个来源标注　' +
      issue,
  )
}
// Year-only observations cannot be put before or after a month in the same year.
function landChanges(current) {
  const changes = []
  for (const topic of ['standard', 'habit', 'convention', 'boundary', 'evolution', 'change']) {
    const rows = current.filter((x) => x.topic === topic)
    const first = rows.at(-1),
      last = rows[0]
    if (
      !first ||
      first.date.startsWith(last.date) ||
      last.date.startsWith(first.date) ||
      first.text === last.text
    )
      continue
    const caption = (x) => x.date + ' · ' + x.source + '　' + x.text
    changes.push([landTopics[topic][0], caption(first), caption(last)])
  }
  return changes
}
const landCaution = '价格仅比较同年、同渠道、同规格的人民币报价，标出最大相邻空档。样本空档不能证明市场空白。'
function landscapeText(t, m, r) {
  if (!t.landscape) return ''
  const { sorted, current, versions, idea, stale } = landState(t, r)
  const s = landscapeStatus(t, r)
  const lines = ['## 品类动态研究', s.label + ' · ' + s.detail]
  if (idea) {
    lines.push(
      '### 下一代机会假设' + (stale ? ' · 待复核' : ''),
      ...Object.entries(landIdeaFields).map(([k, [label]]) => label + '　' + idea[k]),
      '依据　' + idea.refs.map((x) => x.id + ' / v' + x.rev).join('、'),
    )
  }
  const prices = landPrices(current),
    gaps = landGaps(current),
    changes = landChanges(current)
  if (changes.length) lines.push('### 同主题早晚记录 · 不推断市场趋势', ...changes.flat())
  if (prices.length)
    lines.push(
      '### 竞品与价格带',
      landCaution,
      ...prices.flatMap((x) => [x.title + '　' + x.range, x.quotes, x.interval]),
    )
  if (gaps.length) lines.push('### 未满足需求与长期矛盾', ...gaps)
  for (const x of sorted)
    lines.push(
      '### ' +
        x.date +
        ' · ' +
        landTopics[x.topic][0] +
        ' · ' +
        x.id +
        ' / v' +
        x.rev +
        (versions.has(x.id) ? '' : ' · 原资料变动，已排除'),
      x.text,
      x.gap && '未解决　' + x.gap,
      [x.product, x.channel, x.unit, x.price && x.price + ' 元'].filter(Boolean).join(' / '),
      '来源　' + [x.market?.id, x.source, x.url].filter(Boolean).join(' · '),
    )
  return lines.filter(Boolean).join('\n\n')
}
function landButton(action, text, css = 'linkbtn', id = '') {
  return `<button type="button" class="${css}" data-land="${action}" data-key="${safe(id)}">${text}</button>`
}
function landTimeline(state, topic = '', asc = false) {
  const rows = state.sorted.filter((x) => !topic || x.topic === topic)
  if (asc) rows.reverse()
  return (
    rows
      .map((x) => {
        const product = [x.product, x.channel, x.unit, x.price && x.price + ' 元'].filter(Boolean).join(' / ')
        return `<article class="landEntry">
      <div><time>${safe(x.date)}</time><small>${landTopics[x.topic][0]}</small></div>
      <div>${state.versions.has(x.id) ? '' : '<strong class="rdError">市场资料变动或未关联 · 已排除，请编辑核对</strong>'}
      <p>${safe(x.text)}</p>${product ? '<p>' + safe(product) + '</p>' : ''}
      ${x.gap ? '<p><b>未解决</b>　' + safe(x.gap) + '</p>' : ''}
      <p class="rdNote">${x.market ? safe(x.market.id) + ' · ' : ''}${safe(x.source)}
      ${x.url ? '<a href="' + safe(x.url) + '" target="_blank" rel="noopener noreferrer">原文 ↗</a>' : ''}</p></div>
      <div class="rdActions">${landButton('edit', '编辑', 'linkbtn', x.id)}${landButton('remove', '删除', 'subtle', x.id)}</div>
    </article>`
      })
      .join('') || '<p class="rdNote">这一主题还没有观察，点击上方主题即可补录。</p>'
  )
}
function landscapePanel(t, m, r) {
  const state = landState(t, r)
  const { current, sorted, idea, stale } = state
  const status = landscapeStatus(t, r)
  const markets = landMarkets(r).length
  const prices = landPrices(current),
    gaps = landGaps(current),
    changes = landChanges(current)
  const topicLabels = Object.entries(landTopics).map(([key, [name]]) => [key, name])
  const topics = topicLabels
    .map(([key, name]) => {
      const n = current.filter((x) => x.topic === key).length
      return landButton(
        'add',
        name + '<span>' + (n || '＋') + '</span>',
        n ? 'landTopic hasRows' : 'landTopic',
        key,
      )
    })
    .join('')
  const refs = idea?.refs.map((ref) => {
    const row = sorted.find((x) => x.id === ref.id)
    return state.versions.get(ref.id) === ref.rev
      ? row.date + ' · ' + row.source
      : (row?.source || '观察已移除') + '（待复核）'
  })
  return `<div class="rdHead"><div><h3>品类如何变化</h3><p>${safe(status.detail)}</p></div>
    <div class="rdActions">${landButton('add', '添加观察', 'primary')}
    <button type="button" class="outlined" data-receipt="market">导入报价 CSV</button>
    <button type="button" class="linkbtn" data-rd="market">市场资料${markets ? ' · ' + markets : ''} ↗</button></div></div>
    <div class="landTopics">${topics}</div>
    <p class="rdNote">点击主题补录。数字为可用观察条数，同一来源可能多次出现。研究材料不会写入需求判断或交易。</p>
    ${
      !sorted.length
        ? `<div class="rdSection"><h4>先找一条有时间和来源的记录</h4>
    <p>围绕「${safe(m.goal)}」，查一份旧目录或访谈，再对照今天的商品和做法。顾客还在用「${safe(r?.alt || m.old)}」吗？</p>
    ${markets ? landButton('import', '从 ' + markets + ' 条市场资料取材 →') : ''}</div>`
        : ''
    }
    ${
      idea || current.length
        ? `<section class="rdSection landIdea">
      <div class="rdHead"><div><h4>下一代机会假设</h4>
      <p>${idea ? safe(idea.problem) : '什么问题持续存在，今天有什么新办法可以尝试？'}</p></div>
      ${current.length ? landButton('idea', idea ? '复核与编辑' : '提炼机会', 'outlined') : ''}</div>
      ${
        idea
          ? `<p>${safe(idea.context)}</p>
        <p><b>比较标准</b>　${safe(idea.oldStandard)} → ${safe(idea.standard)}</p>
        <p><b>验证</b>　${safe(idea.test)}</p>
        <details><summary>原有选择与依据 · ${refs.length} 条</summary>
        <p>${safe(idea.scene)}，原来用「${safe(idea.alternative)}」。在「${safe(idea.channel)}」试验「${safe(idea.benefit)}」。</p>
        <p class="rdNote">${safe(refs.join(' / '))}</p></details>
        ${
          stale
            ? '<p class="rdError">引用已变化，复核后才能继续使用。</p>'
            : '<div class="rdActions"><button type="button" class="primary" data-insight="start">从问题推演 →</button><button type="button" class="outlined" data-rd="category">用于品类定义 →</button></div>'
        }`
          : ''
      }
    </section>`
        : ''
    }
    ${
      changes.length
        ? `<section class="rdSection"><h4>同一主题，前后有什么不同？</h4>
      <p class="rdNote">对照各主题最早和最近的记录。先核对人群、渠道与样本条件，再判断有没有变化。</p>
      ${changes
        .map(
          ([name, first, last]) => `<details class="landShift"><summary>${name}</summary>
        <div class="rdGrid"><div>${safe(first)}</div><div>${safe(last)}</div></div></details>`,
        )
        .join('')}</section>`
        : ''
    }
    ${
      sorted.length
        ? `<div class="rdSection rdGrid landCompare">
      <div><h4>竞品与价格带</h4>
      ${
        prices
          .map(
            (x) =>
              '<div><b>' +
              safe(x.range) +
              '</b><p>' +
              safe(x.title) +
              '</p><p>' +
              safe(x.quotes) +
              '</p><p>' +
              safe(x.interval) +
              '</p></div>',
          )
          .join('') || '<p>补齐产品、渠道、规格与价格，比较可替代的商品。</p>'
      }
      <p class="rdNote">${landCaution}</p>${landButton('add', '补充竞品 →', 'linkbtn', 'competitor')}</div>
      <div><h4>未满足需求与长期矛盾</h4>
      ${gaps.map((x) => '<p>' + safe(x) + '</p>').join('') || '<p>记录具体损失和未解决的任务，留意反例。</p>'}
      <p class="rdNote">跨年重复只按相同问题文字归组。核对来源独立性和不同场景，不能据此估计发生率。</p>
      ${landButton('add', '追查矛盾 →', 'linkbtn', 'tension')}</div>
    </div>
    <section class="rdSection"><div class="rdHead"><h4>变化时间线 · ${sorted.length} 条</h4>
      <div class="rdActions"><select aria-label="筛选研究主题" id="landFilter">${option([['', '全部主题'], ...topicLabels], '')}</select>
      <select aria-label="时间顺序" id="landOrder">${option(
        [
          ['new', '从近到远'],
          ['old', '从早到晚'],
        ],
        'new',
      )}</select></div></div>
      <div id="landHistory">${landTimeline(state)}</div>
    </section>`
        : ''
    }`
}
function landForm(title, html, submit, apply) {
  const plan = temp
  const initial = temp.landscape
  modal(
    title,
    `<form class="rdForm" id="landForm">${html}<div class="rdError" role="alert"></div>
    <div class="rdActions"><button type="submit" class="primary">${submit}</button>${landButton('cancel', '取消', 'outlined')}</div></form>`,
  )
  const form = $('landForm')
  form.onsubmit = (e) => {
    e.preventDefault()
    const error = form.querySelector('.rdError')
    if (plan !== temp || initial !== temp.landscape) {
      error.textContent = '当前方案已变化，请重新打开观察。'
      return
    }
    const data = new FormData(form)
    const fields = Object.fromEntries([...data].map(([key, val]) => [key, val.trim()]))
    const next = apply(fields, data)
    if (typeof next === 'string') error.textContent = next
    else if (!validLandscape(next)) error.textContent = '请核对必填内容，不能留空或只填空格。'
    else commitRD({ landscape: next }, '已保存品类研究')
  }
  return form
}
function landField(name, label, value, max, placeholder = '', required = false, lines = 0) {
  const attrs = `name="${name}" maxlength="${max}" placeholder="${safe(placeholder)}" ${required ? 'required' : ''}`
  return (
    '<label>' +
    label +
    (lines
      ? `<textarea ${attrs} rows="${lines}">${safe(value)}</textarea>`
      : `<input ${attrs} value="${safe(value)}">`) +
    '</label>'
  )
}
function landObserve(r, doc, row, topic, fromMarket) {
  const pool = landMarkets(r)
  const current = row?.market && landReference(row.market, r)
  const selected = current && row.market.study === r?.uid && row.market
  const inherited = current && !selected
  const stale = row?.market && !current
  const form = landForm(
    row ? '编辑品类观察' : '添加品类观察',
    `<div class="fields"><label>研究主题<select name="topic">${option(
      Object.entries(landTopics).map(([k, [v]]) => [k, v]),
      row?.topic || topic,
    )}</select></label>
      ${landField('date', '发生时间或查阅日期', row?.date, 10, '如 2018、2022-06 或 2024-05-16', true)}</div>
    <p id="landGuide" class="rdNote"></p>
    ${
      pool.length || row?.market
        ? `<label>从市场资料取材<select name="market">
    ${stale ? '<option value="stale" selected>原资料已变动，请重新选择</option>' : ''}
    ${inherited ? '<option value="inherited" selected>保留原方案的市场资料 · ' + safe(row.market.id) + '</option>' : ''}
    <option value="">${stale ? '已独立核实，解除原资料引用' : '独立记录'}</option>${pool.map((e) => `<option value="${safe(e.id)}" ${selected?.id === e.id ? 'selected' : ''}>${safe(e.id + ' · ' + e.text.slice(0, 60))}</option>`).join('')}</select></label>
    <p class="rdNote" id="landMarketHint">选择资料会带入摘录、来源、日期与链接，在本方案内保留副本。只作市场参照。</p>`
        : ''
    }
    <div class="fields">${landField('source', '来源与范围', row?.source, 300, '如刊名、页码、门店或匿名访谈编号', true)}
    ${landField('url', '原文链接（选填）', row?.url, 2400, 'https://…')}</div>
    ${landField('text', '可核对的事实、行为或原话', row?.text, 1800, '保留相反案例，说明样本局限。', true, 3)}
    ${landField('gap', '尚未解决的问题（选填）', row?.gap, 160, '相同问题沿用同一表述，可追踪跨年线索')}
    <details id="landOffer" ${row?.product || row?.price || topic === 'competitor' ? 'open' : ''}><summary>产品与报价（选填）</summary>
    <div class="fields">${landField('product', '产品或替代方案', row?.product, 100, '品牌和型号')}
    ${landField('channel', '渠道', row?.channel, 100, '如上海直营店')}
    ${landField('unit', '可比规格', row?.unit, 60, '如每 100 毫升')}
    ${landField('price', '到手价（元）', row?.price, 11, '如 20.50')}</div></details>`,
    '保存观察',
    (fields) => {
      if (fields.market === 'stale') return '请核对原资料，重新取材或选择独立记录并注明来源。'
      const e = pool.find((item) => item.id === fields.market)
      const x = {
        ...fields,
        id: row?.id || crypto.randomUUID(),
        rev: row?.rev || 1,
        market: e
          ? { id: e.id, study: r.uid, basis: landBasis(r, e) }
          : inherited && fields.market === 'inherited'
            ? row.market
            : null,
      }
      const error = landRowError(x)
      if (error) return error
      if (doc.rows.some((y) => y.id !== x.id && landKey(x) === landKey(y)))
        return '相同观察已录入，请编辑原记录或注明不同样本。'
      if (row && Object.keys(x).some((k) => JSON.stringify(x[k]) !== JSON.stringify(row[k]))) x.rev++
      return { ...doc, rows: row ? doc.rows.map((y) => (y.id === x.id ? x : y)) : [...doc.rows, x] }
    },
  )
  const f = form.elements
  f.topic.onchange = () => {
    $('landGuide').textContent = landTopics[f.topic.value][1]
    if (f.topic.value === 'competitor') $('landOffer').open = true
  }
  f.topic.onchange()
  if (f.market) {
    f.market.onchange = () => {
      const e = pool.find((x) => x.id === f.market.value)
      if (!e) return
      f.date.value = landDate(e.when) ? e.when : ''
      f.source.value = (e.via || '').slice(0, 300)
      f.url.value = e.url || ''
      f.text.value = e.text.slice(0, 1800)
      $('landMarketHint').textContent = [
        e.when,
        e.limit,
        e.text.length > 1800 ? '只带入前 1800 字' : '',
        '核对日期和原文。保存后在本方案内保留副本。',
      ]
        .filter(Boolean)
        .join(' · ')
    }
    if (fromMarket && pool.length) {
      f.market.value = pool[0].id
      f.market.onchange()
    }
  }
}
function landIdeaDraft(current, m, r, product) {
  const latest = (key) => current.find((x) => x.topic === key)
  const issue = current.find((x) => x.gap) || latest('need') || latest('tension')
  const change = latest('change') || latest('evolution')
  const standard = latest('standard')
  const offer = current.find((x) => x.channel)
  const matching = issue?.gap ? current.filter((x) => landNorm(x.gap) === landNorm(issue.gap)) : []
  const refs = [...new Set([issue, change, standard, offer, current[0], ...matching].filter(Boolean))]
  const problem = issue?.gap || issue?.text || m.pain
  const fields = {
    problem,
    context: change?.text || '核实「' + current[0].text.slice(0, 85) + '」是否提供了新的解决条件',
    old: r?.q || product,
    scene: [r?.user || m.user, r?.scene || m.scene].filter(Boolean).join('，'),
    alternative: r?.alt || m.old,
    channel: offer?.channel || m.channel,
    oldStandard: standard?.text || '现有产品的规格与到手价',
    standard: m.metric,
    benefit: r?.task || m.goal,
    test:
      '让近期遇到「' +
      problem.slice(0, 100) +
      '」的人交替尝试原做法和新样品，记录问题是否再次发生及下次实际选择。如果问题没有减少，暂停扩大并复核原因。',
  }
  for (const [key, [, max]] of Object.entries(landIdeaFields))
    fields[key] = (fields[key] || '').trim().slice(0, max)
  return { ...fields, refs: refs.map(({ id, rev }) => ({ id, rev })) }
}
function landIdeaForm(doc, r) {
  const { current, idea, stale } = landState(temp, r)
  if (!current.length) return
  const draft = idea || landIdeaDraft(current, model(brief, choice, temp), r, brief.q)
  const list = current
    .map((x) => {
      const checked = draft.refs.some((ref) => ref.id === x.id && ref.rev === x.rev)
      return `<label><input type="checkbox" name="ref" value="${safe(x.id)}" ${checked ? 'checked' : ''}>
      ${safe([x.date, landTopics[x.topic][0], x.source].join(' · '))}<span>${safe(x.text)}${x.gap ? ' / ' + safe(x.gap) : ''}</span></label>`
    })
    .join('')
  landForm(
    '提炼下一代机会',
    `<p class="rdNote">${stale ? '旧依据变动。请重选有效观察，并逐项核对原假设。' : '草稿来自勾选的观察和当前方案。请核实依据，尤其是默认比较标准和未解决的问题。'}编辑假设不会改变事实记录。</p>
      <fieldset class="landRefs"><legend>本次引用的观察</legend>${list}</fieldset>
      <div class="fields">${Object.entries(landIdeaFields)
        .map(([k, [label, max]]) => landField(k, label, draft[k], max, '', true, 2))
        .join('')}</div>`,
    '保存机会假设',
    (fields, data) => {
      const picked = new Set(data.getAll('ref'))
      const refs = current.filter((x) => picked.has(x.id)).map(({ id, rev }) => ({ id, rev }))
      if (!refs.length) return '请至少选择一条可核对的观察。'
      delete fields.ref
      return { ...doc, idea: { ...fields, refs } }
    },
  )
}
document.addEventListener('change', (e) => {
  if (!['landFilter', 'landOrder'].includes(e.target.id)) return
  $('landHistory').innerHTML = landTimeline(
    landState(temp, linkName(temp)),
    $('landFilter').value,
    $('landOrder').value === 'old',
  )
})
document.addEventListener('click', (e) => {
  const el = e.target.closest('button[data-land]')
  if (!el || el.disabled) return
  const { land, key } = el.dataset
  const doc = temp.landscape || { rows: [] }
  const r = linkName(temp)
  if (land === 'cancel') return $('modal').close()
  if (land === 'idea') return landIdeaForm(doc, r)
  if (land === 'add' || land === 'import') return landObserve(r, doc, null, key, land === 'import')
  const row = doc.rows.find((x) => x.id === key)
  if (!row) return
  if (land === 'edit') return landObserve(r, doc, row, row.topic)
  if (land === 'remove')
    landForm(
      '移除这条观察？',
      '<p>' +
        safe(row.date + ' · ' + row.source) +
        '</p><p>' +
        safe(row.text) +
        '</p><p class="rdNote">只移除当前方案里的观察。引用它的机会将需要复核，原市场资料不变。</p>',
      '确认移除',
      () => ({ ...doc, rows: doc.rows.filter((x) => x.id !== key) }),
    )
})
