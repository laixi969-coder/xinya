// One-off purchases of a paid column. Each order for an institution covers 20 readers.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const projectPage = require('./project-page.cjs')

const routes = [
  {
    title: '单篇入门版', price: 39, cost: 12.9, fixed: 850,
    units: 1, orders: [68, 69], limit: 100, balance: /结余 ¥1875\.70/,
  },
  {
    title: '带反馈的练习版', price: 68, cost: 26.8, fixed: 1150,
    units: 1, orders: [49, 50], limit: 55, balance: /结余 ¥1778\.80/,
  },
  {
    title: '机构按份授权', price: 30, cost: 8, fixed: 960,
    units: 20, orders: [4, 5], limit: 100, balance: /结余 ¥2040\.00/,
  },
]

async function column(t, width, medium, index) {
  const { title, price, cost, fixed, units, orders, limit, balance } = routes[index]
  const institution = units > 1
  const written = medium === '图文'
  const channel = institution ? '组织定向邀约' : written ? '首次阅读或收听时' : '节目封面与播放页'
  const project = '模拟 · 曝光第一课 ' + medium + title
  const page = await projectPage(t, width, project, '03F', {
    target: '付费' + medium + '专栏',
    signal: '初学者翻多本摄影教材，仍看不懂快门与光圈的配合。',
    change: '用同一场景的曝光对照图说明两组参数的差别。',
    test: '20 名读者中至少 18 人完成首段并能复述操作步骤。',
  })
  const { p, click, nav, fill, submit, panel, checkGates, follow, importRows, reconcile, reopenCompleted } = page
  const sign = (i) => page.sign(i, '核实 G' + i + ' 的模拟阅读与授权记录', '跟踪读者独立复述效果')
  async function accept(stage, name, date) {
    await nav('sample')
    await click('[data-spec=addSample]')
    await p.selectOption('#sampleForm [name=stage]', stage)
    await p.selectOption('#sampleForm [name=result]', 'pass')
    await submit({
      name, date, change: '一篇一练，按授权领取完整内容', actual: '20 人中 19 人完成首段并独立复述操作步骤。',
      source: '模拟阅读验收 ' + name,
    })
  }
  function sale(date, id, n, promo = false) {
    const perOrder = promo ? (institution ? 500 : 50) : price * units
    return [
      date, '模拟阅读凭据' + id, '独立社群' + id, channel, promo ? '促销或补贴' : '正常价', '是',
      100, n, n, 0, perOrder, (cost * n * units).toFixed(2), 0, promo ? 0 : fixed, n * units,
      0, '', '', promo ? '否' : '是', '', '', '', '', '', '',
    ].join(',')
  }

  if (!(await p.isVisible('.bizCards'))) await click('[data-mix=mode][data-value=business]')
  const card = '[data-business-route="' + index + '"]'
  assert.ok((await p.innerText(card)).includes(title))
  await click(card + ' [data-mix=route]')
  await nav('gates')
  await click('[data-gate=project]')
  await submit({ name: project, owner: '编辑组', deadline: '2030-01-30', next: '验证首篇读完与独立复述' })
  await nav('landscape')
  await click('#rdPanel [data-rd=market]')
  await click('[data-r=addMarket]')
  await submit({ via: '模拟社群访谈', when: '2025-02-01', text: '入门摄影者翻多本教材，仍不能独立理解快门与光圈配合。' })
  await click('#req [data-r=tolab]')
  await sign(0)

  await nav('design')
  await click('#basis [data-r=fromPlan]')
  await click('#req [data-r=setup]')
  await p.selectOption('#rKind', institution ? 'business' : 'goods')
  await submit({
    payer: institution ? '机构采购，摄影学员使用并验收' : '摄影入门读者',
    price: institution ? '每份授权 30 元，每单 20 份' : price + ' 元单次买断',
  })
  for (const [kind, text] of [
    ['old', '初学者花两小时翻书核对光圈与快门组合。'],
    ['use', '学员按专栏教程调整两组曝光参数，独立说明区别。'],
  ]) {
    await click('#rContent [data-r=add]')
    await p.selectOption('#eType', kind)
    await submit({ text, via: '模拟阅读记录', when: '2025-02-03' })
  }
  await click('#req [data-r=tolab]')
  await nav('design')
  await click('.mixSteps [data-mix=compare]')
  const groups = p.locator('#mixForm [name=count], #mixForm [name=without]')
  for (const [i, n] of [40, 14, 20, 34, 24, 27, 23].slice(0, await groups.count()).entries())
    await groups.nth(i).fill(String(n))
  await fill({ source: '模拟同价测试，每组 40 人，记录完整体验和独立复述。' })
  await click('#mixForm button.primary')
  await p.waitForSelector('#modal', { state: 'hidden' })
  await sign(1)
  await nav('spec')
  await click('[data-spec=edit]')
  await submit({ target: '20 名读者中至少 18 人完成首段并能复述操作步骤', owner: '模拟编辑' })
  await sign(2)
  await accept(written ? '内容试读' : '内容试播', '首段体验 S1', '2025-03-01')
  await sign(3)
  await follow('sample', /试发行/)
  await accept('内容试发行', '全篇试发行 S2', '2025-05-01')
  await follow('sales', /真实交易/)

  const first = '2025-05-31'
  const second = '2025-06-30'
  const [n1, n2] = orders
  const account = () => reconcile(n1 + n2, 2 * limit / units, '模拟两期专栏购买与授权记录')
  await importRows('sales', [sale(first, 'R1', n1), sale(second, 'R2', n2)], balance)
  await checkGates('sales', /待核/)
  await account()
  await follow('gates', /扩大/)
  for (let i = 4; i <= 7; i++) await sign(i)
  await reopenCompleted()

  if (index === 0) return
  // The two periods together fit the order budget (105/110 or 10/10).
  // Period two alone exceeds the delivery limit (56/55 people or 120/100 licences).
  await nav('sales')
  await importRows('sales', [sale(second, 'X1', institution ? 1 : 6, true)], /超过原产能/)
  await account()
  await nav('gates')
  assert.match(await panel(), /原评审待复核/)
  assert.equal(await p.locator('.gateHistory').count(), 8)
  await checkGates('sales', /风险/)
  await follow('sales', /试销口径/)
  assert.match(await panel(), institution ? /120 份.*超过原产能 100 份/ : /56 份.*超过原产能 55 份/)

  // Correct one promotion to the exact limit. A licence order belongs in period one.
  if (institution) {
    await p.locator('#rdPanel .rdRow').filter({ hasText: '模拟阅读凭据X1' }).locator('[data-sale=edit]').click()
    await submit({ date: first })
  } else {
    await importRows('sales', [sale(second, 'X1', 5, true)], /更正 1 条/)
  }
  await account()
  await reopenCompleted()
}

for (const width of [1360, 390])
  for (const medium of ['图文', '音频', '视频'])
    for (const [index, route] of routes.entries())
      test('付费' + medium + '专栏从我的选题到 G7 · ' + route.title + ' ' + width, (t) => column(t, width, medium, index))
