// Exercise object changes across research, product development, budgeting and export.
const { chromium } = require('playwright-core')
const { pathToFileURL } = require('node:url')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const executablePath =
  process.env.CHROME_PATH ||
  (process.platform === 'darwin'
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : '/usr/bin/google-chrome')

async function delivery(browser, width) {
  const p = await browser.newPage({ viewport: { width, height: 860 }, offline: true })
  const errors = []
  p.on('pageerror', (e) => errors.push(e))
  p.setDefaultTimeout(4500)
  const click = (s) => p.locator(s).first().click()
  const fill = async (fields, scope = '#modal') => {
    for (const [name, value] of Object.entries(fields))
      await p
        .locator(scope + ' [name=' + name + ']')
        .last()
        .fill(String(value))
  }
  const fits = async () => {
    assert(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'page overflow at ' + width,
    )
    if (await p.isVisible('#modal'))
      assert(
        await p.locator('#modal').evaluate((m) => m.scrollWidth <= m.clientWidth),
        'dialog overflow at ' + width,
      )
  }
  const submit = async () => {
    await fits()
    await click('#modal button[type=submit]')
    await p.waitForSelector('#modal', { state: 'hidden' })
  }
  const nav = async (section) => {
    await click('#rdNav [data-rd=' + section + ']')
    await fits()
  }
  const panel = () => p.innerText('#rdPanel')
  await p.goto(pathToFileURL('dist/新芽 xinya.html').href)

  const enter = async (q) => {
    await p.fill('#idea', q)
    await p.press('#idea', 'Enter')
  }
  const download = async (button) => {
    const [file] = await Promise.all([p.waitForEvent('download'), click(button)])
    return fs.readFileSync(await file.path())
  }
  await enter('零食')
  await p.selectOption('#kind', 'venue')
  await nav('spec')
  assert.match(await panel(), /动线|分区/)
  await click('[data-page=studio]')
  assert.equal(await p.inputValue('[data-pack=form]'), 'venue')
  await click('[data-art=return]')
  await click('#extra summary')
  await p.fill('#observed', '找不到出口，折返两次')
  await p.fill('#origin', '门店访谈')
  await click('#extra [type=submit]')
  await click('#basis [data-r=fromPlan]')
  await click('#req [data-r=tolab]')
  await click('#basis [data-r=history]')
  const backup = await download('#modal [data-r=backup]')
  assert.equal(JSON.parse(backup).records.find((r) => r.q === '零食').subject, 'venue')
  await click('#modal [data-act=close]')
  await p.selectOption('#kind', 'app')
  assert.equal(await p.locator('#plan .basisNote').count(), 0)
  assert.equal(await p.inputValue('#observed'), '')
  assert.equal(await p.inputValue('#origin'), '')
  assert.match(await p.innerText('#basis'), /数字应用/)
  await enter('旅游 App')
  await nav('technology')
  assert.match(await p.locator('.techCard summary').first().innerText(), /可点击原型/)
  await nav('category')
  await click('[data-cat=define]')
  assert.match(await p.inputValue('#categoryForm [name=oldStandard]'), /核心功能/)
  await click('#categoryForm [data-cat=cancel]')
  const sample = async (stage) => {
    await nav('spec')
    await click('[data-spec=edit]')
    await fill({ target: '测试者均能独立完成' })
    await submit()
    await nav('sample')
    await click('[data-spec=addSample]')
    assert.equal(await p.inputValue('#sampleForm [name=stage]'), stage)
    assert.doesNotMatch(await p.innerText('#sampleForm [name=stage]'), /小批试产/)
  }
  await sample('界面原型')
  assert.match(await p.innerText('#rdNav'), /试点验收[\s\S]*容量与资金/)
  await p.selectOption('#sampleForm [name=stage]', { label: '应用试运行' })
  await fill({ name: '应用试运行一', change: '调整操作路径', source: '测试记录', actual: '十人完成' })
  await p.selectOption('#sampleForm [name=result]', 'pass')
  await submit()
  assert.match(await panel(), /应用试运行/)
  await nav('supply')
  await click('[data-supply=quote]')
  assert.match(await p.innerText('#supplyQuote'), /最低预留量/)
  assert.doesNotMatch(await p.innerText('#supplyQuote'), /起订量|模具|良率|发货/)
  await fill({
    name: '测试容量',
    reference: '演示数据',
    moq: 10,
    unit: 2,
    processing: 1,
    mold: 20,
    freight: 4,
    lead: 0,
    qualityNote: '已核实',
  })
  await p.selectOption('#supplyQuote [name=qc]', 'pass')
  await submit()
  await click('[data-supply=scenario]')
  await fill({ name: '试行', sales: 6, price: 20, budget: 100 })
  // 6 x 20 income, 10 x (2 + 1) reservation, 20 setup, 6 x 4 fulfillment.
  assert.match(await p.innerText('#supplyLive'), /¥46\.00/)
  await submit()
  await fits()
  const exported = (await download('#rdPanel [data-lab=export]')).toString()
  assert.match(exported, /容量预留与履约资金/)
  assert.match(exported, /预留 10 份，预计实际交付 6 单/)
  assert.match(exported, /应用试运行一/)
  await enter('旅行播客')
  await sample('内容试播')
  await click('#modal [data-act=close]')
  await enter('音乐节')
  await nav('design')
  await click('[data-mix=mode][data-value=mix]')
  await click('.choices .pick[aria-pressed=false]')
  await click('[data-mix=apply]')
  await p.waitForSelector('.mixReview')
  await click('[data-mix=compare]')
  assert.match(await p.innerText('#mixForm'), /每组参与人数/)
  for (const [i, n] of ['10', '3', '4', '6'].entries())
    await p.locator('#mixForm [name=count]').nth(i).fill(n)
  await fill({ source: '三场签到记录' })
  await click('#mixForm button.primary')
  await p.waitForSelector('#modal', { state: 'hidden' })
  assert.match(await p.innerText('.mixReview'), /独立分组，每组 10 人/)
  await fits()
  assert.deepEqual(errors, [])
  await p.close()
  const restored = await browser.newPage({ offline: true })
  restored.setDefaultTimeout(4500)
  restored.on('pageerror', (e) => errors.push(e))
  await restored.goto(pathToFileURL('dist/新芽 xinya.html').href + '#lab')
  await restored.click('#basis [data-r=history]')
  await restored.setInputFiles('#restoreFile', {
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: backup,
  })
  await restored.click('#modal [data-r=open]')
  await restored.click('#req [data-r=tolab]')
  assert.match(await restored.innerText('#basis'), /空间场所/)
  await restored.close()
  assert.deepEqual(errors, [])
  console.log('手动改类与独立备份恢复、应用试运行与容量试算、播客试播及活动分组通过', width)
}
;(async () => {
  const browser = await chromium.launch({ executablePath })
  try {
    for (const width of [1350, 375]) await delivery(browser, width)
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
