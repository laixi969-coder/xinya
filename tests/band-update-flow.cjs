const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { band } = require('./band-setup.cjs')

function receipt(i, bundle = false, member = false, n = 10) {
  const date = '2025-03-0' + i
  return [
    date, '凭据' + i, '社群' + i, member ? '配套 App' : bundle ? '设备商城' : '官方店', '正常价', '是',
    40, n, n, 0, member ? 19 : 199, member ? 30 : n * 100, 0, 0, n, 0, n, 2,
    bundle && !member ? '是' : '否', '', '', '', '', '', '',
    ...(member ? ['会员', 0, '', '', '', ''] : ['硬件', 0, n, n, n, date]),
  ].join(',')
}
async function exportPlan({ p, click }) {
  const [file] = await Promise.all([p.waitForEvent('download'), click('#rdPanel [data-lab=export]')])
  return fs.readFileSync(await file.path(), 'utf8')
}
for (const width of [1360, 390]) {
  test('智能手环 · G7 后固件与 App 单独升级，失败和待复核阻断扩大，原供应与销售不重复 ' + width, async t => {
    const page = await band(t, width)
    const { p, click, nav, panel, gate, fill, submit, importRows, sign, reconcile, reopenCompleted, checkGates, follow } = page
    await importRows('sales', [receipt(1), receipt(2)], /新增 2 条/)
    await reconcile(20, 40, '核对 20 台硬件销售和首次同步')
    for (let i = 4; i <= 7; i++) await sign(i)
    await reopenCompleted()
    const update = async (fields, failure = false) => {
      await nav('sample')
      await click('[data-update=add]')
      await p.selectOption('#deviceUpdate [name=compatible]', 'yes')
      await p.selectOption('#deviceUpdate [name=rollback]', failure ? 'no' : 'yes')
      await fill({
        date: '2025-04-01', devices: 20, updated: failure ? 6 : 20, synced: failure ? 5 : 20,
        restored: 0, usage: failure ? '断联，等待恢复' : '跑步记录重连后无重复',
        supply: '未换硬件，已核对原报价和支持成本', ...fields,
      })
    }
    const review = async date => {
      await checkGates('sample', /待核/, [3, 6, 7])
      assert.match(await panel(), /升级待复核/)
      await click('[data-update=review]')
      await submit({ date, reviewer: '模拟复核员', reason: '原机型回退与同步验证通过，仅限本批' })
      await reopenCompleted()
    }
    await update({ proof: '固件初测' }, true)
    await click('#deviceUpdate [type=submit]')
    assert.match(await p.innerText('#deviceUpdate .rdError'), /目标版本/)
    await fill({ firmware: '1.1', devices: 21 })
    await click('#deviceUpdate [type=submit]')
    assert.match(await p.innerText('#deviceUpdate .rdError'), /超过实测日已交付未退的 20 台/)
    await submit({ devices: 20 })
    await checkGates('sample', /风险/, [3, 6, 7])
    assert.equal(await p.locator('[data-update=review]').count(), 0)
    await nav('gates')
    for (const i of [4, 5]) assert.match(await gate(i), /已记录/)
    await follow('sample', /升级待整改/)
    await update({ firmware: '1.1', proof: '固件初测' })
    await click('#deviceUpdate [type=submit]')
    assert.match(await p.innerText('#deviceUpdate .rdError'), /已使用/)
    await submit({ proof: '固件修复后复测', date: '2025-04-02' })
    await review('2025-04-03')
    await update({ date: '2025-04-04', app: '2.0', proof: '客户端升级复测' })
    assert.equal(await p.inputValue('#deviceUpdate [name=firmware]'), '1.1')
    await submit()
    await review('2025-04-05')
    const saved = await exportPlan(page)
    assert.match(saved, /固件初测/)
    assert.match(saved, /固件修复后复测/)
    assert.match(saved, /固件 1\.1.*App 2\.0.*客户端升级复测.*模拟复核员/)
    await nav('sales')
    assert.match(await panel(), /2 批 · 净收入 ¥3980\.00 · 累计结余 ¥1980\.00/)
  })

  test('智能手环 · 购机与异渠道会员分别核算，商业对照只按硬件交付量复算到 G7 ' + width, async t => {
    const page = await band(t, width, { mode: 'bundle', route: 2 })
    const { click, submit, panel, importRows, sign, reconcile, reopenCompleted } = page
    await importRows('sales', [receipt(1, true), receipt(2, true, false, 20), receipt(3, true, true)], /新增 3 条/)
    const ledger = await panel()
    assert.match(ledger, /净收入 ¥6160\.00 · 累计结余 ¥3130\.00/)
    assert.match(ledger, /硬件净收入 ¥5970\.00.*会员净收入 ¥190\.00/)
    await click('.cohortPanel article:has-text("配套 App · 会员") [data-cohort]')
    await submit({ days: 30, source: '模拟按会员账户复核续费' })
    await reconcile(30, 40, '核对设备商城硬件交付和会员权益')
    for (let i = 4; i <= 7; i++) await sign(i)
    await reopenCompleted()
    const saved = await exportPlan(page)
    assert.match(saved, /2 个正常价完整周期/)
    assert.match(saved, /净收入 ¥3980\.00，变动 ¥2000\.00/)
    assert.match(saved, /会员净收入 ¥190\.00/)
    // The latest daily hardware margin drops to 990, below the control.
    // Combining periods or counting service fees as hardware would hide this.
    await page.nav('sales')
    await importRows('sales', [receipt(2, true)], /更正 1 条/)
    await reconcile(20, 40, '按第二日更正单复核实际交付量')
    await page.nav('gates')
    assert.match(await page.gate(7), /风险/)
    assert.match(await panel(), /试销复算未独立领先/)
  })
}
