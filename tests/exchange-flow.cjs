// Two isolated local stores. Only files downloaded by one side are available to the other.
const { chromium } = require('playwright-core')
const { pathToFileURL } = require('node:url')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const executablePath =
  process.env.CHROME_PATH ||
  (process.platform === 'darwin'
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : '/usr/bin/google-chrome')
async function run(browser, width) {
  const errors = []
  const create = async (product) => {
    const page = await browser.newPage({ viewport: { width, height: 860 }, offline: true })
    page.on('pageerror', (e) => {
      errors.push(e.message)
      console.error(e.message)
    })
    page.setDefaultTimeout(4000)
    await page.goto(pathToFileURL('dist/新芽 xinya.html').href)
    await page.fill('#idea', product)
    await page.press('#idea', 'Enter')
    await page.click('#plan [data-lab=save]')
    await page.locator('#plan [data-lab=save]').filter({ hasText: '更新方案' }).waitFor()
    return page
  }
  const p = await create('保温杯')
  const q = await create('咖啡')
  const fields = async (page, values) => {
    for (const [key, value] of Object.entries(values))
      await page
        .locator('#modal [name=' + key + ']')
        .first()
        .fill(value)
  }
  const nav = (page, key) => page.click('#rdNav [data-rd=' + key + ']')
  const fit = async (page) => {
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'page overflow')
    if (await page.isVisible('#modal'))
      assert(
        await page.locator('#modal').evaluate((el) => el.scrollWidth <= el.clientWidth),
        'modal overflow',
      )
  }
  const submit = async (page) => {
    await fit(page)
    await page.click('#modal button[type=submit]')
  }
  const take = async (page) => {
    const dl = page.waitForEvent('download')
    await submit(page)
    const f = await dl
    const buffer = fs.readFileSync(await f.path())
    return { name: f.suggestedFilename(), mimeType: 'application/json', buffer }
  }
  const open = async (page, file) => {
    await page.click('.labtitle [data-exchange=inbox]')
    await page.setInputFiles('#exchangeFile', file)
    await fit(page)
  }
  const close = (page) => page.keyboard.press('Escape')
  await nav(p, 'spec')
  await p.click('[data-spec=edit]')
  await fields(p, { target: '样件密封不得渗漏', owner: '不随包发送', reference: '内部资料禁止外发' })
  await submit(p)
  await p.waitForSelector('#modal', { state: 'hidden' })
  await nav(p, 'team')
  await p.click('[data-team=new]')
  await fields(p, {
    title: '核实密封',
    owner: '甲',
    reviewer: '乙',
    deadline: '2030-09-18',
    requirement: '对照样件，附上测试编号',
  })
  await p.selectOption('#teamForm [name=stage]', '3')
  await p.selectOption('#teamForm [name=target]', 'technology')
  await p.check('#teamForm [name=critical]')
  await submit(p)
  await p.waitForSelector('#modal', { state: 'hidden' })
  await nav(p, 'gates')
  assert.match(await p.locator('.gatePath button').nth(3).innerText(), /风险/)
  await nav(p, 'team')
  const roundTrip = async (action, actor, body) => {
    await p.click('[data-handoff]')
    assert.equal(await p.inputValue('#handoffForm [name=actor]'), actor)
    await p.click('[data-exchange=criteria]')
    const request = await take(p)
    assert.doesNotMatch(request.buffer.toString(), /内部资料禁止外发|不随包发送/)
    await open(q, request)
    assert.match(await q.innerText('#replyForm'), /样件密封不得渗漏/)
    await q.selectOption('#replyForm [name=action]', action)
    await fields(q, { body })
    const reply = await take(q)
    await open(p, reply)
    assert.ok((await p.innerText('#mergeForm')).includes(body))
    await submit(p)
    await p.click('#modal [data-lab=collaborate]')
    assert.ok((await p.innerText('#rdPanel')).includes(body))
    return reply
  }
  const reply = await roundTrip('finish', '甲', '测试报告 1')
  await open(p, reply)
  assert.match(await p.innerText('#mergeForm'), /已接收，或任务已更新/)
  assert.equal(await p.locator('#mergeForm button[type=submit]').count(), 0)
  await close(p)
  await open(q, reply)
  assert.match(await q.innerText('#mergeForm'), /找不到相同编号/)
  await close(q)
  await roundTrip('return', '乙', '缺少原样对比')
  await roundTrip('deliver', '甲', '测试报告 2，含原样对照')
  await roundTrip('approve', '乙', '已核对交付')
  assert.match(await p.innerText('#rdPanel'), /全部已复核/)
  await nav(p, 'gates')
  assert.match(await p.locator('.gatePath button').nth(3).innerText(), /待核/)
  await nav(q, 'team')
  assert.equal(await q.locator('[data-handoff]').count(), 0)
  await nav(p, 'assets')
  await p.click('[data-asset=failure]')
  await fields(p, {
    title: '密封件失效的教训',
    body: '先核对上次的材料版本',
    source: '案例 A1',
    tags: '密封',
    lesson: '同时测试变形',
    scope: '仅用于硬壳容器',
  })
  await submit(p)
  const card = p.locator('.assetItem').filter({ hasText: '密封件失效的教训' }).first()
  await card.locator('[data-asset-share]').click()
  const shared = await take(p)
  await open(q, shared)
  assert.match(await q.innerText('#receiveAssetForm'), /上次的材料版本/)
  await submit(q)
  assert.equal(await q.inputValue('#assetForm [name=source]'), '案例 A1')
  assert.equal(await q.inputValue('#assetForm [name=type]'), 'failure')
  assert.equal(await q.inputValue('#assetForm [name=lesson]'), '同时测试变形')
  assert.equal(await q.inputValue('#assetForm [name=scope]'), '仅用于硬壳容器')
  await submit(q)
  await q.waitForSelector('#modal', { state: 'hidden' })
  assert.match(await q.innerText('#rdPanel'), /密封件失效的教训/)
  assert.doesNotMatch(await q.innerText('#rdPanel'), /测试报告 2/)
  await nav(q, 'review')
  assert.doesNotMatch(await q.innerText('#rdPanel'), /有条件扩大一批|已验收/)
  await p.reload()
  await p.click('[data-lab=projects]')
  await p.click('#projectList [data-lab=stage]')
  await nav(p, 'team')
  assert.match(await p.innerText('#rdPanel'), /已核对交付/)
  assert.deepEqual(errors, [])
  await p.close()
  await q.close()
  console.log('跨浏览器交接、资料范围、退回与复核、重复反馈拒绝、知识卡导入及项目隔离通过', width)
}
// Exercise actual directory reads and writes via a test-only origin-private directory.
async function folderTest(browser) {
  const p = await browser.newPage({ offline: true })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(4500)
  const origin = 'http://127.0.0.1:18476/'
  await p.route(origin + '**', (r) =>
    r.fulfill({ contentType: 'text/html; charset=utf-8', body: fs.readFileSync('dist/新芽 xinya.html') }),
  )
  await p.addInitScript(() => {
    window.showDirectoryPicker = async () =>
      (await navigator.storage.getDirectory()).getDirectoryHandle('test', { create: true })
  })
  await p.goto(origin)
  await p.fill('#idea', '护手霜')
  await p.press('#idea', 'Enter')
  await p.click('#rdNav [data-rd=assets]')
  await p.click('[data-asset=add]')
  for (const [key, value] of Object.entries({
    title: '目录导入测试',
    body: '只在测试浏览器中创建',
    source: '测试数据',
  }))
    await p.fill('#assetForm [name=' + key + ']', value)
  await p.click('#assetForm [type=submit]')
  await p.locator('.assetItem [data-asset-share]').first().click()
  await p.click('#shareAssetForm [value=folder]')
  await p.waitForSelector('#modal', { state: 'hidden' })
  await p.click('.labtitle [data-exchange=inbox]')
  await p.click('[data-exchange=refresh]')
  await p.click('.exchangeEntry')
  assert.match(await p.innerText('#receiveAssetForm'), /只在测试浏览器中创建/)
  await p.keyboard.press('Escape')
  await p.click('.labtitle [data-exchange=inbox]')
  await p.click('[data-exchange=disconnect]')
  assert.equal(await p.locator('.exchangeEntry').count(), 0)
  await p.setInputFiles('#exchangeFile', {
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"x":1}'),
  })
  await p.waitForSelector('#exchangeInbox .rdError:not(:empty)')
  assert.match(await p.innerText('#exchangeInbox .rdError'), /无法识别/)
  assert.deepEqual(errors, [])
  await p.close()
  console.log('隔离目录实读写、断开与错误文件拦截通过')
}
;(async () => {
  const browser = await chromium.launch({ executablePath })
  try {
    for (const width of [1350, 375]) await run(browser, width)
    await folderTest(browser)
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
