// Start each pricing model in a fresh offline browser using only the controls visible to a user.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const projectPage = require('./project-page.cjs')
const fs = require('node:fs')

// Monthly plan. Only the first payment counts towards revenue. Renewals track the same users.
function batch(date, group, users, renewed) {
  return [
    date, '模拟开通凭据' + group, '社群' + group, 'App 内订阅', '正常价', '是',
    100, users, users, 0, 29, 3 * users, 2 * users, 200, users, 0, users, renewed, '否', '', '', '', '', '', '',
  ].join(',')
}

// B charges ¥8 per export, with ¥2.80 variable cost and ¥240 fixed per period.
function order(date, id, count, fixed = 240) {
  return [
    date, '模拟凭据' + id, '办公区' + id, '首次使用页面', '正常价', '是',
    120, count, count, 0, 8, (count * 2.8).toFixed(2), 0, fixed, count, 0, 40, 12, '是', '', '', '', '', '', '',
  ].join(',')
}

// G0–G3. Apply the same topic, then validate the pricing model and accept a prototype.
async function prototype(t, width, kind) {
  const name = { subscription: '订阅', goods: '按次付费', internal: '内部使用' }[kind]
  const project = '模拟 · 点记会议纪要 App · ' + name
  const page = await projectPage(t, width, project, '05A', {
    target: kind === 'subscription' ? '按月付费的会议纪要 App' : '会议纪要 App',
    signal: '项目经理每周开项目会，会后回听 20 分钟找负责人和截止日期，还会漏掉行动项。',
    change: '在会议中一键标记决定，会后点标记回到上下文，核对责任人和日期再导出行动项。',
    test: '给 10 名主持人同一份模拟会议，观察能否在 90 秒内导出三条正确行动项。',
  })
  const { p, click, nav, fill, submit } = page
  assert.match(await p.innerText('#rdNav'), /试点验收[\s\S]*容量与资金/)
  if (kind === 'goods') {
    if (!(await p.isVisible('.bizCards'))) await click('[data-mix=mode][data-value=business]')
    await click('[data-business-route="1"] [data-mix=route]')
  }
  await nav('gates')
  await click('[data-gate=project]')
  await submit({ name: project, owner: '项目组', deadline: '2030-01-15', next: '核实回听代价' })

  const sign = (i) => page.sign(i, name + ' G' + i + ' 已核实本阶段依据', '跟踪行动项导出与使用情况')
  async function evidence(kind, when, text, via = '模拟工作日志 ' + when) {
    await nav('design')
    await click('#basis [data-r=fromPlan]')
    await click('#rContent [data-r=add]')
    await p.selectOption('#eType', kind)
    await submit({ text, via, when })
    await click('#req [data-r=tolab]')
  }
  async function accept(stage, name, date) {
    await nav('sample')
    await click('[data-spec=addSample]')
    await p.selectOption('#sampleForm [name=stage]', stage)
    await p.selectOption('#sampleForm [name=result]', 'pass')
    await submit({
      name, date, source: '模拟验收单 ' + name, change: '核对并导出行动项',
      actual: '10 人均在 90 秒内正确导出三条行动项',
    })
  }
  async function orders(...rows) {
    await nav('sales')
    await page.importRows('sales', rows, /新增/)
  }
  async function account(count, capacity) {
    await nav('sales')
    await page.reconcile(count, capacity, '模拟凭据 · ' + name)
  }

  await nav('landscape')
  await click('#rdPanel [data-rd=market]')
  await click('[data-r=addMarket]')
  await submit({ via: '模拟访谈', when: '2025-02-01', text: '协调员常在录音中断后重新整理纪要。' })
  await click('#req [data-r=tolab]')
  await sign(0)
  await nav('design')
  await click('#basis [data-r=fromPlan]')
  await click('#req [data-r=setup]')
  if (kind === 'subscription') assert.equal(await p.inputValue('#rKind'), kind)
  else await p.selectOption('#rKind', kind)
  await submit({
    user: '例会主持人', scene: '周会后提取行动项', alt: '回听并手工转抄三条行动项',
    payer: kind === 'internal' ? '' : '主持人本人',
    price: { subscription: '每 30 天 29 元，按账户订阅', goods: '每次 8 元', internal: '无偿内部使用' }[kind],
  })
  await click('#req [data-r=tolab]')
  await evidence('old', '2025-02-02', '会后回听 20 分钟，手工抄下负责人和截止日期。')
  if (kind !== 'internal') await evidence('use', '2025-02-03', '主持人按标记核对并导出三条行动项。')
  if (kind === 'goods') {
    await nav('design')
    await click('.mixSteps [data-mix=compare]')
    const groups = p.locator('#mixForm [name=count], #mixForm [name=without]')
    for (const [i, n] of [40, 14, 20, 34, 24, 27, 23].entries()) await groups.nth(i).fill(String(n))
    await fill({ source: '模拟同价测试，每组 40 人，恢复中断纪要并核验导出。' })
    await click('#mixForm button.primary')
    await p.waitForSelector('#modal', { state: 'hidden' })
  }
  await sign(1)
  await nav('spec')
  await click('[data-spec=edit]')
  await submit({
    promise: '90 秒内导出三条行动项', metric: '完成时间和遗漏数',
    target: '10 人中至少 9 人在 90 秒内完成三条且无遗漏', method: '匿名测试记录对照原始三条行动项',
  })
  await sign(2)
  await accept('界面原型', '原型 P', '2025-03-01')
  await sign(3)
  return { ...page, sign, evidence, accept, orders, account }
}

async function subscribe(t, width) {
  const { p, click, nav, submit, panel, gate, sign, follow, accept, orders, account, reopenCompleted } =
    await prototype(t, width, 'subscription')
  await accept('应用试运行', '试运行 C', '2026-08-08')

  // Both batches are profitable, but the most recent group has no renewals.
  const first = '2026-09-01'
  const recent = new Date()
  recent.setDate(recent.getDate() - 45)
  const second = recent.toLocaleDateString('sv-SE')
  await orders(batch(first, '甲', 40, 20), batch(second, '乙', 50, 0))
  async function windowDays(days) {
    await nav('sales')
    await click('[data-cohort]')
    await submit({ days, source: '模拟 App 账户订阅账单' })
  }
  await windowDays(30)
  await account(90, 120)
  await sign(4)
  await sign(5)
  for (const i of [6, 7]) assert.match(await gate(i), /风险/)
  assert.match(await panel(), /尚无同客正常价续费/)

  // Correcting renewals alone cannot turn two independent groups on one date into two periods.
  async function correct(date) {
    await nav('sales')
    await p.locator('#rdPanel .rdRow').filter({ hasText: '模拟开通凭据乙' }).locator('[data-sale=edit]').click()
    await submit({ date, repeat: 30 })
    await nav('gates')
    assert.match(await gate(4), /待核/)
    await account(90, 120)
  }
  await correct(first)
  await nav('gates')
  assert.match(await gate(4), /已记录/)
  for (const i of [6, 7]) assert.match(await gate(i), /待核/)
  await click('.gatePath button:has-text("G7")')
  assert.match(await panel(), /模拟开通凭据乙/)
  await follow('sales', /跨日|跨期/)

  await correct(second)
  await nav('sales')
  assert.match(await panel(), /50 \/ 90 人（55\.56%）/)
  assert.match(await panel(), /累计结余 ¥1760\.00/)
  await sign(6)
  await follow('gates', /有条件扩大一批/)
  await sign(7)
  await reopenCompleted()
  async function report() {
    const [file] = await Promise.all([p.waitForEvent('download'), click('#rdPanel [data-lab=export]')])
    return fs.readFileSync(await file.path(), 'utf8')
  }
  const markdown = await report()
  for (const text of ['订阅与续费', '每期 30 天 · 模拟 App 账户订阅账单', '应用试运行', '1760.00', 'G7 扩张决策'])
    assert.ok(markdown.includes(text), text)

  // The same payments are ineligible under a longer renewal window.
  await windowDays(60)
  await nav('gates')
  for (const i of [6, 7]) assert.match(await gate(i), /风险/)
  const revised = await report()
  for (const text of ['每期 60 天', '观察期冲突', '原评审待复核']) assert.ok(revised.includes(text), text)
  assert.doesNotMatch(revised, /每期 30 天 · 模拟 App 账户订阅账单|有条件扩大一批/)
  await windowDays(30)
  await reopenCompleted()

  // A correction after sign-off must also withdraw the expansion recommendation, not the signed history.
  await correct(first)
  await nav('gates')
  assert.match(await panel(), /原评审待复核/)
  assert.equal(await p.locator('.gateHistory').count(), 8)
  await follow('sales', /跨日|跨期/)
}

async function payPerUse(t, width) {
  const { p, click, nav, submit, panel, gate, sign, follow, accept, orders, account, reopenCompleted } =
    await prototype(t, width, 'goods')
  async function edit(id, fields) {
    await nav('sales')
    const row = p.locator('#rdPanel .rdRow').filter({ hasText: '模拟凭据' + id })
    await row.locator('[data-sale=edit]').click()
    await submit(fields)
  }
  // Even a profitable prototype cannot substitute for an application pilot.
  async function followPilotLink() {
    await click('.gatePath button:has-text("G7")')
    assert.match(await panel(), /登记试点版本/)
  }
  await followPilotLink()
  await orders(order('2025-03-31', 'P1', 86), order('2025-04-30', 'P2', 88))
  // Resolve an outstanding payment before a new pilot archives the prototype orders.
  await edit('P1', { paid: 87 })
  await nav('gates')
  assert.match(await panel(), /付款未交付/)
  await click('.gatePath button:has-text("G7")')
  assert.match(await panel(), /模拟凭据P1/)
  await follow('sales', /试销台账/)
  await edit('P1', { paid: 86 })
  await account(174, 360)
  await follow('sample', /试运行/)
  await nav('gates')
  assert.match(await gate(7), /风险/)
  await followPilotLink()
  await accept('应用试运行', '试运行 R', '2025-05-01')
  await nav('gates')
  assert.match(await gate(4), /风险/)
  assert.match(await panel(), /尚无当前|历史试销/)

  // Two groups share the same bill. 179 exports fit the 180-export limit.
  await orders(order('2025-05-31', 'R1', 89, 120), order('2025-05-31', 'R2', 90, 120))
  await account(179, 360)
  await nav('gates')
  for (const i of [4, 6, 7]) assert.match(await gate(i), /风险/)
  assert.match(await panel(), /去重并合并/)
  await click('.gatePath button:has-text("G7")')
  assert.match(await panel(), /模拟凭据R1/)
  await follow('sales', /试销|经营|合并/)

  // Correct the pilot receipts. Only these two periods count, excluding P1 and P2.
  for (const [id, date, n] of [['R1', '2025-05-31', 90], ['R2', '2025-06-30', 92]]) {
    await edit(id, { date, paid: n, delivered: n, units: n, variable: (n * 2.8).toFixed(2), fixed: 240 })
  }
  await account(182, 360)
  await nav('gates')
  assert.match(await panel(), /交付未退 182 人，结余 ¥466\.40/)
  for (let i = 4; i <= 7; i++) await sign(i)
  await reopenCompleted()
}

async function internalUse(t, width) {
  const { p, click, nav, submit, gate, sign, follow, evidence, accept, reopenCompleted } =
    await prototype(t, width, 'internal')
  await evidence('use', '2026-10-04', '项目助理用试用版在 80 秒内导出三项，均正确。')
  await sign(4)
  await accept('应用试运行', '内部试运行', '2026-10-05')
  await sign(5)

  // Editing a second observer's date cannot turn one meeting into two periods of usage.
  await evidence('use', '2026-10-04', '同场周会的另一份记录，助理用时 80 秒。', '模拟同场观察员')
  async function pending(when) {
    await nav('gates')
    for (const i of [6, 7]) assert.match(await gate(i), /待核/, `G${i} 不能把「${when}」算成第二期`)
  }
  await pending('2026-10-04')
  for (const when of ['2026年10月4日', '日期不明', '2026-02-30']) {
    await nav('design')
    await click('#basis [data-r=fromPlan]')
    const record = p.locator('#rContent .ecard').filter({ hasText: '模拟同场观察员' })
    await record.locator('[data-r=evEdit]').click()
    await submit({ when })
    assert.ok((await record.innerText()).includes(when))
    await click('#req [data-r=tolab]')
    await pending(when)
  }

  // A second, dated session suffices without any orders or receipts.
  await evidence('use', '2026年10月12日', '第二周主动使用，三项均无误，用时 70 秒。')
  await sign(6)
  await follow('gates', /阶段决策|阶段评审/)
  assert.match(await p.innerText('#basis'), /进入阶段决策/)
  await sign(7)
  await reopenCompleted()
  await evidence('reject', '2026-10-18', '助理因导出格式异常被迫返工，停止使用，改回手工记录。')
  await nav('gates')
  for (const i of [4, 6, 7]) assert.match(await gate(i), /风险/)
}

for (const width of [1360, 390]) {
  test('会议纪要 App 从我的选题到 G7 · 订阅 ' + width, (t) => subscribe(t, width))
  test('会议纪要 App 从我的选题到 G7 · 按次付费 ' + width, (t) => payPerUse(t, width))
  test('会议纪要 App 从我的选题到 G7 · 内部使用 ' + width, (t) => internalUse(t, width))
}
