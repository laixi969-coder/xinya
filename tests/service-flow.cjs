// Independent household repair visits. B00 is the earlier pilot used in the version-change tests.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const projectPage = require('./project-page.cjs')

function order(i, { pending = 0, full = 0, partial = 0 } = {}) {
  const [date, source, count, refunds] = [
    ['2026-09-01', '北苑', 6, 0],
    ['2026-09-08', '东苑', 12, 0],
    ['2026-09-15', '西苑', 14, 1],
  ][i]
  const paid = full ? 0 : count
  const delivered = paid - pending
  const refunded = full ? 0 : refunds
  return [
    date, '模拟工单B0' + i, source, '售后预约台', '正常价', '是',
    full || 20, paid, delivered, refunded, 180, delivered * 95, paid * 5, paid ? 240 : 0, delivered - refunded,
    partial, '', '', '否', '', full, '', '', '', '',
  ].join(',')
}

async function service(t, width) {
  const project = '模拟 · 准时修家电维修'
  const page = await projectPage(t, width, project, '10F', {
    target: '家电维修',
    signal: '住户请假等师傅，第一次到场才发现缺配件，又要另约一天。',
    change: '预约时登记机型和故障，师傅领件后再约时，完工由住户确认。',
    test: '10 张工单至少 9 单如约上门、一次完工并由住户验收。',
  })
  const { p, click, nav, fill, submit } = page
  const sign = (i) => page.sign(i, '维修组已核实 G' + i + ' 依据', '限定服务片区，每日最多 16 单')
  async function accept(name, date, pass = true) {
    await nav('sample')
    await click('[data-spec=addSample]')
    await p.selectOption('#sampleForm [name=stage]', '服务试点')
    await p.selectOption('#sampleForm [name=result]', pass ? 'pass' : 'fail')
    if (!pass) await fill({ reason: '跨区上门未预留路程时间', fix: '缩小片区，改约后重新派单' })
    await submit({
      name, date, change: '按机型锁定备件后预约', source: '模拟验收单 ' + name,
      actual: pass ? '10 单中 9 单按时到场、一次完工并签收' : '10 单中 3 单未能按时到场',
    })
  }

  assert.match(await p.innerText('#rdNav'), /试点验收[\s\S]*容量与资金/)
  await nav('gates')
  await click('[data-gate=project]')
  await submit({ name: project, owner: '维修组', deadline: '2030-01-31', next: '核实返程代价' })
  await nav('landscape')
  await click('#rdPanel [data-rd=market]')
  await click('[data-r=addMarket]')
  await submit({ via: '模拟社区服务站访谈', when: '2026-06-12', text: '备件不齐导致改约，上门报价 180 元。' })
  await click('#req [data-r=tolab]')
  await sign(0)

  await nav('design')
  await click('#basis [data-r=fromPlan]')
  await click('#req [data-r=setup]')
  await p.selectOption('#rKind', 'goods')
  await submit({ payer: '报修住户本人', price: '每单 180 元', alt: '电话报修后等师傅到场看机型' })
  for (const [kind, text] of [['old', '住户为同一台家电的维修请假两次。'], ['use', '预约时先填写机型，领件后再约上门。']]) {
    await click('#rContent [data-r=add]')
    await p.selectOption('#eType', kind)
    await submit({ text, via: '模拟预约台记录', when: '2026-06-18' })
  }
  await click('#req [data-r=tolab]')
  await sign(1)
  await nav('spec')
  await click('[data-spec=edit]')
  await submit({
    promise: '如约上门一次完工', target: '10 单至少 9 单达标', metric: '按时到场并签收的工单数',
    method: '按预约时间对照领件单、到场和完工回单',
  })
  await sign(2)
  await accept('服务试点 A', '2026-07-18')
  await sign(3)
  return { ...page, sign, accept }
}

module.exports = { service, order }

async function repair(t, width) {
  const {
    p, nav, click, submit, panel, gate, sign, checkGates, follow, projectList, importRows,
    confirmCost, reconcile, reopenCompleted,
  } = await service(t, width)
  const book = '模拟售后工单 B01、B02，两天共 32 个时段，含一笔全退'

  // Four technicians reserve four slots each. The budget must cover ¥240 + 14 × (¥95 + ¥5).
  await nav('supply')
  await click('[data-supply=quote]')
  await p.selectOption('#supplyQuote [name=qc]', 'pass')
  await submit({
    name: '模拟维修站', reference: '每人 4 个时段，工时和备件周转预留 15 元，逐单履约 95 元',
    moq: 16, unit: 5, processing: 10, mold: 0, testing: 0, freight: 95, storage: 0,
    sampleDays: 1, lead: 1, deposit: 100, balanceDays: 0, qualityNote: '模拟验收单与领件清单核对通过',
  })
  await click('[data-supply=scenario]')
  await submit({
    name: '东苑单日预留', production: 16, sales: 14, price: 180, budget: 1200,
    returns: 0, fee: 0, cac: 5, days: 1, collection: 1,
  })
  assert.match(await projectList('risk'), /资金缺口 ¥440\.00/)
  await click('[data-supply=editScenario]')
  await submit({ budget: 2000 })

  // Outstanding payments and a full schedule require different corrective actions.
  await nav('sales')
  await importRows('sales', [order(1), order(2, { pending: 1 })], /付款未交付/)
  await checkGates('sales', /风险/)
  await follow('sales', /台账/)
  await importRows('sales', [order(2, { full: 12 })], /满额且零成交/)
  await checkGates('supply', /风险/)
  await follow('supply', /交付能力|供给|容量/)

  // The same two paid batches require different destinations before and after copying the totals.
  await nav('sales')
  await importRows('sales', [order(2)], /结余 ¥1420\.00/)
  await checkGates('sales', /待核/)
  await follow('sales', /核对/)
  await click('[data-sale=cost]')
  await click('[data-sale=confirmCost]')
  await p.waitForSelector('#modal', { state: 'hidden' })
  await checkGates('cost', /待核/)
  await follow('cost', /实账/)
  await confirmCost(26, 32, book)

  // Removing only the payer must leave the matching bill intact.
  await click('#req [data-r=setup]')
  await submit({ payer: '' })
  await click('#req [data-r=tolab]')
  await checkGates('research', /待核/)
  await follow('research', /付款/)
  await click('#req [data-r=setup]')
  await submit({ payer: '报修住户本人' })
  await click('#req [data-r=tolab]')
  await nav('sales')
  assert.match(await panel(), /累计结余 ¥1420\.00/)
  for (let i = 4; i <= 7; i++) await sign(i)
  await reopenCompleted()

  // A refund turns B02 negative even though the aggregate remains profitable.
  await nav('sales')
  await importRows('sales', [order(2, { partial: 800 })], /结余 ¥620\.00/)
  assert.match(await panel(), /结余 ¥-100\.00/)
  await nav('gates')
  assert.match(await panel(), /原评审待复核/)
  assert.equal(await p.locator('.gateHistory').count(), 8)
  await checkGates('cost', /风险/)
  await follow('cost', /成本/)
  assert.equal(await p.isChecked('#rNumbers [name=actual]'), false)
  await nav('sales')
  await importRows('sales', [order(2)], /结余 ¥1420\.00/)
  await nav('gates')
  assert.match(await gate(7), /待核/)
  await nav('sales')
  await reconcile(26, 32, book)
  await reopenCompleted()
}

if (require.main === module)
  for (const width of [1360, 390]) {
    test('家电维修从我的选题到 G7 · 上门、满额、核账与退款 ' + width, (t) => repair(t, width))
  }
