let explorer
const depths = ['稳健 · 2 项', '突破 · 3–4 项', '开创 · 跨行业 5 项']
function resetExplorer() {
  explorer = {
    mode: temp.layers ? 'mix' : 'single',
    ids: [choice, ...(temp.layers || [])],
    depth: 0,
    gap: temp.gap || '',
    moves: { ...temp.moves },
  }
}
function mixButton(action, label, value = '', cls = 'linkbtn', attrs = '') {
  return `<button type="button" class="${cls}" data-mix="${action}" data-value="${safe(value)}" ${attrs}>${label}</button>`
}
function mixContext() {
  return JSON.stringify([ideaKey(), explorer.depth])
}
function mixLabel(id) {
  return experienceDesign(brief, id)?.label || byid.get(id).tag
}
function draftTags() {
  return explorer.ids
    .map((id, i) => {
      const label = mixLabel(id)
      if (!i) return `<span class="mixTag mixBase">单一版 · ${label}</span>`
      return `<span class="mixTag">${mixButton('replace', label, i, '', 'title="替换方向"')}
    ${mixButton('remove', '×', i, '', `aria-label="移除 ${label}"`)}</span>`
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
          `<b>${x.angle}</b><span>${x.ids.map((id) => mixLabel(id).replace(' × ', '')).join(' ＋ ')}</span>
      <small>${safe(reason) + ' · 观察' + x.metric}</small>`,
          x.ids.join(','),
          'mixOption',
        )
      })
      .join('')}</div>`
}
function mixBlocked(check) {
  return check.stage === 'pause' || weakMix(temp.comparison)
}
function draftChanged() {
  return explorer.ids.join() !== [choice, ...(temp.layers || [])].join()
}
function renderExplorer() {
  if (!$('explorer')) return
  const { mode, ids } = explorer
  const check = currentNeed()
  const blocked = mixBlocked(check)
  const changed = draftChanged()
  const reviewing = temp.layers && !changed
  document.querySelectorAll('.mixReview [data-mix]').forEach((el) => {
    el.disabled = !reviewing
  })
  const clash = ids.some((id) =>
    ids.some(
      (other) =>
        id !== other &&
        byid.get(id).r === byid.get(other).r &&
        ['CD', 'BC'].includes([id[2], other[2]].sort().join('')),
    ),
  )
  const additions =
    changed && ids.length > 1 && !blocked
      ? `
    <div class="mixDraft">
      <label>单一版还有什么问题？<input maxlength="160" id="mixGap" value="${safe(explorer.gap)}" placeholder="选填 · 写下仍未解决的具体困难"></label>
      <details ${experienceDesign(brief, choice) ? 'open' : ''}><summary>调整新增设计 · ${ids.length - 1} 项</summary>
        ${ids
          .slice(1)
          .map(
            (id) => `<label>${id}　${mixLabel(id)}
        <input data-move="${id}" maxlength="300" value="${safe(layerAction(brief, id, explorer.moves))}"></label>`,
          )
          .join('')}
      </details>
    </div>`
      : ''
  const manual = `<div class="mixLine">${draftTags()}
    ${ids.length < maxMethods ? mixButton('add', '＋ 添加方向') : ''}
    ${changed ? mixButton('reset', '取消更改') : ''}
    ${mixButton('apply', (check.stage === 'probe' ? '推演假设 · ' : '组合推演 · ') + ids.length, '', 'primary', !changed || !validSet(ids) || blocked ? 'disabled' : '')}</div>
    ${additions}
    ${clash ? '<small>同一维度既有删减又有增加，请分开验证操作负担。</small>' : ''}`
  const step =
    check.stage === 'pause' || inResearch()
      ? 1
      : mode === 'auto' || (mode === 'mix' && (!temp.layers || changed))
        ? 3
        : temp.comparison
          ? 5
          : temp.layers
            ? 4
            : !explorer.viewSingle && check.stage === 'probe' && !active
              ? 1
              : 2
  const steps = [
    ['need', '真需求判断'],
    ['mode', '单一创新', 'single'],
    ['mode', '组合创新', 'mix'],
    ['compare', '再次验证', '', !reviewing],
    ['trim', '精简设计', '', !reviewing || !temp.comparison],
  ]
  const hint =
    changed && temp.layers && !blocked
      ? '新组合尚未推演，取消更改可复核原方案。'
      : weakMix(temp.comparison) && check.stage !== 'pause'
        ? '组合未胜出，先精简设计。'
        : check.why
  $('explorer').innerHTML = `<div role="group" class="mixSteps" aria-label="推演流程">
    ${steps
      .map(([action, label, value, disabled], i) =>
        mixButton(
          action,
          `<span>${i + 1}</span>${label}`,
          value,
          '',
          disabled ? 'disabled' : step === i + 1 ? 'aria-current="step"' : '',
        ),
      )
      .join('')}
    </div>
    <div class="mixLine"><span class="needState">${safe(check.label)}</span>
      <span class="needHint">${safe(hint)}</span>
      ${mixButton('mode', 'AI 自由探索', 'auto', 'linkbtn', `aria-pressed="${mode === 'auto'}" ${blocked ? 'disabled' : ''}`)}
    </div>
    ${mode === 'mix' ? manual : mode === 'auto' && !blocked ? suggested(check) : ''}`
  if ($('mixGap')) {
    $('mixGap').oninput = (e) => {
      explorer.gap = e.target.value
    }
    document.querySelectorAll('[data-move]').forEach((input) => {
      input.oninput = () => {
        explorer.moves[input.dataset.move] = input.value.trim()
      }
    })
  }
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
          `<small>${a.id}　${methodTag(brief, a)} · ${safe(a.short)}</small><b>${safe(design(brief, a.id).title)}</b>`,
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
  if (state.busy || mixBlocked(check)) return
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
            methodLine(
              x.ids.map((id) => byid.get(id)),
              brief,
            ) +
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
async function applyMix() {
  const ids = explorer.ids.slice()
  const check = currentNeed()
  if (ids[0] !== choice || !validSet(ids) || mixBlocked(check) || !draftChanged()) return
  // Save the exact control first, including any manual edits.
  if (!(await savePlan())) return
  const { name, plan, goal, old, scene, trial, opp } = model(brief, choice, temp)
  const base = temp.base || { name, plan, goal, old, scene, trial, opp, uid: active }
  const layers = ids.slice(1)
  const moves = Object.fromEntries(layers.map((id) => [id, layerAction(brief, id, explorer.moves)]))
  const result = combineDesign(brief, ids, base, moves)
  // Preserve custom or model-authored designs when extending an existing combination.
  if (
    temp.layers &&
    temp.layers.every((id, i) => ids[i + 1] === id && moves[id] === layerAction(brief, id, temp.moves))
  ) {
    const extra = ids.slice(1 + temp.layers.length)
    result.plan = temp.plan + '\n' + extra.map((id) => moves[id]).join('。') + '。'
    result.goal = temp.goal
  }
  if (check.stage === 'cost' || check.stage === 'repair') result.trial = check.why + ' ' + result.trial
  startVersion({ ...result, base, layers, moves, gap: explorer.gap.trim(), screening: check.label })
}
function startVersion(draft) {
  temp = { ...draft, ...priorReference(brief.q), ...projectBranch(temp, active) }
  active = ''
  demo = false
  labStart()
  savePlan()
  $('explorer').scrollIntoView({ block: 'start' })
}
function savedControl() {
  const base = temp.base
  return projects.find((z) => {
    if (z.temp.layers || z.choice !== choice || z.brief.q !== brief.q || z.brief.t !== brief.t) return false
    if (base.uid ? z.uid !== base.uid : !temp.originStudy || z.temp.review !== temp.originStudy) return false
    const m = model(z.brief, z.choice, z.temp)
    return ['name', 'plan', 'goal', 'scene', 'old'].every((k) => m[k] === base[k])
  })
}
function returnToSingle() {
  const match = savedControl()
  if (match) {
    ;({ brief, choice, temp, uid: active } = structuredClone(match))
    demo = false
    labStart()
  } else {
    const { name, plan, goal, trial, opp } = temp.base
    startVersion({ name, plan, goal, trial, opp })
  }
  $('explorer').scrollIntoView({ block: 'start' })
}
function reviewLines(t, b = brief) {
  if (!t.comparison) return []
  const { stage } = needCheck(scopedSales(linkName(t), t), t.comparison)
  return layerReview(t.layers, t.comparison, stage).map(
    ({ id, without, label }) =>
      id +
      ' ' +
      methodTag(b, byid.get(id)) +
      ' · ' +
      (without == null ? '' : '撤去后 ' + without + ' 人达标 · ') +
      label,
  )
}
function mixReview() {
  if (!temp.layers) return ''
  const check = needCheck(scopedSales(linkName(temp), temp), temp.comparison)
  const summary = compareResult(temp.comparison)
  const controls = temp.layers
    .map((id) => {
      const a = byid.get(id)
      return `<p><b>${mixLabel(id)}</b>　${safe(layerAction(brief, id, temp.moves))}。观察${safe(experienceDesign(brief, id)?.metric || needs[intent(a)].metric)}。</p>`
    })
    .join('')
  return `<section class="mixReview"><div class="mixLine"><b>组合复核</b>
    <span>${safe(check.label)}</span>${mixButton('compare', summary ? '修改对照' : '录入对照')}</div>
    <small>${safe(check.why)}</small>
    ${summary && check.why !== summary ? '<p>' + safe(summary) + '</p>' : ''}
    ${reviewLines(temp)
      .map((line) => '<p>' + safe(line) + '</p>')
      .join('')}
    ${temp.retention ? '<p>上次取舍　' + safe(temp.retention) + '</p>' : ''}
    <details><summary>单一版与逐项对照 · ${safe(temp.base.name)}</summary><p>${safe(temp.base.plan)}</p>${controls}</details>
    <div class="mixLine">${rbutton('fromPlan', '验证这个组合', 'linkbtn')}
    ${summary ? mixButton('trim', '精简设计', '', 'primary') : ''}</div></section>`
}
function compareForm() {
  if (!temp.layers || draftChanged()) return
  const prev = temp.comparison
  // Older records always used one cohort. Never reinterpret their counts.
  const independent = prev ? !!prev.independent : !!experienceTrack(brief)?.group
  const extra =
    temp.layers.length < 2
      ? ''
      : `<p>逐项撤去后达标人数 · 选填</p>
    <small>每次只撤去一项，其余不变。${independent ? '每次另用人数相同的独立组。' : ''}未测试请留空。</small>
    <div class="fields">${temp.layers
      .map(
        (id, i) =>
          `<label>${id} · ${safe(layerAction(brief, id, temp.moves))}
      <input name="without" type="number" min="0" step="1" placeholder="未测试" value="${prev?.without?.[i] ?? ''}"></label>`,
      )
      .join('')}</div>`
  modal(
    '再次验证需求',
    `<form id="mixForm" class="editor"><p>${independent ? '请用三组背景相近、人数相同的参与者。每组只体验一种方案，避免先前体验影响表现。' : '同一批人轮换三种方案，'}按同一标准记录达标人数。</p>
    ${temp.gap ? '<p>待核对 · ' + safe(temp.gap) + '</p>' : ''}
    <small>旧做法 · ${safe(temp.base.old)}　单一版 · ${safe(temp.base.name)}　组合版 · ${safe(temp.name)}</small>
    <div class="fields">${[
      independent ? '每组参与人数' : '参与人数',
      '旧做法达标',
      '单一版达标',
      '组合版达标',
    ]
      .map(
        (v, i) =>
          `<label>${v}<input name="count" type="number" min="${i ? 0 : 1}" step="1" required value="${prev?.counts[i] ?? ''}"></label>`,
      )
      .join('')}</div>
    <label>达标标准与记录来源<textarea name="source" required maxlength="200">${safe(prev?.source)}</textarea></label>${extra}
    <small role="alert" id="mixError"></small><button class="primary">保存对照</button></form>`,
  )
  // A new cohort or criterion invalidates earlier leave-one-out counts.
  if (prev?.without) {
    const clear = () => {
      for (const field of $('mixForm').querySelectorAll('[name=without]')) field.value = ''
      $('mixError').textContent = '请按新样本和标准重新填写逐项结果。'
    }
    $('mixForm').querySelector('[name=count]').oninput = clear
    $('mixForm').elements.source.oninput = clear
  }
  $('mixForm').onsubmit = async (e) => {
    e.preventDefault()
    const form = new FormData(e.target)
    const data = { counts: form.getAll('count').map(Number), source: form.get('source').trim() }
    const without = form.getAll('without').map((v) => (v === '' ? null : Number(v)))
    if (independent) data.independent = true
    if (without.length) data.without = without
    if (!compareResult(data, temp.layers.length))
      return ($('mixError').textContent = '请核对记录来源和人数，达标人数不能超过参与人数。')
    const draft = { ...temp, comparison: data }
    if (JSON.stringify(prev) !== JSON.stringify(data)) delete draft.retention
    if (!draft.verdict || draft.verdict === '尚未实测') draft.verdict = '正在验证'
    if (!(await savePlan({ draft }))) return ($('mixError').textContent = studyWarning)
    $('modal').close()
    document.querySelector('.mixReview').scrollIntoView({ block: 'center' })
  }
}
function trimForm() {
  const { base, layers, comparison } = temp
  if (!comparison || draftChanged()) return
  if (!storageOK || !rStored) return toast('请先备份未保存的记录')
  const check = needCheck(scopedSales(linkName(temp), temp), comparison)
  const pause = currentNeed().stage === 'pause'
  const rows = layerReview(layers, comparison, check.stage)
  const lines = reviewLines(temp)
  const fallback = comparison.counts[2] >= comparison.counts[3] && rows.every((row) => row.without == null)
  modal(
    '精简设计',
    `<form class="editor" id="trimForm">
    <p>${safe(compareResult(comparison))}</p>
    <small>${safe(comparison.source)}</small>
    <p>${safe(pause ? currentNeed().label : check.label)} · ${pause ? '仅可退回单一版。' : '勾选要剔除的改动。'}</p>
    ${fallback && !pause ? '<small>组合未超过单一版，建议先退回单一版。尚无逐项结果。</small>' : ''}
    ${rows
      .map(
        ({ id, drop }, i) =>
          `<label class="trimRow"><input type="checkbox" name="drop" value="${id}" ${drop || fallback || pause ? 'checked' : ''} ${pause ? 'disabled' : ''}>
        <span>${safe(layerAction(brief, id, temp.moves))}<small>${safe(lines[i])}</small></span></label>`,
      )
      .join('')}
    <div id="trimPreview"></div>
    <label>取舍理由 · 选填<textarea name="reason" maxlength="200" rows="2" placeholder="如增加成本，未改善体验"></textarea></label>
    <button id="trimSubmit" class="primary"></button></form>`,
  )
  const form = $('trimForm')
  const removed = () => Array.from(form.querySelectorAll(':checked'), (x) => x.value)
  function preview() {
    const drop = removed()
    const kept = layers.filter((id) => !drop.includes(id))
    const button = $('trimSubmit')
    if (!drop.length) {
      $('trimPreview').textContent = '暂留全部改动，换组复测。'
      button.textContent = '记录暂留'
      return
    }
    button.textContent = kept.length ? '另存精简版' : '另存单一版'
    const plan = kept.length ? combineDesign(brief, [choice, ...kept], base, temp.moves).plan : base.plan
    $('trimPreview').innerHTML = kept.length
      ? `<label>精简方案 · 核对保留的设计<textarea required name="plan" rows="4">${safe(plan)}</textarea></label>`
      : `<p>恢复单一版 · ${safe(base.name)}</p><small>${safe(base.plan)}</small>`
  }
  preview()
  form.onchange = (e) => {
    if (e.target.name === 'drop') preview()
  }
  form.onsubmit = async (e) => {
    e.preventDefault()
    const drop = removed()
    const reason = form.elements.reason.value.trim()
    const kept = layers.filter((id) => !drop.includes(id))
    if (kept.length && currentNeed().stage === 'pause') return
    if (!drop.length) {
      const retention = '暂留全部改动，待复测' + (reason ? ' · ' + reason : '')
      if (await savePlan({ draft: { ...temp, retention } })) $('modal').close()
      return
    }
    const original = !kept.length && savedControl()
    const { name, plan, goal, opp, trial } = original ? model(original.brief, choice, original.temp) : base
    const draft = kept.length
      ? {
          ...combineDesign(brief, [choice, ...kept], base, temp.moves),
          base,
          layers: kept,
          moves: Object.fromEntries(kept.map((id) => [id, layerAction(brief, id, temp.moves)])),
          gap: temp.gap,
          screening: currentNeed().label,
          plan: form.elements.plan.value.trim(),
        }
      : { name, plan, goal, opp, trial }
    if (!draft.plan) {
      form.elements.plan.value = ''
      return form.elements.plan.reportValidity()
    }
    draft.iteration =
      '由「' +
      temp.name +
      '」剔除 ' +
      methodLine(
        drop.map((id) => byid.get(id)),
        brief,
      ) +
      '。' +
      compareResult(comparison) +
      (reason ? ' 取舍理由 · ' + reason : '')
    // Keep a trace even if the source is subsequently edited or removed.
    draft.refinementNotes = lines.join('。')
    draft.refinedFrom = active
    if (original) brief = structuredClone(original.brief)
    $('modal').close()
    startVersion(draft)
  }
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-mix]')
  if (!el || el.disabled) return
  const { mix, value } = el.dataset
  const ids = explorer.ids
  switch (mix) {
    case 'reset':
      resetExplorer()
      break
    case 'need':
      return jumpStudy()
    case 'trim':
      return trimForm()
    case 'mode':
      if (value === 'single' && temp.layers) return returnToSingle()
      if (inResearch()) closeResearch()
      if (value === 'single') {
        explorer.viewSingle = true
        explorer.ids = [choice]
      }
      if (value === 'auto') explorer.ids = [choice, ...(temp.layers || [])]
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
