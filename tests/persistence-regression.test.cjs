const test = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const fs = require('node:fs')

const source = (...names) =>
  names.map((n) => fs.readFileSync('src/ui/' + n + '.js', 'utf8')).join('\n;\n')
const memoryStorage = require('./memory-storage.cjs')
function fixture(rows) {
  const { data, open } = memoryStorage()
  data.set('records', JSON.stringify(rows))
  return { open: () => open('records'), saved: () => JSON.parse(data.get('records')) }
}

test('另一页合入的原始字段即使不在编辑器中显示，也不能被旧表单覆盖', async () => {
  const { data, open } = memoryStorage()
  const initial = { uid: 'a', title: '茶杯' }
  const imported = { ...initial, source: '访谈材料' }
  data.set('records', JSON.stringify([initial]))
  const reader = () => open('records', ({ uid, title }) => ({ uid, title, count: 0 }))
  const stale = reader()
  const other = reader()
  await open('records').save([imported])
  assert.match((await stale.save([{ ...initial, title: '茶碗' }], 'a')).error, /另一页面/)
  const fresh = { uid: 'b', title: '雨伞' }
  assert.ok((await other.save([fresh, ...other.rows], 'b')).rows)
  assert.deepEqual(JSON.parse(data.get('records')), [fresh, imported])
})

test('保存其他记录时不能把未刷新的编辑页当成已读取最新版本', async () => {
  const a = { uid: 'a', value: '旧版' }
  const b = { uid: 'b' }
  for (const latest of [[{ ...a, value: '新版' }, b], [b]]) {
    const { open, saved } = fixture([a, b])
    const first = open()
    const second = open()
    await second.save(latest)
    // The open editor still holds A while the archive attempts to delete B.
    assert.match((await first.save([a], a.uid)).error, /另一页面/)
    assert.match((await first.save([{ ...a, value: '旧页改动' }, b], a.uid)).error, /另一页面/)
    assert.deepEqual(saved(), latest)
    // After switching to B, independent work and an intentional delete still succeed.
    const result = await first.save([{ ...b, value: '独立编辑' }, a], b.uid)
    assert.equal(result.rows[0].value, '独立编辑')
    assert(!(await first.save(result.rows.slice(1), b.uid)).error)
    assert.deepEqual(saved(), latest.filter((x) => x.uid !== b.uid))
  }
})

test('拒绝把重复编号写入存储，原数据仍可打开并继续编辑', async () => {
  const a = { uid: 'a' }
  const { open, saved } = fixture([a])
  const shelf = open()
  assert.ok((await shelf.save([a, a])).error)
  assert.deepEqual(saved(), [a])
  assert.ok((await shelf.save([{ ...a, value: '编辑' }])).rows)
})

test('重复提交已保存的修改不使刚打开的页面失效，不同内容仍受版本保护', async () => {
  const { open, saved } = fixture([{ uid: 'a', value: '初稿' }])
  const second = open()
  const changed = { uid: 'a', value: '修订稿' }
  assert.ok((await open().save([changed], 'a')).rows)
  const reader = open()
  assert.ok((await second.save([changed], 'a')).rows)
  const latest = { ...changed, value: '定稿' }
  assert.ok((await reader.save([latest], 'a')).rows)
  assert.match((await second.save([{ ...changed, value: '并发修改' }], 'a')).error, /另一页面/)
  assert.deepEqual(saved(), [latest])
})

test('删除后原样恢复，即使与过期表单的目标相同也不能自动接管恢复的记录', async () => {
  const { open, saved } = fixture([{ uid: 'a', value: '初稿' }])
  const stale = open()
  const writer = open()
  const changed = { uid: 'a', value: '修订稿' }
  assert.ok((await writer.save([changed], 'a')).rows)
  assert.ok((await writer.save([], 'a')).rows)
  assert.ok((await writer.save([changed], 'a')).rows)
  assert.match((await stale.save([changed], 'a')).error, /另一页面/)
  assert.deepEqual(saved(), [changed])
})

test('合并其他页面的独立修改后，打开的研究继续接收分析结果', async () => {
  const { open } = fixture([{ uid: 'a' }, { uid: 'b' }])
  const first = open()
  const study = first.rows[0]
  await open().save([{ uid: 'b', value: '新版' }, study])
  const result = await first.save([...first.rows, { uid: 'c' }], study.uid)
  // A pending analysis only updates the original study if it is still in the bank.
  if (result.rows.includes(study)) study.analysis = '已完成'
  assert.deepEqual(Array.from(result.rows, (x) => x.uid), ['c', 'b', 'a'])
  assert.equal(result.rows[1].value, '新版')
  assert.equal(result.rows[2].analysis, '已完成')
})

function historyFixture() {
  const { data, api } = memoryStorage()
  const dom = { modal: { open: true }, historyMsg: {} }
  const code = source('storage', 'sales', 'req-core', 'req-files', 'req-view')
  const open = vm.runInNewContext(code + '\n;const projectShelf = recordStore("plans", x => x); historyR', {
    document: { querySelector() {}, addEventListener() {} },
    ...api,
    active: '',
    projects: [],
    $: (id) => dom[id],
    modal(title, html) {
      if (dom.restoreFile) dom.restoreFile.isConnected = dom.backupRetry.isConnected = false
      dom.restoreFile = { isConnected: true }
      dom.backupRetry = { isConnected: true, hidden: true }
      dom.html = html
    },
    temp: {},
    safe: String,
    full: [],
    byid: new Map(),
    projectJudgement: () => ({ resource: '待验证' }),
    drawPlan() {},
    toast() {},
  })
  open()
  function restore(ids, wait) {
    const records = [ids].flat().map((uid) => ({ uid, kind: 'goods', stage: 'blind', q: uid, ev: [] }))
    const target = dom.restoreFile
    const text = async () => {
      await wait
      return JSON.stringify({ format: 'pinlei-req-1', records })
    }
    target.files = [{ size: 100, text }]
    return target.onchange({ target })
  }
  return {
    data, dom, restore,
    saved: () => JSON.parse(data.get('category-room/req-1') ?? '[]').map((r) => r.uid),
  }
}

test('研究备份写入失败不显示虚假记录，释放容量后可以重新导入同一备份', async () => {
  const { data, dom, restore, saved } = historyFixture()
  data.full = true
  await restore('study1')
  assert.deepEqual(saved(), [])
  assert.doesNotMatch(dom.html, /study1/)
  assert.match(dom.historyMsg.textContent, /没有导入/)
  data.full = false
  await restore('study1')
  assert.deepEqual(saved(), ['study1'])
  assert.match(dom.historyMsg.textContent, /导入 1/)
  await restore('study1')
  assert.match(dom.historyMsg.textContent, /跳过 1/)
})

test('读取较慢时，导入只采用仍然选中的文件', async () => {
  const { restore, saved } = historyFixture()
  let release
  const wait = new Promise((resolve) => (release = resolve))
  const first = restore('study1', wait)
  const second = restore('study2', wait)
  release()
  await Promise.all([first, second])
  assert.deepEqual(saved(), ['study2'])
})

test('有效的小型备份包含 400 份以上研究时仍可恢复，包内重复编号则整包拒绝', async () => {
  const { restore, saved } = historyFixture()
  const ids = Array.from({ length: 401 }, (_, i) => 'study' + i)
  await restore(ids)
  assert.deepEqual(saved(), ids)
  await restore(['study401', 'study401'])
  assert.deepEqual(saved(), ids)
})

test('连续选择两个协作包，只能预览最后选中的包', async () => {
  const error = {}
  const box = { isConnected: true, querySelector: () => error }
  const dom = { exchangeInbox: box, exchangeFile: {}, receiveAssetForm: {}, modal: { open: true } }
  let preview
  const open = vm.runInNewContext(source('team', 'assets', 'exchange') + '\n;openExchangeInbox', {
    document: { addEventListener() {} },
    window: {},
    $: (id) => dom[id],
    model: () => ({ name: '目标方案' }),
    projects: [],
    brief: {},
    choice: '',
    temp: {},
    safe: String,
    modal(title, html) {
      if (title === '协作收件') return
      box.isConnected = false
      preview = html
    },
  })
  open()
  function pick(title) {
    const asset = { title, body: '内容', source: '团队', tags: '', type: 'knowledge', lesson: '', scope: '' }
    const packet = JSON.stringify({ format: 'xinya', version: 1, kind: 'asset', asset })
    dom.exchangeFile.files = [{ size: 100, text: async () => packet }]
    dom.exchangeFile.onchange({ target: dom.exchangeFile })
  }
  pick('上一包')
  pick('最新包')
  await new Promise(setImmediate)
  assert.match(preview, /最新包/)
  assert.doesNotMatch(preview, /上一包/)
})
