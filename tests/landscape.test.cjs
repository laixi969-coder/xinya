const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const bank = []
const lib = vm.runInNewContext(
  fs.readFileSync('src/ui/landscape.js', 'utf8') +
    '\n;({validLandscape,landscapeText,landscapeStatus,landscapeDraft,landState,landBasis,landPrices,landGaps,landIdeaDraft,landTimeline})',
  { document: { addEventListener() {} }, rBank: bank, safe: (s) => String(s).replaceAll('<', '&lt;') },
)
const base = {
  id: 'one',
  rev: 1,
  date: '2023',
  topic: 'tension',
  source: '旧目录',
  text: '传统便携版少了收纳袋',
  gap: '难收纳',
  url: '',
  market: null,
  product: '甲',
  unit: '每套',
  channel: '线下零售',
  price: '19.9',
}
const newer = { ...base, id: 'two', date: '2025-04', source: '用户回访', product: '乙', price: '50' }
const now = {
  ...base,
  id: 'three',
  date: '2025-05-07',
  topic: 'change',
  text: '新款可折叠',
  gap: '',
  price: '25.20',
}
const model = {
  scene: '出门',
  user: '通勤族',
  goal: '收好随身物',
  old: '自带袋',
  metric: '收纳秒数',
  channel: '百货店',
}
const make = (rows) => ({ landscape: { rows, idea: lib.landIdeaDraft(rows, model, undefined, '洗护套装') } })
test('空状态不阻断其他研发工作，年月日允许不同精度，时间线不原地排序', () => {
  assert.equal(lib.landscapeStatus({}).blocked, false)
  assert.deepEqual(Object.keys(lib.landscapeDraft({})), [])
  assert.equal(lib.landscapeText({}, model), '')
  const t = make([base, newer, now])
  assert(lib.validLandscape(t.landscape))
  const state = lib.landState(t)
  assert.equal(state.sorted[0].id, now.id)
  const html = lib.landTimeline(state, 'tension', true)
  assert(html.indexOf('2023') < html.indexOf('2025-04'))
  assert.doesNotMatch(html, /新款可折叠/)
  assert.equal(t.landscape.rows[0].id, base.id)
  assert.match(lib.landGaps(state.current)[0], /跨年重复线索.*2 个来源标注/)
})
test('价格只按同年、同渠道同规格比较；单一产品和不详价格不构成价格带空档', () => {
  const list = [
    base,
    newer,
    now,
    { ...now, id: 'other', unit: '每瓶' },
    { ...now, channel: '线上' },
    { ...now, price: '' },
  ]
  const prices = lib.landPrices(list)
  assert.equal(prices.length, 4)
  assert.equal(prices.filter((x) => x.interval).length, 1)
  assert.equal(prices.find((x) => x.interval).range, '¥25.20 – ¥50.00')
  assert.equal(lib.landPrices([newer, { ...now, product: '乙' }])[0].interval, '')
  assert.match(lib.landscapeText(make(list), model), /样本空档不能证明市场空白/)
})
test('无效日期、来源、报价、引用修订、重复观察或伪造的展示内容不能混入状态', () => {
  for (const patch of [
    { date: '2025-02-29' },
    { date: '2999' },
    { date: 2023 },
    { date: '2024-11-31' },
    { topic: '__proto__' },
    { source: ' ' },
    { text: 2 },
    { price: 3 },
    { price: '1e2' },
    { price: '-1' },
    { price: '0.123' },
    { unit: '' },
    { channel: ' ' },
    { url: 'javascript:alert(1)' },
    { rev: -1 },
    { market: { id: 'E1', basis: 'x' } },
    { id: '<b>' },
  ])
    assert.equal(lib.validLandscape({ rows: [{ ...base, ...patch }] }), false, JSON.stringify(patch))
  assert.equal(lib.validLandscape({ rows: [base, { ...base, id: 'different' }] }), false)
  const t = make([{ ...base, text: '<img onerror=alert(1)>' }])
  assert.doesNotMatch(lib.landTimeline(lib.landState(t)), /<img/)
  t.landscape.idea.refs = []
  assert(!lib.validLandscape(t.landscape))
})
test('观察改动或删除使旧机会暂停使用，仍可查看和导出原假设', () => {
  const t = make([now, newer])
  assert.equal(lib.landscapeDraft(t).problem, '难收纳')
  assert.equal(lib.landscapeDraft(t).context, '新款可折叠')
  assert(!('refs' in lib.landscapeDraft(t)))
  t.landscape.rows = [{ ...now, rev: 2 }, newer]
  assert(!lib.landscapeStatus(t).done)
  assert.equal(lib.landscapeDraft(t).problem, undefined)
  t.landscape.rows = []
  assert(lib.validLandscape(t.landscape))
  assert.match(lib.landscapeText(t, model), /机会假设 · 待复核/)
})
test('市场摘录绑定原研究，衍生方案同号 E1 不冒充原始引用，来源变化或失联时要求复核', () => {
  const e = { id: 'E1', kind: 'market', via: '门店', text: '旧款没有收纳袋' }
  const r = { uid: 'source', ev: [e] },
    child = { uid: 'child', ev: [{ ...e, text: '另一个产品' }] }
  const t = make([{ ...base, market: { study: r.uid, id: e.id, basis: lib.landBasis(r, e) } }])
  assert(lib.validLandscape(t.landscape))
  assert(lib.landscapeStatus(t, r).done)
  assert(!lib.landscapeStatus(t, child).done)
  bank.push(r)
  assert(lib.landscapeStatus(t, child).done)
  assert(lib.landscapeStatus(t).done)
  e.text = '原资料已勘误'
  assert(!lib.landscapeStatus(t, child).done)
  assert.equal(lib.landState(t, child).current.length, 0)
  bank.length = 0
  assert.equal(lib.landscapeDraft(t).problem, undefined)
})
test('同主题可比较的前后记录并列导出，年与该年内月份不强排先后', () => {
  const standard = (x, date) => ({ ...x, topic: 'standard', date })
  const text = (b) => lib.landscapeText(make([standard(base, '2023'), standard(now, b)]), model)
  assert.match(text('2025-03'), /同主题早晚记录[\s\S]*旧目录[\s\S]*新款可折叠/)
  assert.doesNotMatch(text('2023-03'), /同主题早晚记录/)
})
