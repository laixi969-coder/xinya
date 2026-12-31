// Offline product-to-category workflow. All samples, trades and evidence here are synthetic.
const { chromium } = require('playwright-core')
const { pathToFileURL } = require('node:url')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const executablePath =
  process.env.CHROME_PATH ||
  (process.platform === 'darwin'
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : '/usr/bin/google-chrome')

async function testProduct(browser, width) {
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
  await p.fill('#idea', '护手霜')
  await p.press('#idea', 'Enter')
  assert.match(await p.innerText('#plan'), /免沾掌心护手滚棒/)
  await click('#plan .rdFoot [data-rd=research]')
  await click('#rContent [data-r=add]')
  await p.selectOption('#eType', 'old')
  await fill({ text: '打字前用纸巾擦去手心残留', via: '现场记录甲' })
  await submit()
  await click('#req [data-r=tolab]')
  await click('#plan .rdFoot [data-rd=spec]')
  await click('[data-spec=edit]')
  assert.match(await p.inputValue('#specForm [name=reference]'), /现场记录甲/)
  await fill({ owner: '研发组', target: '掌印面积不超过 1 平方厘米' })
  await click('[data-spec=addItem]')
  await fill({ promise: '滚动顺畅', metric: '卡顿次数', target: '零次', method: '连续滚动十次' })
  await click('[data-spec=addMaterial]')
  await fill({ part: '扁滚轮', qty: 2, price: '1.20' })
  await submit()
  assert.match(await panel(), /单件物料小计 ¥2\.40/)
  await click('#rdPanel .rdFoot [data-rd=sample]')
  for (const pass of [false, true]) {
    if (pass) await nav('sample')
    await click('[data-spec=addSample]')
    await fill({
      name: pass ? '样品乙' : '样品甲',
      date: pass ? '2024-06-02' : '2024-06-01',
      change: pass ? '调整间隙' : '首次打样',
      source: pass ? '试验表二' : '试验表一',
    })
    await p.locator('#sampleForm [name=actual]').first().fill('0.2 平方厘米')
    await p.locator('#sampleForm [name=result]').first().selectOption('pass')
    await fill({ actual: pass ? '零次' : '两次' })
    await p
      .locator('#sampleForm [name=result]')
      .last()
      .selectOption(pass ? 'pass' : 'fail')
    if (!pass) {
      await click('#sampleForm [type=submit]')
      assert.match(await p.innerText('#specError'), /失败原因/)
      await fill({ reason: '间隙太小', fix: '扩大间隙后复测' })
      await p.setInputFiles('#sampleForm [name=photo]', 'data/images/01A.webp')
    }
    await submit()
    const next = p.locator('#rdPanel .rdFoot')
    await fits()
    if (pass) {
      assert.match(await next.innerText(), /试销/)
      assert.equal(await next.locator('[data-rd=sales]').count(), 1)
      await nav('review')
    } else {
      assert.match(await next.innerText(), /先整改样品/)
      assert.equal(await next.locator('[data-rd=supply]').count(), 0)
      await nav('supply')
      assert.match(await next.innerText(), /先整改样品/)
      await click('#rdPanel .rdFoot [data-rd=sample]')
      await click('#rdPanel .rdFoot [data-rd=review]')
    }
    assert.match(await panel(), pass ? /样品乙.*通过/ : /先整改样品/)
    if (!pass) {
      await click('#rdPanel [data-r=iterate]')
      await p.locator('#plan .basisNote [data-lab=load]').waitFor()
      assert.match(await p.innerText('#plan'), /样品甲.*未通过验收.*间隙太小.*扩大间隙后复测/)
      await nav('sample')
      assert.match(await panel(), /先把.*写成可复测的验收标准/)
      await click('#rdPanel [data-lab=load]')
    }
  }
  await nav('sales')
  for (const i of [1, 2]) {
    await click('[data-sale=add]')
    assert.equal(await p.innerText('#saleForm [name=sampleId] option:checked'), '样品乙')
    await fill({
      date: '2024-06-0' + (i + 2),
      source: '办公楼' + i,
      channel: '园区体验店',
      proof: '模拟凭据' + i,
      reach: 30,
      paid: 10,
      delivered: 10,
      refunded: i === 1 ? 0 : 2,
      repeat: 1,
      price: 39,
      variable: 100,
      spend: 10,
      fixed: 20,
    })
    await click('#saleForm summary')
    await fill({ newUse: 2, switched: 3, own: 1 })
    await p.check('#saleForm [name=independent]')
    await submit()
    assert.ok((await panel()).includes(i + ' 批独立交付'))
  }
  // Only 18 of 20 delivered orders remain paid. Expenses total 260 yuan.
  assert.match(await panel(), /18 人交付未退.*442\.00/)
  await click('[data-sale=cost]')
  await click('[data-sale=confirmCost]')
  await p.waitForSelector('#modal', { state: 'hidden' })
  await click('#rdPanel [data-rd=cost]')
  assert.equal(Number(await p.inputValue('#rNumbers [name=revenue]')), 35.1)
  assert.equal(await p.inputValue('#rNumbers [name=orders]'), '20')
  assert.equal(await p.isChecked('#rNumbers [name=actual]'), false)
  await fill({ capacity: 30, book: '两份模拟凭据已对账' }, '#rNumbers')
  await p.check('#rNumbers [name=actual]')
  await p.waitForSelector('html:not([data-saving])')
  await click('#rNumbers button')
  await p.locator('#toast').filter({ hasText: '测算已更新' }).waitFor()
  assert.doesNotMatch(await p.innerText('#rDoc'), /有条件扩大一批/)
  await click('#req [data-r=setup]')
  await fill({ payer: '受访员工本人' })
  await submit()
  assert.match(await p.innerText('#rDoc'), /登记小批试产或量产确认/)
  assert.doesNotMatch(await p.innerText('#rDoc'), /有条件扩大一批/)
  await nav('sample')
  assert.match(await panel(), /试销已引用/)
  await nav('category')
  assert.match(await panel(), /原来不买 4 人.*跨品类替代 6 人.*自家旧品转入 2 人.*未核实 6 人/)
  await click('[data-cat=define]')
  await fill({ name: '键盘族护手棒', standard: '涂完无需擦掌心' })
  await submit()
  await click('[data-cat=choice]')
  await p.selectOption('#categoryForm [name=action]', '实际付款')
  await fill({ source: '店内随机两组', price: 39, aN: 25, aY: 5, bN: 25, bY: 7 })
  await p.check('#categoryForm [name=controlled]')
  await submit()
  assert.match(await panel(), /8\.00 个百分点/)
  await click('[data-cat=research]')
  await p.selectOption('#categoryForm [name=topic]', '陌生样品归类')
  await fill({ source: '独立遮标样本', total: 10, hits: 6, observation: '按掌心残留情况分组' })
  await submit()
  await nav('review')
  const summary = await panel()
  for (const text of ['已记录两类验证', '已核对多批交付', '登记小批试产或量产确认'])
    assert.ok(summary.includes(text), summary)
  assert.equal(await p.locator('#rdPanel .rdNext [data-rd=sample]').count(), 1)
  await p.reload()
  await click('[data-lab=archive]')
  await p.locator('.summary').filter({ hasText: '免沾掌心护手滚棒' }).locator('[data-lab=load]').click()
  await nav('review')
  assert.equal(await panel(), summary)
  // Verified orders and positive contribution do not settle the working capital question.
  await nav('supply')
  await click('[data-supply=quote]')
  await fill({
    name: '模拟滚轮厂',
    reference: '模拟报价书',
    moq: 20,
    mold: 100,
    testing: 50,
    sampleDays: 5,
    lead: 9,
    qualityNote: '已核对模拟样件',
  })
  await click('[data-supply=bom]')
  await p.selectOption('#supplyQuote [name=qc]', 'pass')
  await submit()
  await click('[data-supply=scenario]')
  await click('[data-supply=preset]')
  for (const [k, n] of Object.entries({ price: 39, sales: 20, returns: 10, cac: 1 })) {
    assert.equal(Number(await p.inputValue('#supplyScenario [name=' + k + ']')), n)
  }
  await fill({ name: '模拟首批二十件', budget: 100 })
  await submit()
  await nav('review')
  assert.match(await panel(), /先处理供应与资金风险/)
  assert.match(await panel(), /资金缺口 ¥118.00/)
  assert.doesNotMatch(await panel(), /有条件扩大一批/)
  await click('#basis [data-r=fromPlan]')
  assert.match(await p.innerText('#rDoc'), /先处理供应与资金风险/)
  await click('#rNav [data-rkey=cost]')
  assert.equal(await p.isChecked('#rNumbers [name=actual]'), true)
  assert.equal(Number(await p.inputValue('#rNumbers [name=revenue]')), 35.1)
  await click('#rContent [data-rd=supply]')
  await click('[data-supply=editScenario]')
  await fill({ budget: 300 })
  await submit()
  await nav('review')
  assert.match(await panel(), /登记小批试产或量产确认/)
  assert.doesNotMatch(await panel(), /有条件扩大一批/)
  assert.match(await panel(), /预算可覆盖/)
  await nav('spec')
  await click('[data-spec=edit]')
  await fill({ target: '更换环境，冷藏后连续滚动零次卡顿' })
  await submit()
  await nav('sample')
  assert.match(await panel(), /历史规格 V1/)
  await p.locator('#rdPanel .specPhoto').evaluate((img) => img.decode())
  await nav('sales')
  assert.equal(await p.locator('#rdPanel .saleLine').filter({ hasText: '历史参照' }).count(), 2)
  await nav('review')
  assert.match(await panel(), /待复测/)
  assert.match(await panel(), /规格或报价已更新/)
  assert.doesNotMatch(await panel(), /有条件扩大一批|已核对多批交付/)
  const download = p.waitForEvent('download')
  await click('#rdPanel [data-lab=export]')
  const text = fs.readFileSync(await (await download).path(), 'utf8')
  for (const value of [
    '现场记录甲',
    '间隙太小',
    '样品乙',
    '冷藏后连续滚动',
    '模拟滚轮厂',
    '模拟凭据1',
    '模拟凭据2',
    '按掌心残留情况分组',
    '历史参照',
    'data:image/jpeg;base64,',
  ])
    assert.ok(text.includes(value), value)
  assert.doesNotMatch(text, /有条件扩大一批/)
  assert.doesNotMatch(await p.innerText('#basis'), /有条件扩大一批/)
  await click('#basis [data-r=fromPlan]')
  assert.doesNotMatch(await p.innerText('#rDoc'), /有条件扩大一批/)
  await p.close()
  assert.deepEqual(errors, [])
  console.log('需求、任务书、整改复测、试销与实账、品类实验、评审、导出及规格隔离通过', width)
}

async function testEntry(browser) {
  const p = await browser.newPage({ viewport: { width: 360, height: 790 }, offline: true })
  p.setDefaultTimeout(3600)
  const errors = []
  p.on('pageerror', (e) => errors.push(e))
  const click = (s) => p.locator(s).first().click()
  const nav = (key) => click('#rdNav [data-rd=' + key + ']')
  const read = () => p.innerText('#rdPanel')
  await p.goto(pathToFileURL('dist/新芽 xinya.html').href)
  for (const [kind, seed, context] of [
    ['audience', '夜班护士', '回家开门怕吵醒家人'],
    ['tech', '无源温度识别标签', '冷链超温要能追溯'],
    ['resource', '闲置的注塑工厂', ''],
    ['problem', '骑车通勤到公司后，没地方晾湿雨衣', ''],
  ]) {
    if (kind === 'problem') {
      await p.fill('#idea', seed)
      await p.press('#idea', 'Enter')
    } else {
      await click('[data-start=' + kind + ']')
      await p.fill('#opForm [name=seed]', seed)
      await p.fill('#opForm [name=context]', context)
      await click('#opForm .primary')
    }
    assert.equal(await p.locator('[data-route]').count(), 3)
    if (context)
      for (const text of await p.locator('[data-route]').allInnerTexts()) assert.ok(text.includes(context))
    assert(await p.locator('#modal').evaluate((m) => m.scrollWidth <= m.clientWidth))
    await click('[data-route="0"]')
    assert.equal(await p.getAttribute('.startOptions [aria-pressed=true]', 'data-start'), kind)
    assert.ok((await p.innerText('#plan')).includes(seed))
    await click('#plan [data-lab=save]')
    await p.locator('#plan [data-lab=save]').filter({ hasText: '更新方案' }).waitFor()
  }
  assert.doesNotMatch(await p.innerText('#plan'), /合身|穿戴/)
  await click('#basis [data-r=fromPlan]')
  await p.waitForSelector('#rDoc')
  assert.equal(await p.locator('#rContent .ecard').count(), 0)
  await nav('spec')
  await click('[data-spec=edit]')
  assert.match(await p.inputValue('#specForm [name=promise]'), /雨衣/)
  await p.fill('#specForm [name=target]', '滴落到地面的水量为 0')
  await click('#specForm [type=submit]')
  await p.waitForSelector('#modal', { state: 'hidden' })
  await nav('category')
  await click('[data-cat=define]')
  await p.fill('#categoryForm [name=old]', '普通衣架')
  await p.fill('#categoryForm [name=name]', '通勤湿衣架')
  await click('#categoryForm [type=submit]')
  await p.waitForSelector('#modal', { state: 'hidden' })
  await click('#rdPanel [data-art=enter]')
  for (const [key, name] of [
    ['old', '普通衣架'],
    ['name', '通勤湿衣架'],
  ]) {
    await click('[data-art=categoryLabel][data-aval=' + key + ']')
    assert.equal(await p.inputValue('[data-pack=sub]'), name)
  }
  await click('[data-art=categoryReturn]')
  assert.match(await read(), /通勤湿衣架/)
  await click('[data-cat=keep]')
  await p.waitForSelector('[data-cat=keep]', { state: 'hidden' })
  assert.match(await read(), /沿用旧品类/)
  await nav('design')
  await click('#plan [data-lab=edit]')
  await p.fill('#edit-name', '第二版雨衣架')
  await click('[data-lab=edited]')
  await p.waitForSelector('#modal', { state: 'hidden' })
  await nav('review')
  assert.match(await read(), /待定义/)
  assert.doesNotMatch(await read(), /沿用旧品类销售|规格 V1/)
  await click('#rdPanel [data-lab=load]')
  await nav('spec')
  assert.match(await read(), /滴落到地面的水量为 0/)
  await p.reload()
  await click('[data-lab=archive]')
  assert.equal(await p.locator('.summary').count(), 5)
  await p
    .locator('.summary')
    .filter({ hasText: '折叠接水挂架', hasNotText: '第二版雨衣架' })
    .locator('[data-lab=progress]')
    .click()
  assert.match(await read(), /沿用旧品类/)
  const dl = p.waitForEvent('download')
  await click('#rdPanel [data-lab=export]')
  const text = fs.readFileSync(await (await dl).path(), 'utf8')
  assert.match(text, /问题起点.*湿雨衣/)
  assert.match(text, /通勤湿衣架/)
  assert.match(text, /滴落到地面的水量为 0/)
  await p.fill('#idea', '护手霜')
  await nav('spec')
  assert.match(await read(), /免沾掌心护手滚棒/)
  assert.doesNotMatch(await read(), /滴落到地面的水量为 0/)
  assert.equal(await p.getAttribute('.startOptions [aria-pressed=true]', 'data-start'), 'product')
  await p.close()
  assert.deepEqual(errors, [])
  console.log('四类起点、约束保留、旧品类、包装对照、另存新版与回溯通过')
}

;(async () => {
  const browser = await chromium.launch({ executablePath })
  try {
    await testEntry(browser)
    for (const width of [1400, 390]) await testProduct(browser, width)
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
