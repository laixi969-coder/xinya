// Exercise only isolated offline browser data. No messages or external uploads.
const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')
const { pathToFileURL } = require('node:url')
const executablePath =
  process.env.CHROME_PATH ||
  (process.platform === 'darwin'
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : '/usr/bin/google-chrome')
async function check(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: 850 }, offline: true })
  page.setDefaultTimeout(3000)
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  const click = (s) => page.locator(s).first().click()
  const act = (k) => click('[data-asset=' + k + ']')
  const list = () => page.innerText('#assetResults')
  const nav = () => click('#rdNav [data-rd=assets]')
  const product = async (q) => {
    await page.fill('#idea', q)
    await page.press('#idea', 'Enter')
    await nav()
  }
  const submit = async (fields = {}) => {
    for (const [key, value] of Object.entries(fields)) await page.fill('#assetForm [name=' + key + ']', value)
    assert(await page.locator('#modal').evaluate((m) => m.scrollWidth <= m.clientWidth))
    await click('#assetForm [type=submit]')
    await page.waitForSelector('html:not([data-saving])')
    if (await page.isVisible('#assetForm .rdError')) assert.fail(await page.innerText('#assetForm .rdError'))
    assert(!(await page.isVisible('#assetForm')))
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  const load = async (name) => {
    await click('[data-lab=archive]')
    await page.locator('#modal .summary').filter({ hasText: name }).first().locator('[data-lab=load]').click()
    await nav()
  }
  await page.goto(pathToFileURL(process.env.XINYA_TEST_PAGE || 'dist/新芽 xinya.html').href)
  await product('护手霜')
  await act('failure')
  await submit({
    title: '封边渗漏 <img>',
    body: '挤压后渗出',
    source: '样品单 A',
    lesson: '装箱前做压力测试',
    scope: '限小样',
    tags: '包装',
  })
  assert.match(await list(), /限小样/)
  assert.equal(await page.locator('#assetResults img').count(), 0)
  await click('[data-asset-share]')
  assert.match(await page.innerText('#shareAssetForm'), /装箱前做压力测试/)
  await click('#modal [data-act=close]')
  await act('technology')
  assert.equal(await page.inputValue('#techRoute [name=name]'), '封边渗漏 <img>')
  assert.match(await page.inputValue('#techRoute [name=design]'), /装箱前做压力测试/)
  assert.equal(await page.inputValue('#techRoute [name=source]'), '样品单 A')
  await click('#modal [data-act=close]')
  await nav()
  await product('香水')
  await page.selectOption('#assetFilters [name=category]', '护手霜')
  await page.selectOption('#assetFilters [name=type]', 'failure')
  await page.fill('#assetFilters [name=key]', '包装 随机词')
  assert.equal(await page.locator('.assetItem').count(), 0)
  await page.fill('#assetFilters [name=key]', '包装 渗漏')
  assert.equal(await page.locator('.assetItem').count(), 1)
  await act('cite')
  await submit({ reason: '用本版容器复测' })
  await page.reload()
  await load('香水')
  assert.match(await list(), /用本版容器复测/)
  await click('.assetItem [data-lab=load]')
  await nav()
  assert.equal(await page.inputValue('#idea'), '护手霜')
  await act('edit')
  await submit({ body: '改为常温运输仍渗漏' })
  await load('香水')
  await act('stale')
  assert.match(await list(), /原记录已更新/)
  assert.match(await list(), /挤压后渗出/)
  assert.doesNotMatch(await list(), /改为常温/)
  assert.equal(await page.locator('#assetResults [data-asset-share]').count(), 0)
  await act('review')
  assert.match(await page.innerText('#assetForm'), /改为常温/)
  await submit()
  assert.doesNotMatch(await list(), /原记录已更新/)
  await act('problem')
  assert.equal(await page.inputValue('#opForm [name=seed]'), '封边渗漏 <img>')
  assert.match(await page.inputValue('#opForm [name=context]'), /改为常温/)
  await click('#opRoutes [data-route="0"]')
  assert.match(await page.innerText('#plan'), /来自创新资产库/)
  assert.equal(await page.inputValue('#observed'), '')
  await load('护手霜')
  await act('remove')
  await submit()
  await load('香水')
  assert.match(await list(), /原记录已移除/)
  assert.match(await list(), /改为常温/)
  await act('unref')
  await submit()
  assert.equal(await page.locator('.assetItem').count(), 0)
  assert.deepEqual(errors, [])
  await page.close()
  console.log('跨项目知识卡 · 失败复盘、筛选、引用、变更复核、失联快照、移除通过', width)
}
;(async () => {
  const browser = await chromium.launch({ executablePath, headless: true })
  try {
    for (const w of [1250, 375]) await check(browser, w)
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
