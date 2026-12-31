// The first check-in already consumes one use per seat. Later scans occupy
// seats, but never create a second sale or a renewal.
function venuePassBalance(b) {
  const initial = b.seats || 0
  const cards = b.refunded === b.delivered ? 0 : b.units ?? initial - b.refunded
  const extra = (b.redemptions || []).reduce((sum, r) => sum + r.seats, 0)
  const remaining = cards * (b.passUses - 1) - (cards ? extra : 0) - (b.expiredUses || 0)
  return { cards, used: initial + extra, issued: initial * b.passUses, remaining }
}

function readVenuePass(row, item, today) {
  const blank = (value) => value == null || value === ''
  if (!blank(item.activatedOn)) {
    if (!saleDate(item.activatedOn, today) || item.activatedOn < row.date ||
        (row.attendedOn && item.activatedOn > row.attendedOn))
      throw Error('激活日应在付款日与首次实际到访日之间，不能晚于今天。')
    row.activatedOn = item.activatedOn
  }
  if (blank(item.passUses)) {
    if (!blank(item.redemptions) || !blank(item.expiredUses))
      throw Error('登记后续核销或失效次数前，请填写每卡次数。')
    return
  }
  if (!Number.isInteger(item.passUses) || item.passUses < 2 || item.passUses > 999999999 ||
      (row.seats || 0) * item.passUses > 999999999)
    throw Error('每卡次数须为至少 2 次的整数，批次总权益不能超过 999999999 次。')
  if (row.refunded && row.units == null && row.seats !== row.delivered && row.refunded < row.delivered)
    throw Error('团体次卡含退款，请填写首访后未退卡数。')
  row.passUses = item.passUses
  if (!blank(item.expiredUses)) {
    if (!Number.isInteger(item.expiredUses) || item.expiredUses < 0) throw Error('失效次数应为非负整数。')
    row.expiredUses = item.expiredUses
  }
  const { cards } = venuePassBalance(row)
  if (!blank(item.redemptions)) {
    let rows = item.redemptions
    if (typeof rows === 'string') {
      rows = rows.trim().split(/[;；\n]/).map((line) => {
        const parts = line.trim().split('|').map((s) => s.trim())
        if (parts.length !== 4 || !/^\d+$/.test(parts[3])) throw Error('后续核销请逐行填写 日期|开始|结束|人次。')
        return { attendedOn: parts[0], startTime: parts[1], endTime: parts[2], seats: Number(parts[3]) }
      })
    }
    if (!row.attendedOn || !Array.isArray(rows) || !rows.length || rows.length > 1000)
      throw Error('先登记首次实际到访，再登记 1 至 1000 条后续核销。')
    const seen = new Set()
    row.redemptions = rows.map((r) => {
      if (!teamKeys(r, ['attendedOn', 'startTime', 'endTime', 'seats'])) throw Error('核销明细格式有误。')
      const { attendedOn, startTime, endTime, seats } = r
      if (!saleDate(attendedOn, today) || !validVenueTime(startTime, endTime) ||
          attendedOn < row.attendedOn || (attendedOn === row.attendedOn && startTime < row.endTime))
        throw Error('后续核销应在首访结束之后，日期不能晚于今天，结束时间须晚于开始时间。')
      if (!Number.isInteger(seats) || seats <= 0 || seats > (cards || row.seats))
        throw Error('每时段核销人次应为正整数，不能超过本批卡数。')
      const key = attendedOn + startTime + endTime
      if (seen.has(key)) throw Error('后续核销时段重复，请按同一时段合并去重。')
      seen.add(key)
      return { attendedOn, startTime, endTime, seats }
    })
    const visits = row.redemptions.map((r) => ({ ...r, resource: row.resource, date: r.attendedOn }))
    if (venuePeaks(visits).some((v) => v.seats > (cards || row.seats)))
      throw Error('重叠时段的核销人次超过本批卡数，请核实重复入座。')
  }
  const { issued, used, remaining } = venuePassBalance(row)
  if (remaining < 0 || used > issued)
    throw Error('核销与失效次数超过可用权益，请核对首访、退款和后续核销。')
}

function venuePassSummary(b) {
  const lines = []
  if (b.activatedOn) lines.push('激活日 ' + b.activatedOn)
  if (b.passUses) {
    if (!b.delivered) {
      lines.push('每卡 ' + b.passUses + ' 次，' + (pendingOrders(b) ? '首访后按实际卡数统计核销余额' : '尚无核销'))
      return lines.join(' · ')
    }
    const { issued, used, remaining } = venuePassBalance(b)
    const released = issued - used - remaining - (b.expiredUses || 0)
    lines.push('每卡 ' + b.passUses + ' 次，已核销 ' + used + ' / ' + issued + ' 次，剩余 ' + remaining + ' 次')
    if (released) lines.push('退款释放 ' + released + ' 次')
    if (b.expiredUses) lines.push('已失效 ' + b.expiredUses + ' 次')
    for (const r of b.redemptions || [])
      lines.push(r.attendedOn + ' ' + r.startTime + '–' + r.endTime + ' 核销 ' + r.seats + ' 次')
  }
  return lines.join(' · ')
}

function venuePassNotice(rows = []) {
  const due = rows.reduce((n, b) => n + (b.passUses ? venuePassBalance(b).remaining : 0), 0)
  return due ? '次卡待核销 ' + due + ' 次。请核实后续接待容量与履约成本，同卡再访不计复购。' : ''
}

function venuePassFields(b) {
  const visits = (b?.redemptions || []).map((r) => [r.attendedOn, r.startTime, r.endTime, r.seats].join('|'))
  return `<details ${b?.passUses || b?.activatedOn ? 'open' : ''}><summary>月卡和次卡（选填）</summary>
    <p class="rdNote">按同一激活日和卡种分批登记。月卡观察期从激活日算起，留空按首次实际到访日。按付款日生效的卡请填付款日。</p>
    <div class="fields"><label>激活日<input type="date" name="activatedOn" max="${dayR()}" value="${safe(b?.activatedOn)}"></label>
    <label>每卡次数（仅次卡）<input type="number" name="passUses" min="2" max="999999999" value="${safe(b?.passUses)}"></label>
    <label>失效次数（不含全退）<input type="number" name="expiredUses" min="0" max="999999999" value="${safe(b?.expiredUses)}"></label></div>
    <p class="rdNote">首访每张卡已核销一次，首访未退名额填卡数。按原分区逐行补录后续入座，同一时段合计一行。已全退的卡如有后续核销记录，需分批登记。再次入座不计复购。</p>
    <label>后续核销（日期|开始|结束|人次）<textarea rows="3" name="redemptions" placeholder="2025-05-16|19:00|21:00|3">${safe(visits.join('\n'))}</textarea></label></details>`
}
