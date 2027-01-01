// A service, its funding and the resources reserved for it have different units.
// Every entry keeps its original pilot and terms, including after a mode switch.
const aidModes = {
  volunteer: '志愿服务',
  donation: '捐赠或拨款',
  purchase: '按次购买服务',
  mixed: '混合资助',
}
const aidSources = { donation: '捐赠', grant: '拨款', purchase: '采购回款', own: '自筹', copay: '个人分担' }
const aidStates = { booked: '已预约', missed: '漏访待补', done: '已完成', madeUp: '已补访', cancelled: '已取消' }
const aidFollow = { pending: '未追踪', done: '回访达标', failed: '回访未达标', declined: '本人拒绝回访' }
const aidConsent = { yes: '本人同意', no: '未同意或已撤回' }
function emptyAid(mode = 'volunteer') {
  return { mode, rate: 0, shifts: [], visits: [], funds: [] }
}
function aidRule(r) {
  if (r?.kind !== 'public') return ''
  const a = r.aid
  if (!a || !r.user?.trim() || (a.mode !== 'volunteer' && !r.payer?.trim()) || (a.mode === 'purchase' && !a.rate))
    return ''
  return JSON.stringify([a.mode, a.rate, r.user.trim(), r.payer?.trim() || '', r.price?.trim() || ''])
}
function aidAllowed(mode, type) {
  return (
    mode === 'mixed' ||
    type === 'own' ||
    (mode === 'purchase' ? type === 'purchase' : mode === 'donation' && ['donation', 'grant'].includes(type))
  )
}
const aidTables = {
  shifts: [
    '排班',
    {
      code: ['班次编号'],
      team: ['队伍'],
      area: ['片区'],
      date: ['服务日期', 'date'],
      slot: ['时段，如上午'],
      people: ['可用人数', 'count'],
      pair: ['每次所需人数', 'positive'],
      capacity: ['可接次数', 'count'],
      hours: ['可用总人时', 'number'],
      purpose: ['支出用途（有费用时与经费用途一致）', 'optional'],
      budget: ['本班预留经费（元）', 'number'],
    },
  ],
  visits: [
    '服务单',
    {
      code: ['服务单号'],
      person: ['受益人匿名编号'],
      proxy: ['代办人编号（选填）', 'optional'],
      consent: ['本人意愿', aidConsent],
      channel: ['申请渠道'],
      booked: ['申请日', 'date'],
      shift: ['实际或计划班次', 'shift'],
      state: ['服务状态', aidStates],
      due: ['补访期限（漏访时填写）', 'optionalDate'],
      proof: ['签收或取消凭据'],
      hours: ['实际总人时', 'number'],
      cost: ['实际支出（元）', 'number'],
      follow: ['回访情况', aidFollow],
      followProof: ['回访或拒绝凭据', 'optional'],
    },
  ],
  funds: [
    '经费',
    {
      code: ['资金凭据号'],
      kind: ['来源类型', aidSources],
      source: ['资助或付款方'],
      purpose: ['限定用途 / 核销范围'],
      start: ['适用起日', 'date'],
      end: ['适用止日', 'date'],
      pledged: ['承诺或应收（元）', 'number'],
      received: ['已到账（元）', 'number'],
      refund: ['已退回（元）', 'number'],
      spent: ['已核销（元）', 'number'],
      proof: ['到账或核销凭据（有收支时必填）', 'optional'],
    },
  ],
}
const aidTitles = { shifts: '安排班次', visits: '登记服务单', funds: '登记经费' }
const aidDelivered = (v) => v.state === 'done' || v.state === 'madeUp'
const aidPending = (v) => v.state === 'booked' || v.state === 'missed'
const aidScope = (v, sample, rule) =>
  !!sample && v.sampleId === sample.id && v.sampleName === sample.name && v.rule === rule

function readAid(raw, today = new Date().toLocaleDateString('sv-SE')) {
  const valid = (ok, msg) => {
    if (!ok) throw Error(msg)
  }
  const number = (n) => Number.isFinite(n) && n >= 0 && n <= 99999999 && Math.round(n * 100) / 100 === n
  valid(
    raw &&
      typeof raw.mode === 'string' &&
      Object.hasOwn(aidModes, raw.mode) &&
      number(raw.rate) &&
      (!raw.rate || ['purchase', 'mixed'].includes(raw.mode)),
    '请核对资助方式与每次采购金额。',
  )
  const a = { mode: raw.mode, rate: raw.rate }
  const shifts = new Map(),
    slots = new Set(),
    proofs = new Set(),
    receipts = new Set()
  for (const [table, [, fields]] of Object.entries(aidTables)) {
    valid(Array.isArray(raw[table]) && raw[table].length <= 2000, '每张公益台账最多 2000 条。')
    const ids = new Set()
    a[table] = raw[table].map((x) => {
      valid(
        x &&
          typeof x.sampleId === 'string' &&
          /^[\w-]{5,64}$/.test(x.sampleId) &&
          typeof x.sampleName === 'string' &&
          x.sampleName.trim() &&
          x.sampleName.length <= 240 &&
          typeof x.rule === 'string' &&
          x.rule.length <= 36000,
        '缺少试点版本或资助条件。',
      )
      const [mode, rate, user, payer, price] = JSON.parse(x.rule)
      valid(
        typeof mode === 'string' &&
          Object.hasOwn(aidModes, mode) &&
          number(rate) &&
          (!rate || ['purchase', 'mixed'].includes(mode)) &&
          [user, payer, price].every((s) => typeof s === 'string' && s.length <= 1800) &&
          x.rule === aidRule({ kind: 'public', aid: { mode, rate }, user, payer, price }),
        '记录与原资助方式不符。',
      )
      const v = { sampleId: x.sampleId, sampleName: x.sampleName, rule: x.rule }
      for (const [k, [label, type]] of Object.entries(fields)) {
        const n = x[k]
        if (type === 'number' || type === 'positive' || type === 'count') {
          valid(
            number(n) && (type === 'number' || Number.isInteger(n)) && (type !== 'positive' || n > 0),
            '请核对' + label,
          )
          v[k] = n
        } else {
          const optional =
            ['optional', 'optionalDate'].includes(type) || (k === 'proof' && table === 'visits' && aidPending(x))
          valid(typeof n === 'string' && (optional || n.trim()) && n.length <= 160, '请核对' + label)
          v[k] = n.trim()
          valid(!v[k] || saleReferenceKey(v[k]), '请核对' + label)
          if (typeof type === 'object') valid(Object.hasOwn(type, v[k]), '请核对' + label)
          if (type === 'date' || (type === 'optionalDate' && n)) valid(gateDate(n), '请核对' + label)
        }
      }
      const id = saleReferenceKey(v.code)
      valid(!ids.has(id), '编号重复，请编辑原记录。')
      ids.add(id)
      if (table === 'shifts') {
        const key = JSON.stringify([saleReferenceKey(v.team), v.date, saleReferenceKey(v.slot)])
        valid(!v.budget || v.purpose, '有预留经费时须写明支出用途。')
        valid(!slots.has(key), '同一队伍同日同时段只能排一次，跨渠道请共用班次。')
        slots.add(key)
        shifts.set(v.code, v)
      } else if (table === 'visits') {
        const s = shifts.get(v.shift)
        valid(
          s &&
            s.rule === v.rule &&
            s.sampleId === v.sampleId &&
            s.sampleName === v.sampleName &&
            s.date >= v.booked &&
            v.booked <= today,
          '请核对申请日期与同一版本的班次。',
        )
        valid(!v.cost || s.purpose, '请先在班次填写支出用途。')
        valid(v.state !== 'missed' || s.date <= today, '服务日未到，不能登记漏访。')
        valid(v.consent === 'yes' || v.state === 'cancelled', '未获本人同意只能登记取消。')
        valid(!['missed', 'madeUp'].includes(v.state) || (v.due && v.due >= v.booked), '漏访或补访需记录补访期限。')
        valid(aidDelivered(v) || v.follow === 'pending', '仅完成服务后可记录回访。')
        valid(v.follow === 'pending' ? !v.followProof : !!v.followProof, '请核对回访情况与凭据。')
        valid(!aidDelivered(v) || (s.date <= today && v.hours > 0), '请填写已发生的服务日期和实际总人时。')
        if (aidDelivered(v)) {
          valid(!proofs.has(saleReferenceKey(v.proof)), '签收凭据已用于另一单。回访或补访请更新原单。')
          proofs.add(saleReferenceKey(v.proof))
        }
      } else {
        valid(aidAllowed(mode, v.kind) && v.start <= v.end, '请核对经费来源与适用日期。')
        if (v.received) {
          const ref = saleReferenceKey(v.proof)
          valid(!receipts.has(ref), '到账凭据重复，请在原记录中核对收支。')
          receipts.add(ref)
        }
        valid(
          v.received <= v.pledged &&
            v.refund <= v.received &&
            saleCents(v.spent) + saleCents(v.refund) <= saleCents(v.received) &&
            (!v.received || v.proof),
          '到账不能超过承诺，核销及退回不能超过到账。有收支时请附凭据。',
        )
      }
      return v
    })
  }
  return a
}

// Allocate available cash once, only to shifts within the recorded funding
// window. Earliest expiry first keeps later funding available for later shifts.
function aidReview(t, r, today = new Date().toLocaleDateString('sv-SE')) {
  const a = r.aid || emptyAid()
  const sample = t?.spec && currentSaleSample(t)
  const rule = aidRule(r)
  const scope = (x) => sample?.stage === '服务试点' && aidScope(x, sample, rule)
  const shifts = a.shifts.filter((x) => scope(x) && x.date >= sample.date).sort((x, y) => x.date.localeCompare(y.date))
  const codes = new Set(shifts.map((s) => s.code))
  const current = (x) => scope(x) && (!x.shift || codes.has(x.shift)) && (!x.date || x.date >= sample.date)
  const visits = a.visits.filter(current)
  const complete = visits.filter(aidDelivered)
  const funds = a.funds.filter(current).sort((x, y) => x.end.localeCompare(y.end))
  const totals = (rows, k) => rows.reduce((s, v) => s + saleCents(v[k]), 0)
  const allocation = funds.map((f) => ({
    ...f,
    purpose: saleReferenceKey(f.purpose),
    spent: saleCents(f.spent),
    free: saleCents(f.received) - saleCents(f.refund) - saleCents(f.spent),
    purchase: f.kind === 'purchase' ? saleCents(f.received) - saleCents(f.refund) : 0,
  }))
  function allocate(s, due, key) {
    const purpose = saleReferenceKey(s.purpose)
    for (const f of allocation) {
      if (!due) break
      if (f.start > s.date || f.end < s.date || (key !== 'purchase' && f.purpose !== purpose)) continue
      const n = Math.min(due, f[key])
      f[key] -= n
      due -= n
    }
    return due
  }
  const pending = visits.filter(aidPending)
  const previous = a.visits.filter((x) => !current(x) && aidPending(x))
  const late = a.visits.filter((x) => x.state === 'missed' && x.due < today)
  const tracked = complete.filter((v) => v.follow !== 'pending')
  const days = new Set(),
    byShift = new Map()
  for (const v of visits) {
    if (!byShift.has(v.shift)) byShift.set(v.shift, [])
    byShift.get(v.shift).push(v)
  }
  let gap = 0,
    unsettled = 0,
    unverified = 0,
    capacity = 0,
    hours = 0,
    over = '',
    lateDone = 0
  for (const s of shifts) {
    const rows = byShift.get(s.code) || []
    const assigned = rows.filter((v) => v.state !== 'cancelled')
    if (assigned.some(aidDelivered)) days.add(s.date)
    lateDone += assigned.filter((v) => v.state === 'madeUp' && v.due < s.date).length
    const used = totals(rows, 'hours')
    hours += used
    capacity += s.capacity
    if (
      !over &&
      (assigned.length > s.capacity || used > saleCents(s.hours) || (s.capacity && (s.people < s.pair || !s.hours)))
    )
      over =
        s.team +
        ' · ' +
        s.date +
        ' ' +
        s.slot +
        '，跨渠道 ' +
        assigned.length +
        '/' +
        s.capacity +
        ' 次，' +
        used / 100 +
        '/' +
        s.hours +
        ' 人时，可用 ' +
        s.people +
        ' 人，每次需 ' +
        s.pair +
        ' 人。'
    const actual = totals(rows, 'cost')
    const uncovered = allocate(s, actual, 'spent')
    unverified += uncovered
    gap += allocate(s, uncovered + Math.max(0, saleCents(s.budget) - actual), 'free')
    unsettled += allocate(s, saleCents(a.rate) * assigned.filter(aidDelivered).length, 'purchase')
  }
  const cost = totals(visits, 'cost'),
    spent = totals(funds, 'spent')
  const cash = totals(funds, 'received') - totals(funds, 'refund')
  const missing = totals(funds, 'pledged') - totals(funds, 'received')
  const sources = new Set(
    funds
      .filter(
        (f) =>
          f.received > f.refund &&
          shifts.some(
            (s) =>
              s.date >= f.start &&
              s.date <= f.end &&
              (!s.purpose || saleReferenceKey(f.purpose) === saleReferenceKey(s.purpose)),
          ),
      )
      .map((f) => f.kind),
  )
  const orders = funds.filter((x) => x.kind === 'purchase')
  const rateDue = saleCents(a.rate) * complete.length
  const settled = totals(orders, 'received') - totals(orders, 'refund')
  const failed = tracked.filter((x) => x.follow === 'failed').length
  const coverage =
    '服务覆盖 · 本版 ' +
    new Set(complete.map((v) => saleReferenceKey(v.person))).size +
    ' 人，已完成 ' +
    complete.length +
    '/' +
    visits.filter((v) => v.state !== 'cancelled').length +
    ' 次，回访已追踪 ' +
    tracked.length +
    '/' +
    complete.length +
    ' 次，其中拒绝回访 ' +
    tracked.filter((x) => x.follow === 'declined').length +
    ' 次，未达标 ' +
    failed +
    ' 次，取消 ' +
    visits.filter((x) => x.state === 'cancelled').length +
    ' 次。'
  const open =
    '未履约 · 本版 ' +
    pending.length +
    ' 单，历史版本或原条件 ' +
    previous.length +
    ' 单，漏访逾期 ' +
    late.length +
    ' 单，逾期后补访 ' +
    lateDone +
    ' 单。'
  const load = '排班容量 · ' + (over || '本版预留 ' + capacity + ' 次，已用 ' + hours / 100 + ' 人时。')
  const balance =
    '经费覆盖 · 净到账 ' +
    saleMoney(cash) +
    '，承诺未到 ' +
    saleMoney(missing) +
    '，核销 ' +
    saleMoney(spent) +
    '，实际支出 ' +
    saleMoney(cost) +
    '，余额 ' +
    saleMoney(cash - spent) +
    '，按用途及适用期缺口 ' +
    saleMoney(gap) +
    '，支出待核销 ' +
    saleMoney(unverified) +
    '。' +
    (a.rate
      ? '采购应收 ' +
        saleMoney(rateDue) +
        '，净回款 ' +
        saleMoney(settled) +
        '，期内待结算 ' +
        saleMoney(unsettled) +
        '。'
      : '')
  const budget = projectBudgetIssue(r, { budget: cash / 100 }, '公益净到账')
  const notes = [coverage, open, load, balance + (budget ? ' ' + budget : '')]
  const check = (target, label, detail, blocked = false, done = false) => ({ target, label, detail, blocked, done })
  const config =
    !rule && check('research', '先确认公益服务条件', '在验证条件中确认受益人、资助方式、付款方和适用金额。')
  const resource =
    config ||
    (!shifts.length
      ? check('supply', '待排班', '按队伍和时段登记可用人手、工时和经费。')
      : over
        ? check('supply', '排班容量不足', load, true)
        : gap || missing || unverified || spent !== cost || unsettled || (settled !== rateDue && a.rate)
          ? check('supply', '经费待复核', balance, true)
          : (a.mode === 'donation' && !sources.has('grant') && !sources.has('donation')) ||
              (a.mode === 'mixed' && sources.size < 2)
            ? check('supply', '待核实资助来源', '捐赠或拨款需有到账凭据，混合资助需核实至少两类实际来源。')
            : check('supply', '排班与经费已核对', load + balance, false, true))
  const service =
    config ||
    (pending.length
      ? check('sales', '有待履约服务', open, true)
      : failed
        ? check('sales', '回访未达标', coverage, true)
        : !complete.length
          ? check('sales', '登记本版实际服务', '用本人确认的服务单记录实际服务日。体验、回访和历史记录单列。')
          : check('sales', '已有确认服务', coverage, false, true))
  const launch = !service.done
    ? service
    : days.size < 2
      ? check('sales', '待跨日服务', coverage + '请补不同实际服务日的服务单。')
      : tracked.length < complete.length
        ? check('sales', '待补回访', coverage)
        : check('sales', '已有跨日服务与回访', coverage, false, true)
  return { notes, resource, service, launch, current }
}

function aidTerms(a) {
  return (
    '<div id="aidTerms" style="grid-column:1/-1"><div class="fields"><label>公益资助方式' +
    '<select name="aidMode">' +
    option(Object.entries(aidModes), a.mode) +
    '</select></label>' +
    '<label>每次采购应收（元）<input type="number" name="aidRate" min="0" max="99999999" step="0.01" value="' +
    a.rate +
    '"></label></div>' +
    '<small>受益人和付款方分别填写。纯志愿无需付款方，捐赠与拨款单独核销。混合资助不含按次采购时填 0。更换资助方式、受益人或价格后需按新条件核实。</small></div>'
  )
}
function aidPath() {
  const r = linkName(temp)
  return (
    r?.kind === 'public' ||
    (brief.t === 'service' &&
      (!r || r.kind === 'undecided') &&
      publicService(brief.q, [temp.plan, temp.trial, brief.signal].join(' ')))
  )
}
function aidOptions() {
  const descriptions = {
    volunteer: '核对本人确认、志愿者排班和实际工时，允许零元服务。',
    donation: '记录限定用途、到账与退回，逐期核销实际支出。',
    purchase: '付款方可覆盖多位受益人，按完成次数核对回款。',
    mixed: '逐笔区分资助、采购和个人分担，统一核对支出。',
  }
  return (
    '<section class="rdSection"><h3>公益服务 · 选择资助方式</h3><p>选择后核实验证条件，保存前不改变现有记录。</p><div class="bizCards aidCards">' +
    Object.entries(aidModes)
      .map(
        ([mode, name]) =>
          '<article><h4>' +
          name +
          '</h4><p>' +
          descriptions[mode] +
          '</p><button type="button" class="outlined" data-aid-mode="' +
          mode +
          '">核实条件 →</button></article>',
      )
      .join('') +
    '</div></section>'
  )
}
function aidLine(table, v, current) {
  const [mode, rate, user, payer, price] = JSON.parse(v.rule)
  return [
    v.sampleName,
    current(v) ? '本版' : '历史参照',
    [aidModes[mode], user, payer, price, rate ? '每次采购 ' + saleMoney(saleCents(rate)) : '']
      .filter(Boolean)
      .join(' / '),
    ...Object.entries(aidTables[table][1])
      .filter(([k]) => v[k] !== '')
      .map(([k, [label, type]]) => label + ' ' + (typeof type === 'object' ? type[v[k]] : v[k])),
  ].join(' · ')
}
function aidSummary(table, v) {
  if (table === 'shifts') return [v.team, v.date, v.slot, v.capacity + ' 次'].join(' · ')
  if (table === 'funds')
    return [aidSources[v.kind], v.purpose, '净到账 ' + saleMoney(saleCents(v.received) - saleCents(v.refund))].join(
      ' · ',
    )
  return [v.person, v.shift, aidStates[v.state], aidDelivered(v) ? aidFollow[v.follow] : v.due]
    .filter(Boolean)
    .join(' · ')
}
function aidReport(t, r) {
  const view = aidReview(t, r)
  return [
    '## 公益服务 · ' + (r.kind === 'public' ? aidModes[r.aid.mode] : '历史记录'),
    ...view.notes,
    ...Object.keys(aidTables).flatMap((k) => r.aid[k].map((v) => aidLine(k, v, view.current))),
  ].join('\n\n')
}
function aidPanel(t, r, resources) {
  const a = r.aid
  if (r.kind !== 'public' && !a.visits.length && !a.shifts.length && !a.funds.length) return ''
  const view = aidReview(t, r)
  const action = (k, label, i = '') =>
    '<button type="button" class="outlined" data-aid="' + k + '" data-index="' + i + '">' + label + '</button>'
  const ready = aidRule(r) && currentSaleSample(t)?.stage === '服务试点'
  const instruction = ready
    ? ''
    : !aidRule(r)
      ? rdButton('research', '确认公益条件 →')
      : rdButton('sample', '先验收服务试点 →')
  return (
    '<div class="rdSection"><h3>' +
    (resources ? '志愿排班与经费' : '公益服务台账') +
    ' · ' +
    aidModes[a.mode] +
    '</h3>' +
    '<p class="rdNote">' +
    (resources
      ? '每组同日同时段只排一次。总人时按所有成员相加。经费按相同用途和适用日期核对，支出与核销只计算一次。'
      : '每次服务用唯一编号，回访、改期和补访编辑原单。请使用匿名编号，不填姓名或联系方式。') +
    '</p>' +
    (r.kind === 'public' ? instruction : '') +
    (resources ? ['shifts', 'funds'] : ['visits'])
      .map((k) => {
        const add =
          k === 'visits' && !a.shifts.some(view.current)
            ? rdButton('supply', '先安排班次 →')
            : action(k, '＋ ' + aidTitles[k])
        return (
          '<div class="rdActions">' +
          (ready ? add : '') +
          '</div><div class="rdList">' +
          a[k]
            .map(
              (v, i) =>
                '<div class="rdRow"><div><details><summary>' +
                safe(
                  v.code + ' · ' + v.sampleName + (view.current(v) ? '' : ' · 历史参照') + ' · ' + aidSummary(k, v),
                ) +
                '</summary><p class="rdNote">' +
                safe(aidLine(k, v, view.current)) +
                '</p></details></div>' +
                action(k, '编辑' + aidTables[k][0], i) +
                '</div>',
            )
            .join('') +
          '</div>'
        )
      })
      .join('') +
    '</div>'
  )
}
function aidForm(k, i) {
  const r = linkName(temp)
  const a = r.aid,
    old = i === '' ? null : a[k][Number(i)]
  const sample = currentSaleSample(temp)
  if (!old && (!sample || !aidRule(r))) return toast('请先确认公益条件并验收试点。')
  const scope = old || { sampleId: sample.id, sampleName: sample.name, rule: aidRule(r) }
  const mode = JSON.parse(scope.rule)[0]
  const choices = a.shifts.filter((s) => s.sampleId === scope.sampleId && s.rule === scope.rule)
  const [, fields] = aidTables[k]
  const inputs = Object.entries(fields)
    .map(([key, [label, type]]) => {
      const value = old?.[key] ?? ''
      const optional = ['optional', 'optionalDate'].includes(type) || key === 'proof'
      const attr = ' name="' + key + '" ' + (optional ? '' : 'required')
      let input
      if (typeof type === 'object' || type === 'shift') {
        const opts =
          type === 'shift'
            ? choices.map((v) => [v.code, [v.code, v.team, v.date, v.slot].join(' · ')])
            : Object.entries(type).filter(([id]) => k !== 'funds' || aidAllowed(mode, id))
        if (!old && key === 'consent') opts.unshift(['', '请核实本人意愿'])
        input = '<select' + attr + '>' + option(opts, value) + '</select>'
      } else {
        const numeric = ['number', 'count', 'positive'].includes(type)
        input =
          '<input' +
          attr +
          ' value="' +
          safe(value) +
          '" ' +
          (numeric
            ? 'type="number" min="0" max="99999999" step="' + (type === 'number' ? '0.01' : '1') + '"'
            : ['date', 'optionalDate'].includes(type)
              ? 'type="date"'
              : 'maxlength="160"') +
          '>'
      }
      return '<label>' + label + input + '</label>'
    })
    .join('')
  modal(
    aidTitles[k],
    '<form id="aidForm" class="rdForm"><p class="rdNote">' +
      safe(scope.sampleName) +
      ' · ' +
      aidModes[mode] +
      (k === 'visits' ? '。服务日以选择的班次为准。待服务可留空凭据，未发生支出或工时填 0。' : '') +
      '</p><div class="fields">' +
      inputs +
      '</div><p class="rdError" role="alert"></p><div class="rdActions"><button type="submit" class="primary">保存记录</button>' +
      labButton('cancel', '取消', 'outlined') +
      '</div></form>',
  )
  const f = $('aidForm')
  if (old) f.elements.code.readOnly = true
  f.onsubmit = async (e) => {
    e.preventDefault()
    const error = f.querySelector('.rdError')
    if (r !== linkName(temp)) return (error.textContent = '记录已更新，请重新打开。')
    const row = { ...scope, ...Object.fromEntries(new FormData(f)) }
    for (const [key, [, type]] of Object.entries(fields))
      if (['number', 'count', 'positive'].includes(type)) row[key] = Number(row[key])
    const rows = a[k].slice()
    rows[old ? Number(i) : rows.length] = row
    try {
      const aid = readAid({ ...a, [k]: rows })
      if (aid.shifts.some((s) => s.sampleId === sample?.id && s.date < sample.date))
        throw Error('班次不能早于适用的试点验收日。')
      await saveSales({ aid }, '已保存' + aidTables[k][0])
    } catch (err) {
      error.textContent = err.message
    }
  }
}
if (typeof document !== 'undefined')
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-aid],button[data-aid-mode]')
    if (!b) return
    if (b.dataset.aidMode) {
      if (!(await ensureStudy())) return
      setupR()
      $('rKind').value = 'public'
      $('setupR').elements.aidMode.value = b.dataset.aidMode
      $('rKind').onchange()
    } else aidForm(b.dataset.aid, b.dataset.index)
  })
