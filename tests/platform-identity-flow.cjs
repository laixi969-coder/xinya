const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const projectPage = require('./project-page.cjs')

const topic = {
  target: '校园二手交易平台·卖家端',
  signal: '学生在校内交易群里看不清教材成色，约好面交后临时放弃。',
  change: '卖家发布成色凭据，买家核对后预约，双方确认面交后下架。',
  test: '20 件在售图书中，48 小时内至少 12 件由双方核验完成交接，纠纷不超过 1 件。',
}
async function readFile(page, selector) {
  const [file] = await Promise.all([page.p.waitForEvent('download'), page.click(selector)])
  return fs.readFileSync(await file.path())
}

for (const width of [1360, 390]) {
  test('交易平台 · 选题、界面设计、双边验收与实验传递 ' + width, async (t) => {
    const page = await projectPage(t, width, '教材面交', '05A', topic)
    const { p, click, nav, submit } = page
    assert.match(await p.innerText('#basis'), /数字应用/)
    const preview = await p.textContent('#plan .cover')
    for (const label of ['卖家发布', '买家', '成色', '双方确认交接', '争议与退款']) assert.ok(preview.includes(label), label)
    assert.doesNotMatch(preview, /今日任务|保存任务|归页/)
    await nav('sales')
    assert.match(await page.panel(), /确认平台收费规则/)
    assert.equal(await p.locator('#rdPanel [data-sale=add], #rdPanel [data-receipt=sales]').count(), 0)
    await nav('gates')
    for (const stage of [4, 6]) {
      const gate = p.locator('.gatePath button').nth(stage)
      assert.match(await gate.getAttribute('title'), /确认平台收费方式/)
    }
    await click('.gatePath button:has-text("G4")')
    assert.ok(await p.isVisible('#rContent [data-r=add]'))
    await click('#req [data-r=setup]')
    assert.equal(await p.inputValue('#rKind'), 'platform')
    assert.match(await p.inputValue('#setupR [name=task]'), /撮合.*交接/)
    await p.selectOption('[name=platformModel]', 'commission')
    await submit({ platformRate: 5, payer: '卖家', price: '卖家按净成交额付佣金' })
    const report = (await readFile(page, '#req [data-r=export]')).toString()
    assert.match(report, /佣金/)
    assert.doesNotMatch(report, /广告主/)
    await click('#req [data-r=tolab]')
    await nav('spec')
    await click('[data-spec=edit]')
    assert.ok((await p.inputValue('#specForm [name=metric]')).includes(topic.test))
    assert.match(await p.inputValue('#specForm [name=method]'), /撮合.*交接/)
    const metric = '24 小时内买卖双方实际交接率'
    const target = '至少 80% 交接，争议不超过 1 件'
    await submit({ metric, target })
    await nav('gates')
    await click('[data-gate=autoPlan]')
    assert.equal(await p.inputValue('#gateForm [name=stage]'), '6')
    assert.ok((await p.inputValue('#gateForm [name=metric]')).includes(metric))
    assert.match(await p.inputValue('#gateForm [name=method]'), /卖家.*买家.*撮合.*交接.*争议/)
    assert.equal(await p.inputValue('#gateForm [name=threshold]'), target)
    await click('#gateForm [data-lab=cancel]')
    await nav('category')
    await click('[data-cat=define]')
    assert.equal(await p.inputValue('#categoryForm [name=standard]'), metric)
    await submit({ old: '校内二手群', name: '凭据面交集市' })
    await click('[data-cat=choice]')
    assert.equal(await p.inputValue('#categoryForm [name=action]'), '双方确认交接')
    await p.check('#categoryForm [name=controlled]')
    await submit({ source: '两组独立卖家按相同价格发布，按双方凭据验收', price: 10, aN: 20, aY: 8, bN: 20, bY: 16 })
    await click('#rdPanel [data-art=enter]')
    await click('[data-art=local]')
    assert.equal(await p.inputValue('[data-pack=form]'), 'app')
    assert.match(await p.textContent('#packImage'), /卖家发布.*买家.*双方确认交接/)
    const prompt = await p.inputValue('#packPrompt')
    assert.ok(prompt.includes(topic.change))
    assert.match(prompt, /争议和退款/)
    const png = await readFile(page, '[data-art=png]')
    assert.equal(png.toString('ascii', 1, 4), 'PNG')
    await click('#studio [data-art=save]')
    await click('[data-art=categoryReturn]')
    await p.reload()
    await click('.labtitle [data-lab=archive]')
    await click('.summary [data-lab=load]')
    await nav('design')
    const md = (await readFile(page, '#plan [data-lab=export]')).toString()
    for (const label of [topic.change, topic.test, '观察　' + metric, target, '双方确认交接', '16/20'])
      assert.ok(md.includes(label), label)
    await click('#plan [data-lab=experiment]')
    const instructions = await p.innerText('#modal')
    assert.ok(instructions.includes(metric))
    assert.match(instructions, /双方交接.*平台收入.*代收货款/)
    await click('#modal [data-lab=cancel]')
    await click('[data-mix=mode][data-value=mix]')
    await click('.choices .pick[aria-pressed=false]')
    await click('[data-mix=apply]')
    await click('[data-mix=compare]')
    assert.ok((await p.innerText('#mixForm')).includes(metric))
    await click('#modal [data-act=close]')
    await nav('gates')
    await click('[data-gate=autoPlan]')
    assert.ok((await p.inputValue('#gateForm [name=metric]')).includes(metric))
    assert.match(await p.inputValue('#gateForm [name=method]'), /撮合.*交接.*争议/)
  })

  test('交易平台 · 商业路径与验证条件，区分背景渠道 ' + width, async (t) => {
    const { p, click, nav } = await projectPage(t, width, '平台收入', '09D', { ...topic, target: '二手交易平台' })
    const setup = async () => {
      await click('#basis [data-r=fromPlan]')
      await click('#req [data-r=setup]')
    }
    const back = async () => {
      await click('#setupR [data-r=cancel]')
      await click('#req [data-r=tolab]')
      await nav('design')
    }
    const input = async name => {
      await p.fill('#idea', name)
      await p.press('#idea', 'Enter')
    }
    for (const [title, model, role] of [
      ['成交佣金', 'commission', 'seller'],
      ['卖家会员订阅', 'subscription', 'seller'],
      ['广告主投放', 'ads', 'advertiser'],
    ]) {
      if (!(await p.isVisible('.bizCards'))) await click('[data-mix=mode][data-value=business]')
      assert.doesNotMatch(await p.innerText('.bizCards'), /任务结果按次|中断接续与纠错|合作方按量/)
      await click('[data-business-route]:has-text("' + title + '") [data-mix=route]')
      await setup()
      assert.equal(await p.inputValue('#rKind'), 'platform')
      assert.equal(await p.inputValue('[name=platformModel]'), model, title)
      assert.equal(await p.inputValue('[name=platformRole]'), role)
      if (model === 'commission') assert.equal(await p.inputValue('[name=platformRate]'), '')
      await back()
    }
    for (const [name, type, kind, model] of [
      ['二手交易平台·买家端', '数字应用', 'platform'],
      ['闲置物品撮合平台（卖家订阅）', '数字应用', 'platform', 'subscription'],
      ['二手交易平台·按成交抽佣 5%', '数字应用', 'platform', 'commission'],
      ['二手交易平台上的二手自行车', '其他实物', 'goods'],
      ['二手交易平台的验货服务', '服务体验', 'undecided'],
      ['二手交易平台的验货 App', '数字应用', 'undecided'],
    ]) {
      await input(name)
      assert.equal(await p.innerText('#kind option:checked'), '自动 · ' + type, name)
      await setup()
      assert.equal(await p.inputValue('#rKind'), kind, name)
      if (model) assert.equal(await p.inputValue('[name=platformModel]'), model)
      if (model === 'commission') assert.equal(await p.inputValue('[name=platformRate]'), '5')
      await back()
    }
  })
}
