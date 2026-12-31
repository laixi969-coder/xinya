// Hardware counts belong to retained devices. A membership is a separate
// paid cohort, even when the channel, price and sample are identical.
const deviceKinds = { hardware: '硬件', membership: '会员' }
const deviceCounts = { activated: '已激活', paired: '已配对', synced: '首次同步' }
function deviceUnits(row) {
  return row.units ?? (row.delivered - row.refunded)
}
function readDeviceIncome(raw) {
  const { rule, kind } = raw || {}
  if (typeof kind !== 'string' || !Object.hasOwn(deviceKinds, kind))
    throw Error('收入类型请填写硬件或会员。')
  if (readDeviceRule(rule).mode !== 'bundle' && kind === 'membership')
    throw Error('当前收费规则只核对硬件，请先在验证条件中确认会员收费。')
  return { rule, kind }
}
function readDeviceBatch(row, item, today) {
  if (['trade', 'resource', 'session', 'scheduledOn', 'startTime', 'endTime', 'attendedOn', 'seats'].some(k => item[k] != null))
    throw Error('设备凭据不能同时登记平台交易、场次或到访。')
  row.cancelled = item.cancelled ?? 0
  if (!Number.isInteger(row.cancelled) || row.cancelled < 0 || pendingOrders(row) < 0)
    throw Error('交付前全退单数不能超过已付款未交付单数。')
  const raw = item.device
  const d = readDeviceIncome(raw)
  let limit = deviceUnits(row)
  for (const [key, label] of Object.entries(deviceCounts)) {
    const n = raw[key]
    if (n == null || n === '') continue
    if (d.kind !== 'hardware') throw Error('会员批次不填硬件激活、配对或同步数。')
    if (!Number.isInteger(n) || n < 0 || n > limit)
      throw Error(label + '须为非负整数。请依次核对未退设备、激活、配对与首次同步数量。')
    d[key] = n
    limit = n
  }
  if (raw.syncedOn != null && raw.syncedOn !== '') {
    if (!d.synced || !saleDate(raw.syncedOn, today) || raw.syncedOn < row.date)
      throw Error('首次同步日应在登记日与今天之间，未同步时留空。')
    d.syncedOn = raw.syncedOn
  }
  row.device = d
}

function deviceRisk(rows) {
  if (rows.some(b => !b.device)) return '旧批次缺少设备收费和激活依据。请核实原始凭据后补录。'
  const hardware = rows.filter(b => b.device.kind === 'hardware')
  if (!hardware.length) return '请补充硬件交付、激活与首次同步凭据，会员开通不能代替硬件核账。'
  for (const b of hardware) {
    if (!deviceUnits(b)) continue
    const d = b.device
    if (Object.keys(deviceCounts).some(key => d[key] == null))
      return '设备激活、配对或首次同步未完整追踪。请按交付未退设备逐批核实，未追踪不能按零处理。'
    if (!d.activated) return '有整批设备尚未激活，请先核实用户端激活和首次同步。'
    if (!d.synced) return '有整批设备未完成首次同步，请先核实配对和离线恢复结果。'
    if (!d.syncedOn) return '请填写首次同步日，不能用付款或签收日期代替。'
  }
  return ''
}
function deviceCoverage(rows = []) {
  const hardware = rows.filter(b => b.device?.kind === 'hardware' && deviceUnits(b))
  if (!hardware.length) return ''
  const total = hardware.reduce((n, b) => n + deviceUnits(b), 0)
  const coverage = (key, name) => {
    let known = 0, count = 0
    for (const b of hardware) {
      if (b.device[key] == null) continue
      known += deviceUnits(b)
      count += b.device[key]
    }
    const rate = known && Number((count * 100 / known).toFixed(2))
    const percent = rate === 100 && count < known ? '>99.99' : rate === 0 && count ? '<0.01' : rate
    const line = known ? count + ' / ' + known + ' 台（' + percent + '%）' : '未测'
    return name + '覆盖率 ' + line + (known < total ? '，另有 ' + (total - known) + ' 台未追踪' : '')
  }
  return [
    '交付未退设备 ' + total + ' 台',
    coverage('activated', '激活'),
    coverage('paired', '配对'),
    coverage('synced', '首次同步'),
    hardware.some(b => b.device.synced !== deviceUnits(b)) && '请跟进未激活或未完成首次同步的设备',
  ].filter(Boolean).join(' · ')
}
function deviceBatchSummary(b) {
  const d = b.device
  const { payer, price, membership } = readDeviceRule(d.rule)
  const lines = ['原收费依据　' + payer + ' · ' + (d.kind === 'hardware' ? price : membership), '交付前全退 ' + b.cancelled + ' 单']
  if (d.kind === 'hardware') {
    lines.push(Object.entries(deviceCounts).map(([k, label]) =>
      label + ' ' + (d[k] == null ? '未追踪' : d[k] + ' 台')).join(' / '))
    if (d.syncedOn) lines.push('首次同步日 ' + d.syncedOn)
  } else lines.push('会员开通，按同一客户的到期续费独立复核。')
  return lines
}
function deviceHint(rule) {
  const { mode, price, membership } = readDeviceRule(rule)
  return '硬件按交付未退设备数填激活、配对和首次同步。每单多台须填未退件数，按首次同步日分批。未追踪留空，确认没有填 0。交付前全退只计已退清的订单。' +
    (mode === 'bundle'
      ? '硬件与会员分行记录。会员按开通日登记，交付填开通单数，到期与复购只填会员到期和同客续费，设备字段留空。' : '') +
    '硬件条件　' + price + (mode === 'bundle' ? '　会员条件　' + membership : '')
}
function deviceFields(rule, b) {
  const d = b?.device
  const options = readDeviceRule(rule).mode === 'bundle' ? ['hardware', 'membership'] : ['hardware']
  const kinds = options.map(k => '<option value="' + k + '"' + (d?.kind === k ? ' selected' : '') + '>' + deviceKinds[k] + '</option>').join('')
  return '<p class="rdNote">' + safe(deviceHint(rule)) + '</p><div class="fields">' +
    '<label>收入类型<select name="deviceKind"' + (d ? ' disabled' : '') + '>' + kinds + '</select></label>' +
    '<label>交付前全退（单）<input type="number" name="cancelled" min="0" step="1" value="' + (b?.cancelled ?? 0) + '"></label></div>' +
    '<div class="fields" id="deviceActivation">' +
    Object.entries(deviceCounts).map(([key, label]) =>
      '<label>' + label + '（台）<input type="number" min="0" step="1" name="' + key + '" value="' + safe(d?.[key]) + '"></label>').join('') +
    '<label>首次同步日<input type="date" name="syncedOn" max="' + dayR() + '" value="' + safe(d?.syncedOn) + '"></label></div>' +
    (b && !d ? '<label class="saleCheck"><input type="checkbox" required>已按原始凭据核实本批次的收费规则、收入类型和设备履约情况</label>' : '')
}
