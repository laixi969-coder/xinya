// Real forms and exported evidence, with synthetic ticket and attendance records.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const workshop = require('./workshop-setup.cjs')

const opening = '2025-05-09'
const makeUp = '2025-05-16'
function ticket(id, session, { paid = 5, cancelled = 0, delivered = paid - cancelled, refunded = 0,
  day = opening, wait = 0, fixed = 150, partial = 0 } = {}) {
  return [
    '2025-05-0' + id, '模拟陶艺票' + id, '社区' + id, '陶艺馆报名台', '正常价', paid ? '是' : '否',
    paid + wait, paid, delivered, refunded, 200, 40 * delivered, 10 * paid, fixed, delivered - refunded,
    partial, '', '', '否', '', wait, '', '', '', '',
    session, delivered ? day : '', cancelled, delivered,
  ].join(',')
}

async function registration(t, width) {
  const { p, click, nav, submit, panel, gate, sign, follow, checkGates, importRows, reconcile, reopenCompleted } =
    await workshop(t, width)
  const book = '按模拟报名单和分场签到表逐笔核实。'
  const waitlist = (session) => ticket(3, session, { paid: 0, wait: 2, fixed: 0 })
  const last = (more) => ticket(4, '补课', { paid: 10, day: makeUp, fixed: 300, ...more })
  await nav('supply')
  await click('[data-supply=quote]')
  await p.selectOption('#supplyQuote [name=qc]', 'pass')
  await submit({
    name: '模拟教室', reference: '工位费 10 元，材料 40 元，老师 180 元',
    moq: 12, unit: 10, processing: 0, mold: 0, testing: 0, freight: 40, storage: 180,
    sampleDays: 1, lead: 1, deposit: 100, balanceDays: 0, qualityNote: '按座位号核对工位与工具包',
  })
  await click('[data-supply=scenario]')
  await submit({
    name: '单场预留', production: 12, sales: 10, price: 200, budget: 1500,
    returns: 0, fee: 0, cac: 10, days: 1, collection: 1,
  })

  // Two independent groups paid on separate days. They shared one session.
  await nav('sales')
  // Existing 25-column exports are readable but lack actual attendance evidence.
  const original = [ticket(1, '首场'), ticket(2, '首场'), waitlist('首场')]
  await click('[data-receipt=sales]')
  const header = await p.inputValue('#receiptInput')
  const legacy = [header, ...original].map((line) => line.split(',').slice(0, 25).join(',')).join('\n')
  await p.fill('#receiptInput', legacy)
  await click('#receiptForm [type=submit]')
  assert.match(await p.innerText('#receiptPreview'), /补录活动场次/)
  await submit()
  await checkGates('sales', /风险/)
  await nav('sales')
  await importRows('sales', original, /更正 3 条/)
  await click('[data-receipt=sales]')
  await p.fill('#receiptInput', [header.trim(), ...original].join('\n'))
  await click('#receiptForm [type=submit]')
  assert.match(await p.innerText('#receiptPreview'), /没有变更/)
  await p.fill('#receiptInput', legacy)
  await click('#receiptForm [type=submit]')
  assert.match(await p.innerText('#receiptForm .rdError'), /活动模板/)
  await click('#modal [data-act=close]')
  await reconcile(10, 12, book)
  await nav('gates')
  assert.match(await gate(4), /已记录/)
  await checkGates('sales', /待核/, [6, 7])
  await follow('sales', /跨日交付/)
  // A truly unserved session must still trigger the supply warning.
  await importRows('sales', [waitlist('未开场')], /满额且零成交/)
  await checkGates('supply', /风险/)
  await nav('sales')
  await importRows('sales', [waitlist('首场'), last({ delivered: 0 })], /付款未交付/)
  await checkGates('sales', /风险/)
  await nav('sales')
  assert.match(await panel(), /10 单待交付/)

  // One cancellation and nine check-ins settle all ten orders. No ticket is refunded twice.
  await importRows('sales', [last({ cancelled: 1 })], /结余 ¥2240\.00/)
  assert.doesNotMatch(await panel(), /单待交付/)
  assert.match(await panel(), /净收入 ¥1800\.00/)
  await reconcile(19, 24, book)
  for (let i = 4; i <= 7; i++) await sign(i)
  await reopenCompleted()

  // Rebook the absent customer. Merely changing the booking cannot prove attendance.
  await nav('sales')
  const edit = () => p.locator('.rdRow').filter({ hasText: '模拟陶艺票5' }).locator('[data-sale=edit]').click()
  await importRows('sales', [ticket(5, '首场', { paid: 1, delivered: 0, fixed: 0 })], /付款未交付/)
  await edit()
  await submit({ session: '补课' })
  assert.match(await panel(), /1 单待交付/)
  await checkGates('sales', /风险/)
  await nav('sales')
  await edit()
  await submit({ delivered: 1, units: 1, attendedOn: makeUp, seats: 1, variable: 40 })
  // A different ticket was cancelled before check-in. Its ¥10 acquisition cost remains.
  await importRows('sales', [ticket(6, '补课', { paid: 1, cancelled: 1, fixed: 0 })], /结余 ¥2380\.00/)
  assert.doesNotMatch(await panel(), /单待交付/)
  await reconcile(20, 24, book)
  await reopenCompleted()

  // The second session now has 12 + 1 attendees. A post-attendance refund
  // affects revenue but does not free a seat. 23 total orders fit the two-session budget.
  await nav('sales')
  await importRows('sales', [last({ paid: 12, refunded: 1 })], /更正 1 条/)
  await reconcile(23, 24, book)
  await reopenCompleted()
  for (const tab of ['supply', 'sales', 'review', 'gates']) {
    await nav(tab)
    assert.match(await panel(), /单场容量偏差.*补课.*实际到场 13 人.*12 席.*超出 1 席/)
  }
  const [file] = await Promise.all([p.waitForEvent('download'), click('#rdPanel [data-lab=export]')])
  const report = fs.readFileSync(await file.path(), 'utf8')
  assert.match(report, /到场前全退 1 单 · 未到场/)
  assert.match(report, /单场容量偏差/)
  assert.match(report, /场次 补课.*2025-05-16 实际到场 12 人次/)
  await nav('sales')
  await importRows('sales', [last({ paid: 11, refunded: 1, partial: 1200 })], /更正 1 条/)
  assert.doesNotMatch(await panel(), /单场容量偏差/)
  await checkGates('cost', /风险/)
  await nav('sales')
  await importRows('sales', [last({ paid: 11, refunded: 1 })], /更正 1 条/)
  await reconcile(22, 24, book)
  await reopenCompleted()
}

for (const width of [1360, 390])
  test('线下工作坊从选题到 G7 · 异日付款、候补分行、改期、到场前后退票与单场容量提醒 ' + width,
    (t) => registration(t, width))
