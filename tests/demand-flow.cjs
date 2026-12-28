// Exercise the offline artifact with synthetic choices and comparisons.
const { chromium } = require('playwright-core')
const { pathToFileURL } = require('node:url')
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const url = pathToFileURL('dist/新芽 xinya.html').href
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

async function session(t, width, context = null) {
  const p = context
    ? await context.newPage()
    : await browser.newPage({ offline: true, viewport: { width, height: 860 } })
  const errors = []
  p.setDefaultTimeout(6000)
  p.on('pageerror', (e) => errors.push(e.message))
  t.after(async () => {
    await p.close()
    assert.deepEqual(errors, [])
  })
  const click = async (selector) => {
    await p.locator(selector).first().click()
    await p.locator('html:not([data-saving])').waitFor({ state: 'attached' })
  }
  const fill = async (fields) => {
    for (const [field, value] of Object.entries(fields)) await p.fill('#modal [name=' + field + ']', value)
  }
  const fits = async () =>
    assert(
      await p.evaluate(() => {
        const m = document.querySelector('#modal')
        return (
          document.documentElement.scrollWidth <= innerWidth && (!m.open || m.scrollWidth <= m.clientWidth)
        )
      }),
      'overflow at ' + width,
    )
  const download = async (selector) => {
    const [file] = await Promise.all([p.waitForEvent('download'), click(selector)])
    return fs.readFileSync(await file.path(), 'utf8').replace(/^\uFEFF/, '')
  }
  await p.goto(url)
  const start = async () => {
    await p.fill('#idea', '酸奶')
    await p.press('#idea', 'Enter')
  }
  const combine = async (ids) => {
    await click('.mixSteps [data-value=mix]')
    for (const id of ids) {
      await click('[data-mix=add]')
      await click('#mixList [data-value="' + id + '"]')
    }
  }
  const compare = async (counts) => {
    await click('.mixSteps [data-mix=compare]')
    for (const [i, n] of counts.entries()) await p.locator('#mixForm input').nth(i).fill(String(n))
    await fill({ source: '模拟观察 · 无需提醒完成加料' })
    await click('#mixForm summary')
  }
  return { p, click, fill, fits, download, start, combine, compare }
}
const tab = '#rNav [data-rkey=relations]'
const history = '#basis [data-r=history]'
const save = '#relationForm [type=submit]'
const edit = '#rContent .relationItem [data-r=relation]'

for (const width of [1360, 390])
  test('选择事件、假设、备份恢复、证据复核、实验和版本隔离 ' + width, async (t) => {
    const { p, click, fill, fits, download, start, combine, compare } = await session(t, width)
    await start()
    await click('#basis [data-r=fromPlan]')
    await click('[data-r=add]')
    await click('.choiceEvent summary')
    await p.selectOption('#eType', 'use')
    await fill({
      text: '打开第二仓 <b>仅作原话</b>',
      actor: '早餐顾客',
      options: '继续吃或放弃加料',
      via: '模拟现场',
    })
    await click('#recordR [type=submit]')
    assert.match(await p.innerText('#eHint'), /填齐角色/)
    await p.selectOption('#recordR [name=step]', 'use')
    await click('#recordR [type=submit]')
    await click('#rContent [data-r=fromEvent]')
    assert.equal(await p.inputValue('#relationForm [name=actor]'), '早餐顾客')
    assert.equal(await p.inputValue('#relationForm [name=step]'), 'use')
    assert.match(await p.innerText('#relationRefs'), /线索.*E1.*仅作原话/)
    assert.equal(await p.locator('#relationRefs b').count(), 0)
    await p.selectOption('#relationForm [name=kind]', 'conflict')
    assert.ok(await p.locator('#relationForm [name=guard]').evaluate((el) => el.required))
    await p.selectOption('#relationForm [name=kind]', 'complement')
    await p.selectOption('#relationForm [name=level]', 'design')
    await p.selectOption('#relationForm [name=step]', 'use')
    await fill({
      actor: '早餐顾客',
      a: '挂仓',
      b: '蓝线',
      guard: '洒漏次数',
      alternative: '文字提示也有作用',
      test: '加回挂仓未提高达标人数就优先复测简化版',
    })
    await click('[data-unlink]')
    await click('[data-side=for]')
    await click('[data-side=against]')
    assert.match(await p.innerText('#relationForm .rdError'), /已经引用/)
    await fits()
    await click(save)
    assert.match(await p.innerText('#rContent'), /有行为线索/)
    assert.doesNotMatch(await p.innerText('.judges'), /有反证/)
    await click('#rNav [data-rkey=records]')
    await click('[data-r=evEdit]')
    await fill({ text: '核实后补充的原话' })
    await click('#recordR [type=submit]')
    await click(tab)
    assert.match(await p.innerText('#rContent'), /依据已变/)
    assert.equal(await p.locator('[data-gate=relation]').count(), 0)
    await click(edit)
    await click(save)
    assert.match(await p.innerText('#relationForm .rdError'), /确认变动/)
    await click('[data-refresh]')
    await click(save)
    const report = await download('#req [data-r=export]')
    assert.match(report, /互补假设.*有行为线索/)
    assert.match(report, /继续吃或放弃加料/)
    assert.doesNotMatch(report, /仅作原话/)
    await click(history)
    const data = await download('[data-r=backup]')
    await click('#modal [data-act=close]')
    const restored = await session(t, width)
    await restored.click(history)
    await restored.p.setInputFiles('#restoreFile', {
      name: '研究.json',
      mimeType: 'application/json',
      buffer: Buffer.from(data),
    })
    await restored.click('#mcontent [data-r=open]')
    await restored.click(tab)
    assert.match(await restored.p.innerText('#rContent'), /有行为线索/)
    await restored.click('#rNav [data-rkey=records]')
    await restored.click('[data-r=evEdit]')
    await restored.click('[data-r=remove]')
    await restored.click('[data-r=del]')
    await restored.click(tab)
    assert.match(await restored.p.innerText('#rContent'), /依据已变/)
    await restored.click(edit)
    await restored.click('[data-unlink]')
    await restored.click(save)
    assert.match(await restored.p.innerText('#rContent'), /待补依据/)
    await restored.click(edit)
    await restored.click('#deleteRelation')
    await restored.click('#deleteRelation')
    assert.equal(await restored.p.locator('.relationItem').count(), 0)

    await click('[data-gate=relation]')
    assert.match(await p.inputValue('#gateForm [name=hypothesis]'), /早餐顾客.*互补假设/)
    assert.match(await p.inputValue('#gateForm [name=method]'), /线索 E1/)
    await fill({ owner: '研究组', deadline: '2030-05-01' })
    await click('#gateForm [type=submit]')
    assert.match(await p.innerText('#rdPanel'), /互补假设/)
    await click('#rdNav [data-rd=spec]')
    await click('[data-spec=edit]')
    assert.match(await p.inputValue('#specForm [name=reference]'), /互补假设.*洒漏/)
    await click('#modal [data-act=close]')
    await click('#rdNav [data-rd=design]')
    await combine(['09D', '11E'])
    await p.selectOption('#useRelation', { index: 1 })
    assert.match(await p.inputValue('#mixGap'), /互补假设/)
    await click('.mixDraft summary')
    await fillMoves(p)
    await click('[data-mix=apply]')
    await compare([12, 4, 7, 10, 10, 6])
    await p.check('#mixForm [name=confirmed]')
    await fill({ secondary: '最后三口仍需盲评', unit: '1.23' })
    await click('#mixForm button.primary')
    assert.match(await p.innerText('#mixError'), /两项/)
    await fill({ extra: '1.25' })
    await fits()
    await click('#mixForm button.primary')
    assert.match(await p.innerText('.mixContribution'), /交互差 \+8.33 个百分点/)
    assert.match(await p.innerText('.mixContribution'), /¥-1.25/)
    await click('.mixSteps [data-mix=compare]')
    await p.locator('#mixForm [name=without]').first().fill('11')
    assert.equal(await p.inputValue('#mixForm [name=extra]'), '')
    await click('#mixForm button.primary')
    await fits()
    await click('#rdNav [data-rd=review]')
    assert.match(await p.innerText('#rdPanel'), /先复测更优的简化版/)
    assert.match(await p.innerText('#rdPanel'), /挂到杯沿/)
    const out = await download('#rdPanel [data-lab=export]')
    assert.match(out, /交互差 0 个百分点/)
    assert.match(out, /前版参考，需重新验证/)
    await click('#rdPanel [data-gate=contribution]')
    assert.match(await p.inputValue('#gateForm [name=method]'), /11\/12/)
    await click('#modal [data-act=close]')
    await p.reload()
    await click('[data-lab=archive]')
    await click('.summary [data-lab=load]')
    assert.match(await p.innerText('.mixContribution'), /交互差 0 个百分点/)
    await click('#basis [data-r=fromPlan]')
    await click(tab)
    assert.equal(await p.locator('#rContent .relationItem').count(), 0)
    await fits()
  })
async function fillMoves(p) {
  await p.fill('[data-move="09D"]', '第二仓挂到杯沿')
  await p.fill('[data-move="11E"]', '半杯蓝线提示加料')
}
test('只加一项和三项补测，重选对照不能沿用旧基线', async (t) => {
  for (const many of [false, true]) {
    const { p, click, fill, start, combine, compare } = await session(t, 390)
    await start()
    await combine(many ? ['09D', '11E', '08C'] : ['09D'])
    await click('[data-mix=apply]')
    await compare(many ? [100, 4, 8, 42, 10, 20, 24] : [100, 8, 24, 42])
    await fill({ extraCount: many ? '8' : '10' })
    await click('#mixForm button.primary')
    assert.match(await p.innerText('#mixError'), /先确认/)
    if (many) {
      await p.selectOption('#mixForm [name=pairB]', '2')
      assert.equal(await p.inputValue('#mixForm [name=extraCount]'), '')
      await fill({ extraCount: '8' })
    }
    await p.check('#mixForm [name=confirmed]')
    await click('#mixForm button.primary')
    assert.match(await p.innerText('.mixContribution'), /交互差 \+16.00 个百分点/)
    await click('.mixSteps [data-mix=compare]')
    await fill({ source: '不同目标人群' })
    assert.equal(await p.inputValue('#mixForm [name=extraCount]'), '')
    assert.equal(await p.isChecked('#mixForm [name=confirmed]'), false)
  }
})

test('两个页面同时判断同一研究，先保存的关系保留，冲突页保留表单', async (t) => {
  const context = await browser.newContext({ offline: true, viewport: { width: 1280, height: 860 } })
  const first = await session(t, 1280, context)
  await first.start()
  await first.click('#basis [data-r=fromPlan]')
  const second = await session(t, 1280, first.p.context())
  await second.click(history)
  await second.click('#mcontent [data-r=open]')
  for (const editor of [first, second]) {
    await editor.click(tab)
    await editor.click('#rContent [data-r=relation]')
    await editor.fill({
      actor: '早餐顾客',
      scene: '中途离开',
      a: editor === first ? '挂仓' : '贴纸',
      b: '蓝线',
      test: '缺少一项仍然达标',
    })
  }
  await first.click(save)
  await second.click(save)
  assert.match(await second.p.innerText('#relationForm .rdError'), /另一页面/)
  assert.equal(await second.p.inputValue('#relationForm [name=a]'), '贴纸')
  await first.p.reload()
  await first.click(history)
  await first.click('#mcontent [data-r=open]')
  await first.click(tab)
  assert.match(await first.p.innerText('.relationItem'), /挂仓/)
  assert.doesNotMatch(await first.p.innerText('.relationItem'), /贴纸/)
})
