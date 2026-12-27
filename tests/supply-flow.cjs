// Run the offline build with fabricated quotes. No external network or real ledgers.
const { chromium } = require('playwright-core')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const executablePath =
  process.env.CHROME_PATH ||
  (process.platform === 'darwin'
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : '/usr/bin/google-chrome')
async function flow(browser, width) {
  const p = await browser.newPage({ viewport: { width, height: 860 }, offline: true })
  const errors = []
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  p.setDefaultTimeout(4000)
  const page = () => p.innerText('#rdPanel')
  const nav = (key) => p.click('#rdNav [data-rd=' + key + ']')
  const click = (key) =>
    p
      .locator('[data-supply=' + key + ']')
      .first()
      .click()
  const fill = async (fields) => {
    for (const [key, value] of Object.entries(fields))
      await p
        .locator('#modal [name=' + key + ']')
        .first()
        .fill(String(value))
  }
  const fit = async () => {
    assert(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'page overflow ' + width,
    )
    if (await p.isVisible('#modal'))
      assert(
        await p.locator('#modal').evaluate((d) => d.scrollWidth <= d.clientWidth),
        'dialog overflow ' + width,
      )
  }
  const submit = async () => {
    await fit()
    await p.click('#modal button[type=submit]')
    await p.waitForSelector('#modal', { state: 'hidden' })
  }
  await p.goto(pathToFileURL(process.env.XINYA_HTML || 'dist/新芽 xinya.html').href)
  await p.fill('#idea', '水杯')
  await p.press('#idea', 'Enter')
  await nav('spec')
  await p.click('[data-spec=edit]')
  await fill({ target: '两秒内开启' })
  await p.click('[data-spec=addMaterial]')
  await fill({ part: '杯盖', qty: 2, price: 6 })
  await submit()
  await nav('supply')
  for (const name of ['甲厂', '乙厂']) {
    await click('quote')
    await fill({
      name,
      reference: '样例报价',
      moq: 1000,
      mold: 8000,
      testing: 2000,
      lead: 20,
      qualityNote: '模拟抽检通过',
    })
    await click('bom')
    assert.equal(Number(await p.inputValue('#supplyQuote [name=unit]')), 12)
    await p.selectOption('#supplyQuote [name=qc]', 'pass')
    await submit()
  }
  await fit()
  assert.match(await page(), /甲厂[\s\S]*乙厂/)
  await click('scenario')
  await fill({ name: '首次试产', sales: 1000, price: 30, budget: 12000 })
  assert.match(await p.innerText('#supplyLive'), /资金缺口 ¥10000.00/)
  await submit()
  await nav('review')
  assert.match(await page(), /资金缺口 ¥10000.00/)
  await nav('supply')
  await click('copyScenario')
  await p.selectOption('#supplyScenario [name=quoteId]', { index: 1 })
  await fill({ name: '第二轮', budget: 23000 })
  await submit()
  assert.match(await page(), /预算可覆盖/)
  await click('choose')
  await p.locator('#rdPanel').filter({ hasText: '资金有缺口' }).waitFor()
  assert.match(await page(), /资金有缺口/)
  await click('editScenario')
  await fill({ budget: 24000 })
  await submit()
  assert.match(await page(), /预算可覆盖/)
  await click('editQuote')
  await fill({ unit: 13 })
  await submit()
  assert.match(await page(), /规格或报价已更新/)
  await fit()
  const [download] = await Promise.all([p.waitForEvent('download'), p.click('#rdPanel [data-lab=export]')])
  const text = fs.readFileSync(await download.path(), 'utf8')
  assert.match(text, /供应链与首批资金/)
  assert.match(text, /历史情境，需复核/)
  assert.match(text, /预计全退率/)
  await nav('spec')
  await p.click('[data-spec=edit]')
  await fill({ target: '一秒内开启' })
  await submit()
  await nav('supply')
  assert.match(await page(), /历史报价/)
  assert.equal(await p.locator('[data-supply=choose]').count(), 0)
  await fit()
  assert.deepEqual(errors, [])
  await p.close()
  console.log('供应链与资金：报价对照、BOM、试算、切换、复核、换版与导出通过', width)
}
;(async () => {
  const browser = await chromium.launch({ executablePath, headless: true })
  try {
    for (const width of [1280, 375]) await flow(browser, width)
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
