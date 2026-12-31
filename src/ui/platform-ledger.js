// One row describes a paid first-order cohort and, separately, the marketplace
// activity it observed. A membership or ad sale is not a buyer-seller handoff.
const tradeCounts = {
  supply: '有效供给',
  demand: '有效求购',
  matched: '成功撮合',
  handed: '实际交接',
  disputes: '未结争议',
}
function readTrade(row, item, today) {
  const raw = item.trade
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) ||
      ['resource', 'scheduledOn', 'startTime', 'endTime', 'session', 'attendedOn', 'seats'].some(k => item[k] != null))
    throw Error('平台交易不能同时登记场次或到访。')
  const { model, rate } = readPlatformRule(raw.rule)
  const t = { rule: raw.rule, model }
  if (model === 'commission') t.rate = rate
  if ((raw.model != null && raw.model !== model) || (raw.rate != null && raw.rate !== rate))
    throw Error('平台批次收费方式与原规则不一致。')
  row.cancelled = item.cancelled ?? 0
  if (!Number.isInteger(row.cancelled) || row.cancelled < 0 || pendingOrders(row) < 0)
    throw Error('交付前全退单数不能超过已付款未交付单数。')
  for (const [key, label] of Object.entries(tradeCounts)) {
    const v = raw[key]
    if (v == null || v === '') continue
    if (!Number.isInteger(v) || v < 0 || v > 999999999) throw Error(label + '应为非负整数。')
    t[key] = v
  }
  if (t.matched > t.supply || t.matched > t.demand || t.handed > t.matched)
    throw Error('成功撮合不能超过任一侧有效数量，实际交接不能超过成功撮合。')
  if (model === 'commission' && t.handed != null && t.handed !== row.delivered)
    throw Error('按成交抽佣时，实际交接数应与交付单数一致，含交接后全退。')
  if (raw.handoverOn != null && raw.handoverOn !== '') {
    if (!t.handed || !saleDate(raw.handoverOn, today) || raw.handoverOn < row.date)
      throw Error('实际交接日应在登记日与今天之间，无交接时留空。')
    t.handoverOn = raw.handoverOn
  }
  row.trade = t
}

// Apply a percentage to the cohort's net merchandise value. Round once to
// cents after refunds, including cases where cents * basis points exceeds 2^53.
function commissionCents(net, rate) {
  return Number((BigInt(net) * BigInt(Math.round(rate * 100)) + 5000n) / 10000n)
}

function platformRisk(rows) {
  if (rows.some(b => !b.trade))
    return '旧批次缺少平台收费规则与双边撮合记录。请逐条核实原始金额、付款方与履约后补录。'
  if (rows.some(b => b.trade.disputes))
    return '仍有未结争议，请先核对交接、退款与处理结果，再评估扩量。'
  for (const b of rows) {
    if (deliverySupplement(b)) continue
    const t = b.trade
    if (Object.keys(tradeCounts).some(k => t[k] == null))
      return '请补录双边撮合的有效供给、求购、成功撮合、实际交接和未结争议。未追踪不能按零处理。'
    if (!t.handed) return '未验证双边撮合与实际交接。单边收费不能证明买卖双方已完成交接。'
    if (!t.handoverOn) return '请核实实际交接日，不能用付款或登记日代替。'
  }
  return ''
}
function platformCoverage(rows = []) {
  const trades = rows.filter(b => b.trade && !deliverySupplement(b)).map(b => b.trade)
  if (!trades.length) return ''
  const complete = trades.filter(t => [t.supply, t.demand, t.matched, t.handed].every(Number.isInteger))
  const sum = k => complete.reduce((n, t) => n + t[k], 0)
  const matched = sum('matched')
  const fraction = n => n ? matched + ' / ' + n + '（' + (matched * 100 / n).toFixed(2) + '%）' : '未测'
  const lines = ['双边撮合覆盖率']
  if (complete.length)
    lines.push('供给侧 ' + fraction(sum('supply')), '求购侧 ' + fraction(sum('demand')), '实际交接 ' + sum('handed') + ' 单')
  if (trades.length > complete.length) lines.push((trades.length - complete.length) + ' 批未完整追踪，未计入比例')
  if (matched < sum('supply') || matched < sum('demand') || matched > sum('handed'))
    lines.push('请跟进未撮合或未交接的原因')
  return lines.join(' · ')
}
function tradeLabel(rule) {
  const { model, rate, payer } = readPlatformRule(rule)
  return platformModels[model] + (model === 'commission' ? ' ' + rate + '%' : '') + ' · ' + payer
}
function tradeSummary(b, revenue) {
  const t = b.trade
  const lines = [
    '交付前全退 ' + b.cancelled + ' 单',
    Object.entries(tradeCounts).map(([k, name]) => name + ' ' + (t[k] ?? '未追踪')).join(' / '),
    t.handoverOn && '实际交接日 ' + t.handoverOn,
  ]
  if (t.model === 'commission') {
    const { role } = readPlatformRule(t.rule)
    const gross = saleCents(b.price) * b.delivered
    const net = gross - saleCents(b.price) * b.refunded - saleCents(b.partial || 0)
    if (Number.isSafeInteger(gross))
      lines.push('商品单价 ' + saleMoney(saleCents(b.price)) + ' · 交接成交额 ' + saleMoney(gross) +
        ' · 交接后退款 ' + saleMoney(gross - net) + ' · 净成交额 ' + saleMoney(net) +
        ' · 退佣 ' + saleMoney(commissionCents(gross, t.rate) - revenue) +
        ' · 平台佣金 ' + saleMoney(revenue) +
        (role === 'seller' ? ' · 卖家扣佣后货款 ' + saleMoney(net - revenue) : ''))
  }
  return lines
}
function tradeHint(rule) {
  const commission = readPlatformRule(rule).model === 'commission'
  return tradeLabel(rule) + '。' + (commission
    ? '每单价填商品成交价，部分退款填商品退款，按交接后净成交额逐批计佣，佣金四舍五入至分。交接与交付单数相同。'
    : '每单价与退款只计平台收费，交付填收费服务已交付数。买卖双方实际交接另计。') +
    '交付前全退只填已退清的订单。供需按同批有效件数计算，每件只计一次，单独追踪免费侧。实际交接含交接后全退，按交接日分批。未追踪留空，无未结争议填 0。'
}
function tradeFields(rule, b) {
  return '<p class="rdNote">' + safe(tradeHint(rule)) + '</p><div class="fields">' +
    Object.entries({ cancelled: '交付前全退', ...tradeCounts }).map(([k, label]) =>
      '<label>' + label + '（' + (['supply', 'demand'].includes(k) ? '件' : '单') +
      '）<input type="number" name="' + k + '" min="0" step="1" max="999999999" value="' +
      safe(k === 'cancelled' ? b?.cancelled ?? 0 : b?.trade?.[k]) + '"></label>').join('') +
    '<label>实际交接日<input type="date" name="handoverOn" max="' + dayR() +
    '" value="' + safe(b?.trade?.handoverOn) + '"></label></div>'
}
