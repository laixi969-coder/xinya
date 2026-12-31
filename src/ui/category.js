// A category is a hypothesis about how buyers group products. Choice tests and
// recognition studies have separate samples and never become sales evidence.
const categoryDirections = ['改变比较标准', '切分使用场景', '重组购买用途', '改变交付方式']
const categoryFields = {
  old: ['旧品类 · A', 80],
  name: ['候选品类名 · B', 80],
  scene: ['谁在什么场景下选择', 300],
  alternative: ['上次怎么解决，替代了什么', 300],
  oldStandard: ['原来按什么选', 240],
  standard: ['新的比较标准', 240],
  channel: ['顾客去哪里找，渠道放在哪里', 240],
  benefit: ['两组共用的利益点', 240],
}
const categoryActions = [
  '实际取用',
  '完成预约',
  '实际下单',
  '实际付款',
  '双方确认交接',
  '实际到访',
  '完成核心操作',
  '完成首次配对',
  '完成首段体验',
  '实际到场',
  '完成试行',
]
const categoryTopics = {
  复述用途: '移走展示物，不给提示。顾客能用自己的话说明何时、拿它做什么吗？',
  指出替代: '追问最近一次实际使用。顾客能指出放弃了哪一种旧做法吗？',
  陌生样品归类: '遮住品牌和类名，将同类陌生样品与相似的干扰项混排。顾客能分对并解释边界吗？',
  说出新标准: '不给备选答案。顾客能主动说出新标准，并据此在两种方案之间取舍吗？',
  渠道归类: '让独立渠道人员自行决定上架位置与介绍用语。能按预期归类并说清区别吗？按人计。',
  主动再选: '只回访再次遇到同一场景的人。没有提醒或赠品时，他们实际再次选择了吗？',
}
function categoryDraft(m, r, product) {
  const row = m.a?.r
  const draft = {
    direction: categoryDirections[row >= 12 ? 3 : row <= 1 ? 1 : row === 11 ? 2 : 0],
    old: (r?.q || product) === m.name ? m.old : r?.q || product,
    name: m.name,
    scene: [r?.user || m.user, r?.scene || m.scene].filter(Boolean).join('，'),
    alternative: r?.alt || m.old,
    oldStandard:
      ((r?.q || product) === m.name ? '现有替代品' : r?.q || product) +
      '的' +
      (m.delivery?.standard || '规格与到手价'),
    standard: m.metric,
    channel: m.channel,
    benefit: r?.task || m.goal,
  }
  for (const [key, [, max]] of Object.entries(categoryFields))
    draft[key] = (draft[key] || '').trim().slice(0, max)
  return draft
}
function sameCategory(a, b) {
  return ['direction', ...Object.keys(categoryFields)].every((k) => a[k] === b[k])
}
function categoryString(value, max) {
  return typeof value === 'string' && !!value.trim() && value.length <= max
}
function categoryDefinitionError(d) {
  if (
    !categoryDirections.includes(d?.direction) ||
    !Object.entries(categoryFields).every(([k, [, max]]) => categoryString(d[k], max))
  )
    return '请填齐品类定义，不能只输入空格。'
  const clean = (s) => s.normalize('NFKC').replace(/\s/g, '').toLowerCase()
  if (clean(d.old) === clean(d.name)) return 'A 和 B 的品类名相同。请改用不同的类名，或选择沿用旧品类。'
  if (d.direction === '改变比较标准' && clean(d.oldStandard) === clean(d.standard))
    return '请写出新旧标准的区别，或选用其他开创方向。'
  return ''
}
function categoryRoundError(x) {
  if (!categoryString(x?.source, 300)) return '请记录本轮样本来源和测试地点。'
  if (
    typeof x.date !== 'string' ||
    !/^\d{4}-\d\d-\d\d$/.test(x.date) ||
    !Number.isFinite(Date.parse(x.date)) ||
    new Date(x.date).toISOString().slice(0, 10) !== x.date ||
    x.date > new Date().toLocaleDateString('sv-SE')
  )
    return '请选择有效的验证日期，不能晚于今天。'
  // Keep cross-products exact when comparing unequal sample sizes.
  const group = (n, y) =>
    Number.isSafeInteger(n) && n > 0 && n <= 9999999 && Number.isSafeInteger(y) && y >= 0 && y <= n
  if (x.kind === 'choice') {
    if (!categoryActions.includes(x.action) || x.controlled !== true)
      return '请确认两组按同一口径比较，只改变品类名。'
    if (
      typeof x.price !== 'string' ||
      !/^\d{1,8}(\.\d{1,2})?$/.test(x.price) ||
      (x.action === '实际付款' && Number(x.price) <= 0)
    )
      return '请填写同一价格，精确到分。实际付款需大于零。'
    if (!group(x.aN, x.aY) || !group(x.bN, x.bY)) return '每组至少一人，选择人数须为整数且不能超过本组人数。'
  } else if (x.kind === 'research') {
    if (
      typeof x.topic !== 'string' ||
      !Object.hasOwn(categoryTopics, x.topic) ||
      !categoryString(x.observation, 600)
    )
      return '请选定研究问题并记录原话、行为或反例。'
    if (!group(x.total, x.hits)) return '至少观察一人，达标人数须为整数且不能超过观察人数。'
  } else return '请选择验证类型。'
  return ''
}
function categoryRoundKey(x) {
  return JSON.stringify([
    x.definition.rev,
    x.kind,
    x.date,
    x.source.normalize('NFKC').replace(/\s/g, '').toLowerCase(),
    x.kind === 'choice' ? x.action : x.topic,
  ])
}
function validCategory(c) {
  if (!['keep', 'explore'].includes(c?.mode) || !Array.isArray(c.rounds)) return false
  if (c.definition === null) return c.mode === 'keep' && c.rounds.length === 0
  if (
    categoryDefinitionError(c.definition) ||
    !Number.isSafeInteger(c.definition.rev) ||
    c.definition.rev < 1
  )
    return false
  const versions = new Map([[c.definition.rev, c.definition]])
  const keys = new Set()
  for (const x of c.rounds) {
    const d = x?.definition
    if (
      categoryRoundError(x) ||
      categoryDefinitionError(d) ||
      !Number.isSafeInteger(d.rev) ||
      d.rev < 1 ||
      d.rev > c.definition.rev
    )
      return false
    if (versions.has(d.rev) && !sameCategory(versions.get(d.rev), d)) return false
    versions.set(d.rev, d)
    const key = categoryRoundKey(x)
    if (keys.has(key)) return false
    keys.add(key)
  }
  return true
}
function categoryStatus(t) {
  const c = t.category
  const status = (label, detail, done = false) => ({ label, detail, done, blocked: false })
  if (!c) return status('待选品类', '先判断顾客是否需要换一套标准来选产品。也可以沿用旧品类。')
  if (c.mode === 'keep') return status('沿用旧品类', '继续验证产品本身的差异。需要时可重启新品类探索。', true)
  const rows = c.rounds.filter((x) => x.definition.rev === c.definition.rev)
  const choices = rows.filter((x) => x.kind === 'choice')
  const studies = rows.length - choices.length
  if (!rows.length) return status('待验证', '先比较同品同价时的实际选择，再单独研究顾客如何归类。')
  if (!choices.length)
    return status('待做同价对照', '能说清用途与实际选择是两个问题。用同一方案、同一价格对照两种类名。')
  const weak = choices.some((x) => x.bY * x.aN <= x.aY * x.bN)
  if (weak)
    return status(
      '新名未稳定领先',
      '有对照显示新名的选择率持平或更低。先核对渠道和样本差异，保留旧品类方案。',
    )
  if (!studies)
    return status('待做认知研究', '新名在已录对照中选择率更高。遮住品牌，让顾客独立归类陌生样品。')
  const missed = rows.find((x) => x.kind === 'research' && x.hits === 0)
  if (missed)
    return status('认知有分歧', '有一轮「' + missed.topic + '」无人达标。先复核原话和反例，再换组验证。')
  return status(
    '已记录两类验证',
    '逐轮核对用户原话、归类边界和渠道反馈。换一批人再试，暂不能认定新品类成立。',
    true,
  )
}
function categoryDescription(d) {
  return [
    '第 ' + d.rev + ' 版 · ' + d.direction + '　A「' + d.old + '」 / B「' + d.name + '」',
    '共同利益点　' + d.benefit,
    '目标场景　' + d.scene,
    '替代对象　' + d.alternative,
    '比较标准　从「' + d.oldStandard + '」到「' + d.standard + '」',
    '试点渠道　' + d.channel,
  ]
}
function categoryResult(x) {
  if (x.kind === 'research') return x.topic + ' · 达标 ' + x.hits + '/' + x.total + ' 人'
  const part = (y, n) => y + '/' + n + '（' + ((100 * y) / n).toFixed(1) + '%）'
  const delta = (100 * (x.bY * x.aN - x.aY * x.bN)) / (x.aN * x.bN)
  const diff = !delta
    ? 'B 与 A 持平'
    : 'B 比 A ' +
      (delta > 0 ? '高' : '低') +
      (Math.abs(delta) < 0.01 ? '不足 0.01' : Math.abs(delta).toFixed(2)) +
      ' 个百分点'
  return (
    '同品同价 ' +
    x.price +
    ' 元 · ' +
    x.action +
    '　A ' +
    part(x.aY, x.aN) +
    ' / B ' +
    part(x.bY, x.bN) +
    '，' +
    diff
  )
}
function categoryText(t) {
  const c = t.category
  if (!c) return ''
  const state = categoryStatus(t)
  const lines = ['## 品类开创与验证', state.label + ' · ' + state.detail]
  if (c.definition)
    lines.push(c.mode === 'keep' ? '已暂停的定义' : '当前假设', ...categoryDescription(c.definition))
  for (const x of c.rounds) {
    const current = c.mode === 'explore' && x.definition.rev === c.definition.rev
    lines.push(
      current ? '### 本版验证' : '### 历史验证 · 不计入本版',
      ...categoryDescription(x.definition),
      x.date + ' · ' + x.source,
      categoryResult(x),
      x.kind === 'research' ? x.observation : '',
    )
  }
  if (c.rounds.length) lines.push('各轮仅描述对应样本，不推断因果，不作为交易或新品类成立的证明。')
  return lines.filter(Boolean).join('\n')
}
function categoryButton(action, label, css = 'outlined', index = '') {
  return (
    '<button type="button" class="' +
    css +
    '" data-cat="' +
    action +
    '" data-index="' +
    index +
    '">' +
    label +
    '</button>'
  )
}
function categoryPanel(t, m, r) {
  const c = t.category
  const exploring = c?.mode === 'explore'
  const d = exploring ? c.definition : null
  const state = categoryStatus(t)
  const history = (c?.rounds || [])
    .map((x, i) => {
      const current = x.definition.rev === d?.rev
      return `<div class="rdRow"><div><b>${current ? '本版' : '历史 · 第 ' + x.definition.rev + ' 版'}　${safe(categoryResult(x))}</b>
      <p class="rdNote">${safe(x.date)} · ${safe(x.source)}</p>${x.kind === 'research' ? '<p>' + safe(x.observation) + '</p>' : ''}
      ${
        current
          ? ''
          : '<details><summary>查看当时的定义</summary>' +
            categoryDescription(x.definition)
              .map((s) => '<p>' + safe(s) + '</p>')
              .join('') +
            '</details>'
      }
      </div><div class="rdActions">${categoryButton('edit', '编辑', 'linkbtn', i)}${categoryButton('remove', '删除', 'linkbtn', i)}</div></div>`
    })
    .reverse()
  return `<div class="rdHead"><div><h3>${d ? '「' + safe(d.name) + '」是否值得单独成类？' : '顾客会把它归入哪一类？'}</h3>
    <p>${safe(state.detail)}</p></div>
    <div class="rdActions">${categoryButton('define', d ? '编辑定义' : c?.definition ? '重新探索' : '定义新品类', d ? 'outlined' : 'primary')}
    ${c?.mode === 'keep' ? '' : categoryButton('keep', '沿用旧品类', 'linkbtn')}</div></div>
    ${
      d
        ? `<div class="rdSection"><b>第 ${d.rev} 版 · ${safe(d.direction)}</b><p>${safe(d.scene)}，从「${safe(d.alternative)}」改用新方案。</p>
    <p>比较标准　从「${safe(d.oldStandard)}」到「${safe(d.standard)}」</p><p>试点渠道　${safe(d.channel)}</p></div>
    <div class="rdSection"><div class="rdGrid"><div><h4>A　${safe(d.old)}</h4><p>${safe(d.benefit)}</p></div>
    <div><h4>B　${safe(d.name)}</h4><p>${safe(d.benefit)}</p></div></div>
    <p class="rdNote">同一方案、价格、渠道和时段，随机分组，每人只看一种表达。另找一批人测试无提示复述、归类和比较。</p>
    <div class="rdActions">${categoryButton('choice', '记录同价对照', 'primary')}${categoryButton('research', '记录认知研究')}<button class="linkbtn" type="button" data-art="enter">试排 A / B 两种类名 →</button></div></div>`
        : c?.mode === 'keep'
          ? '<p>沿用「' + safe(c.definition?.old || r?.q || brief.q) + '」销售，保留已有研究记录。</p>'
          : '<div class="rdSection"><p><b>现有替代</b>　' +
            safe(r?.alt || m.old) +
            '</p><p><b>可测试的新标准</b>　' +
            safe(t.spec?.items[0].metric || m.metric) +
            '</p></div>'
    }
    ${history.length ? '<div class="rdSection"><h4>各轮记录</h4><p class="rdNote">分轮查看，不合并样本。历史记录不计入当前判断，结果不会写入交易。</p><div class="rdList">' + history.join('') + '</div></div>' : ''}`
}

// Create a new version only when a definition actually changes. Earlier rounds
// keep the original wording even if the same pair of names is used again.
function defineCategory(c, fields) {
  const prior = c?.definition
  const rev = prior && sameCategory(prior, fields) ? prior.rev : (prior?.rev || 0) + 1
  return { mode: 'explore', definition: { ...fields, rev }, rounds: c?.rounds || [] }
}
async function categoryCommit(next) {
  if (!validCategory(next)) return '请检查品类定义和本轮数据。'
  if (await savePlan({ draft: { ...temp, category: next } })) {
    if ($('modal').open) $('modal').close()
    return ''
  }
  return '保存失败，已恢复前一版。请检查浏览器存储或其他页面的修改。'
}
function categoryForm(title, html, submitLabel, submit) {
  const context = temp
  const current = context.category
  modal(
    title,
    `<form id="categoryForm" class="rdForm">${html}
    <div class="rdError" id="categoryError" role="alert" hidden></div>
    <div class="rdActions"><button type="submit" class="primary">${submitLabel}</button>${categoryButton('cancel', '取消')}</div></form>`,
  )
  const form = $('categoryForm')
  form.onsubmit = async (e) => {
    e.preventDefault()
    const data = Object.fromEntries([...new FormData(form)].map(([key, val]) => [key, val.trim()]))
    const error =
      context !== temp || current !== temp.category ? '方案已变化，请关闭并重新打开。' : await submit(data)
    if (error) {
      $('categoryError').textContent = error
      $('categoryError').hidden = false
    }
  }
  return form
}
function categorySelect(name, label, items, value) {
  return `<label>${label}<select name="${name}" required>${option(
    items.map((x) => [x, x]),
    value,
  )}</select></label>`
}
function categoryDefinitionForm(fromResearch = false) {
  const c = temp.category
  const r = linkName(temp)
  const m = model(brief, choice, temp)
  const d = { ...(c?.definition || categoryDraft(m, r, brief.q)) }
  if (!c?.definition && temp.spec) {
    d.standard = temp.spec.items[0].metric.slice(0, 240)
    d.benefit = temp.spec.items[0].promise.slice(0, 240)
  }
  const insight = landscapeDraft(temp, r)
  const include = insight.problem && (!c?.definition || fromResearch)
  if (include) {
    for (const k of Object.keys(categoryFields)) if (insight[k]) d[k] = insight[k]
  }
  const clue = r?.ev?.find((x) => x.kind === 'old')
  const inputs = Object.entries(categoryFields).map(
    ([k, [label, max]]) =>
      `<label>${label}<textarea name="${k}" rows="${max === 80 ? 1 : 2}" maxlength="${max}" required>${safe(d[k])}</textarea></label>`,
  )
  categoryForm(
    '定义新品类',
    `<p class="rdNote">${include ? '已带入品类研究中的机会假设，提交前请核对比较标准和场景。' : '初稿来自方案和已关联的需求记录。'}请用顾客会说的通用名，去掉品牌和型号。改动定义后，旧记录单独保留。</p>
    ${clue ? '<p>上次的做法 · ' + safe(clue.id) + '　' + safe(clue.text.slice(0, 180)) + '</p>' : ''}
    ${categorySelect('direction', '开创方向', categoryDirections, d.direction)}
    <div class="fields">${inputs.join('')}</div>`,
    '保存定义',
    (fields) => categoryDefinitionError(fields) || categoryCommit(defineCategory(c, fields)),
  )
}
function categoryRoundForm(c, kind, index) {
  const row = c.rounds[index]
  const d = row?.definition || c.definition
  const choiceTest = kind === 'choice'
  const firstPair = choiceTest && (row?.action === '完成首次配对' || model(brief, choice, temp).firstPair)
  const count = (name, title, lower = 0) =>
    `<label>${title}<input type="text" inputmode="numeric" name="${name}" required pattern="[0-9]{1,7}" maxlength="7" placeholder="${lower ? '至少 1 人' : '可填 0'}" value="${row?.[name] ?? ''}"></label>`
  const fields = choiceTest
    ? `<p>A「${safe(d.old)}」与 B「${safe(d.name)}」都展示「${safe(d.benefit)}」。每人只看一个版本，按实际行为计一次。意向不能计入。</p>
     ${firstPair ? `<p class="rdNote" id="pairingNote">${firstPairProtocol}</p>` : ''}
     ${isTradingPlatform(brief.q, brief.t) ? '<p class="rdNote">两组采用同一侧的参与人数。选择双方确认交接时，逐单核对双方凭据，同一人只计一次。平台收费与代收货款分开。</p>' : ''}
     <div class="fields">
       ${categorySelect('action', '实际选择口径', firstPair ? categoryActions : categoryActions.filter(x => x !== '完成首次配对'), row?.action || (firstPair ? '完成首次配对' : deliveryProfile(brief)?.choice))}
       <label>两组同价（元）<input name="price" inputmode="decimal" maxlength="11" value="${safe(row?.price)}" required></label>
       ${count('aN', 'A 组参与人数', 1)}${count('aY', 'A 组实际选择人数')}
       ${count('bN', 'B 组参与人数', 1)}${count('bY', 'B 组实际选择人数')}
     </div>
     <label><input type="checkbox" name="controlled" required ${row ? 'checked' : ''}> 同品同价、同渠道同时段，随机分组，只改变品类名</label>`
    : `<div class="fields">${categorySelect('topic', '本轮研究问题', Object.keys(categoryTopics), row?.topic)}
     <p id="categoryPrompt" class="rdNote"></p>
     ${count('total', '实际观察人数', 1)}${count('hits', '独立达标人数')}</div>
     <label>实际行为、原话或反例<textarea name="observation" rows="3" maxlength="600" required placeholder="记录对方如何描述、哪里误解或拒绝，不填写个人信息。">${safe(row?.observation)}</textarea></label>`
  const form = categoryForm(
    (row ? '编辑' : '记录') + (choiceTest ? '同价对照' : '认知研究'),
    `<p class="rdNote">第 ${d.rev} 版 · ${safe(d.name)}　/　${safe(d.standard)}。每轮独立记录，仅描述这批样本。</p>
    <div class="fields"><label>验证日期<input type="date" name="date" value="${row?.date || dayR()}" max="${dayR()}" required></label>
    <label>样本来源与渠道<input name="source" maxlength="300" placeholder="如东区门店，首次到店顾客" value="${safe(row?.source)}" required></label></div>
    ${fields}`,
    '保存本轮',
    (data) => {
      const round = { kind, definition: { ...d }, date: data.date, source: data.source }
      for (const key of choiceTest ? ['aN', 'aY', 'bN', 'bY'] : ['total', 'hits']) {
        if (!/^\d{1,7}$/.test(data[key])) return '人数只能填写非负整数，未测请取消本轮。'
        round[key] = Number(data[key])
      }
      if (choiceTest)
        Object.assign(round, { action: data.action, price: data.price, controlled: data.controlled === 'on' })
      else Object.assign(round, { topic: data.topic, observation: data.observation })
      const error = categoryRoundError(round)
      if (error) return error
      const rounds = c.rounds.slice()
      if (rounds.some((x, i) => i !== index && categoryRoundKey(x) === categoryRoundKey(round)))
        return '本版已有相同来源和口径的记录。请编辑原记录，或在来源中区分不同批次。'
      rounds[row ? index : rounds.length] = round
      return categoryCommit({ ...c, rounds })
    },
  )
  if (firstPair) {
    const action = form.elements.action
    action.onchange = () => { $('pairingNote').hidden = action.value !== '完成首次配对' }
    action.onchange()
  }
  if (!choiceTest) {
    const topic = form.elements.topic
    topic.onchange = () => {
      $('categoryPrompt').textContent = categoryTopics[topic.value]
    }
    topic.onchange()
  }
}
document.addEventListener('click', async (e) => {
  const button = e.target.closest('button[data-cat]')
  if (!button || button.disabled) return
  const { cat, index } = button.dataset
  const c = temp.category
  if (cat === 'cancel') return $('modal').close()
  if (cat === 'define') return categoryDefinitionForm()
  if (cat === 'keep') {
    const error = await categoryCommit({ mode: 'keep', definition: c?.definition || null, rounds: c?.rounds || [] })
    if (error) toast(error)
    return
  }
  if (c?.mode === 'explore' && (cat === 'choice' || cat === 'research')) return categoryRoundForm(c, cat)
  const i = Number(index)
  const row = c?.rounds[i]
  if (!row) return
  if (cat === 'edit') return categoryRoundForm(c, row.kind, i)
  if (cat === 'remove')
    categoryForm(
      '删除这轮品类验证？',
      '<p>' + safe(row.source) + '</p><p>' + safe(categoryResult(row)) + '</p>',
      '确认删除',
      () => categoryCommit({ ...c, rounds: c.rounds.filter((_, position) => position !== i) }),
    )
})
