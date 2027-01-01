// A hardware purchase and an optional membership share a contract, but
// never a renewal denominator. Keep the exact terms with each receipt.
function isDeviceStudy(r) {
  return !!r && r.kind !== 'internal' && (!!r.device ||
    (r.subject === 'device' && isConnectedDevice(r.q, r.subject)))
}
function readDeviceConfig(raw) {
  if (!raw || !['hardware', 'bundle'].includes(raw.mode) || typeof raw.membership !== 'string' ||
      raw.membership.length > 200 || (raw.mode === 'hardware' && raw.membership !== ''))
    throw Error('请核对硬件与会员的收费方式。')
  return { mode: raw.mode, membership: raw.membership.trim() }
}
function deviceRule(r) {
  if (!r?.device || !['rare', 'goods', 'business'].includes(r.kind) ||
      !r.payer?.trim() || !r.price?.trim()) return ''
  const { mode, membership } = r.device
  if (mode === 'bundle' && !membership) return ''
  return JSON.stringify([r.kind, mode, r.payer.trim(), r.price.trim(), membership])
}
function readDeviceRule(key) {
  let parts
  try {
    parts = typeof key === 'string' && key.length <= 24000 && JSON.parse(key)
  } catch {
    throw Error('设备收费依据无效。')
  }
  if (!Array.isArray(parts) || parts.length !== 5) throw Error('设备收费依据无效。')
  const [kind, mode, payer, price, membership] = parts
  const device = readDeviceConfig({ mode, membership })
  if (![payer, price].every(v => typeof v === 'string' && v.length <= 1800) ||
      key !== deviceRule({ kind, payer, price, device }))
    throw Error('请核实硬件、会员和付款方的原始收费条件。')
  return { kind, mode, payer, price, membership }
}

const platformModels = {
  undecided: '待确认', commission: '成交佣金', subscription: '会员订阅', ads: '广告收入', fixed: '固定服务费',
}
const platformRoles = { seller: '卖家', buyer: '买家', advertiser: '广告主', other: '其他付费方' }
function isSubscription(r) {
  return r?.kind === 'subscription' || (r?.kind === 'platform' && r.platform?.model === 'subscription')
}
function readPlatformConfig(value) {
  const { model, role, rate, shared } = value || {}
  if (typeof model !== 'string' || !Object.hasOwn(platformModels, model) ||
      typeof role !== 'string' || !Object.hasOwn(platformRoles, role) || typeof shared !== 'boolean')
    throw Error('请核对平台收费方式、付款角色与共享容量。')
  if ((model === 'ads') !== (role === 'advertiser'))
    throw Error('广告收入应由广告主付费，请核对付款角色。')
  if (model === 'commission') {
    if (!Number.isFinite(rate) || rate <= 0 || rate > 100 || Math.round(rate * 100) / 100 !== rate)
      throw Error('佣金比例应大于 0 且不超过 100%，最多两位小数。')
    return { model, role, rate, shared }
  }
  if (rate != null) throw Error('只有成交佣金需要填写佣金比例。')
  return { model, role, shared }
}
// Each receipt keeps the terms under which it was earned. Capacity is a
// resource constraint and may be reviewed without changing the revenue basis.
function platformRule(r) {
  if (r?.kind !== 'platform' || !r.platform || r.platform.model === 'undecided' || !r.payer?.trim()) return ''
  const { model, role, rate = 0 } = r.platform
  return JSON.stringify([model, role, rate, r.payer?.trim() || '', r.price?.trim() || ''])
}
function readPlatformRule(key) {
  let terms
  try {
    terms = typeof key === 'string' && key.length <= 22000 && JSON.parse(key)
  } catch {
    throw Error('平台收费依据无效。')
  }
  if (!Array.isArray(terms) || terms.length !== 5) throw Error('平台收费依据无效。')
  const [model, role, rate, payer, price] = terms
  const platform = readPlatformConfig({ model, role, shared: false, ...(model === 'commission' && { rate }) })
  if (![payer, price].every(x => typeof x === 'string' && x.length <= 1800) ||
      key !== platformRule({ kind: 'platform', platform, payer, price }))
    throw Error('请核对平台付款方、收费方式和金额。')
  return { ...platform, payer, price }
}
function serviceRule(r) {
  if (r?.subject !== 'service' || r.kind !== 'business') return ''
  return JSON.stringify([r.payer?.trim() || '', r.price?.trim() || ''])
}
function sharedService(r) {
  return r.subject === 'service' && r.kind === 'business' && !r.separateTeams
}
function scopeBilling(r, batches) {
  if (r?.subject === 'service') {
    const rule = serviceRule(r)
    if (rule || r.kind === 'public') return batches.filter(b=>rule && b.serviceRule === rule)
    batches = batches.filter(b=>!b.serviceRule)
  }
  if (r?.enterprise) {
    const rule = enterpriseRule(r)
    return batches.filter(b => rule && b.contract?.rule === rule)
  }
  if (isDeviceStudy(r)) {
    const terms = deviceRule(r)
    return batches.filter(b => terms && b.device?.rule === terms)
  }
  const rule = platformRule(r)
  return batches.filter(b => r?.kind === 'platform' ? b.trade?.rule === rule : !b.trade && !b.device && !b.contract)
}
function platformWindowRows(current, group) {
  return current.batches.filter(b => b.sampleId === group.rows[0].sampleId &&
    b.trade?.rule === group.rows[0].trade?.rule &&
    (group.month ? b.date.startsWith(group.month) : b.date >= group.start && b.date <= group.end))
}

// One row covers one first-order cohort. Repeat purchases are follow-up observations,
// never extra first orders. Amounts are yuan at the boundary, integer cents in sums.
const saleConditions = { regular: '正常价', discount: '促销或补贴', friend: '熟人样本', other: '其他限制' }
const saleCounts = {
  reach: '收到报价',
  paid: '首次付款',
  delivered: '已交付',
  refunded: '交付后全退',
  repeat: '已复购（选填）',
}
const saleAmounts = {
  price: '每单成交价',
  variable: '变动成本合计',
  spend: '获客支出合计',
  fixed: '分摊固定费用',
}
const saleOptional = {
  units: '交付未退商品总量',
  stockouts: '缺货或满额未付款',
  mature: '已到复购观察期',
  partial: '部分退款成功合计',
}
const saleOrigins = {
  newUse: '原来不买',
  switched: '跨品类替代',
  competitor: '同类竞品转入',
  own: '自家旧品转入',
}
const saleSources = { source: '客源', channel: '渠道', proof: '凭据索引' }
const saleKey = (s) => s.normalize('NFKC').replace(/\s/g, '').toLowerCase()
// Existing ledgers remain readable so the user can resolve ambiguous references.
const saleReferenceKey = (s = '') => saleKey(s.replace(/[\s\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}]/gu, ''))
function saleProofCounts(rows) {
  const counts = new Map()
  for (const b of rows) {
    const key = saleReferenceKey(b.proof)
    counts.set(key, (counts.get(key) || 0) + 1)
  }
  return counts
}
function saleReferenceIssue(rows, counts = saleProofCounts(rows)) {
  for (const b of rows) {
    const proof = saleReferenceKey(b.proof)
    if (!proof || !saleReferenceKey(b.source) || !saleReferenceKey(b.channel))
      return '请填写可辨认的客源、渠道和凭据索引。'
    if (counts.get(proof) > 1) return '凭据索引重复，请核对订单范围和不可见字符。'
  }
  return ''
}
const saleCents = (n) => Math.round(n * 100)
// Round nonnegative integer cents without a floating quotient crossing the half-cent boundary.
function averageCents(total, count) {
  const remainder = total % count
  return (total - remainder) / count + Number(remainder * 2 >= count)
}
function saleMoney(cents) {
  const digits = String(Math.abs(cents)).padStart(3, '0')
  return '¥' + (cents < 0 ? '-' : '') + digits.slice(0, -2) + '.' + digits.slice(-2)
}

function readSaleScope(b) {
  const extra = {}
  if (b.oldOrders != null) {
    if (!Number.isInteger(b.oldOrders) || b.oldOrders < 0 || b.oldOrders > 1e6)
      throw Error('同期老款单量应为 0 至 100 万的整数。')
    extra.oldOrders = b.oldOrders
  }
  if (b.scope === undefined) return extra
  const s = b.scope
  if (
    !teamKeys(s, ['index', 'period', 'unit', 'customer']) ||
    ![0, 1, 2].includes(s.index) ||
    ![
      ['period', 32],
      ['unit', 8],
      ['customer', 160],
    ].every(([k, n]) => typeof s[k] === 'string' && s[k].trim() && s[k].length <= n)
  )
    throw Error('试销口径无效，请核实路径、周期、单位和顾客。')
  return { ...extra, scope: { index: s.index, period: s.period, unit: s.unit, customer: s.customer } }
}

function saleDate(value, today) {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value && value <= today
}
function pendingOrders(b) {
  if (b.contract) return Number(!b.delivered && contractCash(b.contract).net > 0)
  return b.paid - b.delivered - (b.cancelled || 0)
}

function validVenueTime(start, end) {
  const clock = (s) => typeof s === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s)
  return clock(start) && clock(end) && start < end
}
function venueSlotName(resource, slot) {
  return resource + ' · ' + (slot.attendedOn || slot.scheduledOn || slot.date) + ' ' + slot.startTime + '–' + slot.endTime
}

// Payment and check-in are separate events. Older records without a session
// remain readable but cannot establish attendance, even if their totals match.
function readAttendance(row, item, today) {
  if (item.resource != null || item.scheduledOn != null || item.startTime != null || item.endTime != null) {
    const { resource, scheduledOn, startTime, endTime } = item
    if (typeof resource !== 'string' || !saleReferenceKey(resource) || resource.length > 80)
      throw Error('请填写共用场地与分区，限 80 字。')
    if (!saleDate(scheduledOn, '9999-12-31') || scheduledOn < row.date)
      throw Error('请填写有效预约日，不能早于付款或登记日。')
    if (!validVenueTime(startTime, endTime)) throw Error('请按 HH:mm 填写同日时段，结束时间应晚于开始时间。')
    Object.assign(row, { resource: resource.trim(), scheduledOn, startTime, endTime })
    // Never trust a supplied identifier to separate channels using the same space.
    row.session = venueSlotName(row.resource, item)
  } else {
    if (item.session == null && item.attendedOn == null && item.seats == null && item.cancelled == null) return
    if (typeof item.session !== 'string' || !saleReferenceKey(item.session) || item.session.length > 80)
      throw Error('请填写可辨认的场次编号，限 80 字。')
    row.session = item.session.trim()
  }
  row.cancelled = item.cancelled ?? 0
  if (!Number.isInteger(row.cancelled) || row.cancelled < 0 || pendingOrders(row) < 0)
    throw Error('到场前全退须为非负整数，不能超过付款后未到场的订单数。')
  if (!row.delivered) {
    if ((item.attendedOn ?? '') !== '' || (item.seats ?? 0) !== 0)
      throw Error('未到场时请留空实际到场日和到场人次。')
    return
  }
  if (!saleDate(item.attendedOn, today) || item.attendedOn < row.date)
    throw Error('实际到场日应在付款日与今天之间。')
  if (!Number.isInteger(item.seats) || item.seats < row.delivered || item.seats > 999999999 ||
      (row.units != null && item.seats < row.units + row.refunded))
    throw Error('实际到场人次应覆盖全部到场订单和未退名额，含到场后全退的参与者。')
  const retained = row.delivered - row.refunded
  if (row.units != null && retained && (!row.refunded || row.units % retained === 0) &&
      item.seats !== row.units / retained * row.delivered)
    throw Error('到场人次与到场未退名额不符。不同团体人数请分批登记，退票按同一团体人数核对。')
  row.attendedOn = item.attendedOn
  row.seats = item.seats
}

function readBatches(rows = []) {
  if (!Array.isArray(rows) || rows.length > 1000) throw Error('每个方案最多记录 1000 个批次。')
  if (!rows.length) return []
  const contracts = new Set()
  const ids = new Set(),
    proofs = new Set(),
    names = new Map()
  const today = new Date().toLocaleDateString('sv-SE')
  return rows.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw Error('批次格式有误。')
    const { id, date, sampleId, sampleName, bias, independent } = item
    const key = (x) => typeof x === 'string' && /^[a-zA-Z0-9_-]{5,64}$/.test(x)
    if (!key(id) || ids.has(id)) throw Error('批次编号无效或重复。')
    ids.add(id)
    if (!saleDate(date, today)) throw Error('填写已发生的有效试销日期。')
    if (
      !(sampleId === '' && sampleName === '') &&
      !(key(sampleId) && typeof sampleName === 'string' && sampleName.trim() && sampleName.length <= 240)
    )
      throw Error('请核对样品信息。')
    if (names.has(sampleId) && names.get(sampleId) !== sampleName) throw Error('同一个样品编号对应多个名称。')
    names.set(sampleId, sampleName)
    if (typeof bias !== 'string' || !Object.hasOwn(saleConditions, bias) || typeof independent !== 'boolean')
      throw Error('请核对样本条件。')
    const row = { id, date, sampleId, sampleName, bias, independent }
    for (const [k, label] of Object.entries(saleSources)) {
      const max = k === 'channel' ? 160 : 120
      if (typeof item[k] !== 'string' || !item[k].trim() || item[k].length > max)
        throw Error('请填写' + label + '，限 ' + max + ' 字。')
      row[k] = item[k].trim()
    }
    if (item.serviceRule !== undefined) {
      const pair = typeof item.serviceRule === 'string' && item.serviceRule.length <= 24000 && JSON.parse(item.serviceRule)
      if (!Array.isArray(pair) || pair.length!==2 || !pair.every(v=>typeof v==='string' && v.length<=1800) ||
          item.serviceRule!==serviceRule({subject:'service',kind:'business',payer:pair[0],price:pair[1]}))
        throw Error('请核对服务采购的结算条件。')
      row.serviceRule = item.serviceRule
    }
    if (item.contract !== undefined) {
      if (item.device || item.trade || item.session) throw Error('合同不能同时登记其他交付类型。')
      const c = row.contract = readContract(item.contract, date, today)
      const k = JSON.stringify([row.source, c.number, c.module].map(saleReferenceKey))
      if (contracts.has(k)) throw Error('同一企业、合同和模块只能登记一次。分期请在原记录添加款项。')
      contracts.add(k)
      item = { ...row, variable: item.variable, spend: item.spend, fixed: item.fixed,
        scope: item.scope, oldOrders: item.oldOrders, ...contractCounts(c) }
    }
    const proof = row.contract ? saleReferenceKey(row.proof) : saleKey(row.proof)
    if (proofs.has(proof)) throw Error('凭据索引重复。同一账单的不同批次请注明各自的订单范围。')
    proofs.add(proof)
    for (const [k, label] of Object.entries(saleCounts)) {
      const n = item[k]
      if (!(k === 'repeat' && n === null) && (!Number.isInteger(n) || n < 0 || n > 999999999))
        throw Error(label + '应为非负整数。')
      row[k] = n
    }
    if (
      !row.reach ||
      row.reach < row.paid ||
      (!row.contract && row.paid < row.delivered) ||
      row.delivered < row.refunded ||
      row.repeat > row.delivered - row.refunded
    )
      throw Error('至少触达 1 人。付款、交付人数不能超过上一步，复购不能超过交付未退人数。')
    for (const [k, label] of Object.entries(saleAmounts)) {
      const n = item[k]
      if (
        typeof n !== 'number' ||
        !Number.isFinite(n) ||
        n < 0 ||
        n > 999999999 ||
        n !== saleCents(n) / 100 ||
        (k === 'price' && !n)
      )
        throw Error('请核对' + label + '，单价须大于零，金额最多两位小数。')
      row[k] = n
    }
    let known = 0
    for (const k of Object.keys(saleOrigins)) {
      if (item[k] === undefined || item[k] === null) continue
      if (!Number.isInteger(item[k]) || item[k] < 0 || item[k] > 999999999)
        throw Error('购买来源人数应为非负整数。')
      known += item[k]
      row[k] = item[k]
    }
    if (known > row.delivered - row.refunded)
      throw Error('购买来源合计不能超过交付未退人数，每人只选一个原有做法。')
    const retained = row.delivered - row.refunded
    for (const k of Object.keys(saleOptional)) {
      const value = item[k]
      if (value == null) continue
      if (
        !Number.isFinite(value) ||
        value < 0 ||
        value > 999999999 ||
        (k === 'partial' ? value !== saleCents(value) / 100 : !Number.isInteger(value))
      )
        throw Error('请核对' + saleOptional[k] + '，金额最多两位小数，人数和商品量必须为非负整数。')
      row[k] = value
    }
    if (row.stockouts > row.reach - row.paid) throw Error('因缺货未付款人数不能超过收到报价但未付款的人数。')
    if (row.units != null && (row.units < retained || (!retained && row.units)))
      throw Error('交付未退商品量应覆盖每笔保留订单，没有保留订单时应为零。')
    if (row.mature != null && (row.mature > retained || row.repeat > row.mature))
      throw Error('复购人数不能超过已到期人数，已到期人数不能超过交付未退人数。')
    if (row.partial && saleCents(row.partial) > (saleCents(row.price) - 1) * retained)
      throw Error('部分退款只计交付后仍有实收的订单，每单至少保留 1 分，全退订单请单列。')
    if (item.device !== undefined) readDeviceBatch(row, item, today)
    else if (item.trade !== undefined) readTrade(row, item, today)
    else readAttendance(row, item, today)
    if (['activatedOn', 'passUses', 'redemptions', 'expiredUses'].some((k) => item[k] != null && item[k] !== '')) {
      if (!row.resource) throw Error('卡种信息须关联空间预约时段。')
      readVenuePass(row, item, today)
    }
    Object.assign(row, readSaleScope(item))
    if (!saleTotals([row]).valid) throw Error('金额合计超出精确到分的范围，请拆分批次。')
    return row
  })
}

function salePriceKey(b) {
  if (b.contract) return b.contract.rule
  return b.trade?.model === 'commission' ? b.trade.rule : b.price
}
function saleRevenue(b) {
  if (b.contract) return b.delivered ? contractCash(b.contract).net : 0
  const net = saleCents(b.price) * (b.delivered - b.refunded) - saleCents(b.partial ?? 0)
  return b.trade?.model === 'commission' ? commissionCents(net, b.trade.rate) : net
}

function saleTotals(rows) {
  let orders = 0,
    retained = 0,
    buyers = 0,
    revenue = 0,
    variable = 0,
    spend = 0,
    fixed = 0,
    safeGross = true
  for (const b of rows) {
    orders += b.delivered
    retained += b.delivered - b.refunded
    buyers += b.paid - (b.cancelled || 0)
    const gross = saleCents(b.price) * (b.trade?.model === 'commission' ? b.delivered : b.delivered - b.refunded)
    if (!Number.isSafeInteger(gross)) safeGross = false
    revenue += saleRevenue(b)
    variable += saleCents(b.variable)
    spend += saleCents(b.spend)
    fixed += saleCents(b.fixed)
  }
  const balance = revenue - variable - spend - fixed
  const valid = safeGross && [revenue, variable, spend, fixed, balance].every(Number.isSafeInteger)
  return { orders, retained, buyers, revenue, variable, spend, fixed, balance, valid }
}

// Keep exact batch identity. Identical rounded averages can hide refunds,
// a new channel, a different price or an entirely different set of orders.
function saleBinding(rows) {
  return JSON.stringify(rows, (_, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((k) => [k, value[k]]),
        )
      : value,
  )
}

// Sessions belong to the current accepted version. Venue identity is derived
// from the shared resource and occupied slot, never a payment channel.
function deliverySessions(subject, rows) {
  const venue = subject === 'venue'
  if (!venue && subject !== 'event') return null
  const sessions = new Map()
  function add(name, resource, slot, order) {
    const key = saleReferenceKey(name)
    if (!sessions.has(key)) {
      const session = { name, seats: 0, rows: [] }
      if (venue) Object.assign(session, {
        resource, date: slot.attendedOn || slot.scheduledOn, startTime: slot.startTime, endTime: slot.endTime,
      })
      sessions.set(key, session)
    }
    const session = sessions.get(key)
    if (order) session.rows.push(order)
    if (!slot.attendedOn) return
    if (session.date && session.date !== slot.attendedOn)
      return '场次「' + session.name + '」的到场日期不一致，请核实改期或分场记录。'
    session.date = slot.attendedOn
    session.seats += slot.seats
  }
  for (const b of rows) {
    if (venue && (!b.resource || !b.session))
      return { issue: '请补录空间分区、预约时段、实际到访日与人次，不能用付款日代替到访日。' }
    if (!b.session) return { issue: '请补录活动场次编号、实际到场日与人次，不能用付款日代替到场日。' }
    if (b.delivered && (!b.attendedOn || !b.seats)) return { issue: '请按签到凭据补录实际到场日与人次。' }
    const issue = add(b.session, b.resource, b, b)
    if (issue) return { issue }
    // Subsequent redemptions occupy seats but do not sell the card again.
    for (const visit of b.redemptions || []) add(venueSlotName(b.resource, visit), b.resource, visit)
  }
  return { sessions }
}

// Sweep half-open intervals. A departure at 14:00 frees the seat for a
// 14:00 arrival. A long reservation can overlap two disjoint shorter ones.
function venuePeaks(sessions) {
  const days = new Map()
  for (const { resource, date, startTime, endTime, seats } of sessions.values()) {
    if (!seats) continue
    const key = saleReferenceKey(resource) + '/' + date
    if (!days.has(key)) days.set(key, { resource, date, changes: new Map() })
    const { changes } = days.get(key)
    changes.set(startTime, (changes.get(startTime) || 0) + seats)
    changes.set(endTime, (changes.get(endTime) || 0) - seats)
  }
  const spans = []
  for (const { resource, date, changes } of days.values()) {
    let seats = 0, startTime
    for (const endTime of [...changes.keys()].sort()) {
      if (seats) {
        const span = { resource, date, startTime, endTime, seats }
        spans.push({ ...span, name: venueSlotName(resource, span) })
      }
      seats += changes.get(endTime)
      startTime = endTime
    }
  }
  return spans
}

// A selected reservation scenario is a forecast, not a contractual limit.
function deliveryCapacityNotice(t, current) {
  if (!current?.batches?.length) return ''
  const plan = t?.supply?.scenarios.find((x) => x.id === t.supply.selected)
  if (!plan?.quote.capacity || !supplyCurrent(t, plan)) return ''
  if (current.subject === 'service' && current.kind === 'business') {
    const group = salesGroups(current).find(g => g.aligned)
    if (!group) return ''
    const orders = platformWindowRows(current, group)
      .filter(b => sharedService(current) || saleReferenceKey(b.channel) === saleReferenceKey(group.rows[0].channel))
      .reduce((n,b) => n + b.delivered, 0)
    const limit = supplyCalc(plan.quote, plan).good
    const budget = projectBudgetIssue(current, plan)
    return [orders > limit && '服务容量偏差 · ' + group.period + ' 交付 ' + orders + ' 次，预留可用 ' +
      limit + ' 次。请核对队伍、时段和追加资源。',budget].filter(Boolean).join(' ')
  }
  if (current.kind === 'platform' && current.platform?.shared) {
    const group = salesGroups(current).find(g => g.aligned)
    if (!group) return ''
    const orders = platformWindowRows(current, group).reduce((n, b) => n + b.delivered, 0)
    const limit = supplyCalc(plan.quote, plan).good
    return orders > limit
      ? '跨渠道共享容量偏差 · ' + group.period + ' 各渠道共交付 ' + orders + ' 单，预留可用 ' + limit +
        ' 单，超出 ' + (orders - limit) + ' 单。请核实审核资源与追加费用。'
      : ''
  }
  const sessions = deliverySessions(current.subject, current.batches)?.sessions
  if (!sessions) return ''
  const limit = supplyCalc(plan.quote, plan).good
  const venue = current.subject === 'venue'
  const over = (venue ? venuePeaks(sessions) : [...sessions.values()]).filter((s) => s.seats > limit)
  if (!over.length) return ''
  const peak = over.reduce((a, b) => a.seats >= b.seats ? a : b)
  const heading = venue ? '单时段容量偏差 · 「' + peak.name + '」实际到访 ' :
    '单场容量偏差 · ' + over.length + ' 场超过预留情境的有效容量。' + peak.date + '「' + peak.name + '」实际到场 '
  return heading + peak.seats + ' 人，预留可用 ' + limit +
    ' 席，超出 ' + (peak.seats - limit) + ' 席。请核实场地和追加费用。'
}

// A separate waitlist or a settled cancellation is not another delivery.
function deliverySupplement(b) {
  if (b.trade || b.device) return !b.delivered && b.cancelled > 0 && !pendingOrders(b)
  return !!b.session && !b.delivered &&
    ((b.cancelled > 0 && !pendingOrders(b)) || (!b.paid && b.stockouts === b.reach))
}

// A group can support its own channel. Project exposure includes every current
// batch, even special samples and campaigns with costs but no completed sales.
function ledgerRisk(r, groups) {
  const rows = r?.batches || []
  if (!rows.length) return null
  if (!saleTotals(rows).valid) return { target: 'sales', detail: '试销合计超出精确到分的范围，请分期核对。' }
  if (r.enterprise) {
    const issue = enterpriseRisk(r)
    if (issue) return issue
  }
  if (rows.some((b) => pendingOrders(b)))
    return { target: 'sales', detail: '尚有付款未交付的订单，先核对履约及退款。' }
  if (r.kind === 'platform') {
    const issue = platformRisk(rows)
    if (issue) return { target: 'sales', detail: issue }
  }
  if (isDeviceStudy(r)) {
    const issue = deviceRisk(rows)
    if (issue) return { target: 'sales', detail: issue }
  }
  const attendance = deliverySessions(r.subject, rows)
  if (attendance?.issue) return { target: 'sales', detail: attendance.issue }
  // Count costs even if a waitlist or a cancelled sale has its own receipt.
  // Never offset a loss with profit from another session.
  if (attendance) {
    for (const session of attendance.sessions.values()) {
      if (!session.rows.some(deliverySupplement)) continue
      const normal = session.rows.filter((b) => b.bias === 'regular')
      if (normal.some((b) => b.delivered) && saleTotals(normal).balance <= 0)
        return { target: 'cost', detail: '本场含候补、退票支出后未获正结余，请复核场次成本。' }
    }
  }
  for (const b of rows) {
    const balance = saleTotals([b]).balance
    if ((b.trade || b.device) && deliverySupplement(b) && balance === 0) continue
    if (attendance && deliverySupplement(b)) {
      const session = attendance.sessions.get(saleReferenceKey(b.session))
      if (!balance && (b.cancelled || session.seats)) continue
      if (b.bias === 'regular' && session.rows.some((x) => x.bias === 'regular' && x.delivered)) continue
    }
    if (b.stockouts && !b.paid)
      return {
        target: 'supply',
        detail: '本批缺货或满额且零成交，补足供给后再验证付款意愿。' +
          (balance < 0 ? '本批已产生支出，请一并核对损失。' : ''),
      }
    if (!b.delivered && balance < 0)
      return { target: 'cost', detail: '有批次零交付仍产生支出，先核对获客与备货损失。' }
    if (!b.paid && b.reach)
      return { target: 'sales', detail: '有批次真实触达后没有购买，先核对拒绝原因、报价和客群。' }
    if (b.delivered && b.delivered === b.refunded)
      return { target: 'sales', detail: '有交付后全部退款的批次，先核对退款与履约。' }
    if (b.delivered && balance <= 0 && b.bias === 'regular')
      return { target: 'cost', detail: '本版有正常价交付批次未获正结余，先复核成本与周期' }
    if (balance < 0) return { target: 'cost', detail: '特殊样本存在亏损，先核对试销预算与项目总支出。' }
  }
  // The cost audit counts orders. For a venue use the actual visit window
  // across shared resources, for an event only the attended sessions.
  const limit = Number(r.cost?.capacity)
  if (!r.enterprise && r.cost?.capacity !== '' && Number.isFinite(limit)) {
    const match = (groups || salesGroups(r)).find((g) => g.aligned)
    if (match) {
      const { sampleId, channel } = match.rows[0]
      const key = saleReferenceKey(channel)
      const shared = (field) => new Set(match.rows.filter((b) => b.delivered).map((b) => saleReferenceKey(b[field])))
      const sessions = r.subject === 'event' && shared('session')
      const resources = r.subject === 'venue' && shared('resource')
      const sharedCapacity = r.kind === 'platform' && r.platform?.shared
      const same = sharedCapacity ? platformWindowRows(r, match) : rows.filter((b) => {
        if (b.sampleId !== sampleId || b.device?.kind === 'membership') return false
        if (sessions) return sessions.has(saleReferenceKey(b.session))
        if (resources) {
          if (!b.delivered || !resources.has(saleReferenceKey(b.resource))) return false
          return b.attendedOn >= match.firstVisit && b.attendedOn <= match.lastVisit
        }
        if (!sharedService(r) && saleReferenceKey(b.channel) !== key) return false
        return match.month ? b.date.startsWith(match.month) : b.date >= match.start && b.date <= match.end
      })
      const total = same.reduce((n, b) => n + b.delivered, 0)
      if (total > limit && total > match.total.orders) {
        const scope = sharedService(r) ? '同期服务采购各渠道' : sharedCapacity ? '跨渠道共享容量 · 同期各渠道' :
          sessions ? '核账场次各渠道' : resources ? '同期同一空间各渠道' : '同期同渠道'
        return { target: 'cost', detail: scope + '含其他价格和特殊样本共交付 ' + total + ' 单，超过可交付上限 ' + limit + ' 单。' }
      }
    }
  }
  return null
}

function salesGroups(r) {
  const groups = new Map()
  const batches = r?.batches || []
  const proofCounts = r?.proofCounts || saleProofCounts(batches)
  for (const b of scopeBilling(r, batches)) {
    // Membership contributes to project revenue, never to production or hardware evidence.
    if (b.bias !== 'regular' || b.device?.kind === 'membership' || (r.enterprise && !contractMatches(b, r.enterprise))) continue
    const k = JSON.stringify([b.sampleId, saleReferenceKey(b.channel), salePriceKey(b)])
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k).push(b)
  }
  const entries = Array.from(groups.values(), (rows) => {
    const dates = rows.map((b) => b.contract ? contractCompletion(b) : b.date).sort(),
      start = dates[0],
      end = dates.at(-1)
    const period = start === end ? start : start + ' 至 ' + end
    const delivered = rows.filter((b) => b.independent && b.delivered > b.refunded)
    const independent = saleReferenceIssue(delivered, proofCounts)
      ? 0
      : r.enterprise ? new Set(delivered.map(b => saleReferenceKey(b.source))).size
      : new Set(delivered.map((b) => (b.trade?.handoverOn || b.attendedOn || b.date) + '/' + saleReferenceKey(b.source))).size
    const total = saleTotals(rows)
    if (r.enterprise) total.buyers = new Set(rows.filter(b => b.paid).map(b => saleReferenceKey(b.source))).size
    const { orders, revenue, buyers, variable, spend, fixed } = total
    const ready =
      total.valid &&
      orders > 0 &&
      orders <= 999999999 &&
      buyers <= 999999999 &&
      Math.max(averageCents(variable, orders), fixed, spend) <= 99999999900
    const cost = ready
      ? {
          revenue: averageCents(revenue, orders) / 100,
          variable: averageCents(variable, orders) / 100,
          spend: spend / 100,
          fixed: fixed / 100,
          orders,
          buyers,
        }
      : null
    const month = r.period?.trim().match(/^(\d{4})\s*(?:年|-)\s*(\d{1,2})\s*月?$/)
    const samePeriod =
      r.period === period ||
      (month &&
        start.slice(0, 7) === end.slice(0, 7) &&
        start.slice(0, 7) === month[1] + '-' + month[2].padStart(2, '0'))
    // A legacy "actual" flag only attests to the old cost fields. Require
    // fresh confirmation when they cannot recover the exact gross and cost.
    const legacyExact =
      !r.actual ||
      (cost &&
        !rows.some((b) => b.refunded || b.partial) &&
        saleCents(cost.revenue) * orders === revenue &&
        saleCents(cost.variable) * orders === variable)
    const aligned =
      !!cost &&
      !!samePeriod &&
      (r.saleBinding === undefined ? legacyExact : r.saleBinding === saleBinding(rows)) &&
      Object.entries(cost).every(([k, n]) => r.cost?.[k] !== '' && Number(r.cost?.[k]) === n)
    const visits = r.subject === 'event' || r.subject === 'venue'
    const deliveries = visits || r.kind === 'platform' || r.device ? rows.filter((b) => !deliverySupplement(b)) : rows
    const datesInUse = new Set()
    for (const b of delivered) {
      if (b.contract) {
        // One completion per independent customer. Initial acceptance and instalments are not new deployments.
        const last = contractCompletion(b)
        if (last) datesInUse.add(last)
        continue
      }
      const date = b.device ? b.device.syncedOn : r.kind === 'platform' ? b.trade?.handoverOn : visits ? b.attendedOn : b.date
      if (date) datesInUse.add(date)
      for (const visit of b.redemptions || []) datesInUse.add(visit.attendedOn)
    }
    const visitDays = [...datesInUse].sort()
    const repeatable =
      independent >= 2 &&
      deliveries.every(
        (b) => b.independent && b.delivered > b.refunded && !pendingOrders(b) && saleTotals([b]).balance > 0,
      )
    return {
      rows,
      period,
      start,
      end,
      month: month && start.slice(0, 7),
      independent,
      total,
      cost,
      aligned,
      repeatable,
      deliveryDays: visitDays.length,
      firstVisit: visitDays[0],
      lastVisit: visitDays.at(-1),
    }
  })
  // A hand-entered or legacy estimate may coincide with multiple groups.
  if (entries.filter((g) => g.aligned).length > 1) for (const group of entries) group.aligned = false
  return entries
}

// A study can be opened from the lab, a saved project or a standalone backup.
// Only the latest sample of the active specification can support scaling.
function salesPlan(r) {
  if (!r?.uid) return
  if (typeof temp !== 'undefined' && temp.review === r.uid) return temp
  if (typeof projects !== 'undefined') return projects.find((p) => p.temp.review === r.uid)?.temp
}
function currentSaleSample(t) {
  const latest = latestSample(t)
  return latest && sampleVerdict(latest) === 'pass' ? latest : null
}
function scopedSales(r, t, type) {
  if (!r?.batches?.length) return r
  // A detached study (e.g. a research-only backup) has no sample to verify a binding against.
  const sample = t?.spec && currentSaleSample(t)
  const versionRows = r.batches.filter((b) =>
    t?.spec
      ? sample && b.sampleId === sample.id && b.sampleName === sample.name && b.date >= sample.date
      : !b.sampleId,
  )
  const batches = scopeBilling(r, versionRows)
  if (!batches.length)
    return {
      ...r,
      batches,
      actual: false,
      saleRestriction: !versionRows.length
        ? '尚无当前验收样品的有效批次。历史试销和原测算仅供参照，请按当前版本重新核账。'
        : r.enterprise && versionRows.some(b => !b.contract)
          ? '旧批次缺少合同范围和分站点验收，暂不计入。请核实原始凭据并逐笔补录。'
        : isDeviceStudy(r) && versionRows.some(b => !b.device)
          ? '旧批次未确认设备收费规则。请按原始凭据逐批编辑，核实收入类型、激活与首次同步后重新核账。'
        : r.kind === 'platform' && versionRows.some(b => !b.trade)
          ? '旧批次未确认平台收费规则。请按原始凭据编辑批次，核实金额、双边撮合与交接后重新核账。'
          : '收费规则已变更，原付款方与旧规则账单仅供参照。请录入当前收费规则的交易并重新核账。',
    }
  if (!t?.spec) return { ...r, batches }
  // Keep provisional sales for costing. Only a deliverable version supports scaling.
  // Older studies may not specify the product type, but still name the sample stage.
  if (!type && typeof temp !== 'undefined' && temp === t && typeof brief !== 'undefined') type = brief?.t
  if (!type && typeof projects !== 'undefined') type = projects.find((p) => p.temp === t)?.brief?.t
  const subject = type || r.subject || ['event', 'venue'].find((k) => sample.stage && sample.stage === deliveryProfiles[k]?.stage)
  const profile = deliveryProfiles[subject]
  const stages = profile
    ? [profile.pilot || profile.stage]
    : subject
      ? physicalStages
      : [...physicalStages, ...Object.values(deliveryProfiles).map((p) => p.pilot || p.stage)]
  const expected = profile?.pilot || profile?.stage || '功能样或相应交付版本'
  const saleRestriction = stages.includes(sample.stage)
    ? ''
    : `当前为${sample.stage}，仅供试销核算。评估扩量前，请验收${expected}并记录对应批次。`
  // A proof must be unique across the original ledger, including archived samples.
  const scope = { ...r, subject, batches, proofCounts: r.proofCounts || saleProofCounts(r.batches) }
  if (r.enterprise) scope.sharedContracts = r.batches.filter(b => b.contract)
  if (t.commercial && !saleRestriction) scope.trialPeriods = trialPeriods(scope, t)
  scope.saleRestriction = saleRestriction || scope.trialPeriods?.restriction || ''
  return scope
}

function salesEvidence(r) {
  const rows = r.batches || []
  const paid = rows.some((b) => b.paid && b.device?.kind !== 'membership' && b.delivered > b.refunded)
  const sold = rows.some((b) => pendingOrders(b))
  const groups = salesGroups(r)
  const matched = groups.find((g) => g.aligned)
  const ledgerIssue = ledgerRisk(r, groups)
  const risk = ledgerIssue?.detail || r.saleRestriction || ''
  const confirmed = !!r.actual && (!rows.length || !!matched)
  const complete = !risk && !!matched?.rows[0].sampleId && matched.repeatable
  const summary =
    risk ||
    (!rows.length
      ? '请按独立批次补录试销，自报多批交付只作线索。'
      : !rows.some((b) => b.sampleId)
        ? '未绑定样品的试销可核算收入和成本。评估扩量前，请先验收样品或对应试点，再核实对应批次。'
        : !groups.length
          ? '只有特殊样本，需补正常价交付。'
          : !groups.some((g) => g.independent >= 2)
            ? saleReferenceIssue(rows, r.proofCounts) ||
              (r.enterprise ? '同一合同范围和渠道至少需要两家独立采购企业，分仓和分期收款不增加企业数。' : r.platform?.model === 'commission'
                ? '同一样品、同一渠道、同一佣金规则至少需要两批独立客源的正常价交接。同日同客源按一批核对。'
                : '同一样品、同一渠道、同一价格至少需要两批独立客源的正常价交付。同日同客源按一批核对。')
            : !groups.some((g) => g.repeatable)
              ? '请复核独立客源、未交付、全退或未获正结余的批次。'
              : !complete
                ? '核对试销与实账的周期、实收、订单和支出。周期填下方日期范围或对应月份，也可从试销带入测算。'
                : !confirmed
                  ? '测算数值匹配，尚未确认当前批次。请核对总额后在成本测算中确认实账。'
                  : '已匹配独立试销批次。还需核实付款方、产能和同期实账。')
  // Independent buyers can share a date. Only the reconciled group establishes the delivery window.
  const crossDay = matched?.deliveryDays > 1
  return { paid, sold, complete, confirmed, summary, risk, ledgerIssue, group: matched, crossDay }
}

function salesStatus(r, j = judge(r || { ev: [] }), trading = false, connected = false) {
  if (r?.kind === 'public') return {label:'按服务单核实',detail:'核对实际履约与回访。',done:false,blocked:false}
  if (j.noncommercial) return { label: '按使用目标评估', detail: j.items[2].why, done: false, blocked: false }
  if (r?.enterprise && !enterpriseRule(r)) return {
    label: '合同条件待确认', target: 'research', title: '确认企业合同条件', done: false, blocked: false,
    detail: '请在验证条件中确认使用者、采购、预算、签收和付款责任，以及交付范围、报价与结算规则。',
  }
  if ((r ? isDeviceStudy(r) : connected) && !deviceRule(r)) return {
    label: '设备收费待确认', target: 'research', title: '确认设备收费规则', done: false, blocked: false,
    detail: '请在验证条件中确认付款方、硬件价格和会员收费条件，再登记设备与会员交易。',
  }
  if ((r ? r.kind === 'platform' : trading) && !platformRule(r)) return {
    label: '平台收费待确认', target: 'research', title: '确认平台收费规则', done: false, blocked: false,
    detail: '请在验证条件中确认平台收费方式、付费角色、付款方与价格，再登记平台交易。',
  }
  const blocked =
    !!j.sales.risk ||
    j.items.some((x) => x.tag === '有反证') ||
    j.cost.conflict ||
    j.cost.loss ||
    j.cost.low ||
    j.cost.over
  const done = j.items.every((x) => x.tag === '有支持')
  // The workbench and G4/G6 link to the form that can resolve the same evidence gap.
  function action() {
    const { ledgerIssue, complete, confirmed } = j.sales
    if (ledgerIssue) {
      // A provisional version's bill must be checked before switching to the next version.
      const target = r.saleRestriction && ledgerIssue.target === 'cost' ? 'sales' : ledgerIssue.target
      const title = { sales: '先复核试销台账', supply: '先补足交付能力', cost: '先修补成本与交付' }[target]
      return { target, title, detail: ledgerIssue.detail }
    }
    if (j.items[0].tag === '有反证')
      return { target: 'research', title: '暂停当前需求假设', detail: j.items[0].why }
    if (j.items[1].tag === '有反证')
      return { target: 'research', title: '修补方案，复查弃用', detail: j.items[1].why }
    if (blocked) return { target: r?.saleRestriction ? 'sales' : 'cost', title: j.resource, detail: j.why }
    if (complete && !r.payer?.trim())
      return {
        target: 'research',
        title: '补充付款与决策方',
        detail: '在验证条件中填写实际付款方，区分使用者、采购人和验收人。',
      }
    if (j.needsKind) return { target: 'research', title: j.resource, detail: j.items[2].why }
    if (complete && !done)
      return {
        target: 'cost',
        title: '核对成本并确认实账',
        detail: confirmed ? '在成本测算中核实同期可交付上限和账目来源。' : j.sales.summary,
      }
    return { target: 'sales', title: '继续小试，核对交付与成本', detail: j.items[2].why }
  }
  return {
    label: done
      ? '已核对多批交付'
      : blocked
        ? '暂停扩量'
        : r?.batches?.length
          ? r.batches.length + ' 批待复核'
          : '待试销',
    ...action(),
    done,
    blocked,
  }
}

function saleLabel(b) {
  return [b.sampleName || '未绑定样品', b.contract && contractKinds[b.contract.kind], b.trade && tradeLabel(b.trade.rule), b.device && deviceKinds[b.device.kind],
    b.trade?.model !== 'commission' && saleMoney(saleCents(b.price))].filter(Boolean).join(' · ')
}
function buyerOrigins(rows) {
  let unknown = rows.reduce((sum, x) => sum + x.delivered - x.refunded, 0)
  const parts = []
  for (const [k, label] of Object.entries(saleOrigins)) {
    if (!rows.some((x) => x[k] != null)) continue
    const value = rows.reduce((sum, x) => sum + (x[k] ?? 0), 0)
    unknown -= value
    parts.push(label + ' ' + value + ' 人')
  }
  return parts.length ? [...parts, '未核实 ' + unknown + ' 人'].join(' · ') : ''
}
function saleSummary(b, r) {
  if (b.contract) return contractSummary(b)
  if (isDeviceStudy(r) && !b.device)
    return [b.date + ' · ' + b.source + ' · ' + b.channel, '未核实设备收费和履约 · 凭据 ' + b.proof]
  if (r?.kind === 'platform' && !b.trade)
    return [b.date + ' · ' + b.source + ' · ' + b.channel, '未核实金额口径 · 凭据 ' + b.proof]
  const total = saleTotals([b])
  const rate = (n, d) => (n == null || !d ? '未测' : ((100 * n) / d).toFixed(1) + '%')
  return [
    ...(b.trade ? tradeSummary(b, total.revenue) : []),
    ...(b.device ? deviceBatchSummary(b) : []),
    b.resource && ('场地与分区 ' + b.resource + ' · 预约日 ' + b.scheduledOn + ' · ' + b.startTime + '–' + b.endTime +
      ' · 到访前全退 ' + b.cancelled + ' 单' + (b.attendedOn ? ' · ' + b.attendedOn + ' 实际到访 ' + b.seats + ' 人次' : ' · 未到访')),
    b.resource && venuePassSummary(b),
    !b.resource && b.session && ('场次 ' + b.session + ' · 到场前全退 ' + b.cancelled + ' 单' +
      (b.attendedOn ? ' · ' + b.attendedOn + ' 实际到场 ' + b.seats + ' 人次' : ' · 未到场')),
    [b.session ? '付款或登记日 ' + b.date : b.date, b.source, b.channel, saleConditions[b.bias], b.independent ? '独立招募' : '客源待核'].join(' · '),
    Object.entries(saleCounts)
      .map(([k, label]) => label.replace('（选填）', '') + ' ' + (b[k] ?? '未追踪'))
      .join(' / '),
    '报价后未付款 ' +
      (b.reach - b.paid) +
      ' 人，因缺货或满额未付款 ' +
      (b.stockouts == null ? '未追踪' : b.stockouts + ' 人') +
      '。其余原因需核实。',
    '报价后交付未退 ' +
      rate(total.retained, b.reach) +
      '　交付后全退 ' +
      rate(b.refunded, b.delivered) +
      (b.mature == null
        ? '　交付未退者复购 未测（到期人数未核）'
        : '　填报已到复购期 ' + b.mature + ' 人，填报到期复购率 ' + rate(b.repeat, b.mature)),
    b.units != null && (b.resource ? (b.passUses ? '首访未退卡数 ' + b.units + ' 张' : '首访未退名额 ' + b.units + ' 人次') :
      (b.session ? '到场未退名额 ' : '交付未退商品总量 ') + b.units + (b.scope?.unit || (b.session ? ' 人次' : ' 件'))),
    b.oldOrders != null && '同期老款实销 ' + b.oldOrders + ' 单',
    b.scope && '完整一期 · ' + b.scope.period + ' · ' + b.scope.customer,
    b.partial != null && b.trade?.model !== 'commission' && '成功部分退款 ' + saleMoney(saleCents(b.partial)) + '（已扣除）',
    '净收入 ' +
      saleMoney(total.revenue) +
      '　变动成本 ' +
      saleMoney(total.variable) +
      '　获客 ' +
      saleMoney(total.spend) +
      '　固定 ' +
      saleMoney(total.fixed) +
      '　结余 ' +
      saleMoney(total.balance),
    buyerOrigins([b]),
    '凭据 ' + b.proof,
  ].filter(Boolean)
}
function deviceRevenueSummary(r) {
  if (!r.batches?.length) return ''
  const totals = []
  for (const [kind, title] of Object.entries(deviceKinds)) {
    const rows = r.batches.filter(b => b.device?.kind === kind)
    if (!rows.length) continue
    const t = saleTotals(rows)
    const refund = rows.reduce((n, b) => n + (b.cancelled + b.refunded) * saleCents(b.price) + saleCents(b.partial ?? 0), 0)
    if (!t.valid || !Number.isSafeInteger(refund)) return '分项金额超限'
    totals.push(title + '净收入 ' + saleMoney(t.revenue) + '，已退 ' + saleMoney(refund) +
      '，含支持在内的支出 ' + saleMoney(t.variable + t.spend + t.fixed) + '，结余 ' + saleMoney(t.balance))
  }
  return totals.join(' · ')
}
function ledgerSummary(r) {
  if (!r?.batches?.length) return ''
  const amount = saleTotals(r.batches)
  return (
    '当前样品全批次（含特殊样本） · ' +
    r.batches.length +
    ' 批 · ' +
    (amount.valid
      ? '净收入 ' + saleMoney(amount.revenue) + ' · 累计结余 ' + saleMoney(amount.balance)
      : '合计金额超限') +
    (r.device ? ' · ' + deviceRevenueSummary(r) : r.enterprise ? ' · ' + enterpriseSummary(r.batches) : '')
  )
}
// An archived batch can still need service, but it cannot support the current version.
function saleFollowUp(r, current) {
  let first = '', previous = 0, unbound = 0, remaining = 0, unboundUses = 0, disputes = 0, former = 0
  for (const b of r?.batches || []) {
    if (current.batches.includes(b)) continue
    const pending = pendingOrders(b)
    const unused = b.passUses ? venuePassBalance(b).remaining : 0
    if (!pending && !unused && !b.trade?.disputes) continue
    first ||= b.id
    disputes += b.trade?.disputes || 0
    if ((b.serviceRule && b.serviceRule !== serviceRule(r)) || (b.trade && b.trade.rule !== platformRule(r)) || (b.device && b.device.rule !== deviceRule(r))) former += pending
    else if (b.sampleId) {
      previous += pending
      remaining += unused
    } else {
      unbound += pending
      unboundUses += unused
    }
  }
  if (!first) return
  const pending = [
    previous && `旧版仍有 ${previous} 单已付款未交付`,
    former && `旧收费规则仍有 ${former} 单已付款未交付`,
    disputes && `历史批次仍有 ${disputes} 单未结争议`,
    unbound && `未绑定批次仍有 ${unbound} 单已付款未交付`,
    remaining && `旧版次卡仍有 ${remaining} 次待核销`,
    unboundUses && `未绑定次卡仍有 ${unboundUses} 次待核销`,
  ].filter(Boolean).join('，')
  return { first, message: pending + '。请核对履约和退款，这些订单不计入本版。' }
}
function salesReport(r, t = salesPlan(r)) {
  if (!r?.batches?.length) return ''
  const current = scopedSales(r, t)
  const followUp = saleFollowUp(r, current)
  return [
    '## 试销台账 · 本版',
    salesStatus(current).detail,
    ledgerSummary(current),
    current.kind === 'platform' && platformCoverage(current.batches),
    current.device && deviceCoverage(current.batches),
    followUp?.message,
    deliveryCapacityNotice(t, current),
    current.subject === 'venue' && venuePassNotice(current.batches),
    ...(current.enterprise ? contractNotices(t || {}, r, current) : []),
    current.enterprise ? '按客户、合同与验收站点分别汇总。只有已验收净实收进入收入，运维独立核对续费。' : current.subject === 'venue'
      ? '付款、交付、全退按订单统计，容量按分区与实际到访时段汇总各渠道及次卡核销。到访后全退仍占席。'
      : current.subject === 'event'
        ? '付款、交付、全退按订单统计，团票按实际到场人次占用席位。到场后全退仍计入席位。'
        : '首单一人一单。交付含交付后全退，复购单独追踪。金额单位为元，按用户所填凭据核对。',
    ...r.batches.map((b, i) =>
      [
        '第 ' + (i + 1) + ' 批 · ' + saleLabel(b) + (current.batches.includes(b) ? '' : ' · 历史参照，未计入判断'),
        ...saleSummary(b, r),
      ].join('\n'),
    ),
  ].filter(Boolean).join('\n\n')
}

function saleButton(action, text, id = '', cls = 'linkbtn') {
  return (
    '<button type="button" data-sale="' +
    action +
    '" data-batch="' +
    safe(id) +
    '" class="' +
    cls +
    '">' +
    text +
    '</button>'
  )
}
function platformLedger(r) {
  return r ? r.kind === 'platform' : isTradingPlatform(brief.q, brief.t)
}
function connectedLedger(r) {
  return r ? isDeviceStudy(r) : isConnectedDevice(brief.q, brief.t)
}
function salesPanel(r, current) {
  const rows = r?.batches || []
  const sample = currentSaleSample(temp)
  if (r?.kind === 'public')
    return '<h3>历史收费服务 · 仅复核原单</h3>' + rows.map((b,i) =>
      '<div class="rdRow"><span>第 ' + (i+1) + ' 批 · ' + safe(saleLabel(b)) + ' · ' +
      safe(b.proof) + ' · ' + pendingOrders(b) + ' 单待交付</span>' +
      saleButton('edit','核对原单',b.id) + '</div>').join('')
  const judgement = judge(current || { ev: [] })
  const platform = platformLedger(r)
  const connected = connectedLedger(r)
  const status = salesStatus(current, judgement, platform, connected)
  const confirmed = judgement.sales.confirmed
  const groups = salesGroups(current)
  const rule = platformRule(r)
  const missing = (r?.enterprise && !enterpriseRule(r)) || (platform && !rule) || (connected && !deviceRule(r))
  return `<div class="rdHead"><div><h3>试销台账</h3><p>${safe(status.detail)}</p></div>
    ${missing ? rdButton('research', status.title + ' →') : r?.enterprise && !sample
      ? rdButton('sample', '先验收试点 →') : saleButton('add', r?.enterprise ? '＋ 登记合同' : '＋ 记录试销', '', 'primary')}</div>
    ${missing || (r?.enterprise && !sample) ? '' : salesExtras(r, temp, current)}
    ${current?.batches?.length ? '<p class="saleTotal">' + safe(ledgerSummary(current)) + '</p>' : ''}
    ${temp.spec ? '<p class="rdNote">' + (sample ? '仅采用当前验收通过的样品「' + safe(sample.name) + '」自登记日起的批次。' : '本版尚无通过验收的最新样品，已录批次仅供参照。') + '</p>' : ''}
    ${rule ? '<p class="rdNote">' + safe(tradeHint(rule)) + '</p>' : ''}
    ${connected && !missing ? '<p class="rdNote">' + safe(deviceHint(deviceRule(r))) + '</p>' : ''}
    ${r?.subject === 'service' && r.kind === 'business' ?
      '<p class="rdNote">服务采购按付款方和结算条件分别核账。' +
      (sharedService(r) ? '同一周期默认跨渠道共用容量。' : '各渠道由独立队伍交付。') +
      '可在验证条件中调整。旧批次如未标明条件，请凭原始单据逐批核实后编辑保存。</p>' : ''}
    ${connected && rows.some(b => !b.device) ? '<p class="rdNote">旧批次待核实设备收费规则与履约，请核对原始凭据后逐条编辑补录。</p>' : ''}
    ${platform && rows.some(b => !b.trade) ? '<p class="rdNote">旧批次未确认平台收费规则，暂不计入本版。请按原始凭据核实金额与履约后逐批编辑补录。</p>' : ''}
    ${r?.enterprise ? '<p class="rdNote">同一交付范围和渠道按独立客户核账。实施容量按每组每自然月的站点数跨渠道合计。试用与运维单列。</p>' : `<p class="rdNote">首单按样品、渠道和${r?.platform?.model === 'commission' ? '佣金规则' : '正常成交价'}分组，复购另记。凭据留在本机，不随模型材料发送。改动批次后须重新核账。</p>`}
    ${
      rows.length
        ? `<div class="rdList">${rows
            .map(
              (b, i) => `
      <div class="rdRow"><div class="saleLine"><strong>第 ${i + 1} 批 · ${safe(saleLabel(b))}${current.batches.includes(b) ? '' : ' · 历史参照'}</strong>
      ${pendingOrders(b) ? `<strong class="risk"> · ${pendingOrders(b)} 单待交付</strong>` : ''}
      ${saleSummary(b, r)
        .map((s) => '<p class="rdNote">' + safe(s) + '</p>')
        .join('')}</div>
      <div class="rdActions">${saleButton('edit', '编辑', b.id)}${saleButton('remove', '移除', b.id)}</div></div>`,
            )
            .join('')}</div>`
        : ''
    }
    ${groups
      .map(
        (
          g,
        ) => `<div class="rdSection"><div class="rdHead"><div><strong>${safe(saleLabel(g.rows[0]))} · ${safe(g.rows[0].channel)} · 正常价</strong>
      <p>${g.period}　${g.independent} 批独立交付 · ${g.total.retained} ${platform || current.device || current.enterprise || ['venue', 'event'].includes(current.subject) ? '单' : '人'}交付未退 · ${g.total.valid ? '合计结余 ' + saleMoney(g.total.balance) : '金额超限'}</p>
      <p class="rdNote">${g.aligned ? '已与测算数值匹配。' : !g.cost ? '请核对交付单量与金额。' : ''}
        ${confirmed && g.aligned ? '当前核账组，已保留实账。' : '带入后需核实产能、付款方及实账。'}</p></div>
      ${g.cost && (!g.aligned || (!confirmed && !r.saleBinding)) ? saleButton('cost', confirmed ? '切换核账组' : '带入成本测算', g.rows[0].id, 'outlined') : ''}</div></div>`,
      )
      .join('')}
    <div class="rdActions"><button type="button" data-rd="cost" class="outlined">成本测算 →</button>
      <button type="button" data-rd="supply" class="linkbtn">用试销数据模拟首批资金 →</button>
      <button type="button" data-rd="research" class="linkbtn">核实需求与付款方</button></div>`
}
function saleForm(b) {
  const sample = currentSaleSample(temp)
  const study = linkName(temp)
  if (study?.enterprise || b?.contract) return enterpriseSaleForm(b, study)
  const rule = b?.trade?.rule || platformRule(study)
  const device = b?.device?.rule || deviceRule(study)
  if (connectedLedger(study) && !device) return toast('请先在验证条件中确认设备收费规则。')
  if (platformLedger(study) && !rule) return toast('请先在验证条件中确认平台收费规则。')
  const commission = rule && readPlatformRule(rule).model === 'commission'
  const venue = !rule && (brief.t === 'venue' || !!b?.resource)
  const onsite = !rule && (venue || brief.t === 'event' || !!b?.session)
  const sessions = new Set((linkName(temp)?.batches || [])
    .filter((x) => x.session && x.sampleId === (b?.sampleId ?? sample?.id ?? ''))
    .map((x) => venue ? x.resource : x.session).filter(Boolean))
  const samples = b?.sampleId ? [{ id: b.sampleId, name: b.sampleName }] : sample ? [sample] : []
  const opts = (list, value) =>
    list
      .map(
        ([id, name]) =>
          '<option value="' + safe(id) + '"' + (id === value ? ' selected' : '') + '>' + safe(name) + '</option>',
      )
      .join('')
  const numbers = (labels, unit, money) =>
    Object.entries(labels)
      .map(
        ([k, label]) =>
          `<label>${label}（${unit}）<input type="number" name="${k}" min="${k === 'reach' ? 1 : k === 'price' ? '0.01' : 0}" step="${money ? '0.01' : '1'}" max="999999999" value="${safe(b?.[k])}" ${k === 'repeat' || labels === saleOrigins || Object.hasOwn(saleOptional, k) ? '' : 'required'}></label>`,
      )
      .join('')
  modal(
    b ? '编辑试销批次' : '记录试销批次',
    `<form class="rdForm" id="saleForm">
    <div class="fields"><label>${onsite || rule ? '付款日（未付填登记日）' : '试销日期'}<input type="date" name="date" value="${b?.date || dayR()}" max="${dayR()}" required></label>
    <label>样品<select name="sampleId">${opts([...(b?.sampleId ? [] : [['', '未绑定样品']]), ...samples.map((s) => [s.id, s.name])], b?.sampleId ?? sample?.id ?? '')}</select></label></div>
    ${onsite ? `<p class="rdNote">${venue
      ? '共用座位的渠道、团体和候补填写相同场地与分区。按实际使用的起止时间核对占用。改期保留付款日，未到访时留空实际到访日与人次。'
      : '同一场的各渠道、团票和候补使用同一编号，不同场次请分开。改期时保留原付款日，更新场次和实际签到。未到场请留空到场日与人次。'}</p>
    <div class="fields">${venue ? `<label>场地与分区<input name="resource" list="knownSessions" required maxlength="80" placeholder="如桥西店二层静音区" value="${safe(b?.resource)}"></label>
      <label>预约日<input type="date" name="scheduledOn" required value="${safe(b?.scheduledOn)}"></label>
      <label>开始时间<input type="time" name="startTime" required value="${safe(b?.startTime)}"></label>
      <label>结束时间（同日）<input type="time" name="endTime" required value="${safe(b?.endTime)}"></label>` :
      `<label>场次编号<input name="session" list="knownSessions" required maxlength="80" placeholder="如 5 月 9 日上午 A 厅" value="${safe(b?.session)}"></label>`}
      <datalist id="knownSessions">${[...sessions].map((id) => '<option value="' + safe(id) + '"></option>').join('')}</datalist>
      <label>${venue ? '实际到访日' : '实际到场日'}<input type="date" name="attendedOn" max="${dayR()}" value="${safe(b?.attendedOn)}"></label>
      <label>${venue ? '到访' : '到场'}前全退（单）<input type="number" name="cancelled" min="0" max="999999999" value="${b?.cancelled ?? 0}"></label>
      <label>${venue ? '实际到访人次（含到访后全退）' : '实际到场人次（含到场后全退）'}<input type="number" name="seats" min="0" max="999999999" value="${safe(b?.seats)}"></label></div>` : ''}
    ${venue ? venuePassFields(b) : ''}
    <div class="fields"><label>客源<input name="source" required maxlength="120" placeholder="如园区 A 栋员工" value="${safe(b?.source)}"></label>
    <label>渠道<input name="channel" required maxlength="160" placeholder="如午间快闪店" value="${safe(b?.channel)}"></label></div>
    <label>凭据索引<input name="proof" required maxlength="120" placeholder="订单编号范围或对账单定位，勿含顾客隐私" value="${safe(b?.proof)}"></label>
    <label>样本条件<select name="bias">${opts(Object.entries(saleConditions), b?.bias || 'regular')}</select></label>
    <label class="saleCheck"><input type="checkbox" name="independent" ${b?.independent ? 'checked' : ''}>已核实这批新客与其他批次没有重复</label>
    <p class="rdNote">${onsite ? '按首单统计，交付填实际签到的订单数，团体报名一单可含多人。到场前全退只填已退款的订单，待退款或改期仍需跟进。' : '一人一笔首单。交付含交付后全退，付款未交付请跟进结清。'}按同一窗口记录到期人数及其中正常价再次购买的原客人数，排除促销。未追踪留空。</p>
    <div class="fields">${numbers(saleCounts, onsite || rule ? '单' : '人', false)}
      ${numbers({ stockouts: saleOptional.stockouts + '（选填）' }, '人', false)}</div>
    ${rule ? tradeFields(rule, b) : ''}
    ${device ? deviceFields(device, b) : ''}
    ${rule && b && !b.trade ? '<label class="saleCheck"><input type="checkbox" required>已按原始凭据核实本批次适用当前收费规则，并核对商品成交价或平台单价和退款口径</label>' : ''}
    <div class="fields">${numbers({ mature: saleOptional.mature + '（选填）' }, '人', false)}
      ${numbers({ units: venue ? '首访未退名额（次卡填卡数）' : onsite ? '到场未退名额（选填）' : saleOptional.units + '（选填）' }, venue ? '席或张' : onsite ? '人次' : '件', false)}</div>
    <details><summary>顾客原来的选择（选填）</summary>
      <p class="rdNote">只计交付未退的首单，每人按主要替代对象归入一类。没问过请留空，剩余人数列为未核实。</p>
      <div class="fields">${numbers(saleOrigins, '人', false)}</div></details>
    <p class="rdNote">同一成交价单列。按保留首单扣成功部分退款，待处理或已全退的金额不重复填。成本含退款损耗，获客、固定费用分开记，没有支出填 0。</p>
    <div class="fields">${numbers(rule ? { ...saleAmounts, price: commission ? '每单商品成交价' : '每单平台收费' } : saleAmounts, '元', true)}
    ${numbers({ partial: (commission ? '商品部分退款' : saleOptional.partial) + '（选填）' }, '元', true)}</div>
    ${saleScopeFields(b, temp)}
    <div class="rdError" role="alert"></div><div class="rdActions"><button class="primary" type="submit">保存批次</button>
      ${saleButton('close', '取消')}</div></form>`,
  )
  if (device) {
    const kind = $('saleForm').elements.deviceKind
    kind.onchange = () => {
      const hidden = kind.value === 'membership'
      $('deviceActivation').hidden = hidden
      for (const field of $('deviceActivation').querySelectorAll('input')) field.disabled = hidden
    }
    kind.onchange()
  }
  $('saleForm').onsubmit = (e) => {
    e.preventDefault()
    const form = e.currentTarget
    const data = Object.fromEntries(new FormData(form))
    data.id = b?.id || crypto.randomUUID()
    data.sampleName = samples.find((s) => s.id === data.sampleId)?.name || ''
    if (sample && sample.id === data.sampleId && data.date < sample.date) {
      form.querySelector('.rdError').textContent = '试销日期应在样品登记日（' + sample.date + '）或之后。'
      return
    }
    if (onsite) {
      data.cancelled = Number(data.cancelled)
      data.seats = Number(data.seats)
    }
    if (rule) {
      data.cancelled = Number(data.cancelled)
      data.trade = { rule, handoverOn: data.handoverOn }
      for (const k of Object.keys(tradeCounts)) if (data[k] !== '') data.trade[k] = Number(data[k])
    }
    if (device) {
      data.cancelled = Number(data.cancelled)
      data.device = { rule: device, kind: b?.device?.kind || data.deviceKind, syncedOn: data.syncedOn }
      for (const k of Object.keys(deviceCounts)) if (data[k]) data.device[k] = Number(data[k])
    }
    data.independent = form.elements.independent.checked
    for (const k of [
      ...(venue ? ['passUses', 'expiredUses'] : []),
      ...Object.keys(saleCounts),
      ...Object.keys(saleAmounts),
      ...Object.keys(saleOrigins),
      ...Object.keys(saleOptional),
    ])
      data[k] = data[k] === '' ? null : Number(data[k])
    const rows = linkName(temp)?.batches || []
    let batches
    try {
      const terms = b?.serviceRule || serviceRule(study)
      if (terms) data.serviceRule = terms
      Object.assign(data, captureSaleScope(form, temp))
      batches = readBatches(b ? rows.map((x) => (x.id === b.id ? data : x)) : [...rows, data])
      const key = saleReferenceKey(data.proof)
      const issue = saleReferenceIssue(batches.filter((x) => saleReferenceKey(x.proof) === key))
      if (issue) throw Error(issue)
    } catch (error) {
      form.querySelector('.rdError').textContent = error.message
      return
    }
    saveSales({ batches }, '已保存试销批次')
  }
}
function saleDraft(r, group, switchGroup = false) {
  if (!group?.cost || (r.actual && (!switchGroup || group.aligned))) return null
  const cost = { ...r.cost }
  for (const [k, value] of Object.entries(group.cost)) cost[k] = String(value)
  if (r.period !== group.period) delete cost.capacity
  return {
    cost,
    period: group.period,
    book: (
      '试销台账 · ' +
      group.rows.length +
      ' 批 · ' +
      group.rows[0].channel +
      ' · ' +
      saleLabel(group.rows[0])
    ).slice(0, 240),
    saleBinding: saleBinding(group.rows),
    actual: false,
  }
}
async function saveSales(changes, message) {
  const before = linkName(temp)
  if (changes.batches && before?.actual && saleBinding(before.batches || []) !== saleBinding(changes.batches))
    message += '，原数字保留，请重新核账'
  if (!(await ensureStudy(changes))) {
    const alert = $('mcontent').querySelector('.rdError')
    if (alert) alert.textContent = studyWarning
    return
  }
  $('modal').close()
  drawPlan()
  if (inResearch()) renderR()
  toast(message)
}

if (typeof document !== 'undefined')
  document.addEventListener('click', (e) => {
    const button = e.target.closest('[data-sale]')
    if (!button || button.disabled) return
    const { sale, batch } = button.dataset
    if (sale === 'close') return $('modal').close()
    if (sale === 'add') return saleForm()
    const r = linkName(temp)
    const row = r?.batches?.find((b) => b.id === batch)
    if (!row) return toast('找不到该批次，请刷新后重试。')
    if (sale === 'followUp') {
      if (rdView !== 'sales') switchDevelopment('sales', false)
      const edit = $('rdPanel').querySelector(`[data-sale="edit"][data-batch="${row.id}"]`)
      edit.focus({ preventScroll: true })
      edit.closest('.rdRow').scrollIntoView({ block: 'center' })
      return
    }
    if (sale === 'edit') return saleForm(row)
    if (sale === 'remove') {
      button.textContent = '确认移除？'
      button.dataset.sale = 'confirmRemove'
    } else if (sale === 'confirmRemove') {
      saveSales({ batches: r.batches.filter((b) => b.id !== batch) }, '已移除该批次，原成本记录单独保留')
    } else if (sale === 'cost' || sale === 'confirmCost') {
      const current = scopedSales(r, temp)
      const g = salesGroups(current).find((item) => item.rows[0].id === batch)
      const switching = salesEvidence(current).confirmed
      const draft = saleDraft(current, g, !g?.aligned)
      if (!draft) return toast('请先核对原实账和试销数据。')
      if (sale === 'confirmCost') return saveSales(draft, '已带入情景测算，请核对产能与实账')
      modal(
        switching ? '切换核账组' : '核对试销测算',
        `<div class="rdForm"><strong>${safe(saleLabel(row))} · ${safe(row.channel)} · ${g.period}</strong>
      ${switching ? '<p class="risk">切换会撤销当前实账确认，原批次仍保留。新组需要重新确认实账。</p>' : ''}
      <p>${Object.entries(g.cost)
        .map(([k, n]) => reqNum[k] + ' ' + n)
        .join('　')}</p>
      <p class="rdNote">单均四舍五入至分，结余按批次总额核算。将替换当前情景的周期、出处及以上数值，周期变化时清空产能。保留现金和月净消耗，实账需另行核实。</p>
      <div class="rdError" role="alert"></div><div class="rdActions">${saleButton('confirmCost', '确认带入', batch, 'primary')}${saleButton('close', '取消')}</div></div>`,
      )
    }
  })
