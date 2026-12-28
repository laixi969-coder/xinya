// One common period. The largest gross revenue is 10^14 cents, within safe integer range.
const economicsLimits = {
  price: 1e6, cost: 1e6, fee: 100, fixed: 1e8, volume: 1e6, stock: 1e6, capacity: 1e6,
}
function validEconomics(row) {
  if (!row || Array.isArray(row) || typeof row.available !== 'boolean' ||
      !Object.hasOwn(row, 'available') || Object.keys(row).length !== 8) return false
  return Object.entries(economicsLimits).every(([key, max]) => {
    const n = row[key]
    if (!Object.hasOwn(row, key) || !Number.isFinite(n) || n < 0 || n > max) return false
    return ['volume', 'stock', 'capacity'].includes(key) ? Number.isInteger(n) : n === Math.round(n * 100) / 100
  })
}

function negativeUnitMargin(row) {
  return Math.round(row.price * 100) * (10000 - Math.round(row.fee * 100)) < Math.round(row.cost * 100) * 10000
}
function compareEconomics(rows) {
  if (!Array.isArray(rows) || rows.length !== 3 || ![...rows].every(validEconomics))
    throw Error('请核对三条路径的金额、费率、数量和履约条件。')
  const results = []
  for (const row of rows) {
    const { stock, capacity, volume } = row
    const [price, cost, fee, fixed] = [row.price, row.cost, row.fee, row.fixed].map(n => BigInt(Math.round(n * 100)))
    // The fee is rounded once on total revenue, half a cent upwards. No per-unit rounding.
    function netAt(units) {
      const gross = price * BigInt(units)
      const commission = (gross * fee + 5000n) / 10000n
      return Number(gross - commission - cost * BigInt(Math.max(stock, units)) - fixed)
    }
    const blocked = !row.available ? '缺少履约条件'
      : !capacity ? '无可用产能'
      : stock > capacity ? '备量超过产能' : ''
    // Revenue rises until stock is exhausted. If extra orders lose money, stock is the
    // peak, so searching across the whole capacity could miss a profitable interval.
    const peak = negativeUnitMargin(row) ? stock : capacity
    function minimum(target) {
      if (blocked || netAt(peak) < target) return null
      let low = 0, high = peak
      while (low < high) {
        const mid = Math.floor((low + high) / 2)
        if (netAt(mid) >= target) high = mid
        else low = mid + 1
      }
      return low
    }
    const net = netAt(volume)
    const reason = blocked || (volume > capacity ? '销量超过产能' : '')
    const baseline = results[0] || { net, reason }
    results.push({
      net, reason,
      breakEven: minimum(0),
      beat: baseline.reason ? null : minimum(baseline.net + 1),
    })
  }
  const best = Math.max(0, ...results.filter(x => !x.reason).map(x => x.net))
  const leaders = results.flatMap((x, i) => !x.reason && x.net === best ? [i] : [])
  return { results, leaders }
}
