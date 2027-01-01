let explorer
const depths = ['单点验证 · 1×1', '多项组合 · 3–4 项', '跨行业 · 5 项']
function resetExplorer() {
  explorer = {
    mode: temp.alternative ? 'review' : temp.layers ? 'mix' : 'business',
    ids: [choice, ...(temp.layers || [])],
    depth: 1,
    gap: temp.gap || '',
    manualGap: !!(temp.gap || temp.gapEdited),
    relationChoice: temp.relationChoice,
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
            : x.ids.slice(1).map(id => layerAction(brief,id)).join('。')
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
  return check.stage === 'pause' || weakMix(temp.comparison) || gatePaused(gateSummary(temp).decision)
}
function draftChanged() {
  return (temp.alternative && explorer.mode === 'mix') ||
    explorer.ids.join() !== [choice, ...(temp.layers || [])].join()
}
function renderExplorer() {
  if (!$('explorer')) return
  const { mode, ids } = explorer
  const check = currentNeed()
  const business = mode === 'business' && !inResearch()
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
  const original = changed && ids.length > 1 && !blocked && (temp.base?.metric ? temp.base : model(brief, choice, temp))
  const auto = original && draftDemand()
  const additions =
    original
      ? `
    <div class="mixDraft">
      <p class="rdNote">原目标　${safe(original.goal)}　原指标　${safe(original.metric)}</p>
      <div id="draftRelation">${relationGuide(auto, true)}</div>
      <label>单一版还有什么问题？<input maxlength="160" id="mixGap" value="${safe(explorer.manualGap ? explorer.gap : auto.gap)}" placeholder="选填 · 写下仍未解决的具体困难"></label>
      <button type="button" class="linkbtn" id="autoGap" ${explorer.manualGap ? '' : 'hidden'}>恢复自动填写</button>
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
  const manual = `${temp.alternative ? '<small>手动组合从原单一版重新开始，保留已存的独立方案。</small>' : ''}<div class="mixLine">${draftTags()}
    ${ids.length < maxMethods ? mixButton('add', '＋ 添加方向') : ''}
    ${changed ? mixButton('reset', '取消更改') : ''}
    ${mixButton('apply', (check.stage === 'probe' ? '推演假设 · ' : '组合推演 · ') + ids.length, '', 'primary', !changed || !validSet(ids) || blocked ? 'disabled' : '')}</div>
    ${additions}
    ${clash ? '<small>同一维度既有删减又有增加，请分开验证操作负担。</small>' : ''}`
  const step =
    check.stage === 'pause' || inResearch()
      ? 1
      : business || mode === 'auto' || (mode === 'mix' && (!temp.layers || changed))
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
      <span class="needHint">${safe(gatePaused(gateSummary(temp).decision) ? '项目已暂停，请先复核阶段决策。' : hint)}</span>
      ${mixButton('mode', aidPath() ? '公益服务方案' : '商业方案推演', 'business', 'linkbtn', `aria-pressed="${business}" ${!aidPath() && businessBlocked(check) ? 'disabled' : ''}`)}
      ${mixButton('mode', sessionNonce ? '方法库 · AI 自由探索' : '方法库 · 自由组合', 'auto', 'linkbtn', `aria-pressed="${mode === 'auto'}" ${blocked ? 'disabled' : ''}`)}
    </div>
    ${!inResearch() && !additions && !temp.layers ? relationGuide(autoDemand(temp, linkName(temp))) : ''}
    ${business ? businessPanel(check) : mode === 'mix' ? manual : mode === 'auto' && !blocked ? suggested(check) : ''}`
  if (business) bindBusiness(check)
  if ($('mixGap')) {
    const sync = () => {
      const d = draftDemand()
      $('draftRelation').innerHTML = relationGuide(d, true)
      if (!explorer.manualGap) $('mixGap').value = d.gap
      $('autoGap').hidden = !explorer.manualGap
    }
    $('draftRelation').onchange = e => {
      if (e.target.id !== 'useRelation') return
      const id = e.target.value
      explorer.relationChoice = id ? { uid: draftDemand().source.uid, id } : undefined
      explorer.manualGap = false
      sync()
    }
    $('autoGap').onclick = () => {
      explorer.manualGap = false
      explorer.relationChoice = undefined
      sync()
    }
    $('mixGap').oninput = (e) => {
      explorer.manualGap = true
      explorer.gap = e.target.value
      $('autoGap').hidden = false
    }
    document.querySelectorAll('[data-move]').forEach((input) => {
      input.oninput = () => {
        explorer.moves[input.dataset.move] = input.value.trim()
        sync()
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
  const base = singleControl(active)
  const layers = ids.slice(1)
  const moves = Object.fromEntries(layers.map((id) => [id, layerAction(brief, id, explorer.moves)]))
  const result = combineDesign(brief, ids, base, moves)
  // Preserve custom or model-authored designs when extending an existing combination.
  if (
    !temp.alternative && temp.layers &&
    temp.layers.every((id, i) => ids[i + 1] === id && moves[id] === layerAction(brief, id, temp.moves))
  ) {
    const extra = ids.slice(1 + temp.layers.length)
    result.plan = temp.plan + '\n' + extra.map((id) => moves[id]).join('。') + '。'
    result.goal = temp.goal
  }
  if (check.stage === 'cost' || check.stage === 'repair') result.trial = check.why + ' ' + result.trial
  startVersion({
    ...result, base, layers, moves, gap: explorer.manualGap ? explorer.gap.trim() : '',
    ...(explorer.manualGap && !explorer.gap.trim() && { gapEdited: true }),
    ...(explorer.relationChoice && { relationChoice: explorer.relationChoice }),
    screening: check.label,
  })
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
    return (!base.metric || base.metric === m.metric) && ['name', 'plan', 'goal', 'scene', 'old'].every((k) => m[k] === base[k])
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
function draftDemand() {
  const layers = explorer.ids.slice(1)
  const moves = Object.fromEntries(layers.map(id => [id, layerAction(brief, id, explorer.moves)]))
  // The live editor owns its override. Keep a fresh suggestion for “恢复自动填写”.
  return autoDemand({ ...temp, layers, moves, gap: '', gapEdited: false, relationChoice: explorer.relationChoice }, linkName(temp))
}
function relationGuide(d, changing = false) {
  if (!d.states.length && !d.warning && !changing) return ''
  const select = changing && d.usable.length
    ? `<label>用于本次验证的关系<select id="useRelation">${option(
        [['', '自动匹配'], ...d.usable.map(s => [s.x.id, safe(s.title)])],
        explorer.relationChoice?.id || '',
      )}</select></label>`
    : ''
  return `<div class="relationGuide"><b>${d.fromPrior ? '前版关系 · 仅作假设' : '需求关系'}</b>　
    ${safe(d.states.length || d.warning ? demandReading(d) : '根据当前改动生成对照问题，修改设计后会同步更新。')}
    ${d.pair ? `<small>　已匹配 ${d.pair.map(i => (changing ? explorer.ids.slice(1) : temp.layers)[i]).join(' 和 ')}</small>` : ''}
    ${!changing && !d.fromPrior && d.states.length ? rbutton('basis', '查看关系', 'linkbtn', 'relations') : ''}
    ${select}</div>`
}
function contributionPanel(t, canPlan = true) {
  const result = contribution(t)
  const feedback = relationFeedback(t, autoDemand(t, linkName(t)))
  const { counts, without = [] } = t.comparison
  const [n, old, single, full] = counts
  const bars = [['旧做法', old], ['单一版', single], ['完整版', full]]
  if (t.layers.length > 1)
    t.layers.forEach((id,i) => bars.push(['撤去 ' + id, without[i]]))
  const p = t.comparison.pair
  if (p?.onlyB != null) bars.push(['只加 ' + t.layers[0], p.onlyB])
  if (p?.neither != null) bars.push(['撤去 A、B', p.neither])
  const site = t.comparison.unit === 'site'
  const device = t.comparison.unit === 'device'
  return `<div class="mixContribution">
    <b>组合贡献验证</b>
    <p>${safe(result.rows[0])}</p>
    <div class="mixBars">${bars.map(([name, value]) =>
      `<div><span>${name}</span><progress aria-label="${name}达标${site ? '站点数' : device ? '设备数' : '人数'}" max="${n}" value="${value ?? 0}" ${value == null ? 'hidden' : ''}></progress>
        <strong>${value == null ? '未测' : value + (site ? ' 个站点' : device ? ' 台' : ' 人')}</strong></div>`).join('')}</div>
    ${result.rows.slice(1).map(text => `<p>${safe(text)}</p>`).join('')}
    ${feedback ? `<p><b>回看关系假设</b>　${safe(feedback)}</p>` : ''}
    ${result.title ? `<b class="risk">${result.title}</b>` : ''}
    ${canPlan && !gatePaused(gateSummary(t, linkName(t)).decision) ?
      `<div class="rdActions">${gateButton('contribution', '按本次对照制定复测', 'linkbtn')}</div>` : ''}
  </div>`
}
function contributionFields(prev, t, linked, countLabel) {
  const { layers, alternative } = t
  const pair = prev?.pair
  const selected = pair ? [pair.a, pair.b] : linked || [0,1]
  const measureBoth = alternative || layers.length > 2
  const one = layers.length === 1
  const options = layers.map((id,i) => [i, id + ' · ' + safe(alternative ? t.moves[id] : mixLabel(id))])
  const choose = (key, label, index) =>
    `<label>${label}<select name="${key}">${option(options, index)}</select></label>`
  return `<details class="mixMore" ${pair || prev?.finance || prev?.secondary ? 'open' : ''}>
    <summary>四组比较、其他指标与新增成本 · 选填</summary>
    <p>${one ? '仅当单一版相对旧做法只改了 A，且新增项 B 能独立实现时，补测只加 B 的版本。' :
      measureBoth ? '选择两项，填齐它们各自撤去的' + countLabel + '。其他设计不变，再测一次同时撤去这两项。无法独立撤去时，跳过四组比较。' :
      '单一版作为基线。逐项撤去的两格填齐后，无需额外测试。撤去 A 得到只加 B 的结果。'}</p>
    <div class="fields">${measureBoth ? choose('pairA','改动 A',selected[0]) + choose('pairB','改动 B',selected[1]) : ''}
    ${one || measureBoth ? `<label>${one ? '旧做法只加 ' + layers[0] : '同时撤去 A、B'} 后达标${countLabel}
      <input name="extraCount" type="number" min="0" step="1" value="${pair?.onlyB ?? pair?.neither ?? ''}"></label>` : ''}</div>
    <label><input type="checkbox" name="confirmed" ${pair ? 'checked' : ''}> 两项能独立调整，四组按同一标准和观察窗比较，客群、价格和其他条件可比。计算交互差</label>
    <label>其他指标、结果与局限<input name="secondary" maxlength="300" placeholder="如洒漏次数、脆感盲评，哪些条件没能固定" value="${safe(prev?.secondary)}"></label>
    <h4>相对最佳已测对照的增量试算</h4>
    <p>只在每次达标带来相同贡献时填写。额外投入按本组总额计算，不写入试销实账。两项都留空可跳过。</p>
    <div class="fields">${[['unit','每次达标贡献'],['extra','本组额外投入']].map(([k,label]) =>
      `<label>${label}（元）<input name="${k}" inputmode="decimal" maxlength="12" value="${prev?.finance ? prev.finance[k] / 100 : ''}"></label>`).join('')}</div>
  </details>`
}
function layerLines(t, b = brief) {
  if (!t.comparison) return []
  const { stage } = needCheck(scopedSales(linkName(t), t), t.comparison)
  const unit = t.comparison.unit === 'site' ? ' 个站点' : t.comparison.unit === 'device' ? ' 台' : ' 人'
  return layerReview(t.layers, t.comparison, stage).map(
    ({ id, without, label }) =>
      id +
      ' ' +
      (t.alternative ? t.moves[id] : methodTag(b, byid.get(id))) +
      ' · ' +
      (without == null ? '' : '撤去后 ' + without + unit + '达标 · ') +
      label + (without == null ? '' : ' · 加回后' + (without === t.comparison.counts[3] ? '持平，先复测' :
        (without < t.comparison.counts[3] ? '多 ' : '少 ') + Math.abs(t.comparison.counts[3] - without) + unit + '达标')),
  )
}
function reviewLines(t, b = brief) {
  return t.comparison ? [...contribution(t).rows, ...layerLines(t, b)] : []
}
function mixReview() {
  if (!temp.layers) return ''
  const check = needCheck(scopedSales(linkName(temp), temp), temp.comparison)
  const summary = compareResult(temp.comparison)
  const demand = autoDemand(temp, linkName(temp))
  const controls = temp.layers
    .map((id) => {
      if (temp.alternative) return `<p><b>${id}</b>　${safe(temp.moves[id])}</p>`
      const a = byid.get(id)
      return `<p><b>${mixLabel(id)}</b>　${safe(layerAction(brief, id, temp.moves))}。观察${safe(experienceDesign(brief, id)?.metric || needs[intent(a)].metric)}。</p>`
    })
    .join('')
  return `${commercialReview(temp)}<section class="mixReview"><div class="mixLine"><b>组合复核</b>
    <span>${safe(check.label)}</span>${mixButton('compare', summary ? '修改对照' : '录入对照')}</div>
    <small>${safe(check.why)}</small>
    ${relationGuide(demand)}
    ${!demand.state && !temp.gap && demand.gap ? `<p>待验证　${safe(demand.gap)}</p>` : ''}
    ${summary && check.why !== summary ? '<p>' + safe(summary) + '</p>' : ''}
    ${summary ? contributionPanel(temp) : ''}
    ${layerLines(temp)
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
  const demand = autoDemand(temp, linkName(temp))
  const current = model(brief, choice, temp)
  const plan = nextExperiment(temp, current, demand)
  // Keep the unit and protocol of a saved observation when editing it.
  const device = prev ? prev.unit === 'device' : current.firstPair
  const site = prev ? prev.unit === 'site' : !!current.acceptance
  const countLabel = site ? '站点数' : device ? '设备数' : '人数'
  const independent = prev ? !!prev.independent : site || device || temp.alternative || !!experienceTrack(brief)?.group
  const extra =
    temp.layers.length < 2
      ? ''
      : `<p>逐项撤去后达标${countLabel} · 选填</p>
    <small>每次只撤去一项，其余不变。${independent ? '每次另用' + countLabel + '相同的独立组。' : ''}未测试请留空。</small>
    <div class="fields">${temp.layers
      .map(
        (id, i) =>
          `<label>${id} · ${safe(layerAction(brief, id, temp.moves))}
      <input name="without" type="number" min="0" step="1" placeholder="未测试" value="${prev?.without?.[i] ?? ''}"></label>`,
      )
      .join('')}</div>`
  modal(
    '再次验证需求',
    `<form id="mixForm" class="editor"><p>${site ? "按三组可比站点分别核验各项指标，记录原始分母、异常数和时限。" : device ? firstPairProtocol + '三组设备数量相同，分别测试旧做法、单一版和组合版。' : independent ? '请用三组背景相近、人数相同的参与者。每组只体验一种方案，避免先前体验影响表现。' : '同一批人轮换三种方案，'}按同一标准记录达标${countLabel}。</p>
    ${current.device && current.metric !== temp.base.metric ? `<p>本版指标　${safe(current.metric)}</p>` : ''}
    ${current.acceptance || current.deviceTarget ? `<p>验收目标　${safe(current.acceptance || current.deviceTarget)}</p>` : ''}
    ${temp.alternative ? '<p>单一版是独立对照。整套比较无法拆出价格、渠道或产品各自的贡献。单测时请固定其余条件，同时撤去两项的结果需要单独测量。</p>' : ''}
    <div class="relationGuide"><b>本次自动关联</b>
      ${site ? `<p>${safe(current.goal)}</p>` : device ? `<p>${safe(plan.hypothesis)}</p>` : demand.gap ? `<p>${safe(demand.gap)}</p>` : '<p>未填写验证问题，仍可记录对照结果。</p>'}
      ${demand.state ? `<p>${safe(demand.scope + '。' + demand.state.method + ' 改判条件　' + demand.state.x.test)}</p>` : ''}
      ${demand.pair && !prev?.pair ? `<p>按设计内容匹配　A ${temp.layers[demand.pair[0]]}，B ${temp.layers[demand.pair[1]]}。请核对实际改动。</p>` : ''}
      ${demand.warning ? `<p>${safe(demand.warning)}</p>` : ''}
      ${prev ? `<p>${safe(plan.method)}</p>` : ''}</div>
    <p class="rdNote">原目标　${safe(temp.base.goal)}　原指标　${safe(temp.base.metric || current.metric)}。若只测到中间行为，请另记最终结果。</p>
    <small>旧做法 · ${safe(site ? current.old : temp.base.old)}　单一版 · ${safe(temp.base.name)}　组合版 · ${safe(temp.name)}</small>
    <div class="fields">${[
      independent ? '每组参与' + countLabel : '参与人数',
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
    ${contributionFields(prev, temp, demand.pair, countLabel)}
    <small role="alert" id="mixError"></small><button class="primary">保存对照</button></form>`,
  )
  const editor = temp
  const f = $('mixForm')
  const error = $('mixError')
  const fields = f.elements
  const invalidate = () => {
    if (fields.extraCount) fields.extraCount.value = ''
    fields.confirmed.checked = false
  }
  // New cohort, criteria, or a different pair invalidate their dependent inputs.
  f.oninput = e => {
    error.textContent = ''
    const field = e.target
    if ((field.name === 'source' || field === fields.count[0]) && prev) {
      for (const input of f.querySelectorAll('[name=without], [name=secondary]')) input.value = ''
      invalidate()
      error.textContent = '样本或标准已变，请重新填写逐项结果及试算。'
    }
    if (field.name === 'pairA' || field.name === 'pairB') invalidate()
    if (['count','source','pairA','pairB','extraCount','without'].includes(field.name)) {
      if (fields.unit.value || fields.extra.value) {
        fields.unit.value = fields.extra.value = ''
        error.textContent = '对照已变，请按新的最佳对照重新填写增量试算。'
      }
    }
  }
  f.onsubmit = async (e) => {
    e.preventDefault()
    if (editor !== temp) return (error.textContent = '方案已更新，请重新打开对照。')
    const form = new FormData(f)
    const data = { counts: form.getAll('count').map(Number), source: form.get('source').trim() }
    const without = form.getAll('without').map((v) => (v === '' ? null : Number(v)))
    if (independent) data.independent = true
    if (device) data.unit = 'device'
    if (site) data.unit = 'site'
    if (without.length) data.without = without
    const count = temp.layers.length
    const extra = fields.extraCount?.value
    if (!compareResult(data, count))
      return (error.textContent = `请核对记录来源和${countLabel}，达标${countLabel}不能超过参与${countLabel}。`)
    if (extra && !fields.confirmed.checked)
      return (error.textContent = `请先确认四组条件可比，或清空补测${countLabel}。`)
    if (fields.confirmed.checked) {
      if (extra === '') return (error.textContent = `请填写补测达标${countLabel}。未测时请取消四组比较。`)
      const fallback = prev?.pair ? [prev.pair.a, prev.pair.b] : demand.pair || [0,1]
      const a = Number(fields.pairA?.value ?? fallback[0]), b = Number(fields.pairB?.value ?? fallback[1])
      data.pair = count === 1 ? { confirmed: true, onlyB: Number(extra) } :
        { confirmed: true, a, b, ...((temp.alternative || count > 2) && { neither: Number(extra) }) }
      if (!validContribution(data, count))
        return (error.textContent = `请选不同的两项并填齐逐项撤去${countLabel}。补测${countLabel}不能超过参与${countLabel}。`)
    }
    if (fields.secondary.value.trim()) data.secondary = fields.secondary.value.trim()
    const amounts = [fields.unit.value.trim(), fields.extra.value.trim()]
    if (amounts.some(Boolean)) {
      if (!amounts.every(v => /^\d{1,9}(\.\d{1,2})?$/.test(v)))
        return (error.textContent = '请填齐两项非负金额，最多两位小数，或同时留空。')
      data.finance = { unit: saleCents(Number(amounts[0])), extra: saleCents(Number(amounts[1])) }
      if (!validContribution(data, count)) return (error.textContent = '合计超过精确到分的范围，请拆分样本。')
    }
    const draft = { ...temp, comparison: data }
    if (JSON.stringify(prev) !== JSON.stringify(data)) delete draft.retention
    if (!draft.verdict || draft.verdict === '尚未实测') draft.verdict = '正在验证'
    if (!(await savePlan({ draft }))) return ($('mixError').textContent = studyWarning)
    $('modal').close()
    document.querySelector('.mixReview').scrollIntoView({ block: 'center' })
  }
}
function reducedAlternative(t, kept, subject) {
  const moves = Object.fromEntries(kept.map(id => [id, t.moves[id]]))
  const single = kept.length === 1
  return {
    name: (subject + ' · ' + (single ? kept[0] + ' 单项' : kept.length + ' 项精简') + '复测').slice(0, 80),
    plan: kept.map(id => moves[id]).join('\n'),
    goal: t.goal || t.base.goal,
    opp: '核对保留的动作能否独立交付，重新确认报价、成本和履约条件。',
    trial: '用新样本按相同标准对照原方案和精简版，记录达标人数、实付与交付成本。',
    ...(!single && { alternative: true, base: t.base, layers: kept, moves }),
  }
}
function trimForm() {
  const { base, layers, comparison } = temp
  if (!comparison || draftChanged()) return
  if (!storageOK || !rStored) return toast('请先备份未保存的记录')
  const check = needCheck(scopedSales(linkName(temp), temp), comparison)
  const pause = currentNeed().stage === 'pause'
  const rows = layerReview(layers, comparison, check.stage)
  const lines = layerLines(temp)
  // Separate removals do not establish the effect of dropping them together.
  const singleDrop = rows.filter(row => row.drop).length === 1
  const fallback = comparison.counts[2] > comparison.counts[3] && rows.every((row) => row.without == null)
  modal(
    '精简设计',
    `<form class="editor" id="trimForm">
    <p>${safe(compareResult(comparison))}</p>${contributionPanel(temp, false)}
    <small>${safe(comparison.source)}</small>
    <p>${safe(pause ? currentNeed().label : check.label)} · ${pause ? '仅可退回单一版。' : '勾选要剔除的改动。持平时先查其他收益，单独撤去的效果不能直接相加。'}</p>
    ${fallback && !pause ? '<small>组合未超过单一版，建议先退回单一版。尚无逐项结果。</small>' : ''}
    ${rows
      .map(
        ({ id, drop }, i) =>
          `<label class="trimRow"><input type="checkbox" name="drop" value="${id}" ${(drop && singleDrop) || fallback || pause ? 'checked' : ''} ${pause ? 'disabled' : ''}>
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
    button.textContent = !kept.length ? '另存单一版' :
      temp.alternative && kept.length === 1 ? '另存独立单项' : '另存精简版'
    if (temp.alternative && kept.length) {
      const draft = reducedAlternative(temp, kept, brief.q)
      $('trimPreview').innerHTML = `<label>仅保留以下动作<textarea readonly rows="4">${safe(draft.plan)}</textarea></label>
        <small>新版本须重新核对依赖条件、定价、成本和履约能力。原试算及对照结果留在精简前的方案中。</small>`
      return
    }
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
    if (drop.length && gatePaused(gateSummary(temp).decision)) return toast('请先复核阶段决策，再另存精简方案')
    if (kept.length && currentNeed().stage === 'pause') return
    if (!drop.length) {
      const retention = '暂留全部改动，待复测' + (reason ? ' · ' + reason : '')
      if (await savePlan({ draft: { ...temp, retention } })) $('modal').close()
      return
    }
    const original = !kept.length && savedControl()
    const { name, plan, goal, opp, trial } = original ? model(original.brief, choice, original.temp) : base
    let draft
    if (!kept.length) draft = { name, plan, goal, opp, trial }
    else if (temp.alternative) {
      draft = reducedAlternative(temp, kept, brief.q)
      if (draft.layers) draft.screening = currentNeed().label
    } else {
      draft = {
        ...combineDesign(brief, [choice, ...kept], base, temp.moves),
        base,
        layers: kept,
        moves: Object.fromEntries(kept.map((id) => [id, layerAction(brief, id, temp.moves)])),
        gap: temp.gap,
        ...(temp.gapEdited && { gapEdited: true }),
        screening: currentNeed().label,
        plan: form.elements.plan.value.trim(),
      }
    }
    if (!draft.plan) {
      form.elements.plan.value = ''
      return form.elements.plan.reportValidity()
    }
    draft.iteration =
      '由「' +
      temp.name +
      '」剔除 ' +
      (temp.alternative ? drop.join('、') : methodLine(drop.map((id) => byid.get(id)), brief)) +
      '。' +
      compareResult(comparison) +
      (reason ? ' 取舍理由 · ' + reason : '')
    // Keep a trace even if the source is subsequently edited or removed.
    draft.refinementNotes = lines.join('。')
    draft.refinedFrom = active
    if (original) brief = structuredClone(original.brief)
    if (temp.alternative && kept.length === 1) {
      choice = kept[0]
      brief = { ...brief, custom: true, from: '', hot: '' }
    }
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
    case 'reviewBusiness':
      resetExplorer()
      break
    case 'editBusiness':
      return editBusiness(+value)
    case 'route':
      return chooseBusiness(+value)
    case 'restoreBusiness':
      delete explorer.business
      businessDraft(currentNeed()).open = true
      break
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
      if (value === 'auto' || value === 'business') explorer.ids = [choice, ...(temp.layers || [])]
      if (temp.alternative && (value === 'mix' || value === 'auto')) {
        if (value === 'mix') explorer.ids = [choice]
        explorer.moves = {}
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
