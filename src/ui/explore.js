let explorer
const depths = ['稳健 · 2 项', '突破 · 3–4 项', '开创 · 跨行业 5 项']
function resetExplorer() {
  explorer = { mode: temp.layers ? 'mix' : 'single', ids: [choice, ...(temp.layers || [])], depth: 0 }
}
function mixButton(action, label, value = '', cls = 'linkbtn', attrs = '') {
  return `<button type="button" class="${cls}" data-mix="${action}" data-value="${safe(value)}" ${attrs}>${label}</button>`
}
function mixContext() {
  return JSON.stringify([ideaKey(), explorer.depth])
}
function draftTags() {
  return explorer.ids
    .map((id, i) => {
      const a = byid.get(id)
      return `<span class="mixTag">${mixButton('replace', (i ? '' : '主 · ') + a.tag, i, '', 'title="替换方向"')}
    ${mixButton('remove', '×', i, '', `aria-label="移除 ${a.tag}"`)}</span>`
    })
    .join('')
}
function suggested(check) {
  const state = explorer
  const ready = state.result && state.key === mixContext()
  const pairs = candidatePairs(brief, choice, state.depth, check)
  const busy = state.busy
  return `<div class="mixLine"><div class="mixSwitch">
    ${depths.map((v, i) => mixButton('depth', v, i, '', `aria-pressed="${state.depth === i}"`)).join('')}</div>
    ${sessionNonce ? routeChip('idea') + mixButton('rank', busy ? '筛选中…' : 'AI 筛选组合', '', 'primary', busy ? 'disabled' : '') : '<small>离线推荐</small>'}</div>
    <small role="status">${safe(ready ? 'AI 初筛 · ' + state.result.model : state.error || '本地初选')}</small>
    <div class="mixGrid">${pairs
      .map((pair, i) => {
        const pick = ready && state.result.picks[i]
        const x = pair[pick ? pick.index : 0]
        const reason =
          pick &&
          !/反证|证实|证明|已验证|[%％]/.test(pick.reason) &&
          pick.reason.length <= 60 &&
          !state.result.picks.some((y, j) => j !== i && y.reason.slice(0, 14) === pick.reason.slice(0, 14))
            ? pick.reason
            : layerAction(brief, x.ids[1])
        return mixButton(
          'select',
          `<b>${x.angle}</b><span>${x.ids.map((id) => byid.get(id).tag.replace(' × ', '')).join(' ＋ ')}</span>
      <small>${safe(reason) + ' · 观察' + x.metric}</small>`,
          x.ids.join(','),
          'mixOption',
        )
      })
      .join('')}</div>`
}
function renderExplorer() {
  if (!$('explorer')) return
  const { mode, ids } = explorer
  const check = currentNeed()
  const blocked = check.stage === 'pause'
  const changed = ids.join() !== [choice, ...(temp.layers || [])].join()
  const clash = ids.some((id) =>
    ids.some(
      (other) =>
        id !== other &&
        byid.get(id).r === byid.get(other).r &&
        ['CD', 'BC'].includes([id[2], other[2]].sort().join('')),
    ),
  )
  const manual = `<div class="mixLine">${draftTags()}
    ${ids.length < maxMethods ? mixButton('add', '＋ 添加方向') : ''}
    ${mixButton('apply', '组合推演 · ' + ids.length, '', 'primary', !changed || !validSet(ids) || blocked ? 'disabled' : '')}</div>
    ${clash ? '<small>同一维度既有删减又有增加，请分开验证操作负担。</small>' : ''}`
  $('explorer').innerHTML = `<div class="mixLine"><div class="mixSwitch">
    ${[
      ['single', '单一创新'],
      ['mix', '组合创新'],
      ['auto', 'AI 自由探索'],
    ]
      .map(([k, v]) => mixButton('mode', v, k, '', `aria-pressed="${mode === k}"`))
      .join('')}</div>
    <span class="needState">${safe(check.label)}</span>${mode === 'single' ? '' : rbutton('fromPlan', '核对依据', 'linkbtn')}</div>
    ${
      mode === 'single'
        ? ''
        : `<div class="needHint">${safe(check.why)}</div>` +
          (mode === 'mix' ? manual : blocked ? '' : suggested(check))
    }`
  document
    .querySelectorAll('.choices .pick')
    .forEach((el) =>
      el.setAttribute(
        'aria-pressed',
        mode === 'mix' ? ids.includes(el.dataset.id) : choice === el.dataset.id,
      ),
    )
}
function chooseLayer(index) {
  if (index == null && explorer.ids.length >= maxMethods) return toast('最多选择 6 个方向')
  const update = () => {
    const row = $('mixRow').value,
      col = $('mixCol').value
    $('mixList').innerHTML = full
      .filter((a) => (!row || a.r === +row) && (!col || a.c === +col))
      .map((a) =>
        mixButton(
          'insert',
          `<small>${a.id}　${a.tag} · ${safe(a.short)}</small><b>${safe(design(brief, a.id).title)}</b>`,
          a.id,
          'mixOption',
          explorer.ids.includes(a.id) ? 'disabled' : '',
        ),
      )
      .join('')
  }
  explorer.index = index
  modal(
    index == null ? '添加方向' : '替换方向',
    `<div class="picker"><div class="fieldhead">
    <select aria-label="创新维度" id="mixRow">${option([['', '全部维度'], ...rows.map((r, i) => [i, r])], '')}</select>
    <select aria-label="创新动作" id="mixCol">${option([['', '全部动作'], ...cols.map((c, i) => [i, c])], '')}</select>
    <b>已选 ${explorer.ids.length} / ${maxMethods}</b></div><div class="lookup" id="mixList"></div></div>`,
  )
  $('mixRow').onchange = $('mixCol').onchange = update
  update()
}
async function rankSets() {
  const state = explorer,
    check = currentNeed()
  if (state.busy || check.stage === 'pause') return
  const pairs = candidatePairs(brief, choice, state.depth, check)
  const key = mixContext()
  state.busy = true
  state.error = ''
  renderExplorer()
  try {
    const result = await textRun('idea', '/explore', {
      ctx: ideaData(),
      pairs: pairs.map((pair) =>
        pair.map(
          (x) =>
            x.angle +
            ' · ' +
            methodLine(x.ids.map((id) => byid.get(id))) +
            ' · ' +
            x.ids.map((id) => layerAction(brief, id).slice(0, 48)).join(' / '),
        ),
      ),
    })
    if (state !== explorer || key !== mixContext()) return
    if (
      !Array.isArray(result.picks) ||
      result.picks.length !== pairs.length ||
      !result.picks.every((x) => [0, 1].includes(x?.index) && typeof x.reason === 'string' && x.reason.trim())
    )
      throw Error('未收到完整推荐，保留本地初选。')
    state.result = result
    state.key = key
  } catch (e) {
    if (state === explorer && key === mixContext()) state.error = tellError(e)
  } finally {
    state.busy = false
    if (state === explorer && view === 'lab') renderExplorer()
  }
}
function applyMix() {
  const ids = explorer.ids.slice()
  const check = currentNeed()
  if (!validSet(ids) || check.stage === 'pause' || ids.join() === [choice, ...(temp.layers || [])].join())
    return
  const main = ids[0]
  const control = main === choice ? temp.base || model(brief, main, temp) : model(brief, main)
  const { name, plan, goal, old, scene } = control
  const base = { name, plan, goal, old, scene }
  const result = combineDesign(brief, ids, base)
  // Preserve custom or model-authored designs when extending an existing combination.
  if (temp.layers && main === choice && temp.layers.every((id, i) => ids[i + 1] === id)) {
    const extra = ids.slice(1 + temp.layers.length)
    result.plan = temp.plan + '\n' + extra.map((id) => layerAction(brief, id)).join('。') + '。'
    result.goal = temp.goal
  }
  if (check.stage === 'cost' || check.stage === 'repair') result.trial = check.why + ' ' + result.trial
  if (active || temp.review || temp.brandPack || temp.experiment || temp.name) {
    savePlan()
    if (!storageOK) return
  }
  const reference = priorReference(brief.q)
  temp = { ...result, ...reference, base, layers: ids.slice(1), screening: check.label }
  choice = main
  active = ''
  demo = false
  renderLab()
  $('explorer').scrollIntoView({ block: 'start' })
}
function mixReview() {
  if (!temp.layers) return ''
  const own = linkName(temp)
  const check = needCheck(own, temp.comparison)
  const summary = compareResult(temp.comparison)
  const controls = temp.layers
    .map((id) => {
      const a = byid.get(id)
      return (
        '<p><b>' +
        a.tag +
        '</b>　' +
        safe(layerAction(brief, id)) +
        '。观察' +
        safe(needs[intent(a)].metric) +
        '。</p>'
      )
    })
    .join('')
  return `<section class="mixReview"><div class="mixLine"><b>组合复核</b>
    <span>${safe(check.label)}</span>${mixButton('compare', summary ? '修改对照' : '录入对照')}</div>
    <small>${safe(check.why)}</small>
    ${summary && check.why !== summary ? '<p>' + safe(summary) + '</p>' : ''}
    <details><summary>单一版与逐项对照 · ${safe(temp.base.name)}</summary><p>${safe(temp.base.plan)}</p>${controls}</details>
    ${rbutton('fromPlan', '验证这个组合', 'linkbtn')}</section>`
}
function compareForm() {
  const prev = temp.comparison
  modal(
    '组合对照',
    `<form id="mixForm" class="editor"><p>同一批人轮换三种方案，按同一标准记录达标人数。</p>
    <div class="fields">${['参与人数', '旧做法达标', '单一版达标', '组合版达标']
      .map(
        (v, i) =>
          `<label>${v}<input name="count" type="number" min="${i ? 0 : 1}" step="1" required value="${prev?.counts[i] ?? ''}"></label>`,
      )
      .join('')}</div>
    <label>达标标准与记录来源<textarea name="source" required maxlength="200">${safe(prev?.source)}</textarea></label>
    <small role="alert" id="mixError"></small><button class="primary">保存对照</button></form>`,
  )
  $('mixForm').onsubmit = (e) => {
    e.preventDefault()
    const form = new FormData(e.target)
    const data = { counts: form.getAll('count').map(Number), source: form.get('source').trim() }
    if (!compareResult(data))
      return ($('mixError').textContent = '请核对记录来源和人数，达标人数不能超过参与人数。')
    temp.comparison = data
    if (!temp.verdict || temp.verdict === '尚未实测') temp.verdict = '正在验证'
    $('modal').close()
    savePlan()
  }
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-mix]')
  if (!el || el.disabled) return
  const { mix, value } = el.dataset
  const ids = explorer.ids
  switch (mix) {
    case 'mode':
      if (value === 'single' && temp.layers) {
        if (!active) {
          savePlan()
          if (!storageOK) return
        }
        return pickLab(choice)
      }
      explorer.mode = value
      break
    case 'add':
      return chooseLayer(null)
    case 'replace':
      return chooseLayer(+value)
    case 'insert':
      if (explorer.index == null) ids.push(value)
      else ids[explorer.index] = value
      $('modal').close()
      break
    case 'remove':
      ids.splice(+value, 1)
      break
    case 'depth':
      explorer.depth = +value
      explorer.error = ''
      break
    case 'select':
      explorer.ids = value.split(',')
      explorer.mode = 'mix'
      break
    case 'apply':
      return applyMix()
    case 'rank':
      return rankSets()
    case 'compare':
      return compareForm()
  }
  renderExplorer()
})
