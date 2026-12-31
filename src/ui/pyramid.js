// One cohort, one decision per person. Group keys are positions in items, never feature ids.
// A ranking here chooses the next test. Only the transaction ledger can support expansion.
const pyramidKeys = 'ABCDEFGH'
const pyramidCosts = {
  reach: '同周期可触达对象数',
  base: '原单贡献',
  next: '新单贡献',
  per: '每次触达费用',
  fixed: '新增固定投入',
}
const pyramidDecision = {
  keep: '守住',
  verify: '验证',
  defer: '暂缓',
  owner: '负责人或团队',
  rule: '何时停止或提交扩大评审',
}
const pyramidArms = { low: '降级', base: '现状', high: '升级' }
const pyramidConditions = ['user', 'scene', 'payer', 'price', 'kind']
function pyramidContext(r) {
  const context = Object.fromEntries(pyramidConditions.map((k) => [k, (r[k] || '').trim()]))
  if (r.kind === 'platform' && r.platform) {
    const { model, role, rate } = r.platform
    context.billing = JSON.stringify([model, role, rate ?? 0])
  }
  if (r.device) context.billing = JSON.stringify([r.device.mode, r.device.membership])
  return context
}
function readPyramid(raw) {
  const fields = (x, allowed) => {
    if (!x || typeof x !== 'object' || Array.isArray(x) || Object.keys(x).some((k) => !allowed.includes(k)))
      throw Error('请核对需求金字塔的记录格式。')
  }
  const count = (v, min = 0, max = 1000000) => {
    if (!Number.isInteger(v) || v < min || v > max) throw Error('请填写 ' + min + ' 到 ' + max + ' 之间的整数。')
    return v
  }
  fields(raw, [
    'scope',
    'step',
    'source',
    'n',
    'items',
    'refs',
    'groups',
    'levels',
    'context',
    'unit',
    'order',
    'decision',
  ])
  const { step, items, refs, levels, groups } = raw
  const n = raw.n === null ? null : count(raw.n, 1)
  if (!n && (!raw.order || groups !== undefined)) throw Error('仅测层级时须填写入围与选中对照，覆盖记录请留空。')
  if (raw.order !== undefined && raw.levels?.length) throw Error('自动检验与手填层级不能混用。')
  if (
    typeof step !== 'string' ||
    !Object.hasOwn(decisionSteps, step) ||
    !Array.isArray(items) ||
    items.length < 2 ||
    items.length > pyramidKeys.length ||
    !Array.isArray(levels) ||
    !Array.isArray(refs) ||
    refs.length > 12
  )
    throw Error('每份记录填 2 至 8 项要求、一个阶段，最多引用 12 条材料。')
  const allowed = pyramidKeys.slice(0, items.length)
  function keySet(keys, empty = false) {
    if (
      typeof keys !== 'string' ||
      (!empty && !keys) ||
      keys.length > items.length ||
      new Set(keys).size !== keys.length ||
      [...keys].some((k) => !allowed.includes(k))
    )
      throw Error('请只用本表已有的字母，每个组合内不要重复。')
    return [...keys].sort().join('')
  }
  fields(raw.context, [...pyramidConditions, 'billing'])
  const context = Object.fromEntries(pyramidConditions.map((k) => [k, decisionText(raw.context[k], 1800, true)]))
  if (raw.context.billing !== undefined) context.billing = decisionText(raw.context.billing, 1300)
  const p = { scope: decisionText(raw.scope, 240), step, source: decisionText(raw.source, 240), n, context }
  p.unit = raw.unit === undefined ? '人' : decisionText(raw.unit, 12)
  if (!/^[\p{L}]+$/u.test(p.unit)) throw Error('计数单位请填人、户、家等单一单位。')
  if (raw.decision !== undefined) {
    const keys = Object.keys(pyramidDecision)
    fields(raw.decision, keys)
    p.decision = Object.fromEntries(keys.map((k) => [k, decisionText(raw.decision[k], 300)]))
  }
  const seen = new Set()
  p.refs = refs.map((ref) => {
    fields(ref, ['id', 'edit'])
    const { id, edit } = ref
    if (
      typeof id !== 'string' ||
      !/^E[1-9]\d{0,6}$/.test(id) ||
      seen.has(id) ||
      !Number.isSafeInteger(edit) ||
      edit < 0
    )
      throw Error('请核对引用的证据编号和版本。')
    seen.add(id)
    return { id, edit }
  })
  if (groups !== undefined) {
    if (!Array.isArray(groups) || groups.length > 2 ** items.length) throw Error('组合明细不合法。')
    const unique = new Set()
    let sum = 0
    p.groups = groups.map((g) => {
      fields(g, ['keys', 'n'])
      const keys = keySet(g.keys, true)
      if (unique.has(keys)) throw Error('相同组合请先合并，每个对象只计一次。')
      unique.add(keys)
      sum += count(g.n, 1, n)
      return { keys, n: g.n }
    })
    if (sum !== n) throw Error('组合合计须等于样本量，包含未要求任何一项的对象。')
  }
  function trial(x) {
    fields(x, ['kind', 'guard', 'low', 'base', 'high', 'cost'])
    if (
      !['random', 'observe'].includes(x.kind) ||
      !['pass', 'fail', 'pending'].includes(x.guard) ||
      x.base === undefined ||
      (x.high === undefined && x.low === undefined)
    )
      throw Error('请填写现状和至少一个对照组，并说明分组及约束。')
    const t = { kind: x.kind, guard: x.guard }
    for (const k of Object.keys(pyramidArms)) {
      if (x[k] === undefined) continue
      if (typeof x[k] !== 'string' || !/^(0|[1-9]\d{0,6})\/[1-9]\d{0,6}$/.test(x[k]))
        throw Error('对照组按付款数/分组数填写，如 18/100。')
      const [a, b] = x[k].split('/').map(Number)
      count(a, 0, count(b, 1))
      t[k] = x[k]
    }
    if (x.cost !== undefined) {
      fields(x.cost, Object.keys(pyramidCosts))
      const c = { reach: count(x.cost.reach, 1) }
      for (const k of ['base', 'next', 'per', 'fixed']) {
        const v = x.cost[k]
        if (
          !Number.isFinite(v) ||
          Math.abs(v) > (k === 'fixed' ? 1e8 : 1e6) ||
          (['per', 'fixed'].includes(k) && v < 0) ||
          Math.round(v * 100) / 100 !== v
        )
          throw Error('经营试算各项需填全，金额精确到分，费用不能为负。')
        c[k] = v
      }
      t.cost = c
    }
    return t
  }
  const names = new Set()
  p.items = items.map((x, i) => {
    fields(x, ['name', 'count', 'gap', 'action', 'test'])
    const item = { name: decisionText(x.name, 80) }
    const name = saleReferenceKey(item.name)
    if (!name || names.has(name)) throw Error('每项只写一个不同的需要，合并同义项。')
    names.add(name)
    if (p.groups && x.count !== undefined) throw Error('有组合明细时不能再录单项总数。')
    if (!n && [x.count, x.gap, x.action].some((value) => value !== undefined))
      throw Error('仅测层级时不能使用单项人数或缺口。')
    if (n && !p.groups) item.count = count(x.count, 0, n)
    const total = item.count ?? p.groups?.reduce((s, g) => s + (g.keys.includes(allowed[i]) ? g.n : 0), 0)
    if (x.gap !== undefined) item.gap = count(x.gap, 0, total)
    if (x.action !== undefined) {
      if (item.gap === undefined) throw Error('先填写未满足人数，再填写付出代价的人数。')
      item.action = count(x.action, 0, item.gap)
    }
    if (x.test !== undefined) item.test = trial(x.test)
    return item
  })
  if (levels.length === 1 || levels.length > items.length) throw Error('只有一层时请留空，先并列验证。')
  let path = ''
  p.levels = levels.map((x) => {
    fields(x, ['keys', 'why'])
    const keys = keySet(x.keys)
    path = keySet(path + keys)
    return { keys, why: decisionText(x.why, 200) }
  })
  if (raw.order !== undefined) p.order = readOrder(raw.order, p.items)
  return p
}

// As in hiccai-demand 176faac, invert binomial Chernoff bounds for each tail.
// Simultaneous coverage >=95% over the pre-specified randomized arms only.
function pyramidTrial(t, arms) {
  const result = {}
  const group = (value) => {
    const [x, n] = value.split('/').map(Number)
    return orderRate(x, n, t.kind === 'random' ? arms : 0)
  }
  const base = group(t.base)
  if (t.low) {
    const low = group(t.low)
    result.loss = base.p - low.p
    if (t.kind === 'random') result.protect = base.lo > low.hi
  }
  const high = t.high && group(t.high)
  if (high) result.gain = high.p - base.p
  const c = t.cost
  if (c) {
    if (c.next > 0) {
      // A displayed break-even target must not round below the actual threshold.
      const cents = (v) => BigInt(Math.round(v * 100))
      const [x, n] = t.base.split('/').map(BigInt)
      const reach = BigInt(c.reach)
      const need = (x * cents(c.base) + n * cents(c.per)) * reach + n * cents(c.fixed)
      const capacity = n * reach * cents(c.next)
      result.threshold =
        need > capacity
          ? '全转化仍无法回本'
          : '保本转化率 ' +
            (need <= 0n ? '0.00' : (Number((10000n * need + capacity - 1n) / capacity) / 100).toFixed(2)) +
            '%'
    }
    const net = (a, b) => c.reach * (a * c.next - b * c.base - c.per) - c.fixed
    if (high) {
      result.net = net(high.p, base.p)
      if (t.kind === 'random') {
        result.floor = net(c.next >= 0 ? high.lo : high.hi, c.base >= 0 ? base.hi : base.lo)
        result.ceiling = net(c.next >= 0 ? high.hi : high.lo, c.base >= 0 ? base.lo : base.hi)
      }
    }
  }
  // An estimated lower bound rounding to zero cents cannot fund another test.
  result.candidate = t.guard === 'pass' && c?.next > 0 && result.floor >= 0.005
  result.advice =
    t.guard === 'fail'
      ? '先解决履约约束'
      : !high
        ? '待测升级'
        : t.kind === 'observe'
          ? '观察差异，补随机对照'
          : !c
            ? '待补经营口径'
            : t.guard !== 'pass'
              ? '先核实约束'
              : c.next <= 0
                ? '新单贡献非正，先查成本'
                : result.ceiling <= 0
                  ? '暂缓升级'
                  : result.candidate
                    ? '进入小试候选'
                    : '复测，尚无稳定正增量'
  return result
}

function pyramidStats(p) {
  const { groups, n, items, unit } = p
  const keys = pyramidKeys.slice(0, items.length)
  const order = p.order && orderResult(p)
  // Bounds use only known marginals. Never multiply them as independent probabilities.
  function overlap(set, any = false) {
    if (!n) return null
    if (groups) {
      const total = groups.reduce(
        (sum, g) => sum + ([...set][any ? 'some' : 'every']((k) => g.keys.includes(k)) ? g.n : 0),
        0,
      )
      return [total, total]
    }
    const counts = [...set].map((k) => items[keys.indexOf(k)].count)
    const sum = counts.reduce((x, y) => x + y, 0)
    return any
      ? [Math.max(...counts), Math.min(n, sum)]
      : [Math.max(0, sum - (set.length - 1) * n), Math.min(...counts)]
  }
  const arms = items.reduce(
    (v, x) => v + (x.test?.kind === 'random' ? 1 + Number(!!x.test.low) + Number(!!x.test.high) : 0),
    0,
  )
  const rows = items.map((x, i) => ({
    ...x,
    key: keys[i],
    total: overlap(keys[i])?.[0],
    trial: x.test && pyramidTrial(x.test, arms),
  }))
  let path = ''
  const tiers = order
    ? [...order.direction].map((key) => ({ keys: key, why: '本次独立入围及选中对照支持' }))
    : p.levels
  const levels = tiers.map((level) => {
    path += level.keys
    return { ...level, own: overlap(level.keys), joint: overlap(path) }
  })
  const pairs = !n
    ? []
    : rows.flatMap((row, i) =>
        rows.slice(i + 1).map((other) => {
          const k = row.key + other.key
          const joint = overlap(k),
            either = overlap(k, true)
          const rest = (total, [lo, hi]) => pyramidSpan([total - hi, total - lo])
          return (
            k +
            '　共同 ' +
            pyramidSpan(joint) +
            ' ' +
            unit +
            '，任一 ' +
            pyramidSpan(either) +
            ' ' +
            unit +
            '。仅 ' +
            row.key +
            ' ' +
            rest(row.total, joint) +
            ' ' +
            unit +
            '，仅 ' +
            other.key +
            ' ' +
            rest(other.total, joint) +
            ' ' +
            unit +
            '，均未要求 ' +
            rest(n, either) +
            ' ' +
            unit +
            '。'
          )
        }),
      )
  const candidates = rows.filter((x) => x.trial?.candidate).sort((x, y) => y.trial.floor - x.trial.floor)
  const lead = candidates[0]
  for (const row of candidates)
    if (row.trial.ceiling < lead.trial.floor) {
      row.trial.candidate = false
      row.trial.advice = '暂缓，其他候选下界更高'
    }
  const protect = rows.filter((x) => x.trial?.protect).map((x) => x.name)
  const blocked = rows.find((x) => x.test?.guard === 'fail')
  const action = rows.filter((x) => x.action > 0).sort((a, b) => b.action - a.action)[0]
  const gap = rows.find((x) => x.gap > 0 && x.action === undefined)
  const joint = overlap(keys),
    either = overlap(keys, true)
  const next = lead
    ? '优先复测「' + lead.name + '」升级能否保持正增量，核对老品损失与交付。'
    : blocked
      ? '先解决「' + blocked.name + '」的履约限制，再评估升级。'
      : order
        ? ''
        : !either[1]
          ? '未观察到所列要求，先核实客群、任务与提问方式。'
          : !joint[1]
            ? '未见整组共同要求，按实际组合拆分客群，再测各自选择。'
            : action
              ? '复核「' + action.name + '」缺口引发的行动，比较保留、降级和升级。'
              : gap
                ? '追查「' + gap.name + '」未满足时有多少人实际换选或付出代价。'
                : '分别撤去「' + rows[0].name + '」和「' + rows[1].name + '」，记录放弃、改选和绕行。'
  const focus = [
    order?.focus,
    protect.length ? '守住「' + protect.join('、') + '」现有水平。' : '',
    next,
    p.decision && '团队验证计划　' + p.decision.verify,
  ]
    .filter(Boolean)
    .join(' ')
  return { rows, pairs, levels, arms, joint, either, order, focus }
}

const pyramidSpan = ([lo, hi]) => (lo === hi ? String(lo) : lo + '–' + hi)
const pyramidShare = (a, n) => (n ? ((100 * a) / n).toFixed(1) + '%' : '无分母')
function pyramidStale(r) {
  const current = pyramidContext(r)
  if (r.pyramid.context.billing !== current.billing || pyramidConditions.some((k) => r.pyramid.context[k] !== current[k])) return true
  return r.pyramid.refs.some((ref) => {
    const e = r.ev?.find((record) => record.id === ref.id)
    return !e || (e.edit || 0) !== ref.edit || (e.event && e.event.step !== r.pyramid.step)
  })
}
const pyramidReview = '需求金字塔的引用或选择条件已变，先复核来源与计数，暂停采用原优先级。'
function pyramidFocus(r) {
  if (!r?.pyramid) return ''
  return pyramidStale(r) ? pyramidReview : pyramidStats(r.pyramid).focus
}
function pyramidHeadline(p, s) {
  const count = (n) => n + ' ' + p.unit
  const coverage = p.n
    ? count(p.n) +
      '中，' +
      p.items.length +
      ' 项都要求 ' +
      count(pyramidSpan(s.joint)) +
      '，至少一项 ' +
      count(pyramidSpan(s.either)) +
      '。' +
      (p.groups ? '' : '仅知单项人数。')
    : '只测层级，市场覆盖未测。'
  return p.scope + ' · ' + decisionSteps[p.step] + ' · ' + coverage + s.focus
}
function pyramidSummary(r) {
  if (!r?.pyramid) return ''
  return pyramidStale(r) ? pyramidReview : pyramidHeadline(r.pyramid, pyramidStats(r.pyramid))
}
function pyramidEvidence(x, unit) {
  const t = x.trial
  const notes = []
  if (x.gap !== undefined) {
    notes.push('未满足 ' + x.gap + ' ' + unit + '（' + pyramidShare(x.gap, x.total) + '）')
    notes.push(
      x.action === undefined
        ? '行动未追踪'
        : '付出代价 ' + x.action + ' ' + unit + '（占缺口 ' + pyramidShare(x.action, x.gap) + '）',
    )
  } else notes.push('缺口未测')
  if (t) {
    const points = (n) => (100 * n).toFixed(2) + ' 个百分点'
    notes.push(x.test.kind === 'random' ? '随机分组' : '仅观察')
    if (t.loss !== undefined) notes.push('降级损失 ' + points(t.loss))
    if (t.gain !== undefined) notes.push('升级增益 ' + points(t.gain))
    if (t.threshold) notes.push(t.threshold)
    if (t.net !== undefined) notes.push('试算净增 ¥' + t.net.toFixed(2))
    if (t.floor !== undefined) notes.push('范围 ¥' + t.floor.toFixed(2) + ' 至 ¥' + t.ceiling.toFixed(2))
    notes.push(t.advice)
  }
  return notes.join(' · ')
}
const pyramidCaution =
  '同一对象同次提出要求，仍需验证缺一是否出局。手填层序仅为假设，累计覆盖递减不能证明先后、互补或销量。'
const pyramidTrialNote =
  '同一客群、同一周期，按独立对象随机分配时保守范围同时覆盖目标 95%，未计费用及触达量误差。区间重叠时不判胜负，单项收益不可累加。'
function pyramidDecisionLines(p, s) {
  const gate = s.order?.direction[0]
  const protect = s.rows.filter((x) => x.key === gate || x.trial?.protect).map((x) => x.name)
  const decision = p.decision || {
    keep: protect.length ? protect.join('、') + '的达标水平。' : '保留现有可行对照，暂不指定单向底线。',
    verify: s.focus,
    defer: '未核实替代、成本与交付前，暂缓全面推广。',
    owner: '待指定',
    rule: '若反例成立或产品线无正增量，停止追加。独立复测获正增量并核实产能、垫资后再评审。',
  }
  return [
    '产品决策书 · ' + (p.decision ? '团队记录，随证据复核' : '自动草案，待团队确认'),
    ...Object.entries(pyramidDecision).map(([k, label]) => label + '　' + decision[k]),
  ]
}
function pyramidLevelText(p, l) {
  return p.n
    ? '本层 ' + pyramidSpan(l.own) + ' ' + p.unit + '，累计 ' + pyramidSpan(l.joint) + ' ' + p.unit
    : '覆盖未测'
}
function pyramidReport(r) {
  const p = r?.pyramid
  if (!p) return ''
  const info = [
    [r.q || r.title, '需求金字塔'].filter(Boolean).join(' · '),
    '出处　' + p.source + ' ' + p.refs.map((x) => x.id).join('、'),
  ]
  if (pyramidStale(r)) return [...info, pyramidReview].join('\n')
  const s = pyramidStats(p)
  return [
    ...info,
    pyramidHeadline(p, s),
    '计数单位　' + p.unit,
    ...s.levels.map((l) => l.keys + '　' + pyramidLevelText(p, l) + '。' + l.why),
    s.order?.text,
    '需求评估表',
    ...s.rows.flatMap((x) => [
      x.key +
        ' · ' +
        x.name +
        '　' +
        (p.n ? x.total + '/' + p.n + ' ' + p.unit : '覆盖未测') +
        '　' +
        pyramidEvidence(x, p.unit),
      x.test &&
        Object.entries(pyramidArms)
          .filter(([k]) => x.test[k])
          .map(([k, v]) => v + ' ' + x.test[k])
          .join(' · '),
      x.test?.cost &&
        Object.entries(pyramidCosts)
          .map(([k, v]) => v + ' ' + x.test.cost[k])
          .join(' · '),
    ]),
    ...(p.groups
      ? ['同次要求　' + p.groups.map((g) => (g.keys || '无') + ' ' + g.n + ' ' + p.unit).join(' · ')]
      : []),
    ...s.pairs,
    pyramidCaution,
    s.arms && pyramidTrialNote,
    ...pyramidDecisionLines(p, s),
  ]
    .filter(Boolean)
    .join('\n')
}
function pyramidPanel(r, states, suggestions) {
  const p = r.pyramid
  const stale = p && pyramidStale(r)
  const title = `<div class="rtop"><b>需求金字塔</b>
    <button type="button" class="outlined" data-pyramid="edit">${stale ? '复核来源' : p ? '编辑样本' : '录入同次选择'}</button></div>`
  if (!p) {
    const hint = states.find((s) => !s.caution && s.x.level === 'goal')?.x || suggestions[0]
    return `<section class="relationHelp pyrPanel">${title}
      <p>${hint ? safe(relationLevels[hint.level] + '线索　' + hint.a + '、' + hint.b + '。') : ''}记录同一人做同一次选择时要求的结果，分开设计手段与顾客需要。覆盖人数未测。</p></section>`
  }
  if (stale) return `<section class="relationHelp pyrPanel">${title}<p>${pyramidReview}</p></section>`
  const s = pyramidStats(p)
  const bar = ([lo, hi]) =>
    `<div class="pyrBar"><i style="width:${(100 * hi) / p.n}%"></i><b style="width:${(100 * lo) / p.n}%"></b></div>`
  return `<section class="pyrPanel">${title}
    <small>出处　${safe(p.source)} ${rCite(p.refs, 12)}</small>
    <p>${safe(pyramidHeadline(p, s))}</p>
    ${
      s.levels.length
        ? `<b>由底层向上看 · ${s.order ? '入围与选择对照' : '团队假设'}</b>
      ${[...s.levels]
        .reverse()
        .map(
          (l) => `<div class="pyrRow pyrLevel">
        ${safe([...l.keys].map((k) => p.items[pyramidKeys.indexOf(k)].name).join(' ＋ '))}
        · ${safe(pyramidLevelText(p, l))}${p.n ? bar(l.joint) : ''}
        <small>${safe(l.why)}</small></div>`,
        )
        .join('')}`
        : '<b>未形成统一层序，先并列核实</b>'
    }
    ${s.order ? `<details><summary>层级检验 · 计数单位为${safe(p.unit)}</summary><p class="pyrTest">${safe(s.order.text)}</p></details>` : ''}
    <h4>需求评估表</h4>
    ${
      !p.n || p.groups
        ? ''
        : `<div class="pyrRow">整组共同要求 · ${pyramidSpan(s.joint)} ${safe(p.unit)}${bar(s.joint)}
      <small>深色为最低值，浅色为可能增加的部分。需同一对象的记录才能缩小区间。</small></div>`
    }
    ${s.rows
      .map(
        (
          x,
        ) => `<div class="pyrRow">${x.key}　${safe(x.name)} · ${p.n ? x.total + '/' + p.n + ' ' + safe(p.unit) + '（' + pyramidShare(x.total, p.n) + '）' + bar([x.total, x.total]) : '覆盖未测 · '}
      <small>${safe(pyramidEvidence(x, p.unit))}</small></div>`,
      )
      .join('')}
    ${
      p.n
        ? `<details><summary>逐对查看共同要求与任一要求</summary>
      ${s.pairs.map((pair) => `<p>${safe(pair)}</p>`).join('')}</details>`
        : ''
    }
    <div class="pyrRow">${pyramidDecisionLines(p, s)
      .map((line, i) => (i ? '<p>' + safe(line) + '</p>' : '<b>' + safe(line) + '</b>'))
      .join('')}</div>
    <small>${pyramidCaution}${s.arms ? pyramidTrialNote : ''}</small></section>`
}

function pyramidItem(i, x = {}) {
  const key = pyramidKeys[i]
  const t = x.test
  return `<div class="pyrItem">
    <div class="pyrInputs"><label>${key} · 当时要求的结果<input name="${key}name" required maxlength="80"
      placeholder="如午休内拿到餐" value="${safe(x.name)}"></label>
      ${[
        ['count', '要求数'],
        ['gap', '未满足'],
        ['action', '已行动'],
      ]
        .map(
          ([k, label]) =>
            `<label>${label}<input type="number" step="1" min="0" max="1000000" name="${key}${k}" value="${safe(x[k])}" placeholder="${k === 'count' ? '人数' : '选填'}"></label>`,
        )
        .join('')}
    </div>
    <details ${t ? 'open' : ''}><summary>${key} · 降级损失与升级增益（选填）</summary>
    <p>另取可比付款实验，填付款数/分组数，如 18/100。必填现状和至少一组对照。仅在事先按独立对象随机分配时选择随机。</p>
    <div class="fields">
      <label>分组设计<select name="${key}kind">${option(
        [
          ['observe', '观察'],
          ['random', '按独立对象随机'],
        ],
        t?.kind,
      )}</select></label>
      <label>履约与资源限制<select name="${key}guard">${option(
        [
          ['pending', '待核'],
          ['pass', '已通过'],
          ['fail', '不通过'],
        ],
        t?.guard,
      )}</select></label>
      ${Object.entries(pyramidArms)
        .map(
          ([k, v]) =>
            `<label>${v}组<input name="${key}${k}" placeholder="人数/总数" maxlength="15" value="${safe(t?.[k])}"></label>`,
        )
        .join('')}
    </div>
    <p>可选填完整经营假设。单位为元，按相同人群和周期比较。单笔贡献已扣随单成本，另列的费用只扣一次。</p>
    <div class="fields">${Object.entries(pyramidCosts)
      .map(
        ([k, v]) =>
          `<label>${v}<input type="number" step="${k === 'reach' ? 1 : '0.01'}" name="${key}cost_${k}" value="${safe(t?.cost?.[k])}"></label>`,
      )
      .join('')}</div></details>
  </div>`
}

// Aggregate the transient input here. Do not persist respondent identifiers or
// silently drop duplicate answers from conflicting occasions.
function pyramidPeople(text) {
  const lines = text.trim().split(/\r?\n/)
  if (lines.length > 20000) throw Error('逐人核对上限 2 万人，更大的样本请先汇总。')
  const seen = new Set(),
    counts = new Map()
  for (const [i, row] of lines.entries()) {
    const match = row
      .trim()
      .normalize('NFKC')
      .match(/^([a-z0-9_-]{1,64})(?: *[,\t] *| +)([a-h]+|无)$/i)
    if (!match) throw Error('第 ' + (i + 1) + ' 行请填匿名编号和完整要求，缺失的回答须另核。')
    const id = match[1].toLowerCase()
    if (seen.has(id)) throw Error('第 ' + (i + 1) + ' 行编号重复，请核对每人是否仅保留一次选择。')
    seen.add(id)
    const keys = match[2] === '无' ? '' : [...match[2].toUpperCase()].sort().join('')
    counts.set(keys, (counts.get(keys) || 0) + 1)
  }
  return [...counts].map(([keys, n]) => ({ keys, n }))
}
const pyramidLimits = {
  low: '低入围上限（%）',
  high: '高入围下限（%）',
  small: '可忽略差异（百分点）',
  useful: '最小有用差异（百分点）',
}
function pyramidPair(t = {}) {
  const field = (k, label) => `<label>${label}<input data-k="${k}" maxlength="400" value="${safe(t[k])}"></label>`
  return `<div class="pyrPair">
    <div class="fields">
      <label>比较哪两项 · 按字母顺序填，如 AC<input data-k="pair" maxlength="2" required value="${t.a ? t.a + t.b : 'AB'}"></label>
      <label>设计<select data-k="kind">${option(
        [
          ['observe', '观察'],
          ['random', '按独立对象随机分组'],
        ],
        t.kind,
      )}</select></label>
      ${field('standard', '两项分别如何才算达标')}
      <label>绕行检查<select data-k="bypass">${option(
        [
          ['unknown', '未查'],
          ['yes', '发现'],
          ['no', '未发现'],
        ],
        t.bypass,
      )}</select></label>
    </div>
    ${field('proof', '查过哪些替代、豁免和反例（已查必填）')}
    <div class="pyrCells"><b>条件</b><b>分组数</b><b>入围</b><b>选中</b>
      ${['均未达标', '仅第一项', '仅第二项', '均已达标']
        .map(
          (label, i) =>
            `<span>${label}</span>` +
            ['n', 'pass', 'pick']
              .map(
                (k, j) =>
                  `<input data-k="${i + k}" aria-label="${label} · ${['分组数', '入围', '选中'][j]}" type="number" min="${j ? 0 : 1}" max="1000000" step="1" ${k === 'pass' ? '' : 'required'} value="${safe(t.groups?.[i]?.[k])}">`,
              )
              .join(''),
        )
        .join('')}
    </div></div>`
}
function pyramidOrderFields(order) {
  return `<label><input name="useOrder" type="checkbox" ${order ? 'checked' : ''}> 检验层级 · 分开核对入围与最终选中</label>
    <fieldset id="pyrOrder">
      <p>分别交换缺项，保持价格、客群和备选可比。每格按原始分组总数计，保留未入围者。没有独立入围记录时四格都留空，不能把没买记成落选。</p>
      <div class="fields"><label>入围定义（测过时填写）<input name="passed" maxlength="400" value="${safe(order?.passed)}" placeholder="进入采购候选清单"></label>
        <label>选中定义<input name="picked" maxlength="400" required value="${safe(order?.picked)}" placeholder="同一客户七日内付款"></label></div>
      <p>事前阈值（四项全部填写，未预设请全部留空）。填写百分数值。低线低于高线，可忽略差异小于最小有用差异。仅独立随机、已查绕行且证据足够时判断方向。</p>
      <div class="fields">${Object.entries(pyramidLimits)
        .map(
          ([k, label]) =>
            `<label>${label}<input name="limit_${k}" type="number" min="0" max="100" step="any" value="${safe(order?.limits?.[k])}"></label>`,
        )
        .join('')}</div>
      <div id="pyrPairs">${(order?.trials || [{}]).map(pyramidPair).join('')}</div>
      <div class="rdActions"><button type="button" class="outlined" id="pyrMorePairs">＋ 增加对照</button>
        <button type="button" class="linkbtn" id="pyrLessPairs">移除最后一对</button></div>
    </fieldset>`
}
function pyramidOrderDraft(f) {
  const order = { picked: f.picked.value.trim() }
  if (f.passed.value.trim()) order.passed = f.passed.value.trim()
  for (const k of Object.keys(pyramidLimits)) {
    const input = f['limit_' + k]
    if (input.value !== '') (order.limits ||= {})[k] = input.valueAsNumber
  }
  order.trials = [...$('pyrPairs').children].map((el) => {
    const field = (k) => el.querySelector('[data-k="' + k + '"]')
    const value = (k) => field(k).value.trim()
    const [a, b] = value('pair').toUpperCase()
    const t = { a, b, kind: value('kind'), standard: value('standard'), bypass: value('bypass') }
    if (value('proof')) t.proof = value('proof')
    t.groups = [0, 1, 2, 3].map((i) => {
      const row = { n: field(i + 'n').valueAsNumber, pick: field(i + 'pick').valueAsNumber }
      if (value(i + 'pass') !== '') row.pass = field(i + 'pass').valueAsNumber
      return row
    })
    return t
  })
  return order
}

function pyramidForm() {
  const source = study
  const current = source.pyramid
  const hint = !current && relationStates(source).find((s) => !s.caution && s.x.level === 'goal')?.x
  const p = current || {
    items: hint ? [{ name: hint.a }, { name: hint.b }] : [{}, {}],
    scope: hint ? hint.actor + ' · ' + hint.scene : '',
    step: hint?.step || 'buy',
    levels: [],
    refs: hint?.refs || [],
  }
  const evidence = new Map(source.ev.map((e) => [e.id, e]))
  const stale = current && pyramidStale(source)
  modal(
    '需求金字塔 · 同一次选择',
    `<form id="pyramidForm" class="rdForm">
    <div class="fields">
      <label>客群、场景、价格与时段<input name="scope" required maxlength="240" value="${safe(p.scope)}" placeholder="同一商圈，10 元早餐，4 月"></label>
      <label>选择阶段<select name="step">${option(Object.entries(decisionSteps), p.step)}</select></label>
      <label>计数单位<input name="unit" required maxlength="12" value="${safe(p.unit || '人')}" placeholder="人、家或户"></label>
      <label>出处与限制<input name="source" required maxlength="240" value="${safe(p.source)}" placeholder="样本来源、对照方式、缺失记录"></label>
    </div>
    <p>一个对象只取一次完整选择，保留放弃者。要求填结果，如“午休内取到餐”。未满足只计有该要求的对象，已行动只计其中为此换选、另跑一趟等付出代价的对象。未知留空。</p>
    <div class="fields"><label>计数口径<select name="mode">${option(
      [
        ['single', '只有单项计数 · 给出交集范围'],
        ['joint', '已有组合汇总 · 给出精确交集'],
        ['people', '粘贴逐条记录 · 查重后汇总'],
        ['direction', '只检验层级 · 市场覆盖未测'],
      ],
      p.n === null ? 'direction' : p.groups ? 'joint' : 'single',
    )}</select></label>
      <label>去重样本量<input name="n" type="number" min="1" max="1000000" required value="${safe(p.n)}"></label></div>
    <div id="pyrItems">${p.items.map((x, i) => pyramidItem(i, x)).join('')}</div>
    <div class="rdActions"><button type="button" class="outlined" id="pyrAdd">＋ 增加要求</button>
      <button type="button" class="linkbtn" id="pyrLess">移除最后一项</button></div>
    <div id="pyrGroups"><label>组合明细 · 每行填要求字母与人数<textarea name="groups" rows="5" maxlength="5000"
      placeholder="AB 30&#10;A 40&#10;B 20&#10;无 10">${(p.groups || []).map((x) => (x.keys || '无') + ' ' + x.n).join('\n')}</textarea></label>
      每人只归入一个组合，包含“无”。合计应等于样本量。未列出的组合按 0 人计算。</div>
    <div id="pyrPeople"><label>逐人资料 · 一人一行，不含表头<textarea name="people" rows="5" maxlength="1600000" autocomplete="off"
      placeholder="p01 AB&#10;p02 A&#10;p03 无"></textarea></label>
      从表格粘贴两列，依次为匿名编号和要求字母。编号用字母、数字、横线或下划线，不分大小写。没有要求填“无”，缺失另核。限 2 万人，只保留组合汇总，替换旧计数。</div>
    ${pyramidOrderFields(p.order)}
    <div id="pyrManual"><label>分层假设 · 由底层向上，每行填同层字母和依据（选填）
      <textarea name="levels" rows="3" maxlength="1800" placeholder="A 缺少它时直接放弃&#10;BC 待验，在 A 达标后分别撤去 B 和 C">${safe(p.levels.map((x) => x.keys + ' ' + x.why).join('\n'))}</textarea></label>
    <small>只有单向前置依据才分层，另查反例和绕行。方向未明请留空。启用层级检验后，自动判断将替换手填层级。</small></div>
    <details class="pyrBrief" ${p.decision ? 'open' : ''}><summary>产品决策书 · 选填，留空使用自动草案</summary>
      <p>人工意见需全部填齐。说明保留的条件、负责人、对照与指标、停止或扩大评审条件。证据发生变化时请重新核对。</p>
      ${Object.entries(pyramidDecision)
        .map(
          ([k, label]) =>
            `<label>${label}<textarea name="brief_${k}" rows="2" maxlength="300">${safe(p.decision?.[k])}</textarea></label>`,
        )
        .join('')}
    </details>
    <label>关联本研究证据编号（选填）<input name="refs" maxlength="160" placeholder="如 E1 E2" value="${p.refs.map((x) => x.id).join(' ')}"></label>
    <div id="pyrSources"></div>
    ${stale ? '<label><input type="checkbox" required> 引用或条件已变，已按当前材料重新核对样本、计数及阶段</label>' : ''}
    <p class="rdError" role="alert"></p>
    <div class="rdActions"><button type="submit" class="primary">保存并复核</button>${rbutton('cancel', '取消', 'outlined')}
      ${current ? '<button type="button" id="pyrDelete" class="linkbtn">移除金字塔</button>' : ''}</div>
    </form>`,
  )
  const form = $('pyramidForm')
  const f = form.elements
  const error = form.querySelector('.rdError')
  const refs = () =>
    f.refs.value
      .trim()
      .split(/[\s,，、]+/)
      .filter(Boolean)
  f.refs.oninput = () => {
    $('pyrSources').textContent = refs()
      .map((id) => id + ' · ' + (evidence.get(id)?.text || '未找到，请核对编号'))
      .join(' / ')
  }
  f.refs.oninput()
  const rows = $('pyrItems').children
  const pairs = $('pyrPairs').children
  function sync() {
    $('pyrAdd').disabled = rows.length >= pyramidKeys.length
    $('pyrLess').disabled = rows.length <= 2
    const single = f.mode.value === 'single'
    const direction = f.mode.value === 'direction'
    f.n.required = !direction
    f.n.disabled = direction
    if (direction) f.useOrder.checked = true
    f.useOrder.disabled = direction
    $('pyrManual').hidden = f.useOrder.checked
    $('pyrOrder').disabled = !f.useOrder.checked
    $('pyrOrder').hidden = !f.useOrder.checked
    $('pyrMorePairs').disabled = pairs.length >= (rows.length * (rows.length - 1)) / 2
    $('pyrLessPairs').disabled = pairs.length <= 1
    f.groups.required = f.mode.value === 'joint'
    f.people.required = f.mode.value === 'people'
    $('pyrGroups').hidden = !f.groups.required
    $('pyrPeople').hidden = !f.people.required
    for (const key of pyramidKeys.slice(0, rows.length)) {
      f[key + 'count'].disabled = !single
      f[key + 'count'].required = single
      f[key + 'gap'].disabled = direction
      f[key + 'action'].disabled = direction
    }
  }
  $('pyrAdd').onclick = () => {
    $('pyrItems').insertAdjacentHTML('beforeend', pyramidItem(rows.length))
    sync()
  }
  $('pyrLess').onclick = () => {
    rows[rows.length - 1].remove()
    sync()
  }
  $('pyrMorePairs').onclick = () => {
    $('pyrPairs').insertAdjacentHTML('beforeend', pyramidPair())
    pairs[pairs.length - 1].querySelector('[data-k=pair]').value = ''
    sync()
  }
  $('pyrLessPairs').onclick = () => {
    pairs[pairs.length - 1].remove()
    sync()
  }
  f.mode.onchange = f.useOrder.onchange = sync
  sync()
  async function save(pyramid) {
    if (!form.isConnected || workspacePending || study !== source)
      return (error.textContent = '研究已变化，请核对后再保存。')
    if (!(await storeR({ pyramid }))) return (error.textContent = studyWarning)
    $('modal').close()
    rTab = 'relations'
    renderR()
  }
  if (current)
    $('pyrDelete').onclick = (e) => {
      if (e.currentTarget.textContent === '移除金字塔') return (e.currentTarget.textContent = '确认移除？')
      save(undefined)
    }
  const lines = (value) =>
    value
      .split('\n')
      .map((row) => row.trim())
      .filter(Boolean)
      .map((row) => {
        const match = row.match(/^([A-Ha-h]+|无)[\s,，]+(.+)$/)
        if (!match) throw Error('每行请用空格分隔字母和人数或依据。')
        return [match[1] === '无' ? '' : match[1].toUpperCase(), match[2].trim()]
      })
  form.onsubmit = async (e) => {
    e.preventDefault()
    try {
      const draft = {
        scope: f.scope.value,
        step: f.step.value,
        source: f.source.value,
        unit: f.unit.value,
        n: f.n.disabled ? null : f.n.valueAsNumber,
        context: pyramidContext(source),
        refs: refs().map((id) => ({ id, edit: evidence.get(id)?.edit || 0 })),
        levels: f.useOrder.checked ? [] : lines(f.levels.value).map(([keys, why]) => ({ keys, why })),
      }
      if (f.useOrder.checked) draft.order = pyramidOrderDraft(f)
      const decision = Object.fromEntries(
        Object.keys(pyramidDecision).map((k) => [k, f['brief_' + k].value.trim()]),
      )
      if (Object.values(decision).some(Boolean)) {
        if (!Object.values(decision).every(Boolean)) throw Error('产品决策书请填齐五项，或全部留空使用自动草案。')
        draft.decision = decision
      }
      if (f.mode.value === 'people') draft.groups = pyramidPeople(f.people.value)
      if (f.mode.value === 'joint')
        draft.groups = lines(f.groups.value).map(([keys, n]) => {
          if (!/^\d+$/.test(n)) throw Error('组合人数请填正整数。')
          return { keys, n: Number(n) }
        })
      draft.items = [...pyramidKeys.slice(0, rows.length)].map((key) => {
        const item = { name: f[key + 'name'].value }
        for (const field of ['count', 'gap', 'action']) {
          const input = f[key + field]
          if (!input.disabled && input.value !== '') item[field] = input.valueAsNumber
        }
        const test = { kind: f[key + 'kind'].value, guard: f[key + 'guard'].value }
        for (const k of Object.keys(pyramidArms)) {
          const v = f[key + k].value.trim()
          if (v) test[k] = v
        }
        for (const k of Object.keys(pyramidCosts)) {
          const input = f[key + 'cost_' + k]
          if (input.value !== '') (test.cost ||= {})[k] = input.valueAsNumber
        }
        if (test.low || test.base || test.high || test.cost || test.kind !== 'observe' || test.guard !== 'pending')
          item.test = test
        return item
      })
      const pyramid = readPyramid(draft)
      if (pyramidStale({ ...source, pyramid })) throw Error('请引用仍存在且选择阶段一致的证据。')
      await save(pyramid)
    } catch (err) {
      error.textContent = err.message
    }
  }
}
document.addEventListener('click', (e) => {
  if (e.target.closest('#rContent [data-pyramid="edit"]') && study && inResearch()) pyramidForm()
})
