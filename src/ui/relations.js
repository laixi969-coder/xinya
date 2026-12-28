// A relation describes one decision, never a new observation or a pass at a gate.
const decisionSteps = { screen: '入围', buy: '首购或签约', use: '使用或验收', return: '再次选择' }
const relationLevels = { goal: '期望结果', design: '设计手段', signal: '识别信号', rule: '筛选规则' }
const relationRules = {
  open: ['未定', '先分开验证', '分别去掉一项，保留旧办法和放弃选项，看选择在哪一步改变。'],
  before: [
    '前置',
    '先核对 A 的最低条件',
    '在 A 未达标时单独改善 B，再反过来测。若 B 仍能发挥作用，检查绕行路径，撤回单向判断。',
  ],
  parallel: [
    '并列必需',
    '分别核对两项底线',
    '单独撤去 A 和 B，记录各自的淘汰与例外。若能用价格或其他条件补偿，调整必需性判断。',
  ],
  complement: [
    '互补',
    '比较两次增量',
    '比较有 A、无 A 时加 B 的增量，再对照最佳简化版与新增成本。一起使用不足以证明互补。',
  ],
  substitute: [
    '替代',
    '追踪原任务的去向',
    '加入 A 后观察 B 的使用、时间或预算是否转移。撤掉 A 再查去向，反向替代另测。',
  ],
  conflict: [
    '冲突',
    '同时测两个结果',
    '固定预算，观察强化 A 时 B 是否变差。换一种实现复测，若损害消失，只限制原做法。',
  ],
}
const relationLimits = {
  actor: 100,
  scene: 200,
  a: 100,
  b: 100,
  metric: 200,
  guard: 200,
  alternative: 300,
  test: 400,
}
const relationLimit = 48
function decisionText(value, max, optional = false) {
  if (typeof value !== 'string' || value.length > max || (!optional && !value.trim()))
    throw Error('请填写必要信息并核对字数。')
  return value.trim()
}
function readDecisionEvent(value) {
  const { actor, step, options } = value
  if (typeof step !== 'string' || !Object.hasOwn(decisionSteps, step)) throw Error('请指定选择阶段。')
  return { actor: decisionText(actor, 100), step, options: decisionText(options, 300) }
}
function decisionLine(e) {
  const x = e.event
  return x ? x.actor + ' · ' + decisionSteps[x.step] + ' · ' + x.options : ''
}
const relationTerm = (s) => s.normalize('NFKC').replace(/\s/g, '').toLowerCase()
function readRelations(rows) {
  if (!Array.isArray(rows) || rows.length > relationLimit) throw Error('每份研究最多记录 48 条需求关系。')
  const ids = new Set()
  return rows.map((row) => {
    const { id, kind, level, step, refs } = row
    if (
      typeof id !== 'string' ||
      !/^[\w-]{5,64}$/.test(id) ||
      ids.has(id) ||
      typeof kind !== 'string' ||
      !Object.hasOwn(relationRules, kind) ||
      typeof level !== 'string' ||
      !Object.hasOwn(relationLevels, level) ||
      typeof step !== 'string' ||
      !Object.hasOwn(decisionSteps, step) ||
      !Array.isArray(refs) ||
      refs.length > 12
    )
      throw Error('请核对关系类型、阶段和引用。')
    ids.add(id)
    const item = { id, kind, level, step }
    for (const [key, limit] of Object.entries(relationLimits))
      item[key] = decisionText(
        row[key],
        limit,
        key === 'alternative' || (key === 'guard' && kind !== 'conflict'),
      )
    if (relationTerm(item.a) === relationTerm(item.b)) throw Error('请拆开两个不同的对象，同义表述可合并。')
    const seen = new Set()
    item.refs = refs.map(({ id, edit, side }) => {
      if (
        typeof id !== 'string' ||
        !/^E[1-9]\d{0,6}$/.test(id) ||
        seen.has(id) ||
        !Number.isSafeInteger(edit) ||
        edit < 0 ||
        !['for', 'against'].includes(side)
      )
        throw Error('请核对线索与反例的编号和版本，同一条材料只能选一次。')
      seen.add(id)
      return { id, edit, side }
    })
    return item
  })
}

// Only match an explicit link in a single observation. Order matters for
// preconditions and substitution. A list of options alone says nothing about direction.
const observationPatterns = [
  ['before', /^(?:只有|必须先|先)(.+?)[，,]?才(?:能|可以|可|会)(.+)$/],
  ['before', /^(?:没有|缺少)(.+?)[，,]?(?:就|便)?(?:无法|不能|没法)(.+)$/],
  ['before', /^(.+?)是(.+?)的(?:前提|必要条件)$/],
  ['parallel', /^(.+?)[和与、及](.+?)[，,]?(?:缺一不可|缺一项就淘汰|都必须满足|都得达标|一个都不能少)$/],
  ['parallel', /^(?:必须)?同时满足(.+?)[和与、及](.+?)[，,]?才(?:能|可|会).+$/],
  ['complement', /^(.+?)[和与、及](.+?)(?:相互|形成|互相)?互补$/],
  [
    'complement',
    /^(.+?)[和与、及](.+?)(?:组合|配合|搭配|合用|一起用)(?:起来)?(?:后|时)?[，,]?(?:更容易|更好|更快|更方便|才成功|才能|效果更好|效率更高|比单.+更好).*$/,
  ],
  ['substitute', /^(?:(?:使用|用|改用)了?)?(.+?)(?:取代|替代|代替)(?!方案|品|性)(?:了)?(.+)$/],
  ['substitute', /^(?:从|把|将)(.+?)(?:改用|换成|改成)(?:了)?(.+)$/, true],
  ['substitute', /^(?:改用|用了|使用)(.+?)后[，,]?不再(?:使用|用|需要)(.+)$/],
  ['conflict', /^(.+?)[和与](.+?)(?:存在冲突|相互冲突|互相冲突|冲突|无法兼顾)$/],
  ['conflict', /^(?:增强|改善|提升|提高)(.+?)后[，,]?(.+?)(?:反而)?(?:变差|降低|下降|恶化)(?:了[\d.%％]*)?$/],
  ['conflict', /^(?:为了|为)(.+?)[，,]?(?:却|反而)?牺牲了(.+)$/],
]
const observationChecks = {
  before: ['rule', '缺少 A 时仍能实现 B 的人数 / 参与人数', '若没有 A 也能实现 B，复核其他实现路径。'],
  parallel: [
    'rule',
    '分别缺 A、缺 B 时的淘汰人数 / 参与人数',
    '若单项缺失可由其他条件补偿，核对是否仍是硬性条件。',
  ],
  complement: ['design', '有 A 和无 A 时加 B 的达标率增量', '若有 A 时增量没有变大，撤回互补判断。'],
  substitute: ['design', '用 A 前后原由 B 完成的任务量', '若任务未转移，撤回替代判断。'],
  conflict: ['goal', '强化 A 后 A 的达标率', '若同等改善 A 而 B 未受损，复核原实现的限制。'],
  open: ['design', '分别撤去一项后改变选择的人数 / 参与人数', '若一项接手了另一项的任务，再核对是否替代。'],
}
function observedPair(e) {
  const pair = (kind, first, second) => {
    const [a, b] = [first, second].map((s) => s.replace(/[「」“”"]/g, '').trim())
    if (
      [a, b].some((s) => !s || s.length > 32 || /[，,、<>；。]|不|没|并非|无需|未能|能否|是否|无法/.test(s))
    )
      return
    if (['parallel', 'complement', 'conflict'].includes(kind) && /[和与及]/.test(b)) return
    if (relationTerm(a) !== relationTerm(b)) return { kind, a, b }
  }
  for (const sentence of e.text.normalize('NFKC').split(/[。;!\n]/)) {
    if (
      sentence.length > 120 ||
      /[?？]|并非|不是|未必|不一定|不能说|可能|假如|如果|据说|听说|希望|想要|假设|没有证据|不成立|未证实/.test(
        sentence,
      )
    )
      continue
    const text = sentence
      .trim()
      .replace(/^(?:顾客|用户|客户|我们|我|实际)(?:发现|反馈|表示|说)?[:，,]?/, '')
      .replace(/^(?:今天|昨天|现场|这次)[:,]?/, '')
    for (const [kind, pattern, reverse] of observationPatterns) {
      const match = text.match(pattern)
      if (
        match &&
        kind === 'complement' &&
        /出错|失误|失败|洒漏|泄漏|弃用|损坏|破损|投诉|受伤|浪费|退款|放弃|拒绝|卡顿|丢失|误操作|没有改善/.test(
          text,
        )
      )
        continue
      if (match) return reverse ? pair(kind, match[2], match[1]) : pair(kind, match[1], match[2])
    }
  }
  const options = e.event?.options
    .trim()
    .match(/^(?:可选|可用|备选)?[:：]?([^，,、或]+?)(?:或者|或|还是)([^，,、或]+?)(?:[，,。].*)?$/)
  if (options) return pair('open', options[1], options[2])
}
function inferredRelations(r) {
  if (!r?.ev?.length) return []
  const key = (x) => JSON.stringify([x.actor, x.step, ...[relationTerm(x.a), relationTerm(x.b)].sort()])
  const manual = r.relations || []
  const seen = new Set(manual.map(key))
  const reviewed = new Set(manual.flatMap((x) => x.refs.map((ref) => ref.id)))
  const rows = []
  for (let i = r.ev.length - 1; i >= 0; i--) {
    const e = r.ev[i]
    if (
      reviewed.has(e.id) ||
      !['old', 'use', 'sale', 'paid', 'cycle', 'reject'].includes(e.kind) ||
      !observedEvidence(e) ||
      instructionInText(e.event?.options || '') ||
      instructionInText(e.event?.actor || '')
    )
      continue
    const pair = observedPair(e)
    if (!pair) continue
    const [level, metric, test] = observationChecks[pair.kind]
    const step =
      e.event?.step || (e.kind === 'cycle' ? 'return' : ['use', 'old'].includes(e.kind) ? 'use' : 'buy')
    const row = {
      ...pair,
      id: 'auto-' + e.id + '-' + (e.edit || 0),
      inferred: true,
      actor: e.event?.actor || r.user?.trim().slice(0, 100) || '选择人待核实',
      scene: r.scene?.trim().slice(0, 200) || '场景待核实',
      step,
      level,
      metric,
      test,
      guard: pair.kind === 'conflict' ? '同条件下 B 的达标率' : '',
      alternative: '',
      refs: [{ id: e.id, edit: e.edit || 0, side: 'for' }],
    }
    const identity = key(row)
    if (seen.has(identity) || manual.some((x) => x.id === row.id)) continue
    const existing = rows.find((x) => key(x) === identity)
    if (existing) {
      const reversed =
        ['before', 'substitute'].includes(row.kind) && relationTerm(row.a) !== relationTerm(existing.a)
      if (existing.kind !== row.kind || reversed) {
        // Conflicting claims about the same choice require review; recency does not decide them.
        const [level, metric, test] = observationChecks.open
        Object.assign(existing, {
          kind: 'open',
          level,
          metric,
          test,
          guard: '',
          alternative: '同一对对象有不同解释，需核对原文与适用条件。',
        })
        if (existing.refs.length < 12) existing.refs.push({ ...row.refs[0], side: 'against' })
      }
    } else if (rows.length < 4) rows.push(row)
  }
  return rows
}
function relationTitle(x) {
  if (x.kind === 'before') return x.a + ' 可能是 ' + x.b + ' 的前提 · 前置假设'
  if (x.kind === 'substitute') return x.a + ' 可能接手 ' + x.b + ' 的任务 · 替代假设'
  return x.a + ' 与 ' + x.b + ' · ' + (x.kind === 'open' ? '关系未定' : relationRules[x.kind][0] + '假设')
}
function relationStates(r) {
  if (!r?.relations?.length) return []
  const evidence = new Map(r.ev.map((e) => [e.id, e]))
  return r.relations.map((x) => relationState(r, x, evidence))
}
function relationState(r, x, evidence = new Map(r.ev.map((e) => [e.id, e]))) {
  const stale = x.refs.some((ref) => !evidence.has(ref.id) || (evidence.get(ref.id).edit || 0) !== ref.edit)
  const against = x.refs.some((ref) => ref.side === 'against')
  const context =
    !stale &&
    x.refs.some((ref) => {
      const ev = evidence.get(ref.id).event
      return ev && (ev.step !== x.step || ev.actor !== x.actor)
    })
  const support =
    !stale &&
    x.refs.some((ref) => {
      const e = evidence.get(ref.id)
      return (
        ref.side === 'for' && observedEvidence(e) && (supportive.includes(e.kind) || adverse.includes(e.kind))
      )
    })
  const status = stale
    ? '依据已变，待复核'
    : against
      ? '有反例，待核对'
      : context
        ? '角色或阶段不同'
        : support
          ? '有行为线索，待验证'
          : x.refs.length
            ? '仅有线索'
            : '待补依据'
  const [name, action, method] = relationRules[x.kind]
  const caution = [
    stale && '先移除失效引用或重新核对原文。',
    against && '对照反例，核对例外和可补偿条件。',
    context && '分开核实不同角色或阶段的选择。',
  ]
    .filter(Boolean)
    .join('')
  const scope = [x.actor, x.scene, decisionSteps[x.step], relationLevels[x.level]].join(' · ')
  const refs = x.refs.map((ref) => (ref.side === 'for' ? '线索 ' : '反例 ') + ref.id).join('、')
  return { x, name, stale, context, status, scope, refs, action, method, caution, title: relationTitle(x) }
}
function relationLines(s) {
  const { x } = s
  return [
    s.title + ' · ' + s.status,
    s.scope,
    s.refs,
    '指标　' + x.metric + (x.guard ? '　同时检查　' + x.guard : ''),
    x.alternative && '其他解释　' + x.alternative,
    s.caution || s.action + '。' + s.method,
    '改判条件　' + x.test,
  ].filter(Boolean)
}
function relationSummary(r, states = relationStates(r)) {
  if (!states.length) return ''
  const current = states.find((s) => s.caution) || states[0]
  return `需求关系 ${states.length} 条 · ${current.title}（${current.status}）。${current.caution || current.action + '，观察' + current.x.metric + '。'}`
}

function relationPanel(r) {
  const rows = relationStates(r)
  const suggestions = inferredRelations(r)
  const ids = new Set(r.ev.map((e) => e.id))
  return `<div class="rrow">${rbutton('relation', '＋ 判断需求关系', 'primary')}
    <small>${rows.length} / ${relationLimit}</small></div>
    <p class="guideR">一次只比较两个对象。按当时的角色、场景和选择阶段记录。假设不增加实测证据。</p>
    ${pyramidPanel(r,rows,suggestions)}
    ${suggestions
      .map((x) => {
        const source = r.ev.find((e) => e.id === x.refs[0].id)
        return `<article class="relationHelp">
        <b>自动识别 · 待核实</b>　${rCite(x.refs)}
        <p>${safe(relationTitle(x))}</p>
        <small>${safe(x.actor + ' · ' + decisionSteps[x.step])}${source.event ? '' : '（角色和阶段待核实）'}</small>
        <p>${safe(x.alternative || relationRules[x.kind][2])}</p>
        ${rbutton('reviewInference', '校正并保存为团队假设', 'linkbtn', x.id)}
      </article>`
      })
      .join('')}
    ${
      rows.length
        ? rows
            .map((s) => {
              const { x } = s
              const cites = (side) =>
                rCite(
                  x.refs.filter((ref) => ref.side === side && ids.has(ref.id)),
                  12,
                )
              return `<article class="relationItem">
        <small>${safe(s.scope)}</small>
        <h3>${safe(s.title)}</h3>
        <b class="${s.caution ? 'risk' : ''}">${safe(s.status)}</b>
        ${s.caution ? `<p>${safe(s.caution)}</p>` : ''}
        <p>${safe(s.action)}。${safe(s.method)}</p>
        <p>观察　${safe(x.metric)}${x.guard ? '　同时检查　' + safe(x.guard) : ''}</p>
        ${x.alternative ? `<p>其他解释　${safe(x.alternative)}</p>` : ''}
        <p>改判　${safe(x.test)}</p>
        ${['for', 'against']
          .map((side) => {
            const links = cites(side)
            return links ? `<p>${side === 'for' ? '线索' : '反例'}　${links}</p>` : ''
          })
          .join('')}
        <div class="rdActions">${rbutton('relation', s.stale ? '复核引用' : '编辑', 'linkbtn', x.id)}
          ${s.stale || gatePaused(gateSummary(temp, r).decision) ? '' : gateButton('relation', '制定实验', 'outlined', x.id)}</div>
      </article>`
            })
            .join('')
        : suggestions.length
          ? ''
          : `<div class="rBlank"><p>例如，到货准时和授权齐全，缺一就会被拒吗？分别找一次真实淘汰和一次例外。</p></div>`
    }`
}
function relationForm(id, seed, suggestion) {
  const source = study
  const rows = source.relations || []
  const current = rows.find((x) => x.id === id)
  if (id && !current) return
  const x = current ||
    suggestion || {
      actor: seed?.event.actor || source.user,
      step: seed?.event.step,
      scene: source.scene,
      metric: model(brief, choice, temp).metric,
    }
  const field = (key, label, hint, optional = false) =>
    `<label>${label}<input name="${key}" maxlength="${relationLimits[key]}" value="${safe((x[key] || '').slice(0, relationLimits[key]))}" placeholder="${hint}" ${optional ? '' : 'required'}></label>`
  const select = (name, label, options) =>
    `<label>${label}<select name="${name}">${option(Object.entries(options), x[name])}</select></label>`
  const records = new Map(source.ev.map((e) => [e.id, e]))
  const refs = seed ? [{ id: seed.id, edit: seed.edit || 0, side: 'for' }] : [...(x.refs || [])]
  modal(
    current ? '复核需求关系' : suggestion ? '核对自动识别的关系' : '判断需求关系',
    `<form id="relationForm" class="rdForm">
    <div class="fields">
      ${field('actor', '谁做选择', '例如午餐时点单的人')}
      ${field('scene', '具体场景', '在哪一刻遇到什么问题')}
      ${select('step', '选择阶段', decisionSteps)}
      ${select('level', '比较对象', relationLevels)}
      ${field('a', 'A', '例如文件能打开')}
      ${field('b', 'B', '例如能自行改稿')}
    </div>
    <label>候选关系<select name="kind">${option(
      Object.entries(relationRules).map(([k, v]) => [
        k,
        v[0] + (k === 'before' ? ' · A 是 B 的前提' : k === 'substitute' ? ' · A 接手 B 的任务' : ''),
      ]),
      x.kind,
    )}</select></label>
    <p class="relationHelp" id="relationHint"></p>
    <div class="fields">${field('metric', '主指标', '实际完成改稿的人数 / 参与人数')}
      ${field('guard', '同时检查的指标（冲突时必填）', '例如交付错误数', true)}</div>
    <section class="relationSources">
      <b>引用现有证据</b>
      ${
        records.size
          ? `<select id="relationEvidence" aria-label="选择线索或反例">${option(
              [...records.values()].map((e) => [
                e.id,
                safe(
                  [e.id, reqTypes[e.kind], decisionLine(e), e.text.slice(0, 48)].filter(Boolean).join(' · '),
                ),
              ]),
              '',
            )}</select>
        <div class="rdActions"><button type="button" data-side="for" class="outlined">加入线索</button>
        <button type="button" data-side="against" class="outlined">加入反例</button></div>`
          : '<p>可先保存假设，再到「证据」记录真实选择或反例。</p>'
      }
      <div id="relationRefs"></div>
    </section>
    <label>其他可能的解释（选填）<textarea name="alternative" rows="2" maxlength="300" placeholder="也可能是合同尚未到期">${safe(x.alternative)}</textarea></label>
    <label>什么结果会让你改变判断？<textarea name="test" required rows="2" maxlength="400" placeholder="如果缺少 A 仍有人用 B 完成任务，就撤回前置判断">${safe(x.test)}</textarea></label>
    <p role="alert" class="rdError"></p>
    <div class="rdActions"><button class="primary" type="submit">保存关系</button>${rbutton('cancel', '取消', 'outlined')}
      ${current ? '<button type="button" class="linkbtn" id="deleteRelation">移除关系</button>' : ''}</div>
    </form>`,
  )
  const form = $('relationForm'),
    fields = form.elements
  const error = form.querySelector('.rdError')
  function hint() {
    const rule = relationRules[fields.kind.value]
    fields.guard.required = fields.kind.value === 'conflict'
    $('relationHint').textContent = rule[1] + '。' + rule[2]
  }
  fields.kind.onchange = hint
  hint()
  function list() {
    $('relationRefs').innerHTML = refs
      .map((ref, i) => {
        const e = records.get(ref.id)
        const outdated = !e || (e.edit || 0) !== ref.edit
        return `<div><p>${ref.side === 'for' ? '线索' : '反例'} · ${ref.id} · ${e ? safe([decisionLine(e), e.text, e.via].filter(Boolean).join(' · ')) : '已移除'}</p>
        ${outdated && e ? `<button type="button" class="linkbtn" data-refresh="${i}">已修改，确认引用新版</button>` : ''}
        <button type="button" class="linkbtn" data-unlink="${i}">取消引用</button></div>`
      })
      .join('')
  }
  list()
  form.querySelector('.relationSources').onclick = (e) => {
    const { side, refresh, unlink } = e.target.dataset
    error.textContent = ''
    if (side) {
      const entry = records.get($('relationEvidence').value)
      if (refs.some((ref) => ref.id === entry.id)) return (error.textContent = '这条记录已经引用。')
      if (refs.length >= 12) return (error.textContent = '每条判断最多引用 12 条材料。')
      refs.push({ id: entry.id, edit: entry.edit || 0, side })
    } else if (refresh != null) {
      const ref = refs[refresh]
      refs[refresh] = { ...ref, edit: records.get(ref.id).edit || 0 }
    } else if (unlink != null) refs.splice(Number(unlink), 1)
    else return
    list()
  }
  async function commit(relations) {
    if (source !== study || !form.isConnected || workspacePending)
      return (error.textContent = '资料正在变动，请稍后核对再保存。')
    if (!(await storeR({ relations }))) return (error.textContent = studyWarning)
    $('modal').close()
    rTab = 'relations'
    renderR()
  }
  if (current)
    $('deleteRelation').onclick = (e) => {
      if (e.currentTarget.textContent === '移除关系') return (e.currentTarget.textContent = '确认移除关系？')
      commit(rows.filter((row) => row !== current))
    }
  form.onsubmit = async (e) => {
    e.preventDefault()
    const draft = { id: id || crypto.randomUUID(), ...Object.fromEntries(new FormData(form)), refs }
    try {
      const relations = readRelations([draft, ...rows.filter((row) => row !== current)])
      if (relationState(source, relations[0]).stale)
        return (error.textContent = '请先确认变动后的材料，或取消引用。')
      await commit(relations)
    } catch (err) {
      error.textContent = err.message
    }
  }
}
