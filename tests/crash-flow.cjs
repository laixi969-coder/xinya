// Each restart uses one private on-disk profile. Only the spawned child is ever signalled.
const { chromium } = require('playwright-core')
const { spawn } = require('node:child_process')
const { once } = require('node:events')
const { createInterface } = require('node:readline')
const { createHash } = require('node:crypto')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const browserStorage = require('./browser-storage.cjs')

const executable = process.env.CHROME_PATH || (process.platform === 'darwin'
  ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  : '/usr/bin/google-chrome')
const html = fs.readFileSync('dist/新芽 xinya.html', 'utf8')
const app = 'http://127.0.0.1:17361/'
const ideas = 'category-room/ideas-v1'
const studies = 'category-room/req-1'
const legacy = {
  [ideas]: JSON.stringify([{
    uid: 'plan1', choice: '06A', temp: { name: '旧版果茶', review: 'study1' },
    brief: { q: '果茶', t: 'food', vals: Array(10).fill(''), focus: -1 },
  }], null, 2),
  [studies]: '[ { "uid":"study1", "q":"果茶", "title":"试饮", "stage":"blind", "kind":"goods", "ev":[] } ]',
}

async function runChrome(profile, task) {
  const child = spawn(executable, [
    '--user-data-dir=' + profile, '--headless=new', '--remote-debugging-port=0',
    '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
    '--disable-extensions', '--disable-sync', '--use-mock-keychain', '--password-store=basic',
    '--disable-component-update', '--disable-breakpad', '--host-resolver-rules=MAP * ~NOTFOUND', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] })
  const exited = once(child, 'exit')
  const crash = async () => {
    assert.ok(child.kill('SIGKILL'))
    assert.equal((await exited)[1], 'SIGKILL')
  }
  try {
    const endpoint = await new Promise((resolve, reject) => {
      createInterface({ input: child.stderr }).on('line', (line) => {
        const url = line.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:\S+)/)
        if (url) resolve(url[1])
      })
      AbortSignal.timeout(15000).addEventListener('abort', () => reject(Error('Chrome startup timed out')))
      child.once('error', reject)
      child.once('exit', () => reject(Error('Chrome exited before startup')))
    })
    const browser = await chromium.connectOverCDP(endpoint)
    const context = browser.contexts()[0]
    context.setDefaultTimeout(8000)
    await context.route('**/*', (route) => {
      const url = route.request().url()
      if (url === app || url === app + 'probe')
        return route.fulfill({ contentType: 'text/html', body: url === app ? html : '<!doctype html>' })
      return route.abort()
    })
    const p = await context.newPage()
    await p.goto(app + 'probe')
    await task(p, crash)
    if (child.signalCode === null) {
      await (await browser.newBrowserCDPSession()).send('Browser.close')
      assert.equal((await exited)[0], 0)
    }
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL')
    await exited
  }
}

// Stop JS after enqueuing the marker or between the first and second document writes.
// The transaction is left active. Recovery must come from the real browser restart.
function pauseWrite(step) {
  const put = IDBObjectStore.prototype.put
  const keys = []
  let documents = 0
  IDBObjectStore.prototype.put = function (value, key) {
    if (this.name === 'documents') {
      keys.push(key)
      if (++documents === 2) debugger
    }
    const request = put.call(this, value, key)
    if (step === 'restore' && this.name === 'documents') debugger
    if (step && this.name === 'migration') {
      keys.push(key)
      if (step === 'marker') debugger
    }
    return request
  }
}

async function interrupt(p, crash, trigger, expected = [ideas, studies]) {
  const cdp = await p.context().newCDPSession(p)
  await cdp.send('Debugger.enable')
  const paused = once(cdp, 'Debugger.paused', { signal: AbortSignal.timeout(10000) })
  // A paused renderer may not finish dispatching the click until it resumes.
  // Fail on an early trigger error, but let the verified breakpoint drive the crash.
  const action = trigger()
  const [event] = await Promise.race([paused, action.then(() => paused)])
  const { result } = await cdp.send('Debugger.evaluateOnCallFrame', {
    callFrameId: event.callFrames[0].callFrameId,
    expression: 'keys',
    returnByValue: true,
  })
  assert.deepEqual(result.value.sort(), expected)
  await crash()
  await Promise.allSettled([action])
}

async function openApp(p) {
  await p.goto(app + '#lab')
  await p.waitForSelector('#idea')
  assert.equal(await p.isVisible('#storageError'), false)
}

// The first databases() listing can be stale after a crash in versionchange.
// An actual open distinguishes a rolled-back creation from an existing empty v1.
async function checkInterruptedMigration(p) {
  const exists = await p.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('xinya')
    let missing = false
    request.onupgradeneeded = (event) => {
      missing = event.oldVersion === 0
      request.transaction.abort()
    }
    request.onerror = () => {
      if (missing && request.error.name === 'AbortError') resolve(false)
      else reject(request.error)
    }
    request.onsuccess = () => {
      request.result.close()
      resolve(true)
    }
  }))
  if (exists) assert.deepEqual((await browserStorage(p)).documents, {})
}

async function draft(p) {
  await p.fill('#idea', '便携茶杯')
  await p.press('#idea', 'Enter')
}
const research = '#basis [data-r=fromPlan]'

function privateProfile(t) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'xinya-crash-'))
  t.after(() => fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }))
  return (task) => runChrome(profile, task)
}

async function setLegacy(p, records) {
  await p.evaluate((data) => {
    for (const [key, value] of Object.entries(data)) localStorage.setItem(key, value)
  }, records)
}

test('Chrome 在迁移、关联保存中途和成功后异常终止，重启均可恢复', async (t) => {
  const start = privateProfile(t)
  // Flush the legacy fixture during a clean shutdown before simulating a crash.
  await start((p) => setLegacy(p, legacy))
  await start(async (p, crash) => {
    assert.deepEqual(await p.evaluate(() => ({ ...localStorage })), legacy)
    await p.addInitScript(pauseWrite)
    await interrupt(p, crash, () => p.goto(app + '#lab', { waitUntil: 'commit' }))
  })
  await start(async (p, crash) => {
    // Inspect before loading the app, which would otherwise retry migration.
    assert.deepEqual(await p.evaluate(() => ({ ...localStorage })), legacy)
    await checkInterruptedMigration(p)
    await openApp(p)
    assert.deepEqual((await browserStorage(p)).documents, legacy)
    await draft(p)
    await p.evaluate(pauseWrite)
    await interrupt(p, crash, () => p.click(research))
  })
  await start(async (p, crash) => {
    assert.deepEqual((await browserStorage(p)).documents, legacy)
    await openApp(p)
    await draft(p)
    await p.click(research)
    await p.waitForSelector('#rDoc')
    await crash()
  })
  await start(async (p) => {
    const { documents, local } = await browserStorage(p)
    assert.deepEqual(local, legacy)
    const plans = JSON.parse(documents[ideas])
    const records = JSON.parse(documents[studies])
    assert.equal(plans.length, 2)
    assert.equal(records.length, 2)
    assert.equal(plans.find((plan) => plan.uid === 'plan1').temp.review, 'study1')
    assert.equal(records.find((r) => r.uid === 'study1').title, '试饮')
    const next = plans.find((plan) => plan.brief.q === '便携茶杯')
    assert.equal(next.temp.review, records.find((r) => r.q === '便携茶杯').uid)
    await openApp(p)
    await p.click('.labtitle [data-lab=archive]')
    assert.match(await p.innerText('#mcontent'), /旧版果茶/)
    await p.locator('#mcontent .summary').filter({ hasText: '便携茶杯' }).locator('[data-lab=load]').click()
    await p.click(research)
    await p.waitForSelector('#rDoc')
    assert.deepEqual((await browserStorage(p)).documents, documents)
  })
})

test('确认合并时 Chrome 连续中断，迁移标记与方案、研究一起回滚，重试成功后不重复', async (t) => {
  const start = privateProfile(t)
  const [plan] = JSON.parse(legacy[ideas])
  const [study] = JSON.parse(legacy[studies])
  const addition = {
    uid: 'plan2', choice: plan.choice, brief: { ...plan.brief, q: '咖啡' },
    temp: { name: '旧页咖啡', review: 'study2' },
  }
  const linked = { ...study, uid: 'study2', q: '咖啡', title: '旧页试饮' }
  const oldPage = {
    [ideas]: JSON.stringify([addition, plan]),
    [studies]: JSON.stringify([linked, study]),
  }
  let before
  await start(async (p) => {
    await setLegacy(p, legacy)
    await openApp(p)
    // Save one new pair in IndexedDB, then simulate another pair from an older HTML file.
    await draft(p)
    await p.click(research)
    await p.waitForSelector('#rDoc')
    await setLegacy(p, oldPage)
    before = await browserStorage(p)
    assert.deepEqual(before.local, oldPage)
    assert.equal(JSON.parse(before.documents[ideas]).length, 2)
    assert.equal(JSON.parse(before.documents[studies]).length, 2)
  })
  for (const step of ['marker', 'documents', 'success']) {
    await start(async (p, crash) => {
      // Check recovery before startup can read or reconcile either copy.
      assert.deepEqual(await browserStorage(p), before)
      await openApp(p)
      await p.click('#legacyReview')
      await p.waitForSelector('#legacyMerge')
      const confirm = () => p.click('#legacyMerge')
      if (step === 'success') {
        await confirm()
        await p.locator('#legacyState').filter({ hasText: '已合并' }).waitFor()
        await crash()
      } else {
        await p.evaluate(pauseWrite, step)
        await interrupt(p, crash, confirm, step === 'marker' ? ['legacy'] : [ideas, studies, 'legacy'])
      }
    })
  }
  await start(async (p) => {
    const saved = await browserStorage(p)
    assert.deepEqual(saved.local, oldPage)
    const hash = (text) => createHash('sha256').update(text).digest('base64')
    for (const [key, extra] of [[ideas, addition], [studies, linked]]) {
      const rows = JSON.parse(saved.documents[key])
      assert.deepEqual(rows.filter((r) => r.uid === extra.uid), [extra])
      assert.deepEqual(rows.filter((r) => r.uid !== extra.uid), JSON.parse(before.documents[key]))
      assert.equal(saved.marker[key].hash, hash(oldPage[key]))
      assert.equal(new Map(saved.marker[key].rows).get(extra.uid), hash(JSON.stringify(extra)))
    }
    await openApp(p)
    await p.click('.labtitle [data-lab=archive]')
    await p.locator('#mcontent .summary').filter({ hasText: '旧页咖啡' }).locator('[data-lab=load]').click()
    await p.click(research)
    await p.waitForSelector('#rDoc')
    assert.equal(await p.innerText('#rname'), '旧页试饮')
    assert.equal(await p.isVisible('#legacyChanges'), false)
    assert.deepEqual(await browserStorage(p), saved)
  })
})

test('逐条恢复写入标记、写入研究后强制退出，重启只保留完整提交，重试不重复', async (t) => {
  const start = privateProfile(t)
  const [base] = JSON.parse(legacy[studies])
  const original = [base, { ...base, uid: 'study2', title: '原始记录' }]
  const records = original.map((row) => ({ ...row, title: '恢复' + row.title }))
  const file = {
    name: '备份.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'pinlei-req-1', records })),
  }
  async function load(p) {
    await openApp(p)
    await p.click('#basis [data-r=history]')
    await p.setInputFiles('#restoreFile', file)
    await p.locator('#historyMsg').filter({ hasText: '跳过 2 份' }).waitFor()
  }
  let before, committed
  await start(async (p) => {
    await setLegacy(p, { ...legacy, [studies]: JSON.stringify(original) })
    await openApp(p)
    before = await browserStorage(p)
  })
  for (const step of ['marker', 'restore', 'success']) {
    await start(async (p, crash) => {
      assert.deepEqual(await browserStorage(p), before)
      await load(p)
      const boxes = p.locator('#backupChoices input')
      assert.equal(await boxes.count(), 2)
      for (const box of await boxes.all()) await box.check()
      const confirm = () => p.click('#backupRestore')
      if (step !== 'success') {
        await p.evaluate(pauseWrite, step)
        await interrupt(p, crash, confirm, step === 'marker' ? ['legacy'] : [studies, 'legacy'])
        return
      }
      await confirm()
      await p.locator('#historyMsg').filter({ hasText: '已恢复 2 份' }).waitFor()
      committed = await browserStorage(p)
      await crash()
    })
  }
  await start(async (p) => {
    const saved = await browserStorage(p)
    assert.deepEqual(saved, committed)
    assert.deepEqual(saved.local, before.local)
    assert.equal(saved.documents[ideas], before.documents[ideas])
    assert.deepEqual(JSON.parse(saved.documents[studies]).map((r) => r.title), records.map((r) => r.title))
    await load(p)
    assert.equal(await p.locator('#backupChoices').count(), 0)
    assert.deepEqual(await browserStorage(p), saved)
  })
})
