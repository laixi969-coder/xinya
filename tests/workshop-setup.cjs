const assert = require('node:assert/strict')
const projectPage = require('./project-page.cjs')

module.exports = async function workshop(t, width) {
  const project = '模拟 · 陶艺工作坊'
  const page = await projectPage(t, width, project, '10F', {
    target: '线下工作坊',
    signal: '第一次参加陶艺体验的学员签到后找不到工位，排队时错过示范。',
    change: '预约时确认场次和工位，现场签到领取工具，结束前完成一只陶杯。',
    test: '试办 10 人，至少 9 人能在签到后找到工位并独立完成陶杯。',
  })
  const { p, click, nav, submit } = page
  const sign = (i) => page.sign(i, '陶艺教室负责人已核实 G' + i + ' 依据', '复核下一场的出席和退票情况')
  async function sample(name, date, result = 'pass', edit = false) {
    await nav('sample')
    await click(edit ? '[data-spec=editSample]' : '[data-spec=addSample]')
    assert.equal(await p.inputValue('#sampleForm [name=stage]'), '活动试办')
    if (edit) assert.equal(await p.inputValue('#sampleForm [name=name]'), name)
    await p.selectOption('#sampleForm [name=result]', result)
    await submit({
      name, date, change: '按预约场次签到，工位号与工具包编号对应。',
      ...(result === 'pass' && { actual: '10 人中 9 人独立完成陶杯。', source: '模拟签到与作品清册 ' + name }),
    })
  }

  await nav('gates')
  await click('[data-gate=project]')
  await submit({ name: project, owner: '陶艺馆', deadline: '2030-01-31', next: '核对每场签到与独立制杯人数' })
  await nav('landscape')
  await click('#rdPanel [data-rd=market]')
  await click('[data-r=addMarket]')
  await submit({ via: '模拟教室走访', when: '2025-01-10', text: '邻近社区陶艺体验每位 200 元，排队近 20 分钟。' })
  await click('#req [data-r=tolab]')
  await sign(0)
  await nav('design')
  await click('#basis [data-r=fromPlan]')
  await click('#req [data-r=setup]')
  await p.selectOption('#rKind', 'goods')
  await submit({ payer: '学员本人', price: '每人每场 200 元，开场前可退票', alt: '到店现场排队' })
  for (const [kind, text] of [['old', '学员排队等工位，错过示范。'], ['use', '学员预约工位后扫码签到，独立完成陶杯。']]) {
    await click('#rContent [data-r=add]')
    await p.selectOption('#eType', kind)
    await submit({ text, via: '模拟社区学员访谈', when: '2025-01-15' })
  }
  await click('#req [data-r=tolab]')
  await sign(1)
  await nav('spec')
  await click('[data-spec=edit]')
  await submit({
    promise: '从签到到独立制杯', target: '10 人至少 9 人独立制杯',
    metric: '独立完成的学员人数', method: '按签到场次核对工位登记与作品清册',
  })
  await sign(2)
  await sample('试办 A', '2025-02-01')
  await sign(3)
  return { ...page, sign, sample }
}
