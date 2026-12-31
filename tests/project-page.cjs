const { chromium } = require('playwright-core')
const { before, after } = require('node:test')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')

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

module.exports = async function projectPage(t, width, project, cell, topic, manual) {
  const p = await browser.newPage({ viewport: { width, height: 940 }, offline: true })
  const errors = []
  p.on('pageerror', (error) => errors.push(error.message))
  p.setDefaultTimeout(6000)
  t.after(async () => {
    await p.close()
    assert.deepEqual(errors, [])
  })
  const idle = () => p.locator('html:not([data-saving])').waitFor({ state: 'attached' })
  const click = async (selector) => {
    await p.locator(selector).first().click()
    await idle()
  }
  const nav = (key) => click('#rdNav [data-rd=' + key + ']')
  const panel = () => p.innerText('#rdPanel')
  const gate = (i) => p.locator('.gatePath button span').nth(i).innerText()
  const fill = async (fields, scope = '#modal') => {
    for (const [key, value] of Object.entries(fields))
      await p.locator(scope + ' [name=' + key + ']').last().fill(String(value))
  }
  const submit = async (fields = {}) => {
    await fill(fields)
    await click('#modal button[type=submit]')
    await p.waitForSelector('#modal', { state: 'hidden' })
  }
  async function sign(i, reason, next) {
    await nav('gates')
    assert.match(await p.innerText('.gatePath [aria-current=step] span'), new RegExp('^G' + i + '\\s+已记录'))
    assert.deepEqual(await p.locator('#rdPanel .gateWarning').allTextContents(), [])
    await click('[data-gate=decide]')
    assert.equal(await p.inputValue('#gateForm [name=decision]'), '继续投入')
    assert.equal(await p.locator('#gateAck').count(), 0, 'G' + i + ' 不得带风险签字')
    await submit({ reason, next })
    assert.equal(await p.locator('.gateHistory').count(), i + 1)
  }
  async function projectList(filter, reopen = false) {
    await click('.labtitle [data-lab=projects]')
    await p.fill('#projectQuery', project)
    await p.selectOption('#projectFilter', filter)
    const list = await p.innerText('#projectList')
    await click(reopen ? '#projectList [data-lab=stage]' : '#modal [data-act=close]')
    return list
  }
  async function importRows(type, rows, expected) {
    await click('[data-receipt=' + type + ']')
    const header = (await p.inputValue('#receiptInput')).trim()
    await p.fill('#receiptInput', [header, ...rows].join('\n'))
    await click('#receiptForm [type=submit]')
    assert.equal(await p.innerText('#receiptForm .rdError'), '')
    assert.match(await p.innerText('#receiptPreview'), expected)
    await submit()
  }

  async function reconcile(orders, capacity, book) {
    await click('[data-sale=cost]')
    await click('[data-sale=confirmCost]')
    await p.waitForSelector('#modal', { state: 'hidden' })
    await click('#rdPanel [data-rd=cost]')
    await confirmCost(orders, capacity, book)
  }

  async function confirmCost(orders, capacity, book) {
    assert.equal(Number(await p.inputValue('#rNumbers [name=orders]')), orders)
    const actual = '#rNumbers [name=actual]'
    assert.equal(await p.isChecked(actual), false)
    await fill({ capacity, book }, '#rNumbers')
    await p.check(actual)
    await idle()
    await click('#rNumbers button')
    assert.ok(await p.isChecked(actual))
  }

  async function checkArrival(selector, target, from) {
    await click(selector)
    let arrived
    if (await p.isVisible('#rNumbers')) arrived = 'cost'
    else if (await p.isVisible('#rContent [data-r=add]')) arrived = 'research'
    else if (await p.isVisible('#req')) arrived = await p.innerText('#rNav .on')
    else arrived = await p.getAttribute('#rdNav [aria-pressed=true]:visible', 'data-rd')
    assert.equal(arrived, target, from + ' → ' + target)
  }

  async function checkGates(target, status, stages = [4, 6, 7]) {
    for (const i of stages) {
      await nav('gates')
      assert.match(await gate(i), status, 'G' + i)
      await checkArrival('.gatePath button:has-text("G' + i + '")', target, 'G' + i)
    }
  }

  // Test the target's "查看评审依据" first, so the last click always lands on the intended page.
  async function follow(target, title) {
    const keys = await p.locator('#rdNav [data-rd]').evaluateAll((nodes) => nodes.map((node) => node.dataset.rd))
    const external = ['cost', 'research'].includes(target)
    assert.ok(external || keys.includes(target))
    assert.ok(new Set(keys).size >= 12)
    const sources = external ? keys : [target, ...keys.filter((k) => k !== target)]
    for (const key of sources) {
      await nav(key)
      const footer = key === 'design' ? '#planFoot .rdNext' : '#rdPanel .rdNext'
      const heading = await p.innerText(footer + ' b')
      const expected = key === target ? 'review' : target
      await checkArrival(footer + ' button', expected, key)
      assert.match(heading, title, key + ' → ' + target)
    }
  }

  async function reopenCompleted() {
    await p.reload()
    assert.ok((await projectList('done', true)).includes(project))
    assert.equal(await p.locator('.gateHistory').count(), 8)
    assert.equal(await p.locator('.gatePath span').filter({ hasText: '已记录' }).count(), 8)
    assert.match(await p.innerText('#rdPanel .rdContext'), /已完成一轮评审/)
  }

  // Save the topic and open it from the shelf, so a lost field fails the test before G0.
  await p.goto(pathToFileURL('dist/新芽 xinya.html').href + '#matrix')
  await click(`#results [data-open="${cell}"]`)
  await click('#detail .dactions [data-act=edit]')
  for (const [key, value] of Object.entries(topic)) await p.fill('#form [data-field=' + key + ']', value)
  await p.locator('#saveState').filter({ hasText: '已在本机保存' }).waitFor()
  if (await p.isVisible('#detail [data-act=back]')) await click('#detail [data-act=back]')
  await click('[data-page=shelf]')
  await click(`#results [data-open="${cell}"]`)
  await click('#detail [data-act=apply]')
  if (manual) await p.selectOption('#kind', manual)
  assert.equal(await p.inputValue('#idea'), topic.target)
  assert.equal(await p.inputValue('#observed'), topic.signal)
  assert.equal(await p.innerText('#plan .planSteps'), topic.change)
  assert.ok((await p.innerText('#plan')).includes(topic.test))
  await click('#plan [data-lab=save]')
  return { p, click, nav, panel, gate, fill, submit, sign, projectList, importRows, reconcile, confirmCost, follow, checkGates, reopenCompleted }
}
