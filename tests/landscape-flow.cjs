// UI fixtures only. No requests, profile access or writes to the user's application data.
const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')
const { pathToFileURL } = require('node:url')
const executablePath =
  process.env.CHROME_PATH ||
  (process.platform === 'darwin'
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : '/usr/bin/google-chrome')
async function testLandscape(browser, width) {
  const p = await browser.newPage({ viewport: { width, height: 840 }, offline: true })
  const errors = []
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  p.setDefaultTimeout(3000)
  const click = (s) => p.locator(s).first().click()
  const action = (name) => click('[data-land=' + name + ']')
  const fill = async (fields) => {
    for (const [key, value] of Object.entries(fields)) await p.fill('#landForm [name=' + key + ']', value)
  }
  const submit = async () => {
    assert(await p.locator('#modal').evaluate((m) => m.scrollWidth <= m.clientWidth))
    await click('#landForm [type=submit]')
    await p.waitForSelector('html:not([data-saving])')
    if (await p.isVisible('#landForm .rdError')) assert.fail(await p.innerText('#landForm .rdError'))
    assert(!(await p.isVisible('#landForm')))
  }
  const nav = () => click('#rdNav [data-rd=landscape]')
  await p.goto(pathToFileURL(process.env.XINYA_TEST_PAGE || 'dist/新芽 xinya.html').href)
  await p.fill('#idea', '香水')
  await p.press('#idea', 'Enter')
  await nav()
  await click('#rdPanel [data-rd=market]')
  await click('[data-r=addMarket]')
  await p.fill('#recordR [name=via]', '市场测试样本')
  await p.fill('#recordR [name=text]', '顾客之前用玻璃瓶')
  await p.fill('#recordR [name=when]', '2022')
  await click('#recordR [type=submit]')
  await p.waitForSelector('#modal', { state: 'hidden' })
  await click('#req [data-r=tolab]')
  await nav()
  await action('import')
  assert.equal(await p.inputValue('#landForm [name=date]'), '2022')
  await fill({ gap: '外出容易洒漏' })
  await submit()
  for (const [product, price] of [
    ['甲', '20'],
    ['乙', '39.90'],
  ]) {
    await click('[data-land=add][data-key=competitor]')
    await fill({
      date: '2024',
      source: '样本店',
      text: '在售试用装',
      gap: '外出容易洒漏',
      product,
      price,
      unit: '10毫升',
      channel: '直营',
    })
    await submit()
  }
  assert.match(await p.innerText('#rdPanel'), /¥20.00 – ¥39.90/)
  assert.match(await p.innerText('#rdPanel'), /跨年重复/)
  await p.selectOption('#landFilter', 'origin')
  assert.equal(await p.locator('.landEntry').count(), 1)
  await p.selectOption('#landFilter', '')
  await p.selectOption('#landOrder', 'old')
  assert.equal(await p.locator('.landEntry time').first().innerText(), '2022')
  await action('idea')
  await fill({ standard: '倒置后漏液量', problem: '外出容易洒漏' })
  await submit()
  assert(await p.isVisible('#rdPanel [data-insight=start]'))
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await p.reload()
  await click('[data-lab=archive]')
  await click('[data-lab=load]')
  await nav()
  assert.match(await p.innerText('#rdPanel'), /倒置后漏液量/)
  await click('#rdPanel [data-rd=category]')
  assert.equal(await p.inputValue('#categoryForm [name=standard]'), '倒置后漏液量')
  await click('#categoryForm [data-cat=cancel]')
  await nav()
  await click('#rdPanel [data-insight=start]')
  assert.equal(await p.inputValue('#opForm [name=seed]'), '外出容易洒漏')
  await click('#opRoutes [data-route="0"]')
  await nav()
  assert(await p.isVisible('#rdPanel [data-insight=start]'))
  assert.match(await p.innerText('#rdPanel'), /倒置后漏液量/)
  await action('edit')
  await fill({ price: '12.345' })
  await click('#landForm [type=submit]')
  assert.match(await p.innerText('#landForm .rdError'), /两位小数/)
  await fill({ price: '18.00' })
  await submit()
  assert.match(await p.innerText('#rdPanel'), /机会待复核/)
  assert.equal(await p.locator('#rdPanel [data-insight=start]').count(), 0)
  await action('remove')
  await submit()
  assert.equal(await p.locator('.landEntry').count(), 2)
  assert.deepEqual(errors, [])
  await p.close()
  console.log('品类研究 · 市场摘录、时间、报价、提炼、重载、改动复核及移除通过', width)
}
;(async () => {
  const browser = await chromium.launch({ executablePath, headless: true })
  try {
    for (const w of [1240, 375]) await testLandscape(browser, w)
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
