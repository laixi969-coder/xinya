const { test } = require('node:test')
const assert = require('node:assert/strict')
const { band, version } = require('./band-setup.cjs')

async function reconcileSample(page, dates) {
  const rows = dates.map(date => [
    date, '凭据' + date, '客群' + date, '官方店', '正常价', '是', 20, 10, 10, 0,
    199, 1000, 0, 0, 10, 0, 10, 2, '否', '', '', '', '', '', '', '硬件', 0, 10, 10, 10, date,
  ].join(','))
  await page.importRows('sales', rows, /新增 2 条/)
  await page.reconcile(20, 40, '模拟复核当前组合 ' + dates.join('、'))
}

async function signed(t, width, tech = true) {
  const page = await band(t, width, { tech })
  await reconcileSample(page, ['2025-03-01', '2025-03-02'])
  for (let i = 4; i <= 7; i++) await page.sign(i)
  await page.reopenCompleted()
  return page
}

for (const width of [1360, 390]) {
  test('智能手环 · G7 后技术反证优先，重引旧样品无效，复测有新凭据才恢复 ' + width, async t => {
    const { p, nav, panel, click, verify, submit, checkGates, reopenCompleted } = await signed(t, width)
    await nav('spec')
    const sheet = await panel()
    for (const text of ['硬件 HW1', '固件 1.0', '配套 App 1.0', '安卓 14', '联调验收', '硬件单机验收', '60 秒内完成配对', '5 分钟内同步且不重复计步'])
      assert.ok(sheet.includes(text), text)
    await verify('fail', '2025-04-15', '模拟故障录屏')
    await checkGates('technology', /风险/, [3, 7])
    await click('[data-tech=verify]')
    await p.selectOption('#techCheck [name=basis]', '0')
    await p.check('#techCheck [name=confirmed]')
    await click('#techCheck [type=submit]')
    assert.match(await p.innerText('#techCheck .rdError'), /新测试与凭据/)
    await click('#techCheck [data-tech=close]')
    await checkGates('technology', /风险/, [3, 7])
    await verify('pass', '2025-04-16', '模拟修复复测 B')
    await reopenCompleted()
    await nav('technology')
    assert.match(await panel(), /模拟修复复测 B/)

    // Reuse the signed project and reverse the failure order on the narrow screen.
    const generalFirst = width === 390
    async function trial(general, result, day) {
      const date = '2025-05-0' + day
      const proof = (general ? '通用原理' : '当前组合') + ' · 检测单 ' + day
      if (!general) return verify(result, date, proof)
      await nav('technology')
      await click('[data-tech=verify]')
      await p.check('#techCheck [name=universal]')
      await p.selectOption('#techCheck [name=result]', result)
      await p.check('#techCheck [name=confirmed]')
      await submit({
        date, proof, actual: result === 'pass' ? '20 台均亮屏' : '仅 6 台亮屏',
        general: '独立按键台架，不依赖固件、App 和手机系统',
      })
    }
    await trial(generalFirst, 'fail', 1)
    await trial(!generalFirst, 'fail', 2)
    await checkGates('technology', /风险/, [3, 7])
    await trial(!generalFirst, 'pass', 3)
    await checkGates('technology', /风险/, [3, 7])
    await trial(generalFirst, 'pass', 4)
    await reopenCompleted()
  })

  test('智能手环 · 待验版本先补联调，单机通过与历史补录均不能放行，明确回滚须复验 ' + width, async t => {
    const page = await signed(t, width)
    const { p, nav, panel, sample, verify, checkGates, follow, submit } = page
    const b = { name: '手环 B', date: '2025-04-16', deviceVersion: { ...version, firmware: '1.1', app: '1.1' } }
    await sample({ ...b, status: 'pending' })
    await checkGates('sample', /风险/, [3, 7])
    await follow('sample', /补测小批试产 · 手环 B/)
    await sample({ ...b, status: 'fail', edit: true })
    await checkGates('sample', /风险/, [3, 7])
    await sample({ name: '补录旧样品', date: '2025-01-20', deviceVersion: { ...version, firmware: '0.9' } })
    await checkGates('sample', /风险/, [3, 7])
    const current = p.locator('.specRead').filter({ hasText: '当前版本' })
    assert.match(await current.innerText(), /手环 B.*未通过/)
    assert.match(await current.innerText(), /20 台硬件单机正常/)
    assert.match(await current.innerText(), /固件蓝牙协商失败/)
    const a = p.locator('.specRead').filter({ hasText: '手环 A' })
    await a.locator('[data-spec=rollback]').click()
    assert.equal(await p.inputValue('#sampleForm [name=firmware]'), '1.0')
    assert.deepEqual(await p.locator('#sampleForm [name=result]').evaluateAll(xs => xs.map(x => x.value)), Array(3).fill('pending'))
    await submit({ name: '回滚复验', date: '2025-04-17', change: '回滚后重新联调', rollbackReason: '同步失败', rollbackScope: '第一批设备与原机型' })
    await follow('sample', /补测小批试产 · 回滚复验/)
    assert.match(await panel(), /回滚至「手环 A」组合.*第一批设备与原机型/)
    await sample({ name: '回滚复验', date: '2025-04-17', edit: true })
    await checkGates('technology', /风险/, [3, 7])
    await verify()
    await nav('gates')
    assert.equal(await p.locator('.gateHistory').count(), 8)
    await checkGates('sales', /风险|待核/, [4, 7])
    await reconcileSample(page, ['2025-04-21', '2025-04-22'])
    await page.reopenCompleted()
  })

  test('智能手环 · 独立试验按固件、App、机型系统分别复核，明示通用依据才可复用 ' + width, async t => {
    const { p, nav, panel, gate, click, submit, sample, verify, checkGates } = await signed(t, width, 'independent')
    await sample({ name: '固件 B', date: '2025-04-11', deviceVersion: { ...version, firmware: '1.2' } })
    await checkGates('technology', /风险/, [3, 7])
    assert.match(await panel(), /固件 1\.2|实测组合/)
    await verify('pass', '2025-04-12', '模拟固件复测')
    await sample({ name: '机型 C', date: '2025-04-13', phoneOS: '仅 iOS 18' })
    await checkGates('technology', /风险/, [3, 7])
    await click('[data-tech=verify]')
    await p.check('#techCheck [name=universal]')
    await p.selectOption('#techCheck [name=result]', 'pass')
    await p.check('#techCheck [name=confirmed]')
    await submit({
      date: '2025-04-14', actual: '20 台均正常亮屏', proof: '模拟独立台架记录',
      general: '按键直连硬件，亮屏不依赖固件、App 或手机系统',
    })
    await sample({ name: 'App D', date: '2025-04-15', deviceVersion: { ...version, firmware: '1.2', app: '2.0' } })
    await nav('gates')
    assert.match(await gate(3), /已记录/)
    await nav('technology')
    assert.match(await panel(), /通用依据.*按键直连硬件/)
  })
}
