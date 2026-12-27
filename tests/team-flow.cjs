// Exercise real, offline task hand-offs between local roles in a saved product plan.
const { chromium } = require('playwright-core')
const { pathToFileURL } = require('node:url')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const executablePath =
  process.env.CHROME_PATH ||
  (process.platform === 'darwin'
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : '/usr/bin/google-chrome')

async function testTeam(browser, width) {
  const p = await browser.newPage({ viewport: { width, height: 850 }, offline: true })
  const errors = []
  p.on('pageerror', (e) => {
    errors.push(e)
    console.error(e.message)
  })
  p.setDefaultTimeout(4500)
  const act = (operation) => p.click('[data-team=' + operation + ']')
  const nav = (key) => p.click('#rdNav [data-rd=' + key + ']')
  const panel = () => p.innerText('#rdPanel')
  const field = (key) => p.locator('#teamForm [name=' + key + ']')
  const submit = async (fail = false) => {
    assert(
      await p.locator('#modal').evaluate((m) => m.scrollWidth <= m.clientWidth),
      'dialog overflow at ' + width,
    )
    await p.click('#teamForm [type=submit]')
    if (fail) {
      assert.match(await p.innerText('#teamForm .rdError'), /不同|重复/)
      return
    }
    await p.waitForSelector('#modal', { state: 'hidden' })
    assert(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'page overflow at ' + width,
    )
  }
  const owner = '研发组',
    reviewer = '品控组'
  const reply = async (action, actor, body, status) => {
    await act(action)
    if (action === 'comment') await field('actor').selectOption(actor)
    assert.equal(await field('actor').inputValue(), actor)
    await field('body').fill(body)
    await submit()
    assert.equal(await p.locator('.teamTask').getAttribute('data-status'), status)
  }
  await p.goto(pathToFileURL('dist/新芽 xinya.html').href)
  await p.fill('#idea', '护手霜')
  await p.press('#idea', 'Enter')
  await nav('team')
  assert.ok(await p.isVisible('#rdPanel [data-exchange=inbox]'))
  await act('members')
  await field('name').fill(owner)
  await field('role').fill('试制')
  await act('addMember')
  await field('name').last().fill(owner)
  await submit(true)
  await field('name').last().fill(reviewer)
  await submit()
  await act('suggest')
  assert.equal(await field('target').inputValue(), 'spec')
  assert.equal(await field('stage').inputValue(), '2')
  assert.equal(await p.locator('#teamNames option').count(), 2)
  assert.match(await field('requirement').inputValue(), /验收标准/)
  await field('owner').fill(owner)
  await field('reviewer').fill(owner)
  await field('deadline').fill('2031-01-20')
  await field('critical').check()
  await submit(true)
  await field('reviewer').fill(reviewer)
  await submit()
  assert.equal(await p.locator('[data-handoff]').count(), 1)
  await nav('review')
  assert.match(await panel(), /1 项关键任务未结/)
  await nav('team')
  await p.selectOption('#teamPerson', reviewer)
  await p.selectOption('#teamRole', 'owner')
  assert.match(await p.innerText('#teamCount'), /没有/)
  await p.selectOption('#teamRole', 'reviewer')
  assert.match(await p.innerText('#teamCount'), /1 项任务/)
  await p.selectOption('#teamStatus', '待复核')
  assert.equal(await p.locator('.teamTask:visible').count(), 0)
  await p.selectOption('#teamStatus', '')
  await reply('claim', owner, '', '进行中')
  assert.equal(await p.inputValue('#teamRole'), 'reviewer')
  await reply('comment', reviewer, '提供原始记录', '进行中')
  await reply('deliver', owner, '任务书 A 稿', '待复核')
  await p.click('[data-lab=projects]')
  await p.selectOption('#projectFilter', 'approval')
  await p.fill('#projectQuery', reviewer)
  assert.match(await p.innerText('#projectList'), /待复核 1/)
  await p.click('#projectList [data-lab=collaborate]')
  await reply('return', reviewer, '补充交付清单', '需修改')
  await reply('deliver', owner, '任务书 B 稿', '待复核')
  await reply('approve', reviewer, '已核对清单', '已通过')
  assert.equal(await p.locator('[data-handoff]').count(), 0)
  assert.equal(await p.locator('.teamLog p').count(), 7)
  await nav('review')
  assert.match(await panel(), /全部已复核/)
  await p.reload()
  await p.click('[data-lab=archive]')
  await p.locator('.summary').filter({ hasText: '免沾掌心护手滚棒' }).locator('[data-lab=load]').click()
  await nav('team')
  await p.click('.teamLog summary')
  assert.match(await panel(), /任务书 B 稿/)
  const download = p.waitForEvent('download')
  await p.click('#rdPanel [data-lab=export]')
  const text = fs.readFileSync(await (await download).path(), 'utf8')
  for (const value of ['任务书 A 稿', '补充交付清单', '已核对清单', '全部已复核'])
    assert.ok(text.includes(value), value)
  await nav('design')
  await p.click('#plan [data-lab=edit]')
  await p.fill('#edit-name', '护手滚棒协作二版')
  await p.click('[data-lab=edited]')
  await p.waitForSelector('#modal', { state: 'hidden' })
  await nav('team')
  assert.match(await panel(), /成员 · 2/)
  assert.equal(await p.locator('.teamTask').count(), 0)
  await act('new')
  await field('title').fill('试制样品')
  await field('stage').selectOption('3')
  await field('target').selectOption('sample')
  await field('owner').fill(owner)
  await field('reviewer').fill(reviewer)
  await field('deadline').fill('2031-01-30')
  await field('requirement').fill('提交测试单')
  await submit()
  await p.click('.teamTask [data-rd=sample]')
  assert.ok(await p.isVisible('#rdNav [data-rd=sample][aria-pressed=true]'))
  assert.deepEqual(errors, [])
  await p.close()
  console.log('企业协作分工、筛选、评论、退回重交、复核、任务导出和版本隔离通过', width)
}

;(async () => {
  const browser = await chromium.launch({ executablePath })
  try {
    for (const width of [1400, 390]) await testTeam(browser, width)
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
