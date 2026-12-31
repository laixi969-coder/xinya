// Each receipt represents ten distinct cardholders. Later visits are not new orders.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const venue = require('./venue-setup.cjs')

const today = new Date()
function ago(days) {
  const d = new Date(today)
  d.setDate(d.getDate() - days)
  return d.toLocaleDateString('sv-SE')
}
function card(id, { day = ago(10), price = 120, mature = '', repeat = '', activation = '',
  uses = '', subsequent = '', expired = '' } = {}) {
  return [
    ago(id === 1 ? 96 : 63), '模拟售卡' + id, '校园社群' + id, '自习室前台', '正常价', '是',
    15, 10, 10, 0, price, 150, 50, 300, 10, 0, mature, repeat, '否', '', '', '', '', '', '',
    '桥西店安静区', day, '19:00', '22:00', day, 0, 10, activation, uses, subsequent, expired,
  ].join(',')
}
async function report({ p, click }) {
  const [file] = await Promise.all([p.waitForEvent('download'), click('#rdPanel [data-lab=export]')])
  return fs.readFileSync(await file.path(), 'utf8')
}
async function multi(t, width) {
  const page = await venue(t, width, { price: '每卡 120 元，四次晚自习逐次核销' })
  const { p, nav, click, submit, panel, follow, sign, checkGates, importRows, reconcile, reopenCompleted } = page
  const book = '模拟核对两批各 10 张四次卡，核销不重复入账。'
  const later = (n) => ago(n) + '|19:00|22:00|10'
  await nav('sales')
  await importRows('sales', [card(1, { uses: 4 }), card(2, { uses: 4 })], /新增 2 条/)
  assert.match(await panel(), /次卡待核销 60 次/)
  await reconcile(20, 24, book)
  await checkGates('sales', /待核/, [6, 7])
  await follow('sales', /跨日交付/)

  // The first two cohorts attended on one day. Neither prepayment nor a
  // remaining balance proves a second visit. A later scan does.
  await p.locator('.rdRow').filter({ hasText: '模拟售卡1' }).locator('[data-sale=edit]').click()
  const scans = '#saleForm [name=redemptions]'
  await p.fill(scans, [later(8), later(8)].join('\n'))
  await click('#saleForm [type=submit]')
  assert.match(await p.innerText('#saleForm .rdError'), /时段重复/)
  await submit({ redemptions: later(8) })
  await reconcile(20, 24, book)
  for (let i = 4; i <= 7; i++) await sign(i)
  await reopenCompleted()
  assert.match(await p.locator('.gatePath button').nth(4).getAttribute('title'), /20 单，实际到访 30 人次，结余 ¥1400\.00/)
  assert.match(await p.locator('.gatePath button').nth(6).getAttribute('title'), /2 个实际到访日期/)
  for (const tab of ['supply', 'sales', 'review', 'gates']) {
    await nav(tab)
    assert.match(await panel(), /次卡待核销 50 次/)
  }
  const saved = await report(page)
  assert.match(saved, /次卡待核销 50 次/)
  assert.match(saved, /已核销 20 \/ 40 次，剩余 20 次/)
  assert.ok(saved.includes(ago(8) + ' 19:00–22:00 核销 10 次'))
  await follow('gates', /扩大/)
  await nav('sales')
  await importRows('sales', [
    card(1, { subsequent: [later(8), later(7), later(6)].join(';') }),
    card(2, { subsequent: [later(5), later(4)].join(';'), expired: 10 }),
  ], /更正 2 条/)
  assert.doesNotMatch(await panel(), /次卡待核销/)
  assert.match(await panel(), /已核销 30 \/ 40 次，剩余 0 次.*已失效 10 次/)
  await reconcile(20, 24, book)
  await reopenCompleted()
  assert.match(await p.locator('.gatePath button').nth(4).getAttribute('title'), /20 单，实际到访 70 人次/)
  assert.doesNotMatch(await report(page), /次卡待核销/)

  // Blank columns in a later import must not erase scans or expired credits.
  await nav('sales')
  await click('[data-receipt=sales]')
  const header = (await p.inputValue('#receiptInput')).trim()
  await p.fill('#receiptInput', [header, card(1), card(2)].join('\n'))
  await click('#receiptForm [type=submit]')
  assert.match(await p.innerText('#receiptPreview'), /没有变更/)
  await click('#modal [data-act=close]')
  await importRows('sales', [card(2, { subsequent: '-', expired: 0 })], /更正 1 条/)
  assert.match(await panel(), /次卡待核销 30 次/)
  await reconcile(20, 24, book)
  await reopenCompleted()

  // Changing pilot leaves the liability visible without giving the new one
  // credit for old visits. Follow the reminder to resolve the original batch.
  await page.sample('安静区 B', ago(2))
  await nav('gates')
  assert.match(await panel(), /旧版次卡仍有 30 次待核销/)
  assert.doesNotMatch(await panel(), /次卡待核销 30 次/)
  await click('[data-sale=followUp]')
  await click('[data-sale=edit]:focus')
  assert.equal(await p.inputValue('#saleForm [name=proof]'), '模拟售卡2')
  await submit({ expiredUses: 30 })
  for (const tab of ['sales', 'review', 'gates']) {
    await nav(tab)
    assert.doesNotMatch(await panel(), /旧版次卡仍有/)
    assert.equal(await p.locator('[data-sale=followUp]').count(), 0)
  }
  await checkGates('sales', /风险/)
}

async function monthly(t, width) {
  const page = await venue(t, width, { kind: 'subscription', price: '299 元月卡，激活后满 30 天续费' })
  const { p, nav, click, submit, panel, follow, sign, checkGates, importRows, reconcile, reopenCompleted } = page
  const book = '模拟月卡预付，按激活日核对 30 天内到期客群。'
  const first = card(1, { price: 299, day: ago(56), mature: 10, repeat: 6 })
  const second = (mature, repeat, activation) => card(2, { price: 299, day: ago(5), mature, repeat, activation })
  await nav('sales')
  await importRows('sales', [first, second(0, '')], /新增 2 条/)
  await reconcile(20, 24, book)
  await sign(4)
  await sign(5)
  await checkGates('sales', /待核/, [6, 7])
  await follow('sales', /核对订阅续费/)
  await click('[data-cohort]')
  assert.match(await p.innerText('#cohortForm'), /激活日/)
  await submit({ days: 30, source: '模拟入馆激活日与原价续费账册' })
  assert.match(await panel(), /10 人未到期/)
  assert.doesNotMatch(await panel(), /10 人未追踪/)
  await sign(6)
  await sign(7)
  await reopenCompleted()
  const update = async (row) => {
    await nav('sales')
    await importRows('sales', [row], /更正 1 条/)
    await reconcile(20, 24, book)
  }
  await update(second(10, 5))
  await checkGates('sales', /风险/, [6, 7])
  assert.match(await panel(), /观察期冲突/)

  // Keep the original prepayment and first admission. Starting the contract
  // earlier now makes the same cohort eligible for renewal.
  await update(second(10, 0, ago(31)))
  await checkGates('sales', /风险/, [6, 7])
  assert.match(await panel(), /尚无同客正常价续费/)
  await update(second(1, 1, ago(31)))
  await reopenCompleted()
  const exported = await report(page)
  assert.ok(exported.includes('激活日 ' + ago(31)))
  assert.ok(exported.includes(ago(63)))
  assert.match(exported, /激活批次续费追踪覆盖率 1 \/ 10 人（10%），9 人未追踪/)
  await update(second(10, 5))
  await reopenCompleted()
  assert.doesNotMatch(await report(page), /9 人未追踪/)
}

for (const width of [1360, 390]) {
  test('共享自习室次卡从选题到 G7 · 首访、重复核销、余额、失效和重开 ' + width, (t) => multi(t, width))
  test('共享自习室月卡从选题到 G7 · 延迟激活、零续费、覆盖率与重核 ' + width, (t) => monthly(t, width))
}
