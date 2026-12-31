// Use the normal evidence and design workflow. No relation editor or picker is required.
const { chromium } = require('playwright-core')
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { pathToFileURL } = require('node:url')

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

async function yogurt(t, width, withEvidence = true) {
  const p = await browser.newPage({ offline: true, viewport: { width, height: 860 } })
  const errors = []
  p.on('pageerror', (error) => errors.push(error.message))
  p.setDefaultTimeout(6000)
  t.after(async () => {
    await p.close()
    assert.deepEqual(errors, [])
  })
  const click = async (selector) => {
    await p.locator(selector).first().click()
    await p.locator('html:not([data-saving])').waitFor({ state: 'attached' })
  }
  const fits = async () =>
    assert(
      await p.evaluate(() => {
        const dialog = document.querySelector('#modal')
        return (
          document.documentElement.scrollWidth <= innerWidth &&
          (!dialog.open || dialog.scrollWidth <= dialog.clientWidth)
        )
      }),
      'overflow at ' + width,
    )
  const reopen = async () => {
    await p.reload()
    await click('[data-lab=archive]')
    await click('.summary [data-lab=load]')
  }
  const add = async (id) => {
    await click('[data-mix=add]')
    await click('#mixList [data-value="' + id + '"]')
  }
  await p.goto(pathToFileURL('dist/新芽 xinya.html').href)
  await p.fill('#idea', '酸奶')
  await p.press('#idea', 'Enter')
  if (withEvidence) {
    await click('#basis [data-r=fromPlan]')
    await click('[data-r=add]')
    await p.selectOption('#eType', 'use')
    await p.fill('#recordR [name=text]', '挂仓和蓝线搭配后更容易完成加料。')
    await p.fill('#recordR [name=via]', '模拟现场')
    await click('#recordR [type=submit]')
    assert.match(await p.innerText('#rDoc'), /互补/)
    assert.equal(await p.locator('#rContent .ecard').count(), 1)
    await fits()
    await click('#req [data-r=tolab]')
  }
  return { p, click, fits, reopen, add }
}

const gap = '#mixGap'
const moveA = '[data-move="09D"]'
const moveB = '[data-move="11E"]'
const autoPlan = '#gateExperiments [data-gate=autoPlan]'
const gateTitle = '#gateExperiments h4'

for (const width of [1360, 390])
  test('不操作关系表单，原始行为进入组合、对照、规格、实验与导出 ' + width, async (t) => {
    const { p, click, fits, reopen, add } = await yogurt(t, width)
    await click('.mixSteps [data-value=mix]')
    await add('09D')
    await add('11E')
    assert.match(await p.inputValue(gap), /互补/)
    await click('.mixDraft summary')
    await p.fill(moveA, '杯沿挂仓')
    await p.fill(moveB, '半杯蓝线')
    assert.match(await p.inputValue(gap), /互补/)
    await fits()
    await click('[data-mix=apply]')
    assert.match(await p.innerText('#plan'), /互补/)
    await click('.mixSteps [data-mix=compare]')
    for (const [i, n] of [12, 4, 7, 10, 11, 6].entries())
      await p.locator('#mixForm [name=count], #mixForm [name=without]').nth(i).fill(String(n))
    await p.fill('#mixForm [name=source]', '模拟中断后自助加料')
    assert.equal(await p.isChecked('#mixForm [name=confirmed]'), false)
    await click('#mixForm button.primary')
    const preview = await p.innerText('.mixContribution')
    assert.match(preview, /交互差.*0 个百分点/)
    assert.match(preview, /待确认/)
    assert.match(preview, /11\/12/)
    assert.match(preview, /复测/)
    await fits()

    // Opening a blank study must not erase the previous design's working hypothesis
    // or promote it into a newly observed fact.
    await click('#basis [data-r=fromPlan]')
    assert.equal(await p.locator('#rContent .ecard').count(), 0)
    await click('#req [data-r=tolab]')
    await reopen()
    assert.match(await p.innerText('#plan'), /互补/)
    assert.match(await p.innerText('.mixContribution'), /待确认/)
    const [file] = await Promise.all([p.waitForEvent('download'), click('#plan [data-lab=export]')])
    const report = fs.readFileSync(await file.path(), 'utf8')
    assert.match(report, /互补/)
    assert.match(report, /交互差.*0 个百分点/)
    assert.match(report, /待确认/)

    await click('#rdNav [data-rd=spec]')
    await click('[data-spec=edit]')
    assert.match(await p.inputValue('#specForm [name=reference]'), /互补/)
    await click('#modal [data-act=close]')
    await click('#rdNav [data-rd=gates]')
    assert.match(await p.innerText(gateTitle), /实验卡\s*·\s*0/)
    assert.equal(await p.locator(autoPlan).count(), 1)
    await fits()
    await click(autoPlan)
    assert.equal(await p.inputValue('#gateForm [name=stage]'), '7')
    assert.match(await p.inputValue('#gateForm [name=hypothesis]'), /能否覆盖新增投入？.*互补/)
    assert.match(await p.inputValue('#gateForm [name=method]'), /11\/12/)
    for (const key of ['hypothesis', 'method', 'metric', 'threshold'])
      assert.ok((await p.inputValue('#gateForm [name=' + key + ']')).trim(), key)
    await p.fill('#gateForm [name=owner]', '模拟测试人')
    await p.fill('#gateForm [name=deadline]', '2030-06-01')
    await click('#gateForm [type=submit]')
    assert.match(await p.innerText(gateTitle), /实验卡\s*·\s*1/)
    assert.equal(await p.locator(autoPlan).count(), 0)
    await reopen()
    await click('#rdNav [data-rd=gates]')
    assert.match(await p.innerText(gateTitle), /实验卡\s*·\s*1/)
    assert.equal(await p.locator(autoPlan).count(), 0)
  })

test('手写或主动清空的问题优先，不因改动设计重算或重新渲染而被覆盖', async (t) => {
  const { p, click, add, reopen } = await yogurt(t, 390)
  await click('.mixSteps [data-value=mix]')
  await add('09D')
  const mine = '第二仓是否容易洒漏？'
  await p.fill(gap, mine)
  await add('11E')
  await click('.mixDraft summary')
  await p.fill(moveA, '杯沿挂仓')
  assert.equal(await p.inputValue(gap), mine)
  await p.fill(gap, '')
  await p.fill(moveB, '半杯蓝线')
  await add('08C')
  assert.equal(await p.inputValue(gap), '')
  await p.fill(gap, mine)
  await click('[data-mix=apply]')
  await reopen()
  assert.ok((await p.innerText('#plan')).includes(mine))
})

test('没有证据也自动形成可验证的问题，不凭空认定两项互补', async (t) => {
  const { p, click, add } = await yogurt(t, 390, false)
  await click('.mixSteps [data-value=mix]')
  await add('09D')
  await add('11E')
  const value = (await p.inputValue(gap)).trim()
  assert.match(value, /09D.*11E.*达标/)
  assert.doesNotMatch(value, /已互补|已证明|有行为线索/)
  await click('[data-mix=apply]')
  await click('#basis [data-r=fromPlan]')
  assert.equal(await p.locator('#rContent .ecard').count(), 0)
  assert.doesNotMatch(await p.innerText('.judges'), /有支持/)
})

test('主动清空的问题在方案、对照、实验草稿和导出保持空白，可恢复自动填写', async (t) => {
  const { p, click, add, reopen } = await yogurt(t, 390, false)
  await click('.mixSteps [data-value=mix]')
  await add('09D')
  await add('11E')
  const question = await p.inputValue(gap)
  assert.match(question, /09D.*11E.*达标/)
  await p.fill(gap, '')
  await click('[data-mix=apply]')
  await reopen()
  assert.ok(!(await p.innerText('#plan')).includes(question))
  const [file] = await Promise.all([p.waitForEvent('download'), click('#plan [data-lab=export]')])
  assert.ok(!fs.readFileSync(await file.path(), 'utf8').includes(question))
  await click('.mixSteps [data-mix=compare]')
  assert.ok(!(await p.innerText('#mixForm')).includes(question))
  await click('#modal [data-act=close]')
  await click('#rdNav [data-rd=gates]')
  assert.ok(!(await p.innerText('#gateExperiments')).includes(question))
  await click(autoPlan)
  assert.equal(await p.inputValue('#gateForm [name=hypothesis]'), '')
  assert.ok(await p.inputValue('#gateForm [name=method]'))
  await click('#modal [data-act=close]')
  await click('#rdNav [data-rd=design]')
  await add('08C')
  assert.equal(await p.inputValue(gap), '')
  await click('#autoGap')
  assert.match(await p.inputValue(gap), /09D.*11E.*08C/)
})

test('证据不再支持原推断时，重新打开也不会继续自动套用', async (t) => {
  const { p, click, reopen, add } = await yogurt(t, 1360)
  await click('#basis [data-r=fromPlan]')
  await click('#rContent [data-r=evEdit]')
  await p.fill('#recordR [name=text]', '顾客早餐时主动打开杯盖。')
  await click('#recordR [type=submit]')
  assert.doesNotMatch(await p.innerText('#rDoc'), /互补/)
  await click('#req [data-r=tolab]')
  await reopen()
  await click('.mixSteps [data-value=mix]')
  await add('09D')
  await add('11E')
  assert.doesNotMatch(await p.inputValue(gap), /互补/)
})

test('三项设计从原始行为自动对齐 A、B，未替用户确认四组可比', async (t) => {
  const { p, click, add } = await yogurt(t, 390)
  await click('.mixSteps [data-value=mix]')
  for (const id of ['08C', '11E', '09D']) await add(id)
  await click('.mixDraft summary')
  await p.fill(moveA, '杯沿挂仓')
  await p.fill(moveB, '半杯蓝线')
  await click('[data-mix=apply]')
  await click('.mixSteps [data-mix=compare]')
  assert.equal(await p.inputValue('#mixForm [name=pairA]'), '2')
  assert.equal(await p.inputValue('#mixForm [name=pairB]'), '1')
  assert.equal(await p.isChecked('#mixForm [name=confirmed]'), false)
  assert.equal(await p.inputValue('#mixForm [name=extraCount]'), '')
})

test('确认后对照改判，校正原证据的关系后，已存组合暂停引用旧假设', async (t) => {
  const { p, click, add } = await yogurt(t, 390)
  await click('.mixSteps [data-value=mix]')
  await add('09D')
  await add('11E')
  await click('.mixDraft summary')
  await p.fill(moveA, '杯沿挂仓')
  await p.fill(moveB, '半杯蓝线')
  await click('[data-mix=apply]')
  await click('.mixSteps [data-mix=compare]')
  for (const [i, n] of [12, 4, 7, 10, 11, 6].entries())
    await p.locator('#mixForm [name=count], #mixForm [name=without]').nth(i).fill(String(n))
  await p.fill('#mixForm [name=source]', '模拟中断后自主加料')
  await click('#mixForm summary')
  await p.check('#mixForm [name=confirmed]')
  await click('#mixForm button.primary')
  assert.match(await p.innerText('#plan'), /本次样本未支持正向互补/)
  await click('.mixSteps [data-mix=compare]')
  await p.locator('#mixForm [name=without]').first().fill('9')
  await click('#mixForm button.primary')
  assert.match(await p.innerText('#plan'), /本次样本支持继续复测互补/)
  assert.doesNotMatch(await p.innerText('#plan'), /本次样本未支持正向互补/)

  await click('.basisNote [data-r=open]')
  await click('#rNav [data-rkey=relations]')
  await click('#rContent [data-r=reviewInference]')
  assert.equal(await p.inputValue('#relationForm [name=a]'), '挂仓')
  await p.selectOption('#relationForm [name=kind]', 'substitute')
  await p.fill('#relationForm [name=test]', '实际操作没有转移')
  await click('#relationForm [type=submit]')
  assert.equal(await p.locator('#rContent [data-r=reviewInference]').count(), 0)
  assert.match(await p.innerText('#rDoc'), /替代假设/)

  await p.reload()
  await click('[data-lab=archive]')
  await p.locator('.summary').filter({ hasText: '09D' }).first().locator('[data-lab=load]').click()
  const body = await p.innerText('#plan')
  assert.match(body, /前版依据已变化/)
  assert.doesNotMatch(body, /互补假设|替代假设/)
  const [file] = await Promise.all([p.waitForEvent('download'), click('#plan [data-lab=export]')])
  const report = fs.readFileSync(await file.path(), 'utf8')
  assert.match(report, /前版依据已变化/)
  assert.doesNotMatch(report, /互补假设|替代假设/)
})
