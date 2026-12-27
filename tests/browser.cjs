// Exercise the built artifact. Intercept all external calls in a fresh context.
const { chromium } = require('playwright-core')
const fs = require('node:fs')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')
const file = 'dist/新芽 xinya.html'
const html = fs
  .readFileSync(file, 'utf8')
  .replace('<head>', '<head><meta name="room-session" content="fixture">')
const executablePath =
  process.env.CHROME_PATH ||
  (process.platform === 'darwin'
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : '/usr/bin/google-chrome')
const actions = (page) => {
  const click = (s) => page.locator(s).first().click()
  const product = async (q) => {
    await page.fill('#idea', q)
    await page.press('#idea', 'Enter')
  }
  const add = async (kind, text, consent = true) => {
    await click(kind === 'market' ? '[data-r=addMarket]' : '[data-r=add]')
    await page.selectOption('#eType', kind)
    await page.fill('#recordR [name=text]', text)
    await page.fill('#recordR [name=via]', '本机测试')
    if (!consent) await page.uncheck('#recordR [name=include]')
    await click('#recordR button[type=submit]')
  }
  return { click, product, add }
}
async function testOffline(browser, errors, width) {
  const p = await browser.newPage({ viewport: { width, height: 900 } })
  p.setDefaultTimeout(4000)
  p.on('pageerror', (e) => errors.push(e))
  const { click, product, add } = actions(p)
  await p.goto(pathToFileURL(file).href)
  const fits = async () =>
    assert(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'overflow at ' + width,
    )
  assert.equal(await p.locator('[data-page=req]').count(), 0)
  assert.doesNotMatch(
    await p.innerText('#lab'),
    /从两份不同场景|图片来自参考案例|提案须经实测|排序，可手动切换/,
  )
  await click('[data-lab=all]')
  assert.equal(await p.locator('.lookup [data-lab=pick]').count(), 96)
  await click('#modal [data-act=close]')
  await product('香水')
  assert.match(await p.innerText('.cover'), /待生成/)
  assert.equal(await p.locator('.cover img, .choices img').count(), 0)
  await click('.choices .pick[aria-pressed=false]')
  assert.match(await p.innerText('.cover'), /待生成/)
  await click('.cover button')
  assert.equal(await p.locator('#packImage img').count(), 0)
  await click('[data-art=return]')
  await click('[data-lab=edit]')
  await p.fill('#edit-name', '香水试验装')
  await click('[data-lab=edited]')
  await click('[data-art=enter]')
  await p.fill('[data-pack=name]', '原稿包装')
  await click('[data-art=return]')
  await click('#basis [data-rkey=market]')
  await add('market', '公开货架 110 日元')
  await fits()
  await click('.rmarketNotes summary')
  assert.match(await p.innerText('.rmarketNotes'), /金额线索.*E1/)
  await click('#rNav [data-rkey=records]')
  assert.match(await p.innerText('.judges'), /待验证/)
  await click('#req [data-r=tolab]')
  assert.equal(await p.innerText('#plan .feature h2'), '香水试验装')
  await click('#plan [data-r=iterate]')
  assert.match(await p.innerText('#plan .basisNote'), /价格线索/)
  await click('#basis [data-r=fromPlan]')
  assert.equal(await p.locator('#rContent .ecard').count(), 0)
  await click('#req [data-r=tolab]')
  await click('#plan [data-r=open]')
  await add('old', '以前出差购买分装瓶')
  await add('reject', '顾客因为太贵而退款')
  assert.match(await p.innerText('.judges'), /有反证/)
  await click('#req [data-r=tolab]')
  assert.match(await p.innerText('#plan .basisNote'), /太贵/)
  await click('[data-art=enter]')
  assert.equal(await p.inputValue('[data-pack=name]'), '原稿包装')
  await click('[data-art=return]')
  await click('#plan [data-r=iterate]')
  assert.match(await p.innerText('#plan .basisNote'), /E3.*太贵/)
  await click('#basis [data-rkey=cost]')
  await p.fill('#rNumbers [name=revenue]', '12')
  await p.fill('#rNumbers [name=variable]', '14')
  await click('#rNumbers button')
  await click('#req [data-r=iterate]')
  assert.match(await p.innerText('#plan .basisNote'), /交付或成本/)
  await fits()
  await product('电动牙刷')
  assert.doesNotMatch(await p.innerText('#plan'), /原稿包装|香水试验装|110 日元/)
  await p.reload()
  await click('[data-lab=archive]')
  await p.locator('.summary').filter({ hasText: '香水试验装' }).locator('[data-lab=load]').click()
  const downloaded = p.waitForEvent('download')
  await click('#plan [data-lab=export]')
  const report = fs.readFileSync(await (await downloaded).path(), 'utf8')
  for (const expected of ['原稿包装', '香水试验装', '110 日元', '太贵而退款'])
    assert.ok(report.includes(expected), expected)
  await p.goto(pathToFileURL(file).href + '#req')
  await p.reload()
  await p.waitForSelector('#lab #req #rDoc')
  assert.equal(new URL(p.url()).hash, '#lab')
  await fits()
  await p.close()
  console.log('离线推演、市场价格、反证、成本、版本隔离、旧链接、导出通过', width)
}
async function testModels(browser, errors) {
  const p = await browser.newPage()
  p.setDefaultTimeout(4500)
  p.on('pageerror', (e) => errors.push(e))
  const { click, product, add } = actions(p)
  const calls = []
  let finishIdea, finishArt
  const waitingIdea = new Promise((resolve) => (finishIdea = resolve))
  const waitingArt = new Promise((resolve) => (finishArt = resolve))
  await p.route('**/*', async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname
    if (path === '/') return route.fulfill({ body: html, contentType: 'text/html' })
    if (path === '/health') return route.fulfill({ json: { model: 'fixture', providers: ['atlas'] } })
    if (req.method() !== 'POST') return route.abort()
    const data = req.postDataJSON()
    calls.push({ path, data })
    const respond = (json) => route.fulfill({ json })
    if (path === '/market')
      return respond({
        texts: ['竞品假设', '测试', '测试', '测试'],
        used: ['E1'],
        anchor: 'E1',
        model: 'fixture',
      })
    if (path === '/analyze')
      return respond({
        texts: ['需求假设样本', '测试', '测试', '测试', '新名称', '新设计'],
        used: ['E1', 'E2'],
        anchor: 'E2',
        model: 'fixture',
      })
    if (path === '/innovate') {
      await waitingIdea
      return respond({ texts: ['迟到的创意', '假设', '设计', '验证'], used: [], model: 'fixture' })
    }
    if (path === '/art') {
      await waitingArt
      return respond({
        image: 'data:image/webp;base64,' + fs.readFileSync('data/images/coffee.webp').toString('base64'),
      })
    }
    throw Error(path)
  })
  await p.goto('http://127.0.0.1:17361/#lab')
  await product('保温杯')
  await click('#basis [data-rkey=market]')
  await add('market', '竞品低价套装')
  await click('#rNav [data-rkey=records]')
  await add('reject', '清洗太麻烦，试用后弃用')
  await add('paid', '这条取消了模型授权', false)
  await click('#runMarket')
  await p.waitForSelector('#marketRead details')
  await click('.askAI')
  await p.waitForSelector('[data-r=adopt]')
  await click('#req [data-r=tolab]')
  const req = p.waitForRequest('**/innovate')
  await click('#runIdea')
  await req
  const ctx = calls.find((x) => x.path === '/innovate').data.ctx
  for (const needle of ['竞品低价套装', '清洗太麻烦', '竞品假设', '需求假设样本', 'E2'])
    assert.ok(JSON.stringify(ctx).includes(needle), needle)
  assert.ok(!JSON.stringify(calls).includes('这条取消了模型授权'))
  await product('电动牙刷')
  finishIdea()
  await p.waitForSelector('#runIdea:enabled')
  assert.doesNotMatch(await p.innerText('#plan'), /迟到的创意|清洗太麻烦/)
  await click('[data-art=enter]')
  await click('[data-art=save]')
  await click('[data-art=render]')
  const request = p.waitForRequest('**/art')
  await click('[data-art=confirmArt]')
  await request
  await p.fill('[data-pack=name]', '另一个包装')
  await click('[data-art=save]')
  await click('[data-art=return]')
  await product('果汁')
  await click('[data-art=enter]')
  finishArt()
  await p.waitForSelector('[data-art=render]:enabled')
  assert.equal(await p.locator('#packImage img').count(), 0)
  assert.ok(await p.isDisabled('[data-art=remote]'))
  await click('[data-art=projects]')
  await p.locator('.summary').filter({ hasText: '电动牙刷' }).locator('[data-art=load]').click()
  await p.waitForSelector('[data-art=remote]:enabled')
  assert.equal(await p.locator('#packImage img').count(), 0)
  await click('[data-art=remote]')
  assert.equal(await p.locator('#packImage img').count(), 1)
  assert.equal(calls.filter((c) => c.path === '/art').length, 1)
  await click('[data-art=return]')
  assert.match(await p.innerText('.cover'), /待生成/)
  await click('[data-art=enter]')
  await click('[data-art=render]')
  await click('[data-art=confirmArt]')
  await p.waitForSelector('#packImage img')
  await click('[data-art=return]')
  assert.equal(await p.locator('.cover img').count(), 1)
  await product('猫砂')
  assert.equal(await p.locator('.cover img, .choices img').count(), 0)
  assert.match(await p.innerText('.cover'), /待生成/)
  await click('[data-art=enter]')
  assert.ok(await p.isDisabled('[data-art=remote]'))
  await click('[data-art=return]')
  await p.fill('#idea', '沐浴露')
  await click('[data-page=studio]')
  assert.match(await p.innerText('.scontext'), /沐浴露/)
  assert.equal(await p.locator('#packImage img').count(), 0)
  assert.match(await p.innerText('#shotFoot'), /待生成/)
  await p.close()
  console.log('模型请求范围、分析回流、过期推演与出图响应隔离通过')
}
;(async () => {
  const browser = await chromium.launch({ executablePath })
  const errors = []
  try {
    for (const width of [1400, 390]) await testOffline(browser, errors, width)
    await testModels(browser, errors)
  } finally {
    await browser.close()
    assert.deepEqual(errors, [])
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
