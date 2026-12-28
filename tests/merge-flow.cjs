// The old page only knows localStorage. Every new page reviews a real pair of
// records in the shipped app and shares Chrome's IndexedDB with the others.
const { chromium } = require('playwright-core')
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const fs = require('node:fs')
const browserStorage = require('./browser-storage.cjs')
const url = 'http://127.0.0.1:17361/'
const html = fs.readFileSync('dist/新芽 xinya.html', 'utf8')
const executablePath = process.env.CHROME_PATH ||
  (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : '/usr/bin/google-chrome')
const plans = 'category-room/ideas-v1'
const studies = 'category-room/req-1'
const notes = 'category-room/v1'
const merge = '#legacyMerge'
const keep = '#legacyKeep'
const banner = '#legacyChanges'
const state = '#legacyState'
const pair = (title) => ({
  [plans]: JSON.stringify([{
    uid: 'plan1', choice: '06A', temp: { name: title, review: 'study1' },
    brief: { q: '果茶', t: 'food', vals: Array(10).fill(''), focus: -1 },
  }]),
  [studies]: JSON.stringify([{
    uid: 'study1', q: '果茶', title: title + '的研究', stage: 'blind', kind: 'goods', ev: [],
  }]),
})
const initial = pair('初始名称')
const changes = pair('旧页第一次改名')
const later = pair('旧页第二次改名')
const separate = { [notes]: JSON.stringify({ pins: ['06B'], saved: {} }) }
let browser
before(async () => { browser = await chromium.launch({ executablePath }) })
after(async () => browser.close())

async function session(t, count = 1, preview = changes) {
  const context = await browser.newContext()
  context.setDefaultTimeout(6000)
  const errors = []
  context.on('weberror', (e) => errors.push(e.error()))
  t.after(async () => {
    await context.close()
    assert.deepEqual(errors, [])
  })
  await context.route('**/*', (route) => {
    const address = route.request().url()
    if (address === url) return route.fulfill({ body: html, contentType: 'text/html' })
    if (address === url + 'old') return route.fulfill({ body: '<!doctype html>', contentType: 'text/html' })
    return route.abort()
  })
  const old = await context.newPage()
  await old.goto(url + 'old')
  const edit = (data) => old.evaluate((entries) => {
    for (const [key, raw] of Object.entries(entries)) localStorage.setItem(key, raw)
  }, data)
  async function open() {
    const p = await context.newPage()
    await p.goto(url + '#lab')
    await p.waitForSelector('#idea')
    return p
  }
  await edit(initial)
  const pages = await Promise.all(Array.from({ length: count }, open))
  await edit(preview)
  await Promise.all(pages.map(async (p) => {
    await review(p)
    assert.match(await p.innerText('#mcontent'), /旧页第一次改名的研究/)
  }))
  return { old, open, edit, pages }
}
async function review(p) {
  await p.click('#legacyReview')
  await p.waitForSelector(merge)
}
async function confirmMerge(p) {
  await p.click(merge)
  await p.locator(state).filter({ hasText: '已合并' }).waitFor()
}
async function assertExpired(p) {
  assert.ok(await p.isDisabled(merge))
  assert.ok(await p.isDisabled(keep))
  assert.ok(await p.isEnabled('#legacyExport'))
}

const hash = (text) => text == null ? null : createHash('sha256').update(text).digest('base64')
async function verify(open, saved, accepted, source = accepted) {
  const p = await open()
  await p.click('.labtitle [data-lab=archive]')
  const rows = p.locator('#mcontent .summary')
  assert.equal(await rows.count(), 1)
  assert.ok((await rows.innerText()).includes(JSON.parse(saved[plans])[0].temp.name))
  const { documents, local, marker } = await browserStorage(p)
  assert.deepEqual(documents, saved)
  assert.deepEqual(local, source)
  for (const key of [plans, studies, notes]) {
    assert.equal(marker[key].hash, hash(accepted[key]))
    if (key !== notes) {
      const records = JSON.parse(accepted[key])
      assert.deepEqual(marker[key].rows, records.map((row) => [row.uid, hash(JSON.stringify(row))]))
    }
  }
  const pending = [plans, studies, notes].some((key) => source[key] !== accepted[key])
  if (pending) await p.waitForSelector(banner)
  else assert.equal(await p.isVisible(banner), false)
  return p
}

for (const choices of [[merge, merge, merge], [keep, merge]]) {
  test((choices.length === 3 ? '三页同时合并' : '保留与合并同时确认') + '，同一预览只有一个决定生效', async (t) => {
    // Exercise both partial and full acknowledgement regardless of which
    // tab wins. Merging a plan never acknowledges unrelated bookmarks.
    const source = choices.includes(keep) ? changes : { ...changes, ...separate }
    const { pages, open } = await session(t, choices.length, source)
    await Promise.all(pages.map((p, i) => p.evaluate((s) => document.querySelector(s).click(), choices[i])))
    const replies = await Promise.all(pages.map(async (p) => {
      await p.locator(state).filter({ hasText: /已合并|已保留新版|其他页面已处理/ }).waitFor()
      return p.innerText(state)
    }))
    assert.equal(replies.filter((s) => s.includes('其他页面已处理')).length, choices.length - 1)
    const winner = replies.findIndex((s) => !s.includes('其他页面已处理'))
    const merged = choices[winner] === merge
    assert.match(replies[winner], merged ? /已合并/ : /已保留新版/)
    const remaining = merged && !!source[notes]
    const losers = pages.filter((_, i) => i !== winner)
    await Promise.all(losers.map(assertExpired))
    const [stale] = losers
    const [file] = await Promise.all([stale.waitForEvent('download'), stale.click('#legacyExport')])
    const backup = JSON.parse(fs.readFileSync(await file.path(), 'utf8'))
    for (const [key, raw] of Object.entries(source)) assert.equal(backup[key], raw)
    await stale.keyboard.press('Escape')
    if (remaining)
      await stale.locator('#legacyMessage').filter({ hasText: '选题与收藏', hasNotText: /方案|研究/ }).waitFor()
    else await stale.waitForSelector(banner, { state: 'hidden' })
    const reader = await verify(open, merged ? changes : initial, merged ? changes : source, source)
    if (remaining) assert.match(await reader.innerText('#legacyMessage'), /选题与收藏/)
  })
}

// Hold the head of the transaction queue until both UI actions have run.
// No sleeps or assumptions about relative storage event delivery.
async function holdWrites(p) {
  return p.evaluateHandle(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('xinya')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const tx = request.result.transaction(['documents', 'migration'], 'readwrite')
      request.result.close()
      const store = tx.objectStore('documents')
      let hold = true
      function wait() {
        if (hold) store.get('fixture').onsuccess = wait
      }
      store.get('fixture').onsuccess = () => {
        wait()
        resolve(() => { hold = false })
      }
    }
  }))
}

test('确认已排队后旧页面再次写入，拒绝过期预览，同页重新核对可合并最新版本', async (t) => {
  const { pages: [p], old, open, edit } = await session(t)
  const before = await browserStorage(old)
  const release = await holdWrites(old)
  try {
    await p.click(merge)
    await edit(later)
    await p.waitForFunction(([key, value]) => localStorage.getItem(key) === value, [studies, later[studies]])
  } finally {
    await release.evaluate((unlock) => unlock())
  }
  await p.locator(state).filter({ hasText: '又有变化' }).waitFor()
  await assertExpired(p)
  assert.deepEqual(await browserStorage(old), { ...before, local: later })
  await p.keyboard.press('Escape')
  await review(p)
  assert.match(await p.innerText('#mcontent'), /旧页第二次改名的研究/)
  await confirmMerge(p)
  await verify(open, later, later)
})

test('新版收藏排在确认前写入，旧预览不能代替用户保留新版或推进核对标记', async (t) => {
  const { pages: [p], old, open } = await session(t)
  const before = await browserStorage(old)
  const writer = await open()
  await writer.click('[data-page=matrix]')
  await writer.click('#results [data-open="06A"]')
  const release = await holdWrites(old)
  try {
    await writer.click('#detail [data-act=star]')
    await p.click(keep)
  } finally {
    await release.evaluate((unlock) => unlock())
  }
  await p.locator(state).filter({ hasText: '又有变化' }).waitFor()
  await assertExpired(p)
  const after = await browserStorage(old)
  assert.deepEqual(after.marker, before.marker)
  assert.deepEqual(JSON.parse(after.documents[notes]).pins, ['06A'])
  await p.keyboard.press('Escape')
  await review(p)
  await confirmMerge(p)
  await verify(open, { ...changes, [notes]: after.documents[notes] }, changes)
})

for (const action of [merge, keep]) {
  const merging = action === merge
  test('双击' + (merging ? '合并' : '保留新版') + '时写入中止，数据与标记一并回滚，原对话框直接重试成功', async (t) => {
    const { pages: [p], open, old } = await session(t)
    const before = await browserStorage(old)
    await p.evaluate(([store, key]) => {
      const put = IDBObjectStore.prototype.put
      IDBObjectStore.prototype.put = function (value, id) {
        const request = put.call(this, value, id)
        if (this.name === store && id === key) {
          IDBObjectStore.prototype.put = put
          this.transaction.abort()
        }
        return request
      }
    }, merging ? ['documents', studies] : ['migration', 'legacy'])
    const twice = () => p.locator(action).evaluate((button) => {
      button.click()
      button.click()
    })
    await twice()
    await p.locator(state).filter({ hasText: /无法写入|失败/ }).waitFor()
    assert.deepEqual(await browserStorage(old), before)
    assert.ok(await p.isEnabled(action))
    await twice()
    await p.locator(state).filter({ hasText: merging ? '已合并' : '已保留新版' }).waitFor()
    await verify(open, merging ? changes : initial, changes)
  })
}

test('通过校验后旧页又写入，完成的核对只确认预览内容，后续差异仍可合并', async (t) => {
  const { pages: [p], open, edit } = await session(t)
  // Pause after the linked pair is staged, before Chrome may commit it.
  await p.evaluate((key) => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (value, id) {
      const request = put.call(this, value, id)
      if (this.name === 'documents' && id === key) {
        IDBObjectStore.prototype.put = put
        let hold = true
        const wait = () => {
          if (hold) this.get('fixture').onsuccess = wait
        }
        wait()
        window.finishMerge = () => { hold = false }
      }
      return request
    }
    document.querySelector('#legacyMerge').click()
  }, studies)
  await p.waitForFunction(() => !!window.finishMerge)
  try {
    await edit(later)
  } finally {
    await p.evaluate(() => window.finishMerge())
  }
  await p.locator(state).filter({ hasText: '已合并' }).waitFor()
  const reader = await verify(open, changes, changes, later)
  await reader.keyboard.press('Escape')
  await review(reader)
  assert.match(await reader.innerText('#mcontent'), /旧页第二次改名的研究/)
  await confirmMerge(reader)
  await verify(open, later, later)
})

for (const mergeFirst of [true, false]) {
  test('合并与同编号方案编辑排队，' + (mergeFirst ? '合并先提交，编辑保留草稿' : '编辑先提交，整组合并拒绝'), async (t) => {
    const { pages: [p], old, open } = await session(t)
    const writer = await open()
    await writer.click('.labtitle [data-lab=archive]')
    await writer.click('#mcontent [data-lab=load]')
    await writer.click('#plan [data-lab=edit]')
    await writer.fill('#edit-proof', '新版补充的实测记录')
    const release = await holdWrites(old)
    try {
      if (mergeFirst) await p.click(merge)
      await writer.click('[data-lab=edited]')
      if (!mergeFirst) await p.click(merge)
    } finally {
      await release.evaluate((unlock) => unlock())
    }
    if (mergeFirst) {
      await p.locator(state).filter({ hasText: '已合并' }).waitFor()
      await writer.locator('#mcontent .rdError').filter({ hasText: '未保存' }).waitFor()
      assert.equal(await writer.inputValue('#edit-proof'), '新版补充的实测记录')
      await verify(open, changes, changes)
    } else {
      await p.locator(state).filter({ hasText: '又有变化' }).waitFor()
      await assertExpired(p)
      await p.keyboard.press('Escape')
      await p.click('#legacyReview')
      await p.locator(state).filter({ hasText: '修改或删除' }).waitFor()
      assert.equal(await p.isVisible(merge), false)
      const { documents } = await browserStorage(old)
      const [plan] = JSON.parse(documents[plans])
      assert.equal(plan.uid, 'plan1')
      assert.equal(plan.temp.proof, '新版补充的实测记录')
      assert.equal(plan.temp.name, '初始名称')
      assert.equal(documents[studies], initial[studies])
      await verify(open, documents, initial, changes)
    }
  })
}

test('交替合并和保留后内容回到原样，先前打开的预览也不能再次生效', async (t) => {
  const { pages: [first], edit, open } = await session(t)
  await confirmMerge(first)
  async function keepCopy(source) {
    await edit(source)
    const p = await open()
    await p.click('#legacyReview')
    await p.click(keep)
    await p.locator(state).filter({ hasText: '已保留新版' }).waitFor()
    await p.close()
  }
  // Warm up the history so merely adding a hash to a set won't detect the cycle.
  await keepCopy(initial)
  await keepCopy(changes)
  await edit(later)
  const stale = await open()
  await review(stale)
  await keepCopy(initial)
  await keepCopy(changes)
  await edit(later)
  await stale.click(merge)
  await stale.locator(state).filter({ hasText: /已合并|其他页面已处理/ }).waitFor()
  assert.match(await stale.innerText(state), /其他页面已处理/)
  await verify(open, changes, changes, later)
  await assertExpired(stale)
  const fresh = await open()
  await review(fresh)
  await confirmMerge(fresh)
  await verify(open, later, later)
})

async function historyReview(p) {
  await p.click('#legacyReview')
  await p.locator(state).filter({ hasText: '历史版本' }).waitFor()
  assert.equal(await p.isVisible(merge), false)
  assert.ok(await p.isDisabled('#legacyRestore'))
  assert.match(await p.innerText('#mcontent'), /初始名称/)
  assert.match(await p.innerText('#mcontent'), /旧页第一次改名/)
  await p.check('#legacyRestoreAck')
}

test('明确恢复已替换的方案和研究，中断后可重试，另一页的保留决定失效', async (t) => {
  const { pages: [p], old, open, edit } = await session(t)
  await confirmMerge(p)
  await edit(initial)
  const first = await open(), second = await open()
  const before = await browserStorage(old)
  await Promise.all([historyReview(first), historyReview(second)])
  assert.deepEqual(await browserStorage(old), before)
  await first.evaluate((key) => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (value, id) {
      const request = put.call(this, value, id)
      if (id === key) {
        IDBObjectStore.prototype.put = put
        this.transaction.abort()
      }
      return request
    }
  }, studies)
  await first.click('#legacyRestore')
  await first.locator(state).filter({ hasText: /无法写入|失败/ }).waitFor()
  assert.deepEqual(await browserStorage(old), before)
  await first.click('#legacyRestore')
  await first.locator(state).filter({ hasText: '已恢复历史版本' }).waitFor()
  await second.click(keep)
  await second.locator(state).filter({ hasText: '其他页面已处理' }).waitFor()
  assert.ok(await second.isDisabled('#legacyRestore'))
  assert.ok(await second.isDisabled('#legacyRestoreAck'))
  await verify(open, initial, initial)
  await edit(changes)
  const next = await open()
  await historyReview(next)
  await next.click(keep)
  await next.locator(state).filter({ hasText: '已保留新版' }).waitFor()
  await verify(open, initial, changes)
})

test('相同历史记录仅改变 JSON 字段顺序，仍需明确恢复', async (t) => {
  const { pages: [p], edit, open } = await session(t)
  await confirmMerge(p)
  const [plan] = JSON.parse(initial[plans])
  const reordered = Object.fromEntries(Object.entries(plan).reverse())
  await edit({ [plans]: JSON.stringify([reordered]) })
  const reader = await open()
  await reader.click('#legacyReview')
  await reader.waitForSelector('#legacyExport')
  assert.equal(await reader.isVisible(merge), false)
  assert.ok(await reader.isDisabled('#legacyRestore'))
  assert.deepEqual((await browserStorage(reader)).documents, changes)
})

test('合并和保留决定交替出现后仍能主动恢复历史版本，核对后的本机编辑受保护', async (t) => {
  const { pages: [p], edit, open } = await session(t)
  await confirmMerge(p)
  await edit(later)
  const keeper = await open()
  await keeper.click('#legacyReview')
  await keeper.click(keep)
  await keeper.locator(state).filter({ hasText: '已保留新版' }).waitFor()
  await edit(initial)
  const recovering = await open()
  await historyReview(recovering)
  const writer = await open()
  await writer.click('.labtitle [data-lab=archive]')
  await writer.click('#mcontent [data-lab=load]')
  await writer.click('#plan [data-lab=edit]')
  await writer.fill('#edit-proof', '核对后补充的内容')
  await writer.click('[data-lab=edited]')
  await writer.waitForSelector('#modal', { state: 'hidden' })
  const edited = await browserStorage(writer)
  await recovering.click('#legacyRestore')
  await recovering.locator(state).filter({ hasText: '又有变化' }).waitFor()
  assert.ok(await recovering.isDisabled('#legacyRestore'))
  const latest = await open()
  await latest.click('#legacyReview')
  await latest.locator(state).filter({ hasText: '修改或删除' }).waitFor()
  assert.equal(await latest.isVisible('#legacyRestore'), false)
  assert.deepEqual((await browserStorage(latest)).documents, edited.documents)
  assert.deepEqual((await browserStorage(latest)).marker, edited.marker)
})

test('保留新版后旧页继续修改，只有重新确认才允许改动上次保留的记录', async (t) => {
  const { pages: [p], edit, open } = await session(t)
  await p.click(keep)
  await p.locator(state).filter({ hasText: '已保留新版' }).waitFor()
  await edit(later)
  const reviewer = await open()
  await reviewer.click('#legacyReview')
  await reviewer.waitForSelector('#legacyExport')
  assert.match(await reviewer.innerText(state), /上次保留/)
  assert.equal(await reviewer.isVisible(merge), false)
  assert.ok(await reviewer.isDisabled('#legacyRestore'))
  assert.match(await reviewer.innerText('#mcontent'), /初始名称/)
  assert.match(await reviewer.innerText('#mcontent'), /旧页第二次改名/)
  await verify(open, initial, changes, later)
  await reviewer.check('#legacyRestoreAck')
  await reviewer.click('#legacyRestore')
  await reviewer.locator(state).filter({ hasText: '已合并' }).waitFor()
  await verify(open, later, later)
})
