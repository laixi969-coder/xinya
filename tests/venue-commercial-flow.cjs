// Real visits determine the occupied slot. Payment day, booking day and
// recruitment channel remain independent inputs to the accounting evidence.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const venue = require('./venue-setup.cjs')

const first = '2025-05-09'
const last = '2025-05-16'
const resource = '桥西店二层静音区'
const slot = '一个预约时段（3小时）'
const routes = [
  {
    title: '高峰直达线', channel: '共享自习室现场', price: 48, cost: 29, fixed: 450, limit: 100,
    // A single day's receipts come from two staggered windows, fixed costs split once.
    bookings: [[first, 75], [last, 40, { fixed: 225 }], [last, 39, { morning: true, fixed: 225 }]],
    orders: 154, balance: /结余 ¥2026\.00/, latest: /2 个正常价完整周期.*79 单 .*79人次，结余 ¥1051\.00/,
  },
  {
    title: '独立体验区', channel: '现场独立分区', price: 65, cost: 36, fixed: 660, limit: 80,
    bookings: [[first, 54], [last, 78]], orders: 132, balance: /结余 ¥2508\.00/,
    latest: /2 个正常价完整周期.*78 单 .*78人次，结余 ¥1602\.00/,
    extra: 3, over: /81 人次.*超过原产能 80 人次/,
  },
  {
    title: '低峰预约专场', channel: '到访前预约', price: 38, cost: 22, fixed: 410, limit: 100, period: slot,
    // Afternoon is the latest complete period even when morning was imported last.
    bookings: [[first, 90], [last, 50, { fixed: 205 }], [last, 48, { fixed: 205 }], [last, 90, { morning: true }]],
    orders: 278, balance: /结余 ¥3218\.00/, latest: /3 个正常价完整周期.*98 单 .*98人次，结余 ¥1158\.00/,
    extra: 3, over: /101 人次.*超过原产能 100 人次/,
  },
  {
    title: '低峰预约专场', channel: '到访前预约', price: 38, cost: 22, fixed: 410, limit: 100, size: 10,
    bookings: [[first, 8], [last, 10]], orders: 18, balance: /结余 ¥2060\.00/,
    latest: /2 个正常价完整周期.*10 单 .*100人次，结余 ¥1190\.00/,
    extra: 1, over: /110 人次.*超过原产能 100 人次/,
  },
]
function receipt(route, id, date, orders, { promo, morning, fixed = route.fixed, place = resource, start, end } = {}) {
  const size = route.size || 1
  const seats = orders * size
  return [
    '2025-05-02', '模拟门禁' + id, '独立读者社群' + id, promo ? '社群补位' : route.channel,
    promo ? '促销或补贴' : '正常价', '是', 120, orders, orders, 0, (route.price - (promo ? 4 : 0)) * size,
    route.cost * seats, 0, promo ? 0 : fixed, seats, 0, '', '', promo ? '否' : '是', '', '', '', '', '', '',
    place, date, start || (morning ? '09:00' : '14:00'), end || (morning ? '12:00' : '17:00'), date, 0, seats,
    '', '', '', '',
  ].join(',')
}

async function bookings(t, width, route) {
  const { title, price, period, orders, limit, extra, size = 1 } = route
  const page = await venue(t, width, {
    route: title, period, kind: size > 1 ? 'business' : 'goods', price: price + ' 元每席，每单 ' + size + ' 人',
  })
  const { p, nav, submit, panel, importRows, checkGates, follow, sign, reconcile, reopenCompleted } = page
  const capacity = (period ? 3 : 2) * limit / size
  const book = '仅核对正常价订单，按实际到访分时核对占用和渠道补位。'
  const account = (max = capacity) => reconcile(orders, max, book)
  await follow('sales', /真实交易/)
  await importRows('sales', route.bookings.map((args, i) => receipt(route, i, ...args)), route.balance)
  assert.match(await panel(), route.latest)
  await checkGates('sales', /待核/)
  await account()
  await follow('gates', /扩大/)
  for (let i = 4; i <= 7; i++) await sign(i)
  await reopenCompleted()
  if (!extra) return
  if (size > 1) {
    // A typo in just one field must be rejected before it can change the ledger.
    const editGroup = async () => {
      await nav('sales')
      await p.locator('.rdRow').filter({ hasText: '模拟门禁1' }).locator('[data-sale=edit]').click()
    }
    await editGroup()
    await page.fill({ units: 99 })
    await page.click('#saleForm [type=submit]')
    assert.match(await p.innerText('#saleForm .rdError'), /人次与.*未退名额不符/)
    // Matching counts alone cannot validate ten orders billed for 100 seats.
    await submit({ seats: 99 })
    await account()
    await checkGates('sales', /风险/)
    await follow('sales', /试销口径/)
    assert.match(await panel(), /单价或每单件数与原方案不符/)
    await editGroup()
    await submit({ seats: 100, units: 100 })
    await account()
    await reopenCompleted()
  }

  // Same resource, including equivalent spacing. Another channel and lower
  // price cannot bypass the limit, even when the audit still has spare orders.
  const supplement = (n, options) => receipt(route, '候补', last, n, { promo: true, place: '桥西店 二层 静音区', ...options })
  await nav('sales')
  await importRows('sales', [supplement(extra)], /超过原产能/)
  await account()
  await nav('gates')
  assert.match(await panel(), /原评审待复核/)
  assert.equal(await p.locator('.gateHistory').count(), 8)
  await checkGates('sales', /风险/)
  await follow('sales', /试销口径/)
  assert.match(await panel(), route.over)
  if (size > 1) {
    // Move a party of ten to a day with room. Keep the original payment and reservation.
    await p.locator('.rdRow').filter({ hasText: '模拟门禁候补' }).locator('[data-sale=edit]').click()
    assert.equal(await p.inputValue('#saleForm [name=seats]'), '10')
    assert.equal(await p.inputValue('#saleForm [name=scheduledOn]'), last)
    await submit({ attendedOn: first })
  } else if (period) {
    // Only the 16–17 overlap is over capacity. Departure at 17 frees the seats.
    await importRows('sales', [supplement(3, { start: '16:00', end: '19:00' })], /16:00–17:00.*超过原产能/)
    await checkGates('sales', /风险/)
    await nav('sales')
    await importRows('sales', [supplement(3, { start: '17:00', end: '20:00' })], /更正 1 条/)
    await account()
    await reopenCompleted()
    await nav('sales')
    await importRows('sales', [supplement(3, { place: '桥西店三层讨论区' })], /更正 1 条/)
  } else {
    // Daily 54 + 80 fits, but the audited window has a separate 133-order cap.
    await importRows('sales', [supplement(2)], /更正 1 条/)
    await account(133)
    await checkGates('cost', /风险/)
    await follow('cost', /成本与交付/)
    await nav('sales')
    assert.match(await panel(), /134 单.*超过可交付上限 133 单/)
    await page.click('#rdPanel [data-rd=cost]')
    await page.fill({ capacity: 134 }, '#rNumbers')
    await page.click('#rNumbers button')
    await page.confirmCost(orders, 134, book)
    await reopenCompleted()
    return
  }
  await account()
  await reopenCompleted()
}

for (const width of [1360, 390])
  for (const route of routes)
    test('共享自习室商业验证到 G7 · ' + route.title + (route.size ? '团体预约' : '') + ' ' + width, (t) => bookings(t, width, route))
