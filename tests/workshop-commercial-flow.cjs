// Attendance, ticket dates and the channel that collected payment can differ.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const projectPage = require('./project-page.cjs')

const first = '2025-05-31'
const second = '2025-06-30'
const routes = [
  {
    title: '单场入门版', price: 39, cost: 12.9, fixed: 850, size: 1, limit: 100,
    // Same ticket date, different attendance dates.
    bookings: [['五月上午', first, 68], ['六月下午', second, 69, { paidOn: first }]],
    orders: 137, balance: /结余 ¥1875\.70/,
  },
  {
    title: '小组互动场', price: 68, cost: 26.8, fixed: 1150, size: 1, limit: 55,
    // Morning and afternoon sessions each incur their own fixed costs.
    bookings: [['五月上午', first, 49], ['五月下午', first, 50], ['六月下午', second, 50]],
    orders: 149, balance: /结余 ¥2688\.80/, extras: 6,
  },
  {
    title: '组织团体预约', price: 30, cost: 8, fixed: 960, size: 20, limit: 100,
    bookings: [['五月上午', first, 4], ['六月下午', second, 5]],
    orders: 9, balance: /结余 ¥2040\.00/, extras: 1,
  },
]

function ticket(route, id, session, attendedOn, orders, { size = route.size, paidOn = attendedOn, promo = false, fixed = route.fixed } = {}) {
  const channel = route.size > 1 ? '组织定向邀约' : '报名入口与活动现场'
  const seats = orders * size
  return [
    paidOn, '模拟签到凭据' + id, '独立社群' + id, promo ? '社群候补补票' : channel, promo ? '促销或补贴' : '正常价', '是',
    100, orders, orders, 0, (promo ? route.price - 5 : route.price) * size,
    (route.cost * seats).toFixed(2), 0, promo ? 0 : fixed, seats,
    0, '', '', promo ? '否' : '是', '', '', '', '', '', '',
    session, attendedOn, 0, seats,
  ].join(',')
}

async function workshop(t, width, route) {
  const { title, price, size } = route
  const project = '模拟 · 曝光实拍工作坊 · ' + title
  const page = await projectPage(t, width, project, '03F', {
    target: '线下工作坊',
    signal: '初学者翻多本摄影教材，仍看不懂快门与光圈的配合。',
    change: '用同一场景的曝光对照图说明两组参数的差别。',
    test: '20 名学员中至少 18 人完成实拍并能复述操作步骤。',
  })
  const { p, click, nav, fill, submit, follow } = page
  const sign = (i) => page.sign(i, '核实 G' + i + ' 的模拟签到与实操记录', '跟踪学员独立操作效果')

  if (!(await p.isVisible('.bizCards'))) await click('[data-mix=mode][data-value=business]')
  await click('[data-business-route]:has-text("' + title + '") [data-mix=route]')
  await nav('gates')
  await click('[data-gate=project]')
  await submit({ name: project, owner: '摄影助教组', deadline: '2030-01-30', next: '验证到场与独立实操' })
  await nav('landscape')
  await click('#rdPanel [data-rd=market]')
  await click('[data-r=addMarket]')
  await submit({ via: '模拟社群访谈', when: '2025-02-01', text: '入门摄影者翻多本教材，仍不能独立理解快门与光圈配合。' })
  await click('#req [data-r=tolab]')
  await sign(0)

  await nav('design')
  await click('#basis [data-r=fromPlan]')
  await click('#req [data-r=setup]')
  await p.selectOption('#rKind', size > 1 ? 'business' : 'goods')
  await submit({
    payer: size > 1 ? '机构采购，摄影学员使用并验收' : '摄影入门学员',
    price: size > 1 ? '每人次 30 元，按团体实际席位计价' : price + ' 元一人一场',
  })
  for (const [kind, text] of [
    ['old', '初学者花两小时翻书核对光圈与快门组合。'],
    ['use', '学员在工作坊现场调整两组曝光参数，独立说明区别。'],
  ]) {
    await click('#rContent [data-r=add]')
    await p.selectOption('#eType', kind)
    await submit({ text, via: '模拟签到记录', when: '2025-02-03' })
  }
  await click('#req [data-r=tolab]')
  await nav('design')
  await click('.mixSteps [data-mix=compare]')
  const groups = p.locator('#mixForm [name=count], #mixForm [name=without]')
  for (const [i, n] of [40, 14, 20, 34, 24, 27, 23].slice(0, await groups.count()).entries())
    await groups.nth(i).fill(String(n))
  await fill({ source: '模拟同价测试，每组 40 人，记录实际到场和独立操作。' })
  await click('#mixForm button.primary')
  await p.waitForSelector('#modal', { state: 'hidden' })
  await sign(1)
  await nav('spec')
  await click('[data-spec=edit]')
  await submit({ target: '20 名学员中至少 18 人完成实拍并能复述操作步骤', owner: '模拟助教' })
  await sign(2)
  await nav('sample')
  await click('[data-spec=addSample]')
  assert.equal(await p.inputValue('#sampleForm [name=stage]'), '活动试办')
  await p.selectOption('#sampleForm [name=result]', 'pass')
  await submit({
    name: '曝光实拍工作坊 S1', date: '2025-03-01', change: '现场调整相机并复述差异',
    actual: '20 人中 19 人完成实拍并独立复述操作步骤。', source: '模拟签到验收 S1',
  })
  await sign(3)
  await follow('sales', /真实交易/)

  async function complete() {
    await follow('gates', /扩大/)
    for (let i = 4; i <= 7; i++) await sign(i)
    await page.reopenCompleted()
  }
  return { ...page, complete }
}

async function sessions(t, width, route) {
  const { p, nav, panel, submit, follow, checkGates, importRows, reconcile, complete, reopenCompleted } =
    await workshop(t, width, route)
  const { size, limit, bookings, orders, balance, extras } = route
  const group = size > 1
  const rows = bookings.map((booking, i) => ticket(route, 'R' + (i + 1), ...booking))
  const account = () => reconcile(orders, rows.length * limit / size, '模拟工作坊分场签到与开票记录')
  await importRows('sales', rows, balance)
  assert.match(await panel(), /试销修订 · 2025-06-30 场次「六月下午」/)
  await checkGates('sales', /待核/)
  await account()
  await complete()
  assert.match(await p.locator('.gatePath button').nth(6).getAttribute('title'), /2 个实际到场日期/)
  if (group) assert.match(await p.locator('.gatePath button').nth(4).getAttribute('title'), /9 单，实际到场 180 人次/)
  if (!extras) {
    // Replacing one session by two batches of payments must preserve the period total.
    await nav('sales')
    await importRows('sales', [
      ticket(route, 'R2', '六月下午', second, 35, { paidOn: first, fixed: 425 }),
      ticket(route, 'R3', '六月下午', second, 34, { paidOn: '2025-06-04', fixed: 425 }),
    ], balance)
    assert.match(await panel(), /2 个正常价完整周期.*69 单 .*69人次，结余 ¥950\.90/)
    await account()
    await reopenCompleted()
    return
  }

  // Aggregate orders remain within the budget (155/165 or 10/10). Only one session is overbooked.
  const extra = (orders) => ticket(route, 'X1', '六月下午', second, orders, { promo: true, paidOn: first })
  await nav('sales')
  await importRows('sales', [extra(extras)], /超过原产能/)
  await account()
  await nav('gates')
  assert.match(await panel(), /原评审待复核/)
  assert.equal(await p.locator('.gateHistory').count(), 8)
  await checkGates('sales', /风险/)
  await follow('sales', /试销口径/)
  assert.match(await panel(), group ? /120 人次.*超过原产能 100 人次/ : /56 人次.*超过原产能 55 人次/)

  // Correct only the session and attendance date for the team, or only the count for individual tickets.
  if (group) {
    await p.locator('#rdPanel .rdRow').filter({ hasText: '模拟签到凭据X1' }).locator('[data-sale=edit]').click()
    assert.equal(await p.inputValue('#saleForm [name=session]'), '六月下午')
    assert.equal(await p.inputValue('#saleForm [name=seats]'), '20')
    await submit({ session: '五月上午', attendedOn: first })
  } else {
    await importRows('sales', [extra(5)], /更正 1 条/)
  }
  await account()
  await reopenCompleted()
}

async function switchGroup(t, width) {
  const route = routes[2]
  const { p, nav, click, panel, checkGates, importRows, reconcile, complete, projectList } = await workshop(t, width, route)
  const book = '四个 20 人团，另两场分别九个、十个 10 人团，每席 30 元。'
  await importRows('sales', [
    ticket(route, 'R1', '五月上午', first, 4),
    ticket(route, 'R2', '六月中旬', '2025-06-15', 9, { size: 10 }),
    ticket(route, 'R3', '六月下旬', second, 10, { size: 10 }),
  ], /结余 ¥3060\.00/)
  await reconcile(4, 5, book)
  await checkGates('sales', /待核/)
  await p.reload()
  await projectList('open', true)
  await nav('sales')
  assert.match(await panel(), /切换核账组/)
  await click('[data-sale=cost]')
  assert.match(await p.innerText('#modal'), /300\.00/)
  await click('[data-sale=close]')
  await click('#rdPanel [data-rd=cost]')
  assert.ok(await p.isChecked('#rNumbers [name=actual]'))
  assert.equal(await p.inputValue('#rNumbers [name=orders]'), '4')
  await nav('sales')
  await reconcile(19, 20, book)
  await complete()
  assert.match(await p.locator('.gatePath button').nth(4).getAttribute('title'), /19 单，实际到场 190 人次/)
}

for (const width of [1360, 390]) {
  for (const route of routes)
    test('线下工作坊从我的选题到 G7 · ' + route.title + ' ' + width, (t) => sessions(t, width, route))
  test('工作坊团票 · 切换核账组须确认，取消保留原账，换组后重新核账至 G7 ' + width, (t) => switchGroup(t, width))
}
