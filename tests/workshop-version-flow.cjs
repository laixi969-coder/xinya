const { test } = require('node:test')
const assert = require('node:assert/strict')
const workshop = require('./workshop-setup.cjs')

async function versions(t, width) {
  const {
    p, nav, click, panel, submit, sign, sample, checkGates, follow, projectList,
    importRows, reconcile, reopenCompleted,
  } = await workshop(t, width)

  async function settle(version, dates) {
    await nav('sales')
    await click('[data-sale=add]')
    assert.equal(await p.innerText('#saleForm [name=sampleId] option:checked'), '试办 ' + version)
    await click('[data-sale=close]')
    const rows = dates.map((date, i) => [
      date, '模拟签到凭据' + version + i, '学员社群' + version + i, '陶艺馆报名台', '正常价', '是',
      12, 11, 10, 0, 200, 400, 100, 300, 10, 0, '', '', '否', '', 0, '', '', '', '',
      '场次' + version + i, date, 1, 10,
    ].join(','))
    await importRows('sales', rows, /新增/)
    await reconcile(20, 20, '仅核对试办 ' + version + ' 两场各 10 人的签到记录')
    if (version === 'A') for (let i = 4; i <= 7; i++) await sign(i)
    await reopenCompleted()
    assert.match(await p.locator('.gatePath button').nth(4).getAttribute('title'), /20 单，实际到场 20 人次/)
    assert.match(await p.locator('.gatePath button').nth(6).getAttribute('title'), /2 个实际到场日期/)
  }

  // B replaces A's signed orders. C also invalidates the technical proof citing B.
  await settle('A', ['2025-02-10', '2025-02-17'])
  for (const [version, date, sales] of [
    ['B', '2025-03-01', ['2025-03-10', '2025-03-17']],
    ['C', '2025-04-01', ['2025-04-10', '2025-04-17']],
  ]) {
    const name = '试办 ' + version
    await sample(name, date, 'pending')
    await p.reload()
    await projectList('risk', true)
    assert.match(await panel(), /原评审待复核/)
    assert.equal(await p.locator('.gateHistory').count(), 8)
    assert.doesNotMatch(await panel(), /旧版仍有/)
    if (version === 'B') {
      // Correct one refund as pending. Retired sales still need follow-up,
      // but a settled refund must not keep the reminder alive.
      await nav('sales')
      await click('[data-sale=edit]')
      await submit({ cancelled: 0 })
      await nav('gates')
      assert.match(await panel(), /旧版仍有 1 单已付款未交付/)
      await click('[data-sale=followUp]')
      await click('[data-sale=edit]')
      await submit({ cancelled: 1 })
      assert.doesNotMatch(await panel(), /旧版仍有/)
    }
    await checkGates('sample', version === 'B' ? /待核/ : /风险/, [3])
    await checkGates('sample', /风险/)
    await follow('sample', new RegExp('补测活动试办.*' + name))
    await sample(name, date, 'pass', true)
    if (version === 'B') {
      await checkGates('sales', /风险/)
      await nav('technology')
      await click('[data-tech=add]')
      await submit({ name: '工位与工具包同号', cost: '每人 40 元', source: '模拟教室签到方案' })
    } else {
      await checkGates('technology', /风险/, [3, 7])
      await follow('technology', /复测技术路线/)
    }
    await click('[data-tech=verify]')
    await p.selectOption('#techCheck [name=basis]', '0')
    assert.ok((await p.innerText('#techCheck [name=basis] option:checked')).includes(name))
    await p.check('#techCheck [name=confirmed]')
    await submit()
    assert.match(await panel(), /技术验证通过/)
    await checkGates('sales', /风险/)
    await settle(version, sales)
  }
  // A revised task sheet has no current pilot, even though the old tests passed.
  await nav('spec')
  await click('[data-spec=edit]')
  await submit({ target: '10 人均可在活动结束前独立制作陶杯' })
  await checkGates('sample', /风险/, [3, 4, 6, 7])
  await follow('sample', /按当前任务书验收活动试办/)
  assert.match(await panel(), /按规格 V2 重新验收活动试办/)
}

for (const width of [1360, 390])
  test('线下工作坊换版 · 旧单、技术引用、补测绑定与重新核账 ' + width, (t) => versions(t, width))
