const assert = require('node:assert/strict')
const projectPage = require('./project-page.cjs')

module.exports = async function venue(t, width, { kind = 'goods', price = '晚间三小时每席 29 元，入座前全退', route, period } = {}) {
  const project = '模拟 · 晚八点安静席'
  const page = await projectPage(t, width, project, route ? '03F' : '09D', {
    target: '共享自习室',
    signal: '新读者预约后仍要逐排找座，打断安静区自习。',
    change: '将预约号、安静区颜色和座位号同步，入口按区分流。',
    test: '新读者 10 人中至少 9 人在 2 分钟内独立就座。',
  })
  const { p, click, nav, submit } = page
  const sign = (i) => page.sign(i, '自习室负责人已核实 G' + i + ' 的模拟记录', '核对下一时段的预约、入座与退款')
  async function sample(name, date, result = 'pass', edit = false) {
    await nav('sample')
    await click(edit ? '[data-spec=editSample]' : '[data-spec=addSample]')
    assert.equal(await p.inputValue('#sampleForm [name=stage]'), '空间试点')
    if (edit) assert.equal(await p.inputValue('#sampleForm [name=name]'), name)
    await p.selectOption('#sampleForm [name=result]', result)
    await submit({
      name, date, change: '入口按预约色标分流，分区与座位同号。',
      ...(result === 'pass' && { actual: '10 位新读者中 9 人在两分钟内自主就座。', source: '模拟门禁清册 ' + name }),
    })
  }
  if (route) {
    if (!(await p.isVisible('.bizCards'))) await click('[data-mix=mode][data-value=business]')
    if (period) {
      await click('.bizEdit summary')
      await p.fill('#bizPeriod', period)
      await p.locator('#bizPeriod').blur()
    }
    await click('[data-business-route]:has-text("' + route + '") [data-mix=route]')
  }
  await nav('gates')
  await click('[data-gate=project]')
  await submit({ name: project, owner: '值班组', deadline: '2030-12-31', next: '核对按时入座人数' })
  await nav('landscape')
  await click('#rdPanel [data-rd=market]')
  await click('[data-r=addMarket]')
  await submit({ via: '模拟邻里书房', when: '2025-01-10', text: '附近自习室 3 小时 32 元，首次找座需 6 分钟。' })
  await click('#req [data-r=tolab]')
  await sign(0)
  await nav('design')
  await click('#basis [data-r=fromPlan]')
  await click('#req [data-r=setup]')
  await p.selectOption('#rKind', kind)
  await submit({ payer: route && kind === 'business' ? '团体负责人统一支付' : '读者本人', price, alt: '周末到店现场排队' })
  for (const [type, text] of [['old', '读者排队问路，等待六分钟。'], ['use', '读者确认预约区位，按同色标记自主入座。']]) {
    await click('#rContent [data-r=add]')
    await p.selectOption('#eType', type)
    await submit({ text, via: '模拟社区读者访谈', when: '2025-01-15' })
  }
  await click('#req [data-r=tolab]')
  if (route) {
    await nav('design')
    await click('.mixSteps [data-mix=compare]')
    const groups = p.locator('#mixForm [name=count], #mixForm [name=without]')
    for (const [i, n] of [40, 14, 20, 34, 24, 27, 23].slice(0, await groups.count()).entries())
      await groups.nth(i).fill(String(n))
    await page.fill({ source: '模拟同价独立分组，每组 40 名新读者，记录实际到访与独立入座。' })
    await click('#mixForm button.primary')
    await p.waitForSelector('#modal', { state: 'hidden' })
  }
  await sign(1)
  await nav('spec')
  await click('[data-spec=edit]')
  await submit({
    promise: '两分钟自主就座', target: '10 人至少 9 人按时找到预约座位',
    metric: '首次独立入座人数', method: '核对门禁时间和座号',
  })
  await sign(2)
  await sample('安静区 A', '2025-02-01')
  await sign(3)
  return { ...page, sign, sample }
}
