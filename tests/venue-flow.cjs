// The same receipt is amended throughout. Keep payment, scheduled visits and
// actual admission independent and verify the resulting decisions in the UI.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const venue = require('./venue-setup.cjs')

const first = '2025-05-09'
const second = '2025-05-16'
const account = '按两晚预约清册、门禁记录和退订凭据核对，固定费用按每晚分摊。'
function booking(id, day, {
  payment = '2025-05-02', paid = 10, cancelled = 0, delivered = paid - cancelled, refunded = 0,
  fixed = 120, wait = 0, partial = 0, scheduled = day, start = '20:00', end = '23:00',
} = {}) {
  return [
    payment, '模拟预约' + id, '社区' + id, '前台', '正常价', paid ? '是' : '否',
    paid + wait, paid, delivered, refunded, 29, delivered * 3, paid * 2, fixed, delivered - refunded,
    partial, '', '', '否', '', wait, '', '', '', '',
    '桥西店安静区', scheduled, start, end, delivered ? day : '', cancelled, delivered, '', '', '', '',
  ].join(',')
}
async function visits(t, width) {
  const { p, nav, panel, click, submit, gate, sign, importRows, follow, checkGates, reconcile, reopenCompleted } =
    await venue(t, width)
  await nav('supply')
  await click('[data-supply=quote]')
  await p.selectOption('#supplyQuote [name=qc]', 'pass')
  await submit({
    name: '模拟自习室', reference: '每席 5 元，每晚值班 60 元，耗材每人 3 元',
    moq: 12, unit: 5, processing: 0, mold: 0, testing: 0, freight: 3, storage: 60,
    sampleDays: 1, lead: 1, deposit: 100, balanceDays: 0, qualityNote: '核对分区与座号',
  })
  await click('[data-supply=scenario]')
  await submit({
    name: '单时段预留', production: 12, sales: 12, price: 29, budget: 150,
    returns: 0, fee: 0, cac: 2, days: 1, collection: 1,
  })
  assert.match(await panel(), /资金缺口 ¥30.00/)
  await follow('supply', /资金风险/)
  await click('[data-supply=editScenario]')
  await submit({ budget: 240 })
  await follow('sales', /真实交易/)

  const a = booking(1, first, { paid: 5, fixed: 60 })
  const b = booking(2, first, { paid: 5, fixed: 60, payment: '2025-05-04' })
  const wait = (day) => booking(3, day, { paid: 0, wait: 2, fixed: 0 })
  const next = (opts) => booking(4, second, { paid: 12, refunded: 1, ...opts })
  const initial = [a, b, wait(first)]
  await click('[data-receipt=sales]')
  const header = (await p.inputValue('#receiptInput')).trim()
  assert.match(header, /场地与分区,预约日,开始时间,结束时间,实际到访日,到访前全退,实际到访人次/)
  const legacy = [header, ...initial].map((line) => line.split(',').slice(0, 25).join(',')).join('\n')
  await p.fill('#receiptInput', legacy)
  await click('#receiptForm [type=submit]')
  assert.match(await p.innerText('#receiptPreview'), /补录空间分区/)
  await submit()
  await checkGates('sales', /风险/)
  await nav('sales')
  await importRows('sales', initial, /更正 3 条/)
  await click('[data-receipt=sales]')
  await p.fill('#receiptInput', [header, ...initial].join('\n'))
  await click('#receiptForm [type=submit]')
  assert.match(await p.innerText('#receiptPreview'), /没有变更/)
  await p.fill('#receiptInput', legacy)
  await click('#receiptForm [type=submit]')
  assert.match(await p.innerText('#receiptForm .rdError'), /空间模板/)
  await click('#modal [data-act=close]')
  await reconcile(10, 12, account)
  await nav('gates')
  assert.match(await gate(4), /已记录/)
  await checkGates('sales', /待核/, [6, 7])
  await follow('sales', /跨日交付/)
  // An isolated waitlist with no seats delivered must still block.
  await importRows('sales', [wait(second)], /满额且零成交/)
  await checkGates('supply', /风险/)
  await nav('sales')
  await importRows('sales', [wait(first), next({ delivered: 11 })], /付款未交付/)
  await checkGates('sales', /风险/)
  await follow('sales', /台账/)
  assert.match(await panel(), /1 单待交付/)
  await importRows('sales', [next()], /结余 ¥259.00/)
  assert.doesNotMatch(await panel(), /单待交付/)
  await reconcile(22, 24, account)
  await follow('gates', /有条件扩大/)
  for (let i = 4; i <= 7; i++) await sign(i)
  await reopenCompleted()
  assert.match(await p.locator('.gatePath button').nth(6).getAttribute('title'), /2 个实际到访日期/)

  await nav('sales')
  const edit = (id) => p.locator('#rdPanel .rdRow').filter({ hasText: '模拟预约' + id }).locator('[data-sale=edit]').click()
  await edit(2)
  // All payments now share a date, but two independent evenings were delivered.
  await submit({ date: '2025-05-02' })
  await reconcile(22, 24, account)
  await reopenCompleted()
  await nav('sales')
  // 10 reservations, 9 admitted and one cancelled. Separately record an
  // entirely cancelled booking, whose acquisition cost is still paid.
  const amended = (opts) => next({ paid: 10, refunded: 0, cancelled: 1, ...opts })
  const extra = (opts) => booking(5, first, { paid: 1, fixed: 0, delivered: 0, ...opts })
  await importRows('sales', [amended(), extra()], /付款未交付/)
  assert.match(await panel(), /净收入 ¥261.00/)
  await edit(5)
  await submit({ scheduledOn: second })
  assert.match(await panel(), /1 单待交付/)
  await edit(5)
  assert.equal(await p.inputValue('#saleForm [name=date]'), '2025-05-02')
  await submit({ cancelled: 1 })
  assert.doesNotMatch(await panel(), /单待交付/)
  assert.match(await panel(), /累计结余 ¥212.00/)
  await reconcile(19, 24, account)
  await reopenCompleted()
  // A post-visit refund does not release the seat. Totals are only 23/24.
  await nav('sales')
  await importRows('sales', [next({ paid: 13 })], /更正 1 条/)
  await reconcile(23, 24, account)
  await reopenCompleted()
  const warning = /单时段容量偏差.*桥西店安静区.*2025-05-16.*实际到访 13 人.*12 席.*超出 1 席/
  for (const tab of ['supply', 'review', 'gates', 'sales']) {
    await nav(tab)
    assert.match(await panel(), warning)
  }
  const [file] = await Promise.all([p.waitForEvent('download'), click('#rdPanel [data-lab=export]')])
  const report = fs.readFileSync(await file.path(), 'utf8')
  assert.match(report, warning)
  assert.match(report, /到访前全退 1 单 · 未到访/)
  assert.match(report, /实际到访 13 人次/)
  await importRows('sales', [next({ partial: 150 })], /未获正结余/)
  assert.doesNotMatch(await panel(), /单时段容量偏差/)
  await checkGates('cost', /风险/)
  await follow('cost', /成本/)
  await nav('sales')
  await importRows('sales', [next()], /更正 1 条/)
  await reconcile(22, 24, account)
  await reopenCompleted()
}

async function versions(t, width) {
  const { p, nav, panel, click, submit, sample, sign, importRows, follow, checkGates, reconcile, reopenCompleted, projectList, confirmCost } =
    await venue(t, width)
  await nav('sales')
  await importRows('sales', [booking(1, first), booking(2, second)], /新增 2 条/)
  await reconcile(20, 24, account)
  for (let i = 4; i <= 7; i++) await sign(i)
  await reopenCompleted()
  await sample('安静区 B', '2025-06-01', 'pending')
  await p.reload()
  await projectList('risk', true)
  assert.match(await panel(), /原评审待复核/)
  assert.equal(await p.locator('.gateHistory').count(), 8)
  await checkGates('sample', /风险/, [4, 6, 7])
  await follow('sample', /补测空间试点.*安静区 B/)
  await sample('安静区 B', '2025-06-01', 'pass', true)
  await checkGates('sales', /风险/)
  await nav('sales')
  await click('[data-sale=edit]')
  await submit({ delivered: 9, units: 9, seats: 9, variable: 27 })
  const current = ['2025-06-07', '2025-06-14'].map((day, i) => booking(3 + i, day, { payment: '2025-06-02' }))
  await importRows('sales', current, /新增 2 条/)
  await reconcile(20, 24, account)
  await reopenCompleted()
  for (const section of ['sales', 'review', 'gates']) {
    await nav(section)
    assert.match(await panel(), /旧版仍有 1 单已付款未交付/)
  }
  await click('[data-sale=followUp]')
  await p.locator('[data-sale=edit]:focus').click()
  await submit({ cancelled: 1 })
  assert.doesNotMatch(await panel(), /旧版仍有/)
  assert.match(await panel(), /当前样品全批次.*2 批.*累计结余 ¥240.00/)
  await checkGates('cost', /待核/)
  await follow('cost', /核对成本/)
  await confirmCost(20, 24, account)
  await reopenCompleted()
  await nav('technology')
  await click('[data-tech=add]')
  await submit({ name: '入口与座位同色编号', cost: '每席 5 元', source: '模拟门禁记录' })
  await click('[data-tech=verify]')
  await p.selectOption('#techCheck [name=basis]', '0')
  await p.check('#techCheck [name=confirmed]')
  await submit()
  await sample('安静区 C', '2025-07-01', 'pending')
  await checkGates('sample', /风险/, [3, 4, 6, 7])
  await follow('sample', /补测空间试点.*安静区 C/)
  await sample('安静区 C', '2025-07-01', 'pass', true)
  await checkGates('technology', /风险/, [3, 7])
  await follow('technology', /复测技术路线/)
  await click('[data-tech=verify]')
  await p.selectOption('#techCheck [name=basis]', '0')
  assert.match(await p.innerText('#techCheck [name=basis] option:checked'), /安静区 C/)
  await p.check('#techCheck [name=confirmed]')
  await submit()
  await follow('sales', /真实交易/)
  const revised = ['2025-07-07', '2025-07-14'].map((day, i) => booking(5 + i, day, { payment: '2025-07-02' }))
  await importRows('sales', revised, /新增 2 条/)
  await reconcile(20, 24, account)
  await reopenCompleted()
  await nav('spec')
  await click('[data-spec=edit]')
  await submit({ target: '10 人均需独立入座' })
  await follow('sample', /按当前任务书验收空间试点/)
}

for (const width of [1360, 390]) {
  test('共享自习室从选题到 G7 · 预付、跨日、候补、退订、改期与单时段容量偏差 ' + width, (t) => visits(t, width))
  test('共享自习室换版 · 旧版履约、补测、技术引用与重新核账 ' + width, (t) => versions(t, width))
}
