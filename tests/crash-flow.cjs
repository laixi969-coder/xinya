// Each restart uses one private on-disk profile. Only the spawned child is ever signalled.
const { chromium } = require('playwright-core')
const { spawn } = require('node:child_process')
const { once } = require('node:events')
const { createInterface } = require('node:readline')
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

// Stop JS between the first and second document writes, before IndexedDB can commit.
// The transaction is left active. Recovery must come from the real browser restart.
function pauseSecondWrite() {
  const put = IDBObjectStore.prototype.put
  const keys = []
  IDBObjectStore.prototype.put = function (value, key) {
    if (this.name === 'documents' && keys.push(key) === 2) debugger
    return put.call(this, value, key)
  }
}

async function interrupt(p, crash, trigger) {
  const cdp = await p.context().newCDPSession(p)
  await cdp.send('Debugger.enable')
  const paused = once(cdp, 'Debugger.paused', { signal: AbortSignal.timeout(10000) })
  const [[event]] = await Promise.all([paused, trigger()])
  const { result } = await cdp.send('Debugger.evaluateOnCallFrame', {
    callFrameId: event.callFrames[0].callFrameId,
    expression: 'keys',
    returnByValue: true,
  })
  assert.deepEqual(result.value.sort(), [ideas, studies])
  await crash()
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

test('Chrome 在迁移、关联保存中途和成功后异常终止，重启均可恢复', async (t) => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'xinya-crash-'))
  t.after(() => fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }))
  const start = (task) => runChrome(profile, task)

  // Flush the legacy fixture during a clean shutdown before simulating a crash.
  await start(async (p) => {
    await p.evaluate((data) => {
      for (const [key, value] of Object.entries(data)) localStorage.setItem(key, value)
    }, legacy)
  })
  await start(async (p, crash) => {
    assert.deepEqual(await p.evaluate(() => ({ ...localStorage })), legacy)
    await p.addInitScript(pauseSecondWrite)
    await interrupt(p, crash, () => p.goto(app + '#lab', { waitUntil: 'commit' }))
  })
  await start(async (p, crash) => {
    // Inspect before loading the app, which would otherwise retry migration.
    assert.deepEqual(await p.evaluate(() => ({ ...localStorage })), legacy)
    await checkInterruptedMigration(p)
    await openApp(p)
    assert.deepEqual((await browserStorage(p)).documents, legacy)
    await draft(p)
    await p.evaluate(pauseSecondWrite)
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
