// Replay the yogurt case from an empty offline browser. Evidence, orders and decisions are synthetic.
const { chromium } = require('playwright-core')
const { test, before, after } = require('node:test')
const { pathToFileURL } = require('node:url')
const fs = require('node:fs')
const assert = require('node:assert/strict')

const executablePath =
  process.env.CHROME_PATH ||
  (process.platform === 'darwin'
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : '/usr/bin/google-chrome')
let browser
before(async () => {
  browser = await chromium.launch({ executablePath })
})
after(async () => browser.close())

const project = '模拟 · 早八酸奶团订'
const owner = '试制组'
const reviewer = '品控组'
const deadline = '2030-01-15'
const topic = {
  target: '酸奶',
  signal: '同楼通勤者早高峰排队买酸奶，赶电梯时常把谷物一次倒完，后半杯变软。',
  change: '原杯附两袋脆谷物，通勤早餐分次加料，楼下自提。',
  test: '同价对照两种取杯流程，比较两分钟内取杯且主动分次加料的人数。',
}

// One prepaid order per buyer, ¥5 per cup, ¥90 per trip. Track 60 buyers per day for repeat purchases.
function order(sample, day, cups, repeat, refund = 0) {
  return (
    `2025-11-${day},模拟凭据${sample}${day},模拟楼层${day},写字楼集中预订,正常价,是,` +
    `100,${cups},${cups},0,9,${cups * 5},0,90,${cups},${refund},60,${repeat},是,,,,,,`
  )
}

async function yogurt(t, width) {
  const p = await browser.newPage({ viewport: { width, height: 940 }, offline: true })
  const errors = []
  p.on('pageerror', (error) => errors.push(error.message))
  p.setDefaultTimeout(6000)
  t.after(async () => {
    await p.close()
    assert.deepEqual(errors, [])
  })
  const idle = () => p.locator('html:not([data-saving])').waitFor({ state: 'attached' })
  const click = async (selector) => {
    await p.locator(selector).first().click()
    await idle()
  }
  const nav = (key) => click('#rdNav [data-rd=' + key + ']')
  const panel = () => p.innerText('#rdPanel')
  const gate = (i) => p.locator('.gatePath button span').nth(i).innerText()
  const fill = async (fields, scope = '#modal') => {
    for (const [key, value] of Object.entries(fields))
      await p.locator(scope + ' [name=' + key + ']').last().fill(String(value))
  }
  const submit = async (fields = {}) => {
    await fill(fields)
    await click('#modal button[type=submit]')
    await p.waitForSelector('#modal', { state: 'hidden' })
  }
  async function sign(i, reason, next) {
    await nav('gates')
    assert.match(await p.innerText('.gatePath [aria-current=step] span'), new RegExp('^G' + i + '\\s+已记录'))
    assert.deepEqual(await p.locator('#rdPanel .gateWarning').allTextContents(), [])
    await click('[data-gate=decide]')
    assert.equal(await p.inputValue('#gateForm [name=decision]'), '继续投入')
    assert.equal(await p.locator('#gateAck').count(), 0, 'G' + i + ' 不得带风险签字')
    await submit({ reason, next })
    assert.equal(await p.locator('.gateHistory').count(), i + 1)
  }
  async function projectList(filter, reopen = false) {
    await click('.labtitle [data-lab=projects]')
    await p.fill('#projectQuery', project)
    await p.selectOption('#projectFilter', filter)
    const list = await p.innerText('#projectList')
    await click(reopen ? '#projectList [data-lab=stage]' : '#modal [data-act=close]')
    return list
  }
  async function importRows(type, rows, expected) {
    await click('[data-receipt=' + type + ']')
    const header = (await p.inputValue('#receiptInput')).trim()
    await p.fill('#receiptInput', [header, ...rows].join('\n'))
    await click('#receiptForm [type=submit]')
    assert.equal(await p.innerText('#receiptForm .rdError'), '')
    assert.match(await p.innerText('#receiptPreview'), expected)
    await submit()
  }

  // G0. The topic survives a return to the shelf, then becomes the baseline for route C.
  await p.goto(pathToFileURL('dist/新芽 xinya.html').href + '#matrix')
  await click('#results [data-open="06A"]')
  await click('#detail .dactions [data-act=edit]')
  for (const [key, value] of Object.entries(topic)) await p.fill('#form [data-field=' + key + ']', value)
  await p.locator('#saveState').filter({ hasText: '已在本机保存' }).waitFor()
  if (await p.isVisible('#detail [data-act=back]')) await click('#detail [data-act=back]')
  await click('[data-page=shelf]')
  await click('#results [data-open="06A"]')
  await click('#detail [data-act=apply]')
  assert.equal(await p.inputValue('#idea'), topic.target)
  assert.equal(await p.inputValue('#observed'), topic.signal)
  assert.equal(await p.innerText('#plan .planSteps'), topic.change)
  assert.ok((await p.innerText('#plan')).includes(topic.test))
  await click('#plan [data-lab=save]')
  if (!(await p.isVisible('.bizCards'))) await click('[data-mix=mode][data-value=business]')
  await click('.bizEdit summary')
  for (const [key, n] of Object.entries({ price: 9, cost: 5, fixed: 90, capacity: 100, volume: 80 }))
    await p.fill('[data-i="2"][data-field=' + key + ']', String(n))
  assert.deepEqual(await p.locator('[data-net]').allTextContents(), ['¥180.00', '¥166.00', '¥230.00'])
  await click('[data-business-route="2"] [data-mix=route]')
  assert.match(await p.innerText('#plan .feature'), /写字楼早餐团订/)
  assert.ok((await p.textContent('.mixReview details')).includes(topic.change))
  await nav('landscape')
  await click('#rdPanel [data-rd=market]')
  await click('[data-r=addMarket]')
  await submit({ via: '模拟档口价签', when: '2025-10-19', text: '同规格酸奶每杯 9.50 元，八点起排队。' })
  await click('#req [data-r=tolab]')
  await importRows('market', ['2025-10-19,模拟早餐单,同类,写字楼集中预订,杯,9.50,酸奶单杯,'], /新增 1/)
  await nav('gates')
  await click('[data-gate=project]')
  await submit({ name: project, owner: '小禾', deadline, next: '观察早高峰排队' })
  await sign(0, '早高峰有人排队', '核实自提需求')

  // G1. Evidence and combination tests propose a future experiment without creating a formal card.
  await nav('design')
  await click('#basis [data-r=fromPlan]')
  await click('#req [data-r=setup]')
  await submit({ payer: '同楼通勤者本人' })
  await click('#rContent [data-r=add]')
  await p.selectOption('#eType', 'old')
  await submit({ text: '提前十分钟排队买早餐酸奶，再自行分装谷物。', via: '模拟通勤观察', when: '2025-10-20' })
  await click('#rContent [data-r=add]')
  await p.selectOption('#eType', 'use')
  await click('.choiceEvent summary')
  await p.selectOption('#recordR [name=step]', 'use')
  await submit({
    text: '定时收单和按单核销搭配后更容易在两分钟内取杯。',
    via: '模拟自提点计时', when: '2025-10-21', actor: '同楼通勤者本人',
    options: '可排队、自提或放弃。本次选择自提，核销后分两次加料。',
  })
  assert.match(await p.innerText('#rDoc'), /互补/)
  await click('#req [data-r=tolab]')
  await click('.mixSteps [data-mix=compare]')
  const groups = p.locator('#mixForm [name=count], #mixForm [name=without]')
  // Group size, old, single, full and three leave-one-out variants.
  for (const [i, n] of [40, 14, 20, 34, 24, 27, 23].entries()) await groups.nth(i).fill(String(n))
  await fill({ source: '模拟同价测试，每组 40 人，两分钟内取杯且主动分次加料为达标。' })
  await click('#mixForm summary')
  await p.selectOption('#mixForm [name=pairA]', '0')
  await p.selectOption('#mixForm [name=pairB]', '2')
  await fill({ extraCount: 18, secondary: '错取 0 杯', unit: 4, extra: 12 })
  await p.check('#mixForm [name=confirmed]')
  await click('#mixForm button.primary')
  await p.waitForSelector('#modal', { state: 'hidden' })
  assert.match(await p.innerText('.mixContribution'), /16\.00/)
  await nav('gates')
  assert.match(await panel(), /自动关联 · G7 扩张决策 · 草稿/)
  assert.match(await panel(), /实验卡 · 0/)
  await sign(1, '完整组 34 人达标，最佳简化组 27 人', '制定封边标准')

  // G2. Choose the route before editing the spec, then reuse its BOM in the quote.
  const route = {
    name: '低温料包双道封边', role: '保持料包干燥', improve: '降低低温运输后的封口渗漏',
    protect: '打开无需剪刀', opposite: '运输时牢固，食用时易撕', design: '热封边与易撕角分区',
    boundary: '只验证模拟配送中的渗漏', metric: '渗漏包数', target: '随机抽 30 包，渗漏 0 包',
    method: '冷藏后模拟通勤振动 30 分钟，逐包查看封口吸湿纸。',
    resource: '冷送箱和封合夹具', cost: '每杯 5 元', source: '模拟试制记录', tags: '酸奶 封边',
  }
  await nav('technology')
  await click('[data-tech=add]')
  await submit(route)
  await click('#rdPanel [data-tech-spec]')
  for (const key of ['metric', 'target', 'method'])
    assert.equal(await p.inputValue('#specForm [name=' + key + ']'), route[key])
  await fill({ owner, deadline, promise: '料包在模拟通勤配送途中不渗漏' })
  for (const [part, price] of [['酸奶原杯', 4], ['分次料包及封装', 1]]) {
    await click('[data-spec=addMaterial]')
    await fill({ part, qty: 1, price })
  }
  await submit()
  assert.match(await panel(), /单件物料小计 ¥5\.00/)
  await sign(2, '封边有量化标准和物料清单', '打样复核')

  // G3. A new passing sample does not clear the separate team review.
  async function sample(name, day, change, stage = '功能样', fail = false) {
    await click('[data-spec=addSample]')
    await p.selectOption('#sampleForm [name=stage]', stage)
    await p.selectOption('#sampleForm [name=result]', fail ? 'fail' : 'pass')
    if (fail) await fill({ reason: '封口边角折皱', fix: '调整定位夹具后重新抽检' })
    const actual = fail ? '30 包渗漏 2 包' : '30 包无渗漏'
    await submit({ name, date: '2025-11-' + day, source: '模拟检测 ' + name, change, actual })
  }
  async function bind(name) {
    await nav('technology')
    await click('[data-tech=verify]')
    await p.selectOption('#techCheck [name=basis]', '0')
    assert.ok((await p.innerText('#techCheck [name=basis] option:checked')).includes(name))
    await p.check('#techCheck [name=confirmed]')
    await submit()
    assert.match(await panel(), /技术验证通过/)
  }
  await nav('sample')
  await sample('封边样 A', '01', '双道封边首样', '功能样', true)
  await nav('gates')
  assert.match(await gate(3), /风险/)
  await nav('team')
  await click('[data-team=members]')
  await fill({ name: owner, role: '工艺试制' })
  await click('[data-team=addMember]')
  await submit({ name: reviewer, role: '独立复核' })
  await p.locator('.teamDrafts .rdRow').filter({ hasText: '整改并复测 · 封边样 A' }).locator('[data-team=suggest]').click()
  assert.ok(await p.isChecked('#teamForm [name=critical]'))
  await submit({ owner, reviewer, deadline })
  await click('[data-team=claim]')
  await submit()
  await nav('sample')
  await sample('封边样 B', '03', '调整定位夹具')
  await bind('封边样 B')
  await nav('team')
  await click('[data-team=deliver]')
  await submit({ body: '提交封边样 B 检测结果，30 包无渗漏。' })
  await nav('gates')
  assert.match(await gate(3), /风险/)
  await nav('team')
  await click('[data-team=approve]')
  await submit({ body: '确认按同一方法抽检 30 包。' })
  await sign(3, '样品和技术路线复核通过', '核对两批交付')

  async function experiment(stage, plan) {
    await nav('gates')
    await click('[data-gate=plan]')
    await p.selectOption('#gateForm [name=stage]', String(stage))
    await submit({ ...plan, owner, deadline })
  }
  async function result(outcome, actual, evidence) {
    await nav('gates')
    await click('[data-gate=result]')
    await p.selectOption('#gateForm [name=outcome]', outcome)
    await submit({ actual, evidence })
  }
  async function reconcile(orders) {
    await click('[data-sale=cost]')
    await click('[data-sale=confirmCost]')
    await p.waitForSelector('#modal', { state: 'hidden' })
    await click('#rdPanel [data-rd=cost]')
    assert.equal(Number(await p.inputValue('#rNumbers [name=orders]')), orders)
    const actual = '#rNumbers [name=actual]'
    assert.equal(await p.isChecked(actual), false)
    await fill({ capacity: 200, book: '两日模拟凭据，每日最多 100 杯' }, '#rNumbers')
    await p.check(actual)
    await idle()
    await click('#rNumbers button')
    assert.ok(await p.isChecked(actual))
  }

  // G4. A signed functionality check and a paid order still do not establish pilot production.
  await experiment(4, {
    hypothesis: '两批早餐团订均可覆盖冷送费并超过原杯基准',
    method: '按两日独立客源分别扣除成本和每日一趟冷送费',
    metric: '每日交付杯数和结余', threshold: '两日各自超过 180 元',
  })
  await nav('supply')
  await click('[data-supply=quote]')
  await click('[data-supply=bom]')
  assert.equal(Number(await p.inputValue('#supplyQuote [name=unit]')), 5)
  await p.selectOption('#supplyQuote [name=qc]', 'pass')
  await submit({
    name: '模拟工厂', reference: '模拟报价，冷送计入仓配', moq: 80, storage: 90,
    sampleDays: 1, lead: 1, qualityNote: '封边样 B 抽检 30 包无渗漏',
  })
  await click('[data-supply=scenario]')
  await submit({
    name: '模拟日单', production: 80, sales: 80, price: 9, budget: 400,
    returns: 0, fee: 0, cac: 0, days: 1, collection: 1,
  })
  assert.match(await projectList('risk'), /资金缺口 ¥90\.00/)
  await click('[data-supply=editScenario]')
  await submit({ budget: 600 })
  await nav('sales')
  await importRows('sales', [order('B', '04', 76, 18), order('B', '05', 80, 24)], /结余 ¥444\.00/)
  await reconcile(156)
  await nav('gates')
  assert.match(await panel(), /实验 1 · G4 商业验证 · 待记录/)
  await result('达标', '两天结余分别为 214 元、230 元。', '模拟凭据 B04、B05')
  await sign(4, '已核账，两批均超过对照', '开始小批试产')

  // Test the target's "查看评审依据" first, so the last click always lands on the intended page.
  async function follow(target, title) {
    const keys = await p.locator('#rdNav [data-rd]').evaluateAll((nodes) => nodes.map((node) => node.dataset.rd))
    assert.ok(new Set(keys).size >= 12)
    for (const key of [target, ...keys.filter((k) => k !== target)]) {
      await nav(key)
      const footer = key === 'design' ? '#planFoot .rdNext' : '#rdPanel .rdNext'
      assert.match(await p.innerText(footer + ' b'), title, key + ' → ' + target)
      const expected = key === target ? 'review' : target
      await click(footer + ' button')
      assert.equal(await p.getAttribute('#rdNav [aria-pressed=true]:visible', 'data-rd'), expected, key)
    }
  }

  // G5. The production gap takes priority over a positive forecast.
  assert.match(await gate(5), /待核/)
  await follow('sample', /小批试产/)
  await sample('团订试产 C', '06', '沿用 B 的夹具小批试产', '小批试产')
  await bind('团订试产 C')
  await nav('assets')
  await click('[data-asset=failure]')
  await submit({
    title: '酸奶封边复盘', body: 'A 渗漏两包，B、C 各抽检 30 包无渗漏。',
    source: '模拟检测 A 至 C', lesson: '调整夹具后按原方法复测', scope: '本案模拟冷送', tags: '酸奶',
  })
  assert.match(await p.innerText('#assetResults'), /酸奶封边复盘/)
  await nav('gates')
  assert.match(await gate(4), /风险/)
  // Cost reconciliation needs orders belonging to the new sample.
  await follow('sales', /当前样品.*试销/)
  await importRows('sales', [order('C', '09', 78, 18), order('C', '10', 80, 24)], /结余 ¥452\.00/)
  await reconcile(158)
  await sign(5, '试产 C 抽检通过，交付与资金已复核', '复核同客复购')

  // G6. Label tests are separate from paid batches. A working-capital overrun blocks scaling.
  await nav('category')
  await click('[data-cat=define]')
  await submit({ old: '谷物酸奶', name: '通勤早餐杯', standard: '两分钟内取杯，通勤中分次加料' })
  await click('#rdPanel [data-art=enter]')
  await p.fill('[data-pack=name]', '晨勺')
  for (const [key, label] of [['old', '谷物酸奶'], ['name', '通勤早餐杯']]) {
    await click('[data-art=categoryLabel][data-aval=' + key + ']')
    assert.equal(await p.inputValue('[data-pack=sub]'), label)
  }
  await click('#studio [data-art=save]')
  await click('[data-art=categoryReturn]')
  await click('[data-cat=choice]')
  await p.selectOption('#categoryForm [name=action]', '实际付款')
  await p.check('#categoryForm [name=controlled]')
  await submit({ source: '模拟同楼独立分组', price: 9, aN: 25, aY: 5, bN: 25, bY: 7 })
  assert.match(await panel(), /8\.00 个百分点/)
  await click('[data-cat=research]')
  await p.selectOption('#categoryForm [name=topic]', '陌生样品归类')
  await submit({ source: '模拟遮标', total: 10, hits: 6, observation: '按取杯时间归入早餐杯。' })
  await nav('sales')
  await click('[data-cohort]')
  await click('#cohortForm details:has([name=growth]) summary')
  await p.check('#cohortForm [name=growth]')
  await submit({
    days: 1, source: '模拟同楼首购同客次日复购', pool: 1000, capacity: 100, margin: '',
    fixed: 90, launch: 0, advance: 5, budget: 200, discount: 0, referrals: 0, reward: 0, opportunities: '80,80',
  })
  assert.match(await projectList('risk'), /垫资超过上限/)
  await click('[data-cohort]')
  await submit({ budget: 600 })
  assert.match(await panel(), /到期复购 42 \/ 120 人（35%）/)
  assert.match(await panel(), /结余 ¥452\.00/)
  await sign(6, '同渠道两日交付和到期复购已核对', '限定产能复核扩量风险')
  await sign(7, '只批准下一批', '每日限 100 杯，异常时暂停')

  async function reopenCompleted() {
    await p.reload()
    assert.ok((await projectList('done', true)).includes(project))
    assert.equal(await p.locator('.gateHistory').count(), 8)
    assert.equal(await p.locator('.gatePath span').filter({ hasText: '已记录' }).count(), 8)
    assert.match(await p.innerText('#rdPanel .rdContext'), /已完成一轮评审/)
  }
  await reopenCompleted()

  // A correction supersedes one receipt, invalidating both the ledger confirmation and G7.
  await nav('sales')
  await importRows('sales', [order('C', '10', 80, 24, 64)], /结余 ¥388\.00/)
  assert.match(await panel(), /结余 ¥166\.00/)
  assert.ok((await projectList('risk')).includes(project))
  assert.ok(!(await projectList('done')).includes(project))
  await click('#rdPanel [data-rd=cost]')
  assert.equal(await p.isChecked('#rNumbers [name=actual]'), false)
  await nav('sales')
  await importRows('sales', [order('C', '10', 80, 24)], /结余 ¥452\.00/)
  assert.ok(!(await projectList('done')).includes(project))
  await reconcile(158)
  await reopenCompleted()

  // G7 stays blocked after a successful retest until a reviewer explicitly closes the first failure.
  await experiment(7, {
    hypothesis: '取杯等待符合约定', method: '独立计时到场至取杯时长',
    metric: '最长等待时间', threshold: '不超过 3 分钟',
  })
  await result('未达标', '首轮最长等待 8 分钟', '模拟首轮计时')
  assert.match(await gate(7), /风险/)
  await click('[data-gate=retest]')
  await submit()
  await result('达标', '复测最长等待 2 分钟', '模拟复测计时')
  assert.match(await gate(7), /风险/)
  assert.match(await projectList('risk'), /实验未达标/)
  await follow('gates', /复核实验结果/)
  await click('[data-gate=resolve]')
  assert.match(await p.innerText('#gateForm'), /复测最长等待 2 分钟/)
  const reason = '分开取杯队列后按原条件复测达标'
  await submit({ reviewer, reason })
  assert.match(await gate(7), /已记录/)
  assert.ok(!(await projectList('risk')).includes(project))
  await reopenCompleted()
  assert.match(await panel(), /未达标.*已结案/)
  assert.equal(await p.locator('#rdPanel .gateWarning').count(), 0)
  const [exported] = await Promise.all([
    p.waitForEvent('download'),
    click('#rdPanel [data-lab=export]'),
  ])
  const markdown = fs.readFileSync(await exported.path(), 'utf8')
  const expected = [project, 'G7 扩张决策', '酸奶封边复盘', '首轮最长等待 8 分钟', '复测最长等待 2 分钟', reason]
  for (const value of expected)
    assert.ok(markdown.includes(value), value)
}

for (const width of [1360, 390])
  test('酸奶团订从我的选题到 G7，换样重核账并复测结案 ' + width, (t) => yogurt(t, width))
