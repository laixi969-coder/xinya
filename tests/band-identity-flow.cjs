const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const projectPage = require('./project-page.cjs')

const topic = {
  target: '智能手环',
  signal: '首次配对超时，手环离线后 App 重复计步。',
  change: '手环显示一次性配对码，配套 App 扫码绑定，恢复连接后按编号补传去重。',
  test: '20 只手环中至少 18 只在 60 秒内完成配对，离线恢复后 5 分钟内同步且不重复计步。',
}

const timer = /路演|演讲|台下举牌|讲台倒计时|活动会场/
const task = /今日任务|保存任务|新建任务/
const metric = '首次配对限时达标数及断网恢复后同步去重'
const study = { user: '佩戴手环的跑者', scene: '离线跑步后恢复连接', alt: '在手机里手动修正步数', pain: '跑步后同步两份记录' }

async function compare({ click }) {
  await click('[data-mix=mode][data-value=mix]')
  await click('.choices .pick[aria-pressed=false]')
  await click('[data-mix=apply]')
  await click('[data-mix=compare]')
}

async function download({ p, click }) {
  const [file] = await Promise.all([p.waitForEvent('download'), click('#plan [data-lab=export]')])
  return fs.readFileSync(await file.path(), 'utf8')
}

function checkScreens(svg) {
  for (const label of ['配对码', '离线记录', '恢复同步', '去重']) assert.ok(svg.includes(label), label)
  assert.doesNotMatch(svg, task)
}

for (const width of [1360, 390]) {
  test('智能手环 · 核实场景、配套界面、联调指标和首次配对独立分组 ' + width, async t => {
    const page = await projectPage(t, width, '手环首次配对', '09D', topic)
    const { p, nav, click, submit } = page
    assert.match(await p.innerText('#basis'), /数码家电/)
    assert.doesNotMatch(await p.innerText('#plan'), timer)
    await click('#basis [data-r=fromPlan]')
    await click('#req [data-r=setup]')
    assert.match(await p.inputValue('#setupR [name=task]'), /配对.*同步/)
    await submit({ ...study, payer: '佩戴者', price: '手环每只 199 元' })
    await click('#req [data-r=tolab]')
    await nav('design')
    const plan = await p.innerText('#plan')
    for (const value of [study.user, study.scene, study.alt]) assert.ok(plan.includes(value), value)
    assert.doesNotMatch(plan, timer)

    await nav('technology')
    await click('[data-tech=add]')
    assert.ok((await p.inputValue('#techRoute [name=metric]')).includes(topic.test))
    await p.keyboard.press('Escape')
    await nav('spec')
    await click('[data-spec=edit]')
    const first = p.locator('#specItems [name=metric]').first()
    assert.equal(await first.inputValue(), topic.test)
    assert.equal(await p.locator('#specItems [name=target]').first().inputValue(), topic.test)
    await first.fill(metric)
    await submit({ hardware: 'HW1', firmware: '1.0', app: '1.0', phoneOS: '安卓 14 与 iOS 17', target: '20 台脱机计步准确' })
    async function checkPlan() {
      await nav('gates')
      await click('[data-gate=autoPlan]')
      assert.ok((await p.inputValue('#gateForm [name=metric]')).includes(metric))
      assert.ok((await p.inputValue('#gateForm [name=threshold]')).includes(topic.test))
      assert.match(await p.inputValue('#gateForm [name=method]'), /首次配对.*独立分组.*每台设备/)
      await click('#gateForm [data-lab=cancel]')
    }
    await checkPlan()
    await nav('category')
    await click('[data-cat=define]')
    assert.equal(await p.inputValue('#categoryForm [name=standard]'), metric)
    assert.doesNotMatch(await p.inputValue('#categoryForm [name=channel]'), timer)
    await submit({ old: '运动手环', name: '离线同步手环' })
    await click('[data-cat=choice]')
    assert.equal(await p.inputValue('#categoryForm [name=action]'), '完成首次配对')
    assert.match(await p.innerText('#categoryForm'), /独立分组/)
    await p.keyboard.press('Escape')

    await nav('design')
    await click('#plan [data-art=enter]')
    const names = await p.innerText('#nameResults')
    assert.doesNotMatch(names, timer)
    assert.ok(names.includes(study.scene))
    assert.equal(await p.inputValue('[data-pack=form]'), 'product')
    await p.selectOption('[data-pack=form]', 'app')
    checkScreens(await p.textContent('#packImage'))
    const prompt = await p.inputValue('#packPrompt')
    for (const value of [study.scene, topic.change, '离线记录']) assert.ok(prompt.includes(value), value)
    await click('#studio [data-art=return]')
    await nav('design')

    await click('#plan [data-lab=experiment]')
    const note = await p.innerText('#modal')
    for (const value of ['独立分组', metric, topic.test, '达标设备数']) assert.ok(note.includes(value), value)
    const counts = p.locator('.expinputs input')
    for (const [i, n] of [19, 8, 17, 18].entries()) await counts.nth(i).fill(String(n))
    assert.ok(await p.isDisabled('#modal [data-lab=applydata]'))
    await counts.nth(2).fill('20')
    await click('#modal [data-lab=applydata]')
    const beforeMix = await download(page)
    for (const value of [...Object.values(study), metric, topic.test, '首次配对独立分组', '18/20'])
      assert.ok(beforeMix.includes(value), value)
    assert.doesNotMatch(beforeMix, timer)
    await compare(page)
    const mix = await p.innerText('#mixForm')
    for (const value of [study.alt, metric, topic.test, '独立分组', '每组参与设备数']) assert.ok(mix.includes(value), value)
    assert.doesNotMatch(mix, /同一批人轮换|每组参与人数/)
    const groups = p.locator('#mixForm [name=count]')
    for (const [i, n] of [20, 8, 13, 19].entries()) await groups.nth(i).fill(String(n))
    await p.fill('#mixForm [name=source]', '模拟首次配对，三组采用同一时限和同步标准。')
    await click('#mixForm button.primary')
    await checkPlan()
    await p.reload()
    await click('.labtitle [data-lab=archive]')
    await click('.summary [data-lab=load]')
    await nav('design')
    const report = await download(page)
    for (const value of [...Object.values(study), metric, topic.test, '独立分组，每组 20 台', '19/20']) assert.ok(report.includes(value), value)
    assert.doesNotMatch(report, timer)
  })

  test('设备搭配应用保留硬件交付，重连可以复用设备 ' + width, async t => {
    const page = await projectPage(t, width, '手环重连', '09D', {
      target: '智能手环＋配套 App', signal: '已经绑定的手环断线，重连后记录重复。',
      change: '恢复连接后按编号补传去重。', test: '重连后 5 分钟内同步且不重复计步。',
    })
    const { p, click, nav } = page
    assert.match(await p.innerText('#basis'), /数码家电/)
    assert.match(await p.innerText('#rdNav'), /样品验收/)
    await nav('gates')
    await click('[data-gate=autoPlan]')
    assert.match(await p.inputValue('#gateForm [name=method]'), /同一设备可重复测试/)
    await click('#gateForm [data-lab=cancel]')
    await nav('design')
    await compare(page)
    assert.match(await p.innerText('#mixForm'), /同一批人轮换/)
  })

  test('单独的手环配套应用只走数字交付，也保留配对预览 ' + width, async t => {
    const { p, click, nav } = await projectPage(t, width, '手环应用', '09D', { ...topic, target: '智能手环的配套 App' })
    assert.match(await p.innerText('#basis'), /数字应用/)
    assert.match(await p.innerText('#rdNav'), /试点验收/)
    checkScreens(await p.textContent('#plan .cover'))
    await nav('spec')
    await click('[data-spec=edit]')
    assert.equal(await p.locator('#specForm [name=hardware]').count(), 0)
    assert.equal(await p.locator('#specItems [name=metric]').count(), 1)
  })
}
