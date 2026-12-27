// Exercise the local technology library, test records and specification boundaries.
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
  const nav = (k) => p.click('#rdNav [data-rd=' + k + ']')
  const action = (key) =>
    p
      .locator('[data-tech=' + key + ']')
      .first()
      .click()
  const fill = async (map) => {
    for (const [key, value] of Object.entries(map))
      await p
        .locator('#modal [name=' + key + ']')
        .first()
        .fill(String(value))
  }
  const page = () => p.innerText('#rdPanel')
  const fits = async () => {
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
  const save = async () => {
    await fits()
    await p.click('#modal [type=submit]')
    await p.waitForSelector('#modal', { state: 'hidden' })
  }
  await p.goto(pathToFileURL(process.env.XINYA_HTML || 'dist/新芽 xinya.html').href)
  await p.fill('#idea', '水杯')
  await p.press('#idea', 'Enter')
  await nav('technology')
  await p.fill('#techFind', '密封')
  await p.selectOption('#techGroup', '材料')
  assert.equal(await p.locator('.techCard').count(), 1)
  await p.click('.techCard summary')
  await fits()
  await action('use')
  assert.match(await p.inputValue('#techRoute [name=design]'), /密封/)
  await fill({ opposite: '工作时贴合，打开时分开', target: '无可见水迹', cost: '待询价' })
  await p.selectOption('#techRoute [name=move]', 'time')
  await action('apply')
  assert.match(await p.inputValue('#techRoute [name=design]'), /不同时间/)
  const metric = await p.inputValue('#techRoute [name=metric]')
  const method = await p.inputValue('#techRoute [name=method]')
  await save()
  await action('verify')
  await p.selectOption('#techCheck [name=result]', 'fail')
  await fill({ actual: '密封边缘有水迹', proof: '模拟测试报告甲' })
  await p.check('#techCheck [name=confirmed]')
  await save()
  await nav('review')
  assert.match(await page(), /验证未通过/)
  await nav('technology')
  await action('copy')
  await fill({ name: '另一种接合方式', source: '模拟公开资料' })
  await p.selectOption('#techRoute [name=origin]', 'public')
  await fill({ url: 'javascript:alert(1)' })
  await p.click('#techRoute [type=submit]')
  assert.match(await p.innerText('#techRoute .rdError'), /HTTPS/)
  await fill({ url: 'https://example.org/test' })
  await save()
  assert.equal(await p.locator('.techTable th[scope=col]').count(), 2)
  assert.match(await page(), /待验证/)
  await action('choose')
  await p.locator('#rdPanel').filter({ hasText: '验证未通过' }).waitFor()
  assert.match(await page(), /验证未通过/)
  await p.click('#rdPanel [data-tech-spec]')
  assert.equal(await p.inputValue('#specForm [name=metric]'), metric)
  assert.equal(await p.inputValue('#specForm [name=target]'), '无可见水迹')
  assert.equal(await p.inputValue('#specForm [name=method]'), method)
  assert.match(await p.inputValue('#specForm [name=constraints]'), /待询价/)
  await p.click('#modal [data-act=close]')
  assert.match(await page(), /草稿/)
  await p.click('#rdPanel [data-tech-spec]')
  await save()
  await nav('technology')
  assert.match(await page(), /需复测/)
  await nav('sample')
  await p.click('[data-spec=addSample]')
  await fill({
    name: '密封样件',
    date: '2025-09-01',
    source: '模拟验收记录乙',
    change: '加密封圈',
    actual: '倒置后无水迹',
  })
  await p.selectOption('#sampleForm [name=result]', 'pass')
  await save()
  await nav('technology')
  await action('verify')
  await p.selectOption('#techCheck [name=basis]', '0')
  assert.equal(await p.inputValue('#techCheck [name=actual]'), '倒置后无水迹')
  assert.equal(await p.locator('#techCheck [name=result]').isDisabled(), true)
  await p.check('#techCheck [name=confirmed]')
  await save()
  assert.match(await page(), /技术验证通过/)
  await fits()
  const [file] = await Promise.all([p.waitForEvent('download'), p.click('#rdPanel [data-lab=export]')])
  const text = fs.readFileSync(await file.path(), 'utf8')
  assert.match(text, /技术与工艺[\s\S]*模拟测试报告甲[\s\S]*模拟验收记录乙/)
  await action('edit')
  await fill({ method: '改变测试条件' })
  await save()
  assert.match(await page(), /需复测/)
  await fits()
  const keyword = await p.locator('#rdPanel [data-tech-search]').first().getAttribute('data-tech-search')
  await p.locator('#rdPanel [data-tech-search]').first().click()
  await p.locator('#toast.show').filter({ hasText: '已带入关键词' }).waitFor()
  assert.equal(await p.inputValue('#sTerm'), keyword)
  assert.deepEqual(errors, [])
  await p.close()
  console.log('技术路线、TRIZ、公开资料、独立测试、样品引用、版本隔离与导出通过', width)
}
;(async () => {
  const browser = await chromium.launch({ headless: true, executablePath })
  try {
    for (const width of [1280, 375]) await flow(browser, width)
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
