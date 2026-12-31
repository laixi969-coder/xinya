const { test } = require('node:test')
const assert = require('node:assert/strict')
const { service, order } = require('./service-flow.cjs')

async function changePilot(t, width) {
  const {
    p, click, nav, panel, fill, submit, sign, gate, importRows, accept, reconcile, follow, checkGates, reopenCompleted,
  } = await service(t, width)
  const pending = /旧版仍有 1 单已付款未交付/
  const history = p.locator('#rdPanel .rdRow').filter({ hasText: '模拟工单B00' })

  // A current order becomes historical only after switching pilots.
  await nav('sales')
  await importRows('sales', [order(0, { pending: 1 })], /新增/)
  assert.doesNotMatch(await panel(), pending)
  await accept('服务试点 B', '2026-09-02', false)
  await checkGates('sample', /风险/, [7])
  await follow('sample', /整改/)

  await nav('team')
  await click('[data-team=members]')
  await fill({ name: '派单组', role: '上门服务' })
  await click('[data-team=addMember]')
  await submit({ name: '质检组', role: '验收' })
  const task = p.locator('.teamDrafts .rdRow').filter({ hasText: '整改并复测 · 服务试点 B' })
  await task.locator('[data-team=suggest]').click()
  await submit({ owner: '派单组', reviewer: '质检组', deadline: '2030-01-20' })
  await click('[data-team=claim]')
  await submit()
  await checkGates('sample', /风险/, [7])
  await accept('服务试点 C', '2026-09-03')
  await nav('team')
  await click('[data-team=deliver]')
  await submit({ body: '核对机型并锁定备件后按时上门，提交试点 C 验收单。' })
  await nav('gates')
  assert.match(await gate(3), /风险/)
  await checkGates('team', /风险/, [7])
  await follow('team', /复核/)
  await click('[data-team=approve]')
  await submit({ body: '核实试点 C 的派工记录和验收单。' })
  await checkGates('sales', /风险/, [7])

  // The two current batches must stand on their own, even while B00 is unresolved.
  await importRows('sales', [order(1), order(2)], /新增/)
  const account = async () => {
    await nav('sales')
    assert.match(await p.innerText('.saleTotal'), /2 批 .*累计结余 ¥1420\.00/)
    await reconcile(26, 32, '仅核对试点 C 的两批工单')
  }
  await account()
  for (let i = 4; i <= 7; i++) await sign(i)
  await reopenCompleted()
  for (const section of ['sales', 'review', 'gates']) {
    await nav(section)
    assert.match(await panel(), pending, section)
  }
  await p.getByRole('button', { name: /查看待交付批次/ }).click()
  assert.match(await history.innerText(), /历史参照[\s\S]*1 单待交付/)
  await history.locator('[data-sale=edit]:focus').click()
  await submit({ delivered: 6, units: 6, variable: 6 * 95 })
  for (const section of ['sales', 'review', 'gates']) {
    await nav(section)
    assert.doesNotMatch(await panel(), pending, section)
    assert.equal(await p.getByRole('button', { name: /查看待交付批次/ }).count(), 0)
  }
  await account()

  // A new refusal after approval requires investigating demand, not adding another sale.
  await nav('design')
  await click('#basis [data-r=fromPlan]')
  await click('#rContent [data-r=add]')
  await p.selectOption('#eType', 'reject')
  await submit({ when: '2026-09-16', via: '模拟回访', text: '因服务站拒绝改约，住户弃用上门维修。' })
  await click('#req [data-r=tolab]')
  await checkGates('research', /风险/)
  await follow('research', /弃用/)
}

for (const width of [1360, 390])
  test('家电维修换版 · 试点整改、团队复核、旧版履约和弃用反证 ' + width, (t) => changePilot(t, width))
