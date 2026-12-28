// Re-enter through the real demand research UI after restarting the offline page.
const { chromium } = require('playwright-core')
const { pathToFileURL } = require('node:url')
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')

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

for (const width of [390, 1360])
  test('同次选择、降级与升级、重载、导出与证据失效 ' + width, async (t) => {
    const p = await browser.newPage({ offline: true, viewport: { width, height: 860 } })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    t.after(async () => {
      await p.close()
      assert.deepEqual(errors, [])
    })
    p.setDefaultTimeout(5000)
    const click = async (s) => {
      await p.locator(s).first().click()
      await p.locator('html:not([data-saving])').waitFor({ state: 'attached' })
    }
    const fill = async (fields) => {
      for (const [k, v] of Object.entries(fields)) await p.fill('#modal [name=' + k + ']', String(v))
    }
    const fits = async () =>
      assert(
        await p.evaluate(() => {
          const m = document.getElementById('modal')
          return document.documentElement.scrollWidth <= innerWidth && (!m.open || m.scrollWidth <= m.clientWidth)
        }),
      )
    const download = async () => {
      const [file] = await Promise.all([p.waitForEvent('download'), click('#req [data-r=export]')])
      return fs.readFileSync(await file.path(), 'utf8')
    }
    const relations = '#rNav [data-rkey=relations]'
    const edit = '#rContent [data-pyramid=edit]'
    const save = '#pyramidForm [type=submit]'
    await p.goto(pathToFileURL('dist/新芽 xinya.html').href)
    await p.fill('#idea', '酸奶')
    await p.press('#idea', 'Enter')
    await click('#basis [data-r=fromPlan]')
    await click('[data-r=add]')
    await p.selectOption('#eType', 'use')
    await fill({ text: '先拿到餐才能尝出风味。', via: '模拟记录' })
    await click('#recordR [type=submit]')
    await click(relations)
    assert.match(await p.innerText('.pyrPanel'), /覆盖人数未测/)
    await click(edit)
    await fill({
      scope: '模拟午休',
      source: '模拟对照',
      refs: 'E1',
      n: 100,
      Aname: '午休内取到餐',
      Bname: '合口味<b>',
      Acount: 60,
      Bcount: 60,
      Agap: 12,
      Aaction: 7,
    })
    await click('#pyrItems summary')
    await p.selectOption('#pyramidForm [name=Akind]', 'random')
    await p.selectOption('#pyramidForm [name=Aguard]', 'pass')
    await fill({
      Alow: '3600/20000',
      Abase: '4000/20000',
      Ahigh: '5400/20000',
      Acost_reach: 100000,
      Acost_base: 5,
      Acost_next: 5,
      Acost_per: 0.03,
      Acost_fixed: 7000,
    })
    await fits()
    await click(save)
    assert.match(await p.innerText('.pyrPanel'), /20–60 人/)
    assert.match(await p.innerText('.pyrPanel'), /净增 ¥25000.00/)
    await click(edit)
    await p.selectOption('#pyramidForm [name=mode]', 'joint')
    await fill({ groups: 'AB 45\nA 15\nB 15\n无 24' })
    await click(save)
    assert.match(await p.innerText('#pyramidForm .rdError'), /组合合计/)
    await fill({ groups: 'AB 45\nA 15\nB 15\n无 25', levels: 'A 模拟放弃\nB 待验' })
    await click(save)
    await fits()
    assert.match(await p.innerText('.pyrPanel'), /累计 45 人/)
    assert.match(await p.innerText('.pyrPanel'), /合口味<b>/)
    assert.match(await download(), /AB　共同 45 人，任一 75 人/)
    await click('#req [data-r=tolab]')
    assert.match(await p.innerText('#marketStrip'), /优先复测「午休内取到餐」/)
    await click('[data-business-route="0"] [data-mix=route]')
    assert.match(await p.innerText('.businessReview'), /前版需求参考.*45 人/)
    await click('#rdNav [data-rd=gates]')
    await click('#gateExperiments [data-gate=autoPlan]')
    assert.match(await p.inputValue('#gateForm [name=method]'), /优先复测「午休内取到餐」/)
    await click('#modal [data-act=close]')
    await p.reload()
    await click('#basis [data-r=history]')
    await click('#mcontent [data-r=open]')
    await click(relations)
    assert.match(await p.innerText('.pyrPanel'), /试算净增 ¥25000.00/)
    await click('#rNav [data-rkey=records]')
    await click('[data-r=evEdit]')
    await fill({ text: '修订原始记录' })
    await click('#recordR [type=submit]')
    await click(relations)
    assert.match(await p.innerText('.pyrPanel'), /暂停采用/)
    assert.doesNotMatch(await download(), /试算净增 ¥25000.00/)
    await click(edit)
    await click('#pyrDelete')
    await click('#pyrDelete')
    assert.match(await p.innerText('.pyrPanel'), /覆盖人数未测/)
    await click(edit)
    await p.selectOption('#pyramidForm [name=mode]', 'people')
    await fill({
      scope: '模拟午餐',
      source: '模拟匿名回答',
      n: 4,
      Aname: '口味',
      Bname: '解渴',
      people: 'anon1\tAB\nAnon1,A\nanon3 无\nanon4 BA',
    })
    await click(save)
    assert.match(await p.innerText('#pyramidForm .rdError'), /编号重复/)
    await fill({ people: 'anon1\tAB\nAnon2,A\nanon3 无\nanon4 BA' })
    await click(save)
    assert.match(await p.innerText('.pyrPanel'), /都要求 2 人，至少一项 3 人/)
    assert.doesNotMatch(await download(), /anon1/)
    await click(edit)
    assert.equal(await p.inputValue('#pyramidForm [name=mode]'), 'joint')
    assert.match(await p.inputValue('#pyramidForm [name=groups]'), /AB 2/)
    await p.selectOption('#pyramidForm [name=mode]', 'direction')
    await fill({
      scope: '模拟采购',
      unit: '家',
      source: '采购代表各测一个版本',
      Aname: '保留原格式',
      Bname: '合并批注',
      passed: '进入清单',
      picked: '七日付款',
      limit_low: 5,
      limit_high: 55,
      limit_small: 4,
      limit_useful: 10,
    })
    const field = (k) => '#pyrPairs [data-k="' + k + '"]'
    await p.selectOption(field('kind'), 'random')
    await p.selectOption(field('bypass'), 'no')
    await p.fill(field('proof'), '核查过落选记录和豁免。')
    await p.fill(field('standard'), '原格式导出，批注合并为一份。')
    for (const [i, [pass, pick]] of [
      [3, 1],
      [450, 180],
      [6, 3],
      [504, 360],
    ].entries()) {
      await p.fill(field(i + 'n'), '600')
      await p.fill(field(i + 'pass'), String(pass))
      await p.fill(field(i + 'pick'), String(pick))
    }
    await click('.pyrBrief summary')
    await fill({
      brief_keep: '保留原格式',
      brief_verify: '同价复测批注',
      brief_defer: '延期推广',
      brief_owner: '产品团队',
      brief_rule: '增量不覆盖成本则停',
    })
    await fits()
    await click(save)
    assert.match(await p.innerText('.pyrPanel'), /市场覆盖未测.*先守住「保留原格式」/)
    assert.equal(await p.locator('.pyrBar').count(), 0)
    assert.equal(await p.locator('.pyrLevel').count(), 2)
    const brief = await download()
    assert.match(brief, /计数单位　家/)
    assert.match(brief, /入围定义　进入清单/)
    assert.match(brief, /产品决策书.*团队记录/)
    assert.match(brief, /产品团队/)
    await click(edit)
    await p.selectOption('#pyramidForm [name=mode]', 'single')
    await fill({ n: 200, Acount: 140, Bcount: 170 })
    await click(save)
    assert.match(await p.innerText('.pyrPanel'), /110–140 家/)
    assert.match(await p.innerText('.pyrPanel'), /先守住「保留原格式」/)
    await click('#req [data-r=tolab]')
    assert.match(await p.innerText('#marketStrip'), /先守住「保留原格式」/)
  })
