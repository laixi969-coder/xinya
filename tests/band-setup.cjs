const assert = require('node:assert/strict')
const projectPage = require('./project-page.cjs')

const version = { hardware: 'HW1', firmware: '1.0', app: '1.0' }
const topic = {
  target: '智能手环',
  signal: '更换手机后手环蓝牙配对失败，断线重连后 App 重复计步。',
  change: '固件缓存步数，配套 App 重连后按流水号去重。',
  test: '20 只手环中至少 18 只在 60 秒内完成配对，离线恢复后 5 分钟内同步且不重复计步。',
}

async function band(t, width, { mode = 'hardware', tech = false, route } = {}) {
  const name = '模拟 · 手环联合验收'
  const page = await projectPage(t, width, name, '09D', topic)
  const { p, click, nav, submit, fill } = page
  const sign = i => page.sign(i, '模拟核实智能手环 G' + i, '复核手环交付和同步')
  const configure = async (nextMode = mode, fields = {}) => {
    await nav('design')
    await click('#basis [data-r=fromPlan]')
    await click('#req [data-r=setup]')
    await p.selectOption('[name=deviceMode]', nextMode)
    await submit({
      user: '有计步习惯的跑者', scene: '连接手环检查记录', alt: '手录步数或取消同步',
      payer: '个人用户', price: '手环每只 199 元',
      ...(nextMode === 'bundle' && { membership: '每月 19 元' }), ...fields,
    })
    await click('#req [data-r=tolab]')
  }
  async function sample({ name, date, status = 'pass', stage = '小批试产', deviceVersion, phoneOS, edit = false }) {
    await nav('sample')
    await click(edit ? '[data-spec=editSample]' : '[data-spec=addSample]')
    await p.selectOption('#sampleForm [name=stage]', stage)
    await fill({ name, date, source: '模拟实测 ' + name, change: '联调 ' + name, ...deviceVersion, ...(phoneOS && { phoneOS }) })
    const results = p.locator('#sampleForm [name=result]')
    const actual = p.locator('#sampleForm [name=actual]')
    assert.equal(await results.count(), tech ? 3 : 2)
    const readings = [
      status === 'pass' ? '19 台在 60 秒内配对，5 分钟内同步，无重复' : '仅 6 台按时配对，同步重复',
      '20 台硬件单机正常',
      '20 台亮屏成功',
    ]
    for (let i = 0; i < await results.count(); i++) {
      await results.nth(i).selectOption(i === 0 ? status : 'pass')
      if (i || status !== 'pending') await actual.nth(i).fill(readings[i])
    }
    if (status === 'fail') await fill({ reason: '固件蓝牙协商失败', fix: '更新固件后复测' })
    await submit()
  }
  async function verify(result = 'sample', date = '2025-02-02', proof = '亮屏检测 A') {
    await nav('technology')
    await click('[data-tech=verify]')
    if (result === 'sample') await p.selectOption('#techCheck [name=basis]', '0')
    else {
      await p.selectOption('#techCheck [name=result]', result)
      await fill({ date, proof, actual: result === 'pass' ? '20 台均亮屏' : '仅 6 台亮屏' })
    }
    await p.check('#techCheck [name=confirmed]')
    await submit()
  }

  if (route !== undefined) {
    if (!await p.isVisible('.bizCards')) await click('[data-mix=mode][data-value=business]')
    await click('.bizEdit summary')
    await p.fill('#bizPeriod', '一天')
    await p.locator('#bizPeriod').blur()
    await click('[data-business-route="' + route + '"] [data-mix=route]')
  }
  await nav('gates')
  await click('[data-gate=project]')
  await submit({ name, owner: '模拟试产组', deadline: '2030-01-01', next: '核实离线同步' })
  await nav('landscape')
  await click('#rdPanel [data-rd=market]')
  await click('[data-r=addMarket]')
  await submit({ via: '模拟同类手环体验', when: '2025-01-10', text: '一款 199 元运动手环换机后重连困难。' })
  await click('#req [data-r=tolab]')
  await sign(0)
  await configure()
  await nav('design')
  await click('#basis [data-r=fromPlan]')
  for (const [kind, text] of [['old', '手机不同步时用纸笔核对步数。'], ['use', '跑者连接手环后查看同步结果。']]) {
    await click('#rContent [data-r=add]')
    await p.selectOption('#eType', kind)
    await submit({ text, via: '模拟现场观察', when: '2025-01-12' })
  }
  await click('#req [data-r=tolab]')
  if (route !== undefined) {
    await nav('design')
    await click('.mixSteps [data-mix=compare]')
    const groups = p.locator('#mixForm [name=count], #mixForm [name=without]')
    for (const [i, n] of [40, 14, 20, 34, 24, 27, 23].slice(0, await groups.count()).entries())
      await groups.nth(i).fill(String(n))
    await fill({ source: '模拟首次配对，每组 40 套独立设备和手机，分别核实首次同步。' })
    await click('#mixForm button.primary')
    await p.waitForSelector('#modal', { state: 'hidden' })
  }
  await sign(1)
  if (tech) {
    await nav('technology')
    await click('[data-tech=add]')
    await submit({
      name: '低功耗亮屏', role: '按键唤醒', improve: '减少唤醒失败', protect: '保护续航', opposite: '休眠与响应',
      design: '实物按键', boundary: '仅单机', metric: '唤醒成功台数', target: '20 台全部亮屏',
      method: '逐台按键点亮屏幕', resource: '20 台手环', cost: '每台 90 元', source: '模拟试制记录',
    })
    await click('#rdPanel [data-tech-spec]')
  } else {
    await nav('spec')
    await click('[data-spec=edit]')
  }
  assert.equal(await p.locator('#specItems [name=target]').first().inputValue(), topic.test)
  if (tech) assert.equal(await p.locator('#specItems [name=promise]').nth(2).inputValue(), '低功耗亮屏')
  await p.locator('#specItems [name=target]').nth(1).fill('20 台均可独立完成计步')
  await click('[data-spec=addMaterial]')
  await submit({ ...version, phoneOS: '安卓 14 与 iOS 17', part: '主板与表带', qty: 1, price: 90 })
  await sign(2)
  await sample({ name: '手环 A', date: '2025-02-01' })
  if (tech) await verify(tech === 'independent' ? 'pass' : 'sample')
  await sign(3)
  await nav('supply')
  await click('[data-supply=quote]')
  await click('[data-supply=bom]')
  await p.selectOption('#supplyQuote [name=qc]', 'pass')
  await submit({
    name: '模拟代工厂', reference: '模拟硬件成本单', moq: 20, storage: 100, sampleDays: 1,
    lead: 1, qualityNote: '单机计步与亮屏通过',
  })
  await click('[data-supply=scenario]')
  await submit({
    name: '首批', production: 40, sales: 40, price: 199, budget: 6000,
    returns: 0, fee: 0, cac: 10, days: 1, collection: 1,
  })
  await nav('sales')
  return { ...page, sign, sample, verify, configure }
}

module.exports = { band, version }
