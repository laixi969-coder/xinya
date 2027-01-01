// These are optional assumptions and control observations, never stored verdicts.
// The sales ledger is the only source for volume and observed first-window repeat.
// An observation window belongs to one set of terms. Variable merchandise
// prices still share the same commission agreement.
function cohortKey(x) {
  const rule = x.trade?.rule || x.rule
  const commission = rule && readPlatformRule(rule).model === 'commission'
  return JSON.stringify([x.sampleId, x.sampleName, saleReferenceKey(x.channel), commission ? null : x.price, rule,
    x.device?.rule, x.device?.kind])
}
const cohortGrowthFields = {
  pool: '剩余新客池（人）',
  capacity: '每期最多服务（人）',
  margin: '单次净贡献（元，留空跟随实账）',
  advance: '每单需先垫付（元）',
  launch: '启动投入（元）',
  fixed: '每期固定支出（元）',
  budget: '垫资上限（元）',
  discount: '每期折现率（%）',
  referrals: '每百位付款者净增推荐首购（人）',
  reward: '每个推荐首购奖励（元）',
}
function cohortCheck(ok, message) {
  if (!ok) throw Error(message || '跨期复核数据格式错误。')
}
function readCohorts(raw) {
  if (raw === undefined) return
  const fields = (x, keys) =>
    cohortCheck(
      x &&
        typeof x === 'object' &&
        !Array.isArray(x) &&
        Object.keys(x).length === keys.length &&
        keys.every((k) => Object.hasOwn(x, k)),
    )
  const int = (n, min = 0, max = 1000000) => Number.isInteger(n) && n >= min && n <= max
  const text = (s, n) => typeof s === 'string' && s.length <= n && !!saleReferenceKey(s)
  const decimal = (v, min = 0, max = 100000000) =>
    Number.isFinite(v) && v >= min && v <= max && v === Math.round(v * 100) / 100
  function fractions(list) {
    return list.every((a) => Array.isArray(a) && a.length === 2 && int(a[1], 1) && int(a[0], 0, a[1]))
  }
  const keys = new Set()
  cohortCheck(
    Array.isArray(raw) && raw.length <= 100 && JSON.stringify(raw).length <= 400000,
    '跨期资料过多，请分开研究。',
  )
  for (const plan of raw) {
    fields(plan, ['sampleId', 'sampleName', 'channel', 'price', 'days', 'source', 'growth', 'evolution', 'tasks',
      ...(plan?.rule === undefined ? [] : ['rule']), ...(plan?.device === undefined ? [] : ['device'])])
    if (plan.rule !== undefined) readPlatformRule(plan.rule)
    if (plan.device !== undefined) {
      fields(plan.device, ['rule', 'kind'])
      cohortCheck(plan.rule === undefined)
      readDeviceIncome(plan.device)
    }
    const { sampleId, sampleName, channel, price, days, source, growth, evolution, tasks } = plan
    cohortCheck(
      typeof sampleId === 'string' &&
        ((sampleId === '' && sampleName === '') || (/^[\w-]{5,64}$/.test(sampleId) && text(sampleName, 240))) &&
        text(channel, 160) &&
        decimal(price, 0.01, 999999999),
      '请核对样品、价格和渠道。',
    )
    cohortCheck(!keys.has(cohortKey(plan)), '同一样品、渠道、价格的复核不可重复。')
    keys.add(cohortKey(plan))
    cohortCheck(int(days, 1, 3650) && text(source, 240), '请填写观察期和可追溯的对照口径。')
    if (growth !== null) {
      fields(growth, [...Object.keys(cohortGrowthFields), 'opportunities', 'tail'])
      for (const [k, label] of Object.entries(cohortGrowthFields)) {
        const v = growth[k]
        if (k === 'margin' && v === null) continue
        cohortCheck(
          k === 'pool' || k === 'capacity'
            ? int(v, 1)
            : decimal(
                v,
                k === 'margin' ? -100000 : 0,
                k === 'discount'
                  ? 100
                  : k === 'referrals'
                    ? 10000
                    : ['margin', 'advance', 'reward'].includes(k)
                      ? 100000
                      : 100000000,
              ),
          '请核对' + label + '。金额最多两位小数，人数上限 100 万。',
        )
      }
      const { opportunities, tail } = growth
      cohortCheck(
        Array.isArray(opportunities) && int(opportunities.length, 2, 24) && opportunities.every((n) => int(n)),
        '请逐期填写 2 至 24 期独立常规触达人数。',
      )
      cohortCheck(
        Array.isArray(tail) && tail.length === opportunities.length - 2 && fractions(tail),
        '从第 2 个客龄起逐龄填复购人数/对应已到龄首购人数，数量等于推演期数减 2。',
      )
    }
    if (evolution !== null) {
      fields(evolution, ['threshold', 'waves', 'random', ...(evolution.role === undefined ? [] : ['role'])])
      const { threshold, waves, random, role } = evolution
      if (role !== undefined) {
        fields(role, ['expect', 'signal', 'loss'])
        cohortCheck(
          decimal(role.expect, 0.01, 100) && decimal(role.signal, 0.01, 100) && decimal(role.loss, 0, 100),
          '判别标配需补齐预期线、表达价值线和降级容忍线。',
        )
      }
      cohortCheck(
        decimal(threshold, 0, 100) &&
          typeof random === 'boolean' &&
          Array.isArray(waves) &&
          int(waves.length, 1, 240),
        '请填写升级线及各期可比客群。',
      )
      const weights = new Map()
      let period = 0,
        segments = new Set()
      for (const row of waves) {
        cohortCheck(
          Array.isArray(row) &&
            row.length === (role ? 8 : 6) &&
            int(row[0], 1, 24) &&
            text(row[1], 40) &&
            !/[,，\t\n]/.test(row[1]) &&
            decimal(row[2], 0.01, 100) &&
            fractions(row.slice(3)),
          role
            ? '判别标配时每行须有八列，最后两列为预期比例和不突出承诺组付款比例。'
            : '每行填期次、客群、固定权重、降级、达标、升级，后三列为付款人数/分配人数。',
        )
        const [t, name, w] = row,
          group = saleReferenceKey(name)
        if (t !== period) {
          cohortCheck(t === period + 1 && segments.size === weights.size, '各期从 1 连续递增，须包含同一批客群。')
          segments = new Set()
          period = t
        }
        if (period === 1) weights.set(group, w)
        cohortCheck(
          !segments.has(group) && weights.get(group) === w,
          '同一期客群不能重复，各期客群和权重必须固定。',
        )
        segments.add(group)
      }
      cohortCheck(
        segments.size === weights.size &&
          [...weights.values()].reduce((s, w) => s + Math.round(w * 100), 0) === 10000,
        '各期客群须齐全，固定权重合计须为 100%。',
      )
    }
    if (tasks !== null) {
      fields(tasks, ['label', 'control', 'trial', 'threshold', 'random', 'required', 'periods'])
      const { control, trial, threshold, periods } = tasks
      cohortCheck(
        text(tasks.label, 120) &&
          int(control, 1) &&
          int(trial, 1) &&
          decimal(threshold, 0, 100) &&
          typeof tasks.random === 'boolean' &&
          typeof tasks.required === 'boolean' &&
          Array.isArray(periods) &&
          int(periods.length, 1, 24),
        '请核对任务、原始分组人数、每百人新增线和 1 至 24 期记录。',
      )
      for (const row of periods)
        cohortCheck(
          Array.isArray(row) &&
            row.length === 8 &&
            row.every((n) => int(n)) &&
            row.slice(0, 4).reduce((s, n) => s + n, 0) <= control &&
            row.slice(4).reduce((s, n) => s + n, 0) <= trial,
          '每期填 8 个非负整数，每人每期只计一种完成方式，两组分别不超过原始分母。',
        )
    }
  }
  return raw
}
const cohortNumber = (x) => Number(x.toFixed(2)).toLocaleString('zh-CN', { maximumFractionDigits: 2 })
const cohortDelta = (x) => (x >= 0.005 ? '+' : '') + cohortNumber(x)
const cohortRatio = ([x, n]) => x / n
// Future new cohorts only. Each age is unconditional within its original cohort.
// Recommendation is incremental and delayed. Costs advanced are released on collection.
function cohortGrowth(g, conversion, repeat, costPerContact = 0) {
  const ages = [repeat, ...g.tail.map(cohortRatio)]
  const acquired = [],
    periods = []
  let pool = g.pool,
    referred = 0,
    cash = -g.launch,
    peak = g.launch,
    npv = -g.launch,
    lost = 0
  for (const [i, reach] of g.opportunities.entries()) {
    const returning = acquired.reduce((s, n, j) => s + n * ages[i - j - 1], 0)
    const contacts = Math.min(pool, reach)
    const normal = contacts * conversion
    const used = Math.min(g.capacity, returning)
    const first = Math.min(g.capacity - used, normal)
    const referrals = Math.min(pool - normal, referred)
    const extra = Math.min(g.capacity - used - first, referrals)
    const buyers = used + first + extra
    acquired.push(first + extra)
    pool -= first + extra
    lost += returning - used + normal - first + referrals - extra
    const fixed = g.fixed + extra * g.reward + contacts * costPerContact
    const flow = buyers * g.margin - fixed
    peak = Math.max(peak, buyers * g.advance + fixed - cash)
    cash += flow
    peak = Math.max(peak, -cash)
    npv += flow / (1 + g.discount / 100) ** (i + 1)
    periods.push({ first, repeat: used, extra, flow })
    referred = (buyers * g.referrals) / 100
  }
  // Tolerance is for floating point expectations, not ledger arithmetic.
  const risk =
    peak > g.budget + 1e-7
      ? '预计峰值垫资超过上限'
      : npv <= 1e-7
        ? '多期情景净现值不为正'
        : lost > 1e-7
          ? '推演需求超过产能，先核实接单上限'
          : ''
  return { periods, peak, npv, lost, risk }
}

// Simultaneous Hoeffding bounds over binary proportions for independently randomized
// units only. Repeated measurements across waves need not be independent of each other.
const cohortRadius = (n, k) => Math.sqrt(Math.log((2 * k) / 0.05) / (2 * n))
function cohortEvolution({ threshold, waves, random, role }) {
  const periods = []
  for (const [t, , weight, ...cells] of waves) {
    if (!periods[t - 1])
      periods.push({
        fixed: cells.map(() => 0),
        pooled: cells.map(() => 0),
        n: cells.map(() => 0),
        radius: cells.map(() => 0),
      })
    const p = periods[t - 1]
    cells.forEach(([hits, n], j) => {
      p.fixed[j] += (weight * hits) / n
      p.pooled[j] += hits
      p.n[j] += n
      p.radius[j] += weight * cohortRadius(n, cells.length * waves.length)
    })
  }
  for (const p of periods) {
    p.loss = p.fixed[1] - p.fixed[0]
    p.gain = p.fixed[2] - p.fixed[1]
    p.direct = 100 * (p.pooled[2] / p.n[2] - p.pooled[1] / p.n[1])
    p.low = p.gain - p.radius[1] - p.radius[2]
    p.high = p.gain + p.radius[1] + p.radius[2]
    if (role && random) {
      // Enhanced messaging changes only visibility, not actual delivery.
      const valued = p.loss - p.radius[1] - p.radius[0] > role.loss
      const signal = p.fixed[1] - p.fixed[4],
        error = p.radius[1] + p.radius[4]
      p.basic = valued && p.fixed[3] - p.radius[3] >= role.expect && Math.abs(signal) + error < role.signal
      p.bonus = valued && p.fixed[3] + p.radius[3] < role.expect && signal - error > role.signal
    }
  }
  const recent = periods.slice(-2)
  const advice =
    !random || recent.length < 2
      ? '观察或期数不足，仅描述'
      : recent.every((p) => p.low > threshold)
        ? '连续两期保守下界超过升级线，再核对增量成本'
        : recent.every((p) => p.high < threshold)
          ? '连续两期保守上界低于升级线，暂缓升级'
          : '升级证据尚不稳定'
  let roleFinding = ''
  if (role) {
    const end = periods.at(-1)
    const established = (name) => recent.length === 2 && recent.every((p) => p[name])
    const earlier = (name) => periods.slice(0, -3).some((p, i) => p[name] && periods[i + 1][name])
    const phase = established('basic')
      ? earlier('bonus')
        ? '从加分项转为基本要求的信号'
        : '基本要求信号，早期角色待核'
      : established('bonus')
        ? earlier('basic')
          ? '从基本要求转为加分项的信号'
          : '加分项信号，早期角色待核'
        : '前后证据不足，不能认定标配'
    roleFinding =
      '按固定客群，末期预期占比 ' +
      cohortNumber(end.fixed[3]) +
      '%，突出承诺增益 ' +
      cohortDelta(end.fixed[1] - end.fixed[4]) +
      ' 个百分点。' +
      phase +
      '。'
  }
  // Choose trend only after three or more rolling hold-outs beat last-period persistence.
  function predict(n) {
    const first = periods[0].fixed,
      last = periods[n - 1].fixed
    const project = (j) => Math.min(100, Math.max(0, last[j] + (last[j] - first[j]) / (n - 1)))
    return [last[2] - last[1], project(2) - project(1)]
  }
  let outlook = ''
  if (periods.length >= 5) {
    let flat = 0,
      trend = 0,
      wins = 0
    for (let n = 2; n < periods.length; n++) {
      const [a, b] = predict(n),
        actual = periods[n].gain
      const f = Math.abs(a - actual),
        d = Math.abs(b - actual)
      flat += f
      trend += d
      wins += Number(d < f)
    }
    const trials = periods.length - 2
    const chosen = trend < flat && wins * 2 > trials ? 1 : 0
    outlook =
      '。滚动回测 ' +
      trials +
      ' 次，按' +
      (chosen ? '趋势' : '上期') +
      '推算下一期 ' +
      cohortDelta(predict(periods.length)[chosen]) +
      ' 个百分点，平均绝对误差 ' +
      cohortNumber((chosen ? trend : flat) / trials) +
      ' 个百分点'
  }
  return { periods, advice, outlook, roleFinding }
}
function cohortCreation({ control, trial, periods, threshold, random }) {
  const radius = 100 * (cohortRadius(control, periods.length * 2) + cohortRadius(trial, periods.length * 2))
  const series = periods.map((row) => {
    const diff = row.slice(4).map((v, i) => 100 * (v / trial - row[i] / control))
    const net = diff.reduce((s, x) => s + x, 0)
    return { diff, net }
  })
  const total = series.reduce((s, x) => s + x.net, 0)
  const contributions = [0, 1, 2, 3].map((i) => series.reduce((s, x) => s + x.diff[i], 0))
  const sustained =
    random &&
    series.length >= 3 &&
    series.slice(1).every((p) => p.net - radius > threshold) &&
    total - series.length * radius > 0
  return { total, contributions, series, sustained }
}

function cohortGroups(r) {
  const groups = new Map()
  const plans = new Map((r?.cohorts || []).map((x) => [cohortKey(x), x]))
  for (const b of scopeBilling(r, r?.batches || [])) {
    if (b.contract) continue
    if (b.bias !== 'regular' || (b.device && deliverySupplement(b))) continue
    const key = cohortKey(b)
    if (!groups.has(key))
      groups.set(key, { batch: b, rows: [], plan: plans.get(key),
        subscription: b.device ? b.device.kind === 'membership' : isSubscription(r) })
    groups.get(key).rows.push(b)
  }
  return [...groups.values()]
}
const cohortToday = () => Date.parse(new Date().toLocaleDateString('sv-SE'))

// Count elapsed local calendar days, independent of the clock time and DST.
// Count deliveries net of full refunds, regardless of the renewal outcome.
function cohortObservation(rows, plan, today, audited = true) {
  let tracked = 0,
    repeated = 0,
    eligible = 0,
    early = false,
    latest
  for (const b of rows) {
    // A prepayment may precede admission by weeks. Sort by the same day
    // that starts the observation window, including when purchases arrive out of order.
    const start = b.resource ? b.activatedOn || b.attendedOn : b.date
    if (!start || (plan && Date.parse(start) + plan.days * 86400000 > today)) {
      if (b.mature) early = true
      continue
    }
    const measured = b.mature > 0 && b.repeat != null
    // A pending or untracked trial at another price cannot erase a measured zero.
    if (!audited && (!measured || (b.repeat > 0 && !b.independent))) continue
    const retained = b.delivered - b.refunded
    eligible += retained
    if (measured) {
      tracked += b.mature
      repeated += b.repeat
    }
    if (!retained || (latest && start < latest.date)) continue
    if (!latest || start > latest.date)
      latest = { date: start, label: start + (b.resource ? ' 激活批次' : ' 首购批次'), eligible: 0, tracked: 0, repeated: 0, missing: false }
    latest.eligible += retained
    if (measured) {
      latest.tracked += b.mature
      latest.repeated += b.repeat
    } else latest.missing = true
  }
  return { tracked, repeated, eligible, early, latest }
}

function renewalCoverage({ eligible, tracked, latest }) {
  if (tracked === eligible) return ''
  const percent = (n) => {
    const value = Number((100 * n).toFixed(2))
    if (value === 100 && n < 1) return '>99.99%'
    if (value === 0 && n > 0) return '<0.01%'
    return value + '%'
  }
  const describe = (label, count, total) =>
    label + '续费追踪覆盖率 ' + count + ' / ' + total + ' 人（' + percent(count / total) + '），' +
    (total - count) + ' 人未追踪（' + percent((total - count) / total) + '）。'
  const missing = latest.eligible - latest.tracked
  return (
    (missing ? describe(latest.label, latest.tracked, latest.eligible) : '') +
    (eligible - tracked > missing ? describe('全部已到期交付未退客户', tracked, eligible) : '') +
    '请补查未追踪客户的续费情况。'
  )
}

// A bundle needs its own paying members. Evaluate each channel independently
// so that hardware reorders or a healthier channel cannot mask zero renewal.
function deviceRenewalReview(r) {
  const result = { risk: '', pending: false, coverage: '' }
  if (r?.device?.mode !== 'bundle' || !r.actual || r.saleRestriction) return result
  const hardware = salesGroups(r).find(g => g.aligned)?.rows[0]
  if (!hardware?.sampleId) return result
  const groups = cohortGroups(r).filter(g => g.subscription && g.batch.sampleId === hardware.sampleId)
  const today = cohortToday()
  const coverage = []
  let risk = '', pending = groups.length ? '' : '组合收费未核实会员开通和续费，请补充独立的正常价会员凭据。'
  for (const { batch, rows, plan } of groups) {
    const label = batch.channel + ' · 会员 ' + batch.price + ' 元组 · '
    if (rows.some(b => !b.independent || pendingOrders(b)) || saleReferenceIssue(rows, r.proofCounts)) {
      risk ||= label + '请核实会员首购客源、交付和凭据。'
      continue
    }
    if (!plan) {
      pending ||= label + '请补充会员续费观察期和来源。'
      continue
    }
    const observation = cohortObservation(rows, plan, today)
    const { latest, early } = observation
    const tracked = renewalCoverage(observation)
    if (tracked) coverage.push(label + tracked)
    if (early) risk ||= label + '所填到期人数与会员观察期冲突，请核实开通日。'
    else if (!latest) pending ||= label + '请等首批满 ' + plan.days + ' 天后核对会员续费。'
    else if (latest.tracked && !latest.repeated)
      risk ||= label + latest.label + '到期后尚无同客正常价续费，先复核留存。'
    else if (latest.missing) pending ||= label + '请追踪最近到期批次的同客会员续费。'
  }
  return { risk: risk || pending, pending: !!pending && !risk, coverage: coverage.join(' ') }
}

// Keep distinct prices separate. An adverse outcome at another normal price
// can block expansion, but its renewals cannot validate the audited group.
function subscriptionReview(r) {
  if (r?.device) return deviceRenewalReview(r)
  const result = { risk: '', pending: false, coverage: '' }
  if (!isSubscription(r) || !r.actual || !r.batches?.length || r.saleRestriction) return result
  const groups = salesGroups(r)
  const audited = groups.find((g) => g.aligned && g.rows[0].sampleId)
  if (!audited) return result
  if (!audited.repeatable) return { ...result, risk: '订阅批次需先核实独立客源、交付和凭据。' }
  const today = cohortToday()
  const base = audited.rows[0]
  const plans = new Map((r.cohorts || []).map((x) => [cohortKey(x), x]))
  for (const { rows } of groups) {
    const first = rows[0]
    if (
      first.sampleId !== base.sampleId ||
      first.sampleName !== base.sampleName ||
      saleReferenceKey(first.channel) !== saleReferenceKey(base.channel)
    )
      continue
    const primary = first.price === base.price
    const price = first.price + ' 元组 · '
    const plan = plans.get(cohortKey(first))
    if (!plan) {
      if (primary || rows.some((b) => b.mature)) {
        result.pending = true
        result.risk = price + '订阅续费待核，请在试销台账的跨期复核中填写观察期和来源。'
      }
      continue
    }
    const observation = cohortObservation(rows, plan, today, primary)
    const { latest, early } = observation
    if (early)
      return { ...result, pending: false, risk: price + '所填订阅到期人数与观察期冲突，请核实续费日期。' }
    if (primary) result.coverage = renewalCoverage(observation)
    if (!latest || latest.missing) {
      if (primary) {
        result.pending = true
        result.risk =
          price +
          (latest
            ? '订阅续费待核，请追踪最近到期批次的同客正常价续费。'
            : '订阅续费待核，请等首批满 ' + plan.days + ' 天观察期后核对续费。')
      }
    } else if (!latest.repeated) {
      return { ...result, pending: false, risk: price + latest.label + '到期后尚无同客正常价续费，先复核留存。' }
    }
  }
  return result
}
function subscriptionRisk(r) {
  return subscriptionReview(r).risk
}

function cohortPrice(batch) {
  if (batch.device) return deviceKinds[batch.device.kind] + ' · 每单 ' + batch.price + ' 元'
  return batch.trade?.model === 'commission' ? '净成交额佣金 ' + batch.trade.rate + '%' : '每单 ' + batch.price + ' 元'
}
function assessCohort({ batch, rows, plan, subscription }, proofCounts) {
  const lines = [],
    risks = []
  let projection = []
  const scope = batch.channel + ' · ' + cohortPrice(batch) + (!batch.sampleId ? ' · 未绑定样品' : '')
  if (rows.some((b) => b.stockouts))
    lines.push('存在缺货或满额。按已实现的首购率试算，不能据此推断供给充足时的需求。')
  if (subscription && !plan) {
    lines.push('请补充订阅观察期和来源，核实到期日后再计算续费。')
    return { scope, lines, risks, projection }
  }
  const actual = saleTotals(rows)
  const settled =
    rows.every((b) => deliverySupplement(b) || (b.independent && !pendingOrders(b))) && !saleReferenceIssue(rows, proofCounts)
  const { retained } = actual
  const reach = rows.reduce((sum, b) => sum + b.reach, 0)
  const observation = cohortObservation(rows, plan, cohortToday())
  const { tracked, repeated, eligible, early } = observation
  const coverage = subscription && settled ? renewalCoverage(observation) : ''
  const repeat = tracked && settled ? repeated / tracked : null
  if (!settled) lines.push('先确认独立客源、唯一凭据和全部交付，暂不合并复购人数。')
  else if (subscription && !eligible)
    lines.push(retained ? '尚有 ' + retained + ' 人未到期，首批仍在订阅观察期内。' : '尚无交付未退客户。')
  else {
    lines.push(
      repeat == null
        ? '复购待核，补充到期人数及其中同客正常价复购人数。'
        : (batch.device?.kind === 'membership' ? '到期续费 ' : '到期复购 ') + repeated + ' / ' + tracked + ' 人（' + cohortNumber(repeat * 100) + '%）' +
            (subscription ? '。' : '，另有 ' + (retained - tracked) + ' 人未到期或未追踪。'),
    )
    if (subscription && retained > eligible) lines.push('另有 ' + (retained - eligible) + ' 人未到期。')
  }
  if (early) lines.push('未到所设观察期的批次已排除，核对' + (batch.resource ? '激活日' : '登记日') + '与观察窗。')
  if (!plan) return { scope, lines, risks, projection }
  lines.push('每期 ' + plan.days + ' 天 · ' + plan.source)
  const { growth, evolution, tasks } = plan
  if (growth) {
    if (repeat === null || early || !reach) risks.push('复购观察不足，已暂停多期推演')
    else if (growth.margin === null && !actual.valid) risks.push('实账金额超限，先拆分核对')
    else {
      const auto = growth.margin === null
      const margin = auto ? (actual.revenue - actual.variable) / 100 / retained : growth.margin
      const costPerContact = auto ? actual.spend / 100 / reach : 0
      const f = cohortGrowth({ ...growth, margin }, retained / reach, repeat, costPerContact)
      lines.push(
        auto
          ? '按本组记录重算 · 每次交付未退贡献 ' +
              cohortNumber(margin) +
              ' 元，常规每次触达获客费 ' +
              cohortNumber(costPerContact) +
              ' 元。'
          : '手填情景 · 单次净贡献 ' + cohortNumber(margin) + ' 元，需另核获客支出。',
      )
      lines.push(
        '按交付未退首购率 ' +
          cohortNumber((retained * 100) / reach) +
          '%，未来 ' +
          f.periods.length +
          ' 期净现值 ' +
          cohortNumber(f.npv) +
          ' 元，预计峰值垫资 ' +
          cohortNumber(f.peak) +
          ' 元 / 上限 ' +
          growth.budget +
          ' 元' +
          (f.lost > 1e-7 ? '，产能不足预计损失 ' + cohortNumber(f.lost) + ' 次服务' : '') +
          '。',
      )
      projection = f.periods.map((p, i) => [
        i + 1,
        ...[p.first, p.repeat, p.extra].map(cohortNumber),
        cohortDelta(p.flow),
      ])
      if (f.risk) risks.push(f.risk)
    }
  }
  if (evolution) {
    const { periods, advice, outlook, roleFinding } = cohortEvolution(evolution)
    const latest = periods.at(-1)
    lines.push(
      '升级增益（百分点）　各期固定客群 ' +
        periods.map((p) => cohortDelta(p.gain)).join(' → ') +
        '。末期直接汇总 ' +
        cohortDelta(latest.direct) +
        '，固定构成 ' +
        cohortDelta(latest.gain) +
        '，降级损失 ' +
        cohortDelta(latest.loss) +
        '，升级线 ' +
        evolution.threshold +
        '。' +
        advice +
        outlook +
        '。',
    )
    if (roleFinding) lines.push(roleFinding)
  }
  if (tasks) {
    const { series, total, contributions, sustained } = cohortCreation(tasks)
    lines.push(
      '任务「' +
        tasks.label +
        '」每百名原始对象累计变化　' +
        ['本品', '其他自家', '外部付费', '免费自办']
          .map((k, i) => k + ' ' + cohortDelta(contributions[i]))
          .join('，') +
        '。全部任务净增 ' +
        cohortDelta(total) +
        ' 次，各期 ' +
        series.map((p) => cohortDelta(p.net)).join(' → ') +
        '。' +
        (sustained ? '窗口内持续新增有支持。' : '持续新增尚未证实。') +
        '净变化不能识别个人迁移。',
    )
    if (tasks.required && !sustained) risks.push('扩大依赖新增需求，尚缺持续新增的对照支持')
  }
  return { scope, lines, risks, projection, coverage }
}
function cohortsSummary(r, t) {
  if (!r || ['internal', 'public'].includes(r.kind)) return ''
  const renewal = subscriptionRisk(r)
  const list = cohortGroups(r).filter((g) => g.plan || g.rows.some((b) => b.mature != null))
  if (!list.length && renewal) return renewal
  if (!list.length && r.cohorts?.length) return '当前样品、渠道或价格已变化，旧跨期对照只保留为历史。'
  return (
    (renewal ? renewal + '\n' : '') +
    list
      .map((g) => {
        const v = assessCohort(g, r.proofCounts)
        return [
          '跨期复核 · ' + v.scope,
          ...v.lines,
          ...(v.coverage ? [v.coverage] : []),
          ...v.risks,
          ...(v.projection.length
            ? [
                '期次 / 常规首购 / 复购 / 推荐首购（期望人数） / 净现金流（元）',
                ...v.projection.map((row) => row.join(' / ')),
              ]
            : []),
        ].join('\n')
      })
      .join('\n\n')
  )
}
function cohortsRisk(r, t) {
  if (!r?.cohorts?.length || ['internal', 'public'].includes(r.kind)) return ''
  for (const g of cohortGroups(r)) {
    if (!g.plan) continue
    const v = assessCohort(g, r.proofCounts)
    if (v.risks.length) return v.scope + ' · ' + v.risks.join('，')
  }
  return ''
}
function cohortsPanel(r, t) {
  if (r?.enterprise || ['internal', 'public'].includes(r?.kind)) return ''
  const groups = cohortGroups(r)
  const renewal = subscriptionRisk(r)
  if (!groups.length)
    return '<p class="rdNote">录入正常价批次后，可按渠道和成交价复核同客复购、增长、需求演化与新增任务。</p>'
  return (
    '<section class="rdSection cohortPanel"><h4>跨期复核</h4><p class="rdNote">仅汇总当前版本、同渠道同价、独立且已结清的正常价首购批次。' +
    (r?.kind === 'platform' ? '佣金按同一收费规则分组，商品成交价可不同。' : '') + '到期人数和复购人数须使用同一窗口。跨日成交不证明复购。情景值不计入实账。</p>' +
    (renewal ? '<p class="rdError">' + safe(renewal) + '</p>' : '') +
    groups
      .map((g) => {
        const v = assessCohort(g, r.proofCounts)
        const cash = v.projection.length
          ? '<details><summary>逐期预估人数与净现金流</summary><table><thead><tr><th>期次</th><th>常规首购</th><th>复购</th><th>推荐首购</th><th>净现金流（元）</th></tr></thead><tbody>' +
            v.projection
              .map((row) => '<tr>' + row.map((x) => '<td>' + safe(x) + '</td>').join('') + '</tr>')
              .join('') +
            '</tbody></table></details>'
          : ''
        return (
          '<article><div class="rdHead"><strong>' +
          safe(v.scope) +
          '</strong>' +
          '<button type="button" class="linkbtn" data-cohort="' +
          safe(g.batch.id) +
          '">' +
          (g.plan ? '编辑跨期对照' : '补充跨期对照') +
          '</button></div>' +
          v.risks.map((x) => '<p class="rdError">' + safe(x) + '</p>').join('') +
          v.lines.map((x) => '<p>' + safe(x) + '</p>').join('') +
          (v.coverage ? '<p><strong>' + safe(v.coverage) + '</strong></p>' : '') +
          cash +
          '</article>'
        )
      })
      .join('') +
    '</section>'
  )
}

function cohortForm(group) {
  const { batch, plan } = group
  const { sampleId, sampleName, channel, price } = batch
  const { growth, evolution, tasks } = plan || {}
  const num = (k, label, value) =>
    '<label>' + label + '<input type="number" step="any" name="' + k + '" value="' + safe(value) + '"></label>'
  const check = (k, label, yes) =>
    '<label><input type="checkbox" name="' + k + '" ' + (yes ? 'checked' : '') + '> ' + label + '</label>'
  const list = (key, label, data, example) =>
    '<label>' +
    label +
    '<textarea name="' +
    key +
    '" rows="3" placeholder="' +
    safe(example) +
    '">' +
    safe(data) +
    '</textarea></label>'
  const block = (key, label, data, content) =>
    '<details ' +
    (data ? 'open' : '') +
    '><summary>' +
    label +
    '</summary>' +
    check(key, '纳入本组复核', data) +
    content +
    '</details>'
  const joined = (rows) =>
    rows?.map((row) => row.map((x) => (Array.isArray(x) ? x.join('/') : x)).join(', ')).join('\n')
  modal(
    '跨期复核 · ' + channel + ' · ' + cohortPrice(batch),
    `<form id="cohortForm" class="rdForm"><p class="rdNote">可只填观察期和来源。按${batch.resource ? '激活日（留空按首次实际到访日）' : '首购日'}加观察期天数核对到期日。下方模块选填，取消勾选会移除该模块。</p>
    <div class="fields">${num('days', '观察期天数（首次复购或续费）', plan?.days)}
    <label>可比口径与来源<input name="source" maxlength="240" placeholder="${group.subscription ? '如每 30 天续费，按订阅账单去重' : '如 3 月同店早餐组，按小票去重'}" value="${safe(plan?.source)}"></label></div>
    ${block(
      'growth',
      '多期增长与垫资',
      growth,
      `
      <p>只推演未来新客。每人每期至多一单，次期复购率取本组已到期实绩。仅在各批到期定义一致、无缺货挤压时使用。先服务复购，再常规新客，再上期净推荐。没有推荐增量证据请填 0。</p>
      <div class="fields">${Object.entries(cohortGrowthFields)
        .map(([k, label]) => num(k, label, growth?.[k]))
        .join('')}</div>
      <p>单次贡献留空时取本组净收入减变动成本再除交付未退人数，并按实际每次触达获客费计常规获客。手填时可负，请扣履约、退款和内部替代损失，常规获客费计入每期固定支出。另计推荐奖励，勿重复扣费。启动投入期初付，固定费、奖励及垫款在回款前支付，期末结清。未计跨期账期，另查资金试算。</p>
      ${list('opportunities', '逐期可触达常规新客人数（2 至 24 期）', growth?.opportunities.join(', '), '100, 120, 140')}
      ${list('tail', '客龄 2 起每个年龄的复购人数/已到该龄原首购人数（期数减 2，非上期留存率）', growth?.tail.map((x) => x.join('/')).join(', '), '如推演 3 期，填 1 个比例，如 12/100')}
    `,
    )}
    ${block(
      'evolution',
      '需求演化与客群校正',
      evolution,
      `
      <p>同价、同库存、各期固定同一组服务标准。每期从 1 连续编号。每个客群每期一行，固定权重合计为 100%。</p>
      ${num('upgrade', '升级值得投入的最低增益（百分点）', evolution?.threshold)}
      ${list('waves', '期次，客群，权重%，降级、达标、升级各组的付款人数/分配人数', joined(evolution?.waves), '1, 家庭, 70, 20/100, 40/100, 45/100\n1, 急用, 30, 15/100, 50/100, 65/100')}
      ${check('role', '另评估是否从加分项变成标配', evolution?.role)}
      <p>勾选后每行另加两列，先填独立调查的预期人数/被访人数，再填同等达标服务但不突出承诺组的付款人数/分配人数。</p>
      <div class="fields">${num('expect', '预期线（%）', evolution?.role?.expect)}${num('signal', '表达价值线（百分点）', evolution?.role?.signal)}${num('loss', '降级容忍线（百分点）', evolution?.role?.loss)}</div>
      ${check('waveRandom', '各期按独立对象随机分组，保留原分母，连续等距可比', evolution?.random)}
    `,
    )}
    ${block(
      'tasks',
      '识别真实新增任务与迁移',
      tasks,
      `
      <p>比较引入前后相同口径的任务。首行是推出期，其后移除额外提醒和补贴，至少两期常态观察才判断持续性。每人每期按主要方式只计一次，未完成仍保留在分母。</p>
      <label>要完成的任务<input name="task" maxlength="120" value="${safe(tasks?.label)}"></label>
      <div class="fields">${num('control', '对照组原分配人数', tasks?.control)}${num('trial', '试验组原分配人数', tasks?.trial)}
      ${num('increment', '常态期每百人最低净增次数', tasks?.threshold)}</div>
      ${list('periods', '每期一行。先对照组再试验组，各填本品、其他自家、外部付费、免费自办完成数', joined(tasks?.periods), '0, 10, 20, 10, 30, 8, 15, 5')}
      ${check('taskRandom', '独立对象随机分组，全程追踪，任务与可用机会可比', tasks?.random)}
      ${check('required', '本项目扩大投入必须先证明持续新增消费', tasks?.required)}
    `,
    )}
    <p class="rdNote">独立随机组采用 Hoeffding 同时界限，按本模块列出的比例合计控制 5% 误差概率。观察组只描述差异。</p>
    <div role="alert" class="rdError"></div><div class="rdActions"><button class="primary" type="submit">保存并复核</button>
      ${plan ? '<button data-remove-cohort type="button" class="subtle">移除本组复核</button>' : ''}
      <button data-act="close" class="linkbtn" type="button">取消</button></div></form>`,
  )
  const form = $('cohortForm')
  const rest = () => (linkName(temp)?.cohorts || []).filter((x) => cohortKey(x) !== cohortKey(batch))
  const remove = form.querySelector('[data-remove-cohort]')
  if (remove)
    remove.onclick = () => {
      if (remove.textContent === '确认移除？') saveSales({ cohorts: rest() }, '已移除跨期对照，原试销保留')
      else remove.textContent = '确认移除？'
    }
  form.onsubmit = (e) => {
    e.preventDefault()
    const data = new FormData(form)
    const get = (k) => String(data.get(k) ?? '').trim()
    const number = (s) => (/^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN)
    const split = (s) => (s ? s.split(/[,，\t\n]/).map((x) => x.trim()) : [])
    const rows = (k) =>
      get(k)
        ? get(k)
            .split(/\r?\n/)
            .map((s) => split(s.trim()))
        : []
    const fraction = (s) => s.split('/').map(number)
    try {
      const item = {
        sampleId,
        sampleName,
        channel,
        price,
        ...(batch.trade && { rule: batch.trade.rule }),
        ...(batch.device && { device: { rule: batch.device.rule, kind: batch.device.kind } }),
        days: number(get('days')),
        source: get('source'),
        growth: data.has('growth')
          ? {
              ...Object.fromEntries(
                Object.keys(cohortGrowthFields).map((k) => [k, k === 'margin' && !get(k) ? null : number(get(k))]),
              ),
              opportunities: split(get('opportunities')).map(number),
              tail: split(get('tail')).map(fraction),
            }
          : null,
        evolution: data.has('evolution')
          ? {
              threshold: number(get('upgrade')),
              random: data.has('waveRandom'),
              ...(data.has('role')
                ? {
                    role: {
                      expect: number(get('expect')),
                      signal: number(get('signal')),
                      loss: number(get('loss')),
                    },
                  }
                : {}),
              waves: rows('waves').map((row) =>
                row.map((s, i) => (i === 1 ? s : i > 2 ? fraction(s) : number(s))),
              ),
            }
          : null,
        tasks: data.has('tasks')
          ? {
              label: get('task'),
              control: number(get('control')),
              trial: number(get('trial')),
              threshold: number(get('increment')),
              required: data.has('required'),
              random: data.has('taskRandom'),
              periods: rows('periods').map((row) => row.map(number)),
            }
          : null,
      }
      const cohorts = readCohorts([...rest(), item])
      saveSales({ cohorts }, '已根据当前试销复核')
    } catch (error) {
      form.querySelector('.rdError').textContent = error.message
    }
  }
}
if (typeof document !== 'undefined')
  document.addEventListener('click', (e) => {
    const button = e.target.closest('[data-cohort]')
    if (!button || button.disabled) return
    const group = cohortGroups(scopedSales(linkName(temp), temp)).find((g) => g.batch.id === button.dataset.cohort)
    if (group) cohortForm(group)
    else toast('本组批次已有变化，请重新核对。')
  })
