// The team's project decisions must never manufacture a supporting observation.
const { chromium } = require('playwright-core')
const { pathToFileURL } = require('node:url')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const executablePath =
  process.env.CHROME_PATH ||
  (process.platform === 'darwin'
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : '/usr/bin/google-chrome')

async function testGates(browser, width) {
  const p = await browser.newPage({ viewport: { width, height: 850 }, offline: true })
  const errors = []
  p.on('pageerror', (e) => errors.push(e))
  p.setDefaultTimeout(4500)
  const act = (operation) => p.click('[data-gate=' + operation + ']')
  const nav = (key) => p.click('#rdNav [data-rd=' + key + ']')
  const panel = () => p.innerText('#rdPanel')
  const projects = async (filter = '') => {
    await p.click('[data-lab=projects]')
    await p.fill('#projectQuery', '产品小组')
    await p.selectOption('#projectFilter', filter)
    assert(
      await p.locator('#modal').evaluate((m) => m.scrollWidth <= m.clientWidth),
      'project list overflow at ' + width,
    )
    return p.innerText('#projectList')
  }
  const submit = async (values) => {
    for (const [k, v] of Object.entries(values)) await p.fill('#gateForm [name=' + k + ']', v)
    assert(
      await p.locator('#modal').evaluate((m) => m.scrollWidth <= m.clientWidth),
      'dialog overflow at ' + width,
    )
    await p.click('#gateForm [type=submit]')
    await p.waitForSelector('#modal', { state: 'hidden' })
    assert(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'page overflow at ' + width,
    )
  }
  await p.goto(pathToFileURL('dist/新芽 xinya.html').href)
  await p.fill('#idea', '护手霜')
  await p.press('#idea', 'Enter')
  await nav('gates')
  assert.equal(await p.locator('.gatePath button').count(), 8)
  await act('project')
  await submit({ name: '滚轮试验项目', owner: '产品小组', next: '访谈目标用户', deadline: '2031-01-30' })
  const plan = {
    hypothesis: '办公室用户愿意改用滚轮',
    method: '两种产品随机展示',
    metric: '实际选择人数',
    threshold: '十人中至少八人',
  }
  await act('plan')
  await submit(plan)
  assert.match(await panel(), /待记录/)
  assert.match(await projects('trial'), /实验待记录 1 项/)
  await p.selectOption('#projectFilter', 'risk')
  assert.equal(await p.locator('#projectList .projectEntry').count(), 0, '待记录不等于未达标')
  await p.selectOption('#projectFilter', 'trial')
  await p.selectOption('#projectStage', '2')
  assert.equal(await p.locator('#projectList .projectEntry').count(), 0)
  await p.selectOption('#projectStage', '0')
  await p.click('#projectList [data-lab=stage]')
  await act('result')
  assert.match(await p.innerText('#gateForm'), /十人中至少八人/)
  const outcome = width === 390 ? '无法判断' : '未达标'
  await p.selectOption('#gateForm [name=outcome]', outcome)
  await submit({ actual: '四人选择滚轮', evidence: '观察记录 001' })
  assert.match(await p.innerText('.gatePath li:last-child'), /G7\s*风险/)
  assert.equal(await p.locator('.gateHistory').count(), 0)
  assert.ok((await projects('risk')).includes(outcome))
  await p.click('#projectList [data-lab=progress]')
  assert.match(await p.innerText('#rdPanel .rdHead h3'), /先复核实验结果/)
  const sections = await p.locator('#rdNav [data-rd]').evaluateAll((tabs) => tabs.map((b) => b.dataset.rd))
  assert.equal(sections.length, 12)
  for (const section of sections) {
    await nav(section)
    const footer = p.locator('.rdFoot:visible')
    assert.match(await footer.innerText(), /先复核实验结果/, section)
    const destination = section === 'gates' ? 'review' : 'gates'
    await footer.locator('[data-rd=' + destination + ']').click()
    assert.equal(await p.getAttribute('#rdNav [aria-pressed=true]', 'data-rd'), destination)
  }
  await nav('gates')
  assert.match(await p.innerText('.gatePath [aria-current=step]'), /G0/)
  await act('decide')
  await p.selectOption('#gateForm [name=decision]', '继续投入')
  await p.fill('#gateForm [name=reason]', '仅批准一次访谈')
  await p.click('#gateForm [type=submit]')
  assert(await p.isVisible('#gateForm'), 'risk must be acknowledged before proceeding')
  await p.check('#gateForm [name=ack]')
  await submit({ next: '复核放弃者的具体原因' })
  assert.match(await panel(), /G1 需求验证/)
  await p.click('.gatePath [aria-current=step]')
  assert.match(await p.innerText('#rDoc'), /待验证/)
  assert.doesNotMatch(await p.innerText('#rDoc'), /有条件扩大一批/)
  await nav('gates')
  for (const decision of ['修改复测', '暂时搁置', '终止项目']) {
    await act('decide')
    await p.selectOption('#gateForm [name=decision]', decision)
    await submit({ reason: '当前依据不足，' + decision })
    if (decision === '修改复测') continue
    await nav('review')
    assert.equal(await p.innerText('#rdPanel .rdHead h3'), decision)
    assert.equal(await p.locator('#rdPanel .rdFoot [data-rd=gates]').count(), 1)
    assert.match(await projects('risk'), /没有符合条件的项目/)
    await p.click('#modal [data-act=close]')
    assert.ok((await projects('paused')).includes(decision))
    await p.click('#projectList [data-lab=stage]')
    assert.equal(await p.locator('[data-gate=retest], [data-gate=resolve]').count(), 0)
    await act('resume')
    await submit({ reason: '新的招募渠道可用', next: '安排盲测' })
  }
  await act('back')
  await submit({ reason: '重新定义人群' })
  assert.match(await panel(), /G0 机会发现 · 团队评审/)
  await p.reload()
  await p.click('[data-lab=archive]')
  await p.locator('.summary').filter({ hasText: '免沾掌心护手滚棒' }).locator('[data-lab=load]').click()
  await nav('gates')
  assert.match(await panel(), /滚轮试验项目/)
  assert.equal(await p.locator('.gateHistory').count(), 7)
  assert.ok((await projects('risk')).includes(outcome))
  await p.click('#projectList [data-lab=stage]')
  const download = p.waitForEvent('download')
  await p.click('#rdPanel [data-lab=export]')
  const text = fs.readFileSync(await (await download).path(), 'utf8')
  for (const value of [
    '滚轮试验项目',
    '十人中至少八人',
    '四人选择滚轮',
    '观察记录 001',
    '仅批准一次访谈',
    '重新定义人群',
    '存在风险或缺口',
  ])
    assert.ok(text.includes(value), value)
  // Existing plans may already have separate retest cards. Match the full plan
  // and require the reviewer to select the evidence, even after an earlier decision.
  async function pass(fields, evidence) {
    await act('plan')
    await submit(fields)
    await act('result')
    await p.selectOption('#gateForm [name=outcome]', '达标')
    await submit({ actual: '九人选择滚轮', evidence })
  }
  await pass({ ...plan, threshold: '十人中至少五人' }, '较低标准')
  assert.equal(await p.locator('[data-gate=resolve]').count(), 0)
  await pass(plan, '同条件复测甲')
  await pass(plan, '同条件复测乙')
  assert.match(await p.innerText('.gatePath li:last-child'), /风险/)
  await act('resolve')
  const select = '#gateForm [name=retestIndex]'
  assert.equal(await p.inputValue(select), '')
  assert.doesNotMatch(await p.innerText(select), /实验 2/)
  await p.selectOption(select, '3')
  assert.match(await p.innerText('#gateForm'), /同条件复测乙/)
  await submit({ reviewer: '复核组', reason: '复核第四次实验的原始记录' })
  assert.match(await panel(), /已结案.*实验 4/)
  assert.doesNotMatch(await p.innerText('.gatePath li:last-child'), /风险/)
  assert.equal(await p.locator('.gateHistory').count(), 7)
  assert.match(await projects('risk'), /没有符合条件的项目/)
  await p.click('#modal [data-act=close]')
  // Fork the product. Team assignments survive, conclusions stay with the tested version.
  await nav('design')
  await p.click('#plan [data-lab=edit]')
  await p.fill('#edit-name', '护手滚棒二版')
  await p.click('[data-lab=edited]')
  await p.waitForSelector('#modal', { state: 'hidden' })
  await nav('gates')
  for (const value of ['滚轮试验项目', '产品小组', '实验卡 · 0', '决策历史 · 0'])
    assert.ok((await panel()).includes(value), value)
  assert.doesNotMatch(await panel(), /安排盲测|2031-01-30|办公室用户愿意改用滚轮/)
  await projects()
  assert.equal(await p.locator('#projectList .projectEntry').count(), 1)
  await p.click('#projectList summary')
  await p.click('#projectList details [data-lab=stage]')
  assert.equal(await p.locator('.gateHistory').count(), 7)
  assert.deepEqual(errors, [])
  await p.close()
  console.log('项目分工、实验计划与结果、风险确认、四类决策、恢复与回退、历史和导出通过', width)
}

;(async () => {
  const browser = await chromium.launch({ executablePath })
  try {
    for (const width of [1400, 390]) await testGates(browser, width)
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
