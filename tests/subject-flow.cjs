// Exercise the built document with the network disabled. A single name can
// refer to a venue, the services it offers, its app or a physical product.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright-core')
const executablePath =
  process.env.CHROME_PATH ||
  (process.platform === 'darwin'
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : '/usr/bin/google-chrome')
const url = pathToFileURL('dist/新芽 xinya.html').href + '#lab'
async function flow(browser, width) {
  const p = await browser.newPage({ viewport: { width, height: 870 }, offline: true })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(5500)
  const click = (s) => p.locator(s).first().click()
  const applyMix = async () => {
    await click('[data-mix=apply]')
    await p.waitForSelector('.mixReview')
  }
  const read = (s) => p.locator(s).first().innerText()
  const kind = () => read('#kind option:checked')
  const fits = async () =>
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  const enter = async (q) => {
    await p.fill('#idea', q)
    await p.press('#idea', 'Enter')
    await fits()
  }
  const png = async (title) => {
    const download = p.waitForEvent('download')
    await click('[data-art=png]')
    const d = await download
    assert.ok(d.suggestedFilename().includes(title))
    const data = fs.readFileSync(await d.path())
    assert.equal(data.toString('ascii', 1, 4), 'PNG')
    assert.equal(data.readUInt32BE(16), 2400)
    assert.equal(data.readUInt32BE(20), 1920)
    if (width === 1350 && process.env.XINYA_PREVIEW_DIR)
      await d.saveAs(process.env.XINYA_PREVIEW_DIR + '/零食超市-' + title + '.png')
  }
  await p.goto(url)
  await click('[data-lab=sample][data-id="零食超市"]')
  assert.match(await kind(), /空间场所/)
  assert.match(await read('#plan h2'), /双动线/)
  assert.match(await read('.planSteps'), /入口.*收银/)
  assert.doesNotMatch(await read('#plan'), /空包装|值班室|一份充饥零食|产品图待生成/)
  assert.match(await read('.cover'), /快选通道/)
  await click('#plan .studioCover')
  assert.doesNotMatch(await p.inputValue('#packPrompt'), /取货动线|取货区/)
  await click('[data-art=sample]')
  assert.equal(await read('#shotType'), '内置样片')
  await click('[data-art=return]')
  await click('#rdNav [data-rd=spec]')
  assert.match(await read('#rdPanel'), /平面图/)
  await click('#rdNav [data-rd=design]')
  await click('[data-mix=mode][data-value=auto]')
  assert.match(await read('.mixGrid .mixOption'), /场景分区.*|按场景分区/)
  await click('.mixGrid .mixOption')
  await applyMix()
  assert.match(await read('.planSteps'), /入口.*收银[\s\S]*办公室分享/)
  assert.match(await read('.cover'), /办公室分享/)
  await click('.mixReview details summary')
  assert.match(await read('.mixReview'), /跨区折返/)
  await click('#plan .studioCover')
  assert.equal(await p.inputValue('[data-pack=form]'), 'venue')
  assert.doesNotMatch(await read('[data-pack=form]'), /袋|盒|瓶|卡套/)
  const prompt = await p.inputValue('#packPrompt')
  assert.match(prompt, /空间设计效果图/)
  assert.match(prompt, /办公室分享/)
  assert.doesNotMatch(prompt, /商品摄影|棚拍|外包装|标签朝向/)
  await fits()
  await png('空间全景')
  await click('[data-art=floor]')
  assert.equal(await p.inputValue('[data-pack=form]'), 'floor')
  assert.match(await read('#packImage'), /办公室分享/)
  assert.match(await read('#packImage'), /快选动线[\s\S]*慢逛环线/)
  assert.match(await p.inputValue('#packPrompt'), /俯视/)
  await png('平面动线图')
  await click('#studio [data-art=save]')
  await p.waitForSelector('html:not([data-saving])')
  await click('[data-art=return]')
  await p.reload()
  await click('.labtitle [data-lab=archive]')
  await click('.summary [data-lab=load]')
  assert.match(await read('.cover'), /平面动线图/)
  await click('.cover button')
  await click('[data-art=local]')
  assert.equal(await p.inputValue('[data-pack=form]'), 'venue')
  await click('[data-art=return]')
  for (const [q, t, object] of [
    ['零食超市配送服务', 'service', '服务体验'],
    ['零食超市小程序', 'app', '数字应用'],
  ]) {
    await enter(q)
    assert.ok((await kind()).includes(object))
    await click('[data-mix=mode][data-value=mix]')
    await click('.choices .pick[aria-pressed=false]')
    await applyMix()
    assert.doesNotMatch(await read('.planSteps'), /包装|货架|零食柜/)
    await click('.cover button')
    assert.equal(await p.inputValue('[data-pack=form]'), t)
    assert.ok((await p.inputValue('#packPrompt')).includes(object))
    await click('[data-art=return]')
  }
  await enter('零食')
  assert.match(await kind(), /食品饮料/)
  await click('.cover button')
  assert.equal(await p.inputValue('[data-pack=form]'), 'pouch')
  await click('[data-art=return]')
  await p.selectOption('#kind', 'venue')
  await click('#brief .inputline .primary')
  assert.match(await read('#plan .cover'), /空间全景/)
  await enter('咖啡机')
  assert.match(await kind(), /数码家电/)
  await enter('西柚汁')
  await click('.cover button')
  assert.match(await p.inputValue('#packPrompt'), /90度/)
  await click('[data-art=return]')
  await enter('生鲜超市')
  assert.match(await read('.cover'), /内置 AI 样片/)
  await click('#plan .studioCover')
  assert.equal(await read('#shotType'), '内置样片')
  assert.equal(
    await p.inputValue('#packPrompt'),
    fs.readFileSync('data/images/freshStore.txt', 'utf8').trim(),
  )
  const freshImage = p.locator('#packImage img')
  assert.ok(
    await freshImage.evaluate(async (img) => {
      await img.decode()
      return img.naturalWidth > 1000 && img.naturalWidth === img.naturalHeight
    }),
  )
  await fits()
  await click('[data-art=floor]')
  assert.equal(await freshImage.count(), 0)
  assert.doesNotMatch(await p.inputValue('#packPrompt'), /清晨日光|品牌广告实景摄影|叶脉/)
  await click('[data-art=local]')
  assert.equal(await read('#shotType'), '本地示意图')
  await click('[data-art=sample]')
  await p.selectOption('[data-pack=photo]', 'entrance')
  assert.equal(await freshImage.count(), 0)
  assert.equal(await p.isVisible('[data-art=sample]'), false)
  assert.match(await p.inputValue('#packPrompt'), /入口与导视/)
  await p.selectOption('[data-pack=photo]', 'auto')
  await p.fill('[data-pack=name]', '街角市集')
  assert.equal(await p.isVisible('[data-art=sample]'), false)
  assert.match(await p.inputValue('#packPrompt'), /街角市集/)
  await click('[data-art=return]')
  await enter('零食超市')
  await click('.cover button')
  assert.equal(await read('#shotType'), '本地示意图')
  assert.match(await p.inputValue('#packPrompt'), /24mm/)
  await click('#studio [data-art=sample]')
  assert.match(await read('#shotType'), /内置样片/)
  assert.equal(
    await p.locator('#packImage img').evaluate(async (el) => {
      await el.decode()
      return el.naturalWidth > 1000 && el.naturalWidth === el.naturalHeight
    }),
    true,
  )
  await fits()
  await click('[data-art=floor]')
  await click('#artBrief summary')
  await p.fill('#packPrompt', '手绘蓝色动线甲')
  await click('[data-art=local]')
  assert.match(await p.inputValue('#packPrompt'), /24mm/)
  assert.doesNotMatch(await p.inputValue('#packPrompt'), /蓝色动线甲/)
  await click('[data-art=floor]')
  assert.equal(await p.inputValue('#packPrompt'), '手绘蓝色动线甲')
  await click('[data-art=local]')
  await p.fill('[data-pack=name]', '已更新名称')
  assert.equal(await p.isVisible('#studio [data-art=sample]'), false)
  await click('[data-art=return]')
  for (const [q, t, match] of [
    ['在线课程', 'content', /篇章/],
    ['音乐节', 'event', /活动现场/],
    ['门店数字化解决方案', 'solution', /交付说明/],
    ['零食超市ＡＰＰ 首页', 'app', /购物车/],
  ]) {
    await enter(q)
    await click('[data-mix=mode][data-value=mix]')
    await click('.choices .pick[aria-pressed=false]')
    await applyMix()
    await click('.cover button')
    assert.equal(await p.inputValue('[data-pack=form]'), t)
    assert.match(await p.inputValue('#packPrompt'), match)
    assert.equal(await p.locator('#packImage svg').count(), 1)
    await fits()
    await click('[data-art=return]')
  }
  await enter('尝新XYZ')
  assert.match(await kind(), /待确认/)
  assert.match(await read('.kindCorrection'), /综合方案/)
  await p.selectOption('#kind', 'app')
  await click('#brief .inputline .primary')
  assert.match(await read('#basis'), /数字应用/)
  assert.equal(await p.locator('.kindCorrection').count(), 0)
  for (const [q, kind] of [
    ['记账 App 首页', 'undecided'],
    ['包月记账 App', 'subscription'],
    ['买断记账 App', 'goods'],
  ]) {
    await enter(q)
    await click('#basis [data-r=fromPlan]')
    await click('#req [data-r=setup]')
    assert.equal(await p.inputValue('#rKind'), kind)
    await click('#modal [data-act=close]')
    await click('#req [data-r=tolab]')
  }
  await fits()
  assert.deepEqual(errors, [])
  await p.close()
  console.log('空间与样片、按形式保留提示词、七类对象、待确认与独立收费方式通过', width)
}
async function earlierPlan(browser) {
  const p = await browser.newPage({ offline: true })
  p.setDefaultTimeout(4000)
  // Legacy automatic identification used the snack SKU. Keep its edited plan intact.
  const old = {
    uid: 'old_snack',
    choice: '13C',
    date: '2026-01-01',
    brief: {
      q: '零食超市',
      i: 8,
      t: 'food',
      label: '食品饮料',
      vals: JSON.parse(fs.readFileSync('data/kit.json')).profiles[8].slice(2, 12),
      focus: -1,
      manual: '',
    },
    temp: { plan: '原稿请保留' },
  }
  await p.addInitScript((doc) => localStorage.setItem('category-room/ideas-v1', JSON.stringify([doc])), old)
  await p.goto(url)
  await p.click('.labtitle [data-lab=archive]')
  await p.click('.summary [data-lab=load]')
  assert.match(await p.innerText('.planSteps'), /原稿请保留/)
  await p.click('[data-lab=reclassify]')
  assert.match(await p.innerText('.planSteps'), /收银/)
  await p.click('#plan [data-lab=save]')
  await p.locator('#plan [data-lab=save]').filter({ hasText: '更新方案' }).waitFor()
  await p.click('.labtitle [data-lab=archive]')
  assert.equal(await p.locator('.summary [data-lab=load]').count(), 2)
  await p.click('[data-lab=load][data-id=old_snack]')
  assert.match(await p.innerText('.planSteps'), /原稿请保留/)
  await p.close()
  console.log('旧档案重新识别、另存和原稿隔离通过')
}
;(async () => {
  const browser = await chromium.launch({ executablePath })
  try {
    for (const width of [1350, 375]) await flow(browser, width)
    await earlierPlan(browser)
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
