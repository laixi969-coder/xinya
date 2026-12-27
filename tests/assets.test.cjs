const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const code = ['sales', 'gates', 'assets']
  .map((s) => fs.readFileSync('src/ui/' + s + '.js', 'utf8'))
  .join('\n')
const lib = vm.runInNewContext(
  code +
    '\n;({validAssets,assetsStatus,assetsText,assetRecords,assetSnapshot,assetRefState,assetPayload,assetMatches,assetIndex})',
  {
    document: { addEventListener() {} },
    reqTypes: { reject: '反证 · 方案', old: '已采用替代办法' },
    biases: { regular: '正常条件' },
    technologyAssets: (t) => t.tech || [],
    techCheckLine: (t, c) => c.name + ' · ' + c.actual,
    supplyCalc: () => ({ risks: ['退货成本有缺口'] }),
    supplyCurrent: () => true,
    landscapeDraft: (t) => t.landscape?.idea || {},
  },
)
const card = {
  id: 'record-1',
  type: 'failure',
  title: '热封袋渗漏',
  source: '工单 32',
  body: '挤压后渗漏',
  tags: '薄膜，热封',
  scope: '薄壁小样',
  lesson: '发货前增加挤压测试',
  date: '2025-01-03',
}
const own = { cards: [card], refs: [] }
const ref = lib.assetSnapshot(
  { ...lib.assetRecords({ assets: own })[0], uid: 'first', plan: '密封小样', category: '洗护用品' },
  '用同一测试复验',
  '2025-02-01',
)
const assets = { cards: [], refs: [ref] }
test('失败复盘须说明教训和条件，引用和手工卡分别严检类型与重复标识', () => {
  assert(lib.validAssets(own))
  assert(lib.validAssets(assets))
  assert(lib.validAssets(undefined))
  assert(!lib.validAssets(null))
  for (const patch of [
    { lesson: '' },
    { scope: ' ' },
    { source: '' },
    { type: 'sample' },
    { body: 'a'.repeat(8000) },
    { tags: 3 },
    { id: 'abc<>' },
    { date: '2030-02-29' },
    { date: '2999-02-01' },
  ]) {
    assert(!lib.validAssets({ cards: [{ ...card, ...patch }], refs: [] }), JSON.stringify(patch).slice(0, 30))
  }
  assert(!lib.validAssets({ cards: [card, card], refs: [] }))
  assert(!lib.validAssets({ cards: [], refs: [ref, ref] }))
  for (const patch of [{ negative: 'true' }, { uid: '' }, { id: 2 }, { reason: '' }, { type: '__proto__' }])
    assert(!lib.validAssets({ cards: [], refs: [{ ...ref, ...patch }] }))
})
test('共享正文保留教训及适用范围，允许接收 8000 字整卡', () => {
  const payload = lib.assetPayload(card)
  assert.match(payload.body, /挤压测试/)
  assert.match(payload.body, /薄壁小样/)
  assert.equal(payload.title, card.title)
  const shared = { ...card, type: 'knowledge', body: 'a'.repeat(8000), lesson: '', scope: '' }
  assert(lib.validAssets({ cards: [shared], refs: [] }))
  assert.equal(lib.assetPayload(shared).body.length, 8000)
})
test('仅索引原始记录，引用不传播为新依据；复核与导出不解析外部项目', () => {
  assert.equal(lib.assetRecords({ assets }).length, 0)
  assert(lib.assetsStatus({ assets }).done)
  assert(!lib.assetsStatus({}).blocked)
  assert.equal(lib.assetsText({}), '')
  const exported = lib.assetsText({ assets })
  assert.match(exported, /引用快照/)
  assert.match(exported, /密封小样/)
  assert.match(exported, /同一测试复验/)
  assert.equal(lib.assetRefState(ref, { ...ref, date: '2025-10-03' }), '')
  assert.match(lib.assetRefState(ref, { ...ref, body: '修订' }), /已更新/)
  assert.match(lib.assetRefState(ref, undefined), /已移除/)
  assert.match(lib.assetsText({ assets }), /挤压后渗漏/)
})
test('跨项目组合筛选兼容多关键词、标签、类别及风险', () => {
  const x = { ...ref, project: 'group', topic: '一厂', ref: true }
  assert(
    lib.assetMatches(x, {
      key: '一厂   热封 挤压',
      type: 'failure',
      project: 'group',
      category: '洗护用品',
      scope: 'negative',
    }),
  )
  assert(!lib.assetMatches(x, { project: 'other' }))
  assert(!lib.assetMatches(x, { key: '热封 喷嘴' }))
  assert(!lib.assetMatches(x, { category: '香水' }))
  assert(!lib.assetMatches(x, { type: 'technology' }))
  assert(lib.assetMatches(x, { scope: 'refs' }))
  assert(!lib.assetMatches(x, { scope: 'stale' }))
})
test('研发、试销、技术、试验和决策分别追溯，失败记录不冒充市场事实', () => {
  const t = {
    landscape: {
      idea: {
        problem: '携带渗漏',
        context: '旅途',
        scene: '行李箱中',
        standard: '渗出量',
        oldStandard: '厚度',
        test: '压测',
        alternative: '自带袋',
      },
    },
    samples: [
      {
        id: 'sample1',
        name: '样片一',
        source: '报告 31',
        reason: '强度不足',
        fix: '改封边宽度',
        date: card.date,
        stage: '功能样',
        spec: { revision: 1, items: [{ target: '零漏液', metric: '渗出量' }] },
        checks: [{ actual: '2 ml', result: 'fail' }],
      },
    ],
    supply: {
      quotes: [],
      scenarios: [
        { id: 's1', name: '投产', quote: { name: '二厂', reference: '来函' }, sales: 20, production: 50 },
      ],
    },
    tech: [{ id: 't1', title: '双道热封', body: '第二道密封', source: '工艺卡', tags: '热封' }],
    gates: {
      name: '包装组',
      history: [
        {
          date: card.date,
          stage: 0,
          to: 0,
          decision: '终止项目',
          reason: '不再投产',
          owner: 'A',
          snapshot: '样品失败',
        },
      ],
      cards: [
        {
          stage: 0,
          date: card.date,
          hypothesis: '包装完好',
          metric: '客诉',
          threshold: '零例',
          method: '拆包',
          result: { date: card.date, actual: '不符', evidence: '投诉单', outcome: '未达标' },
        },
      ],
    },
  }
  const r = {
    uid: 'study1',
    ev: [
      { id: 'E1', kind: 'reject', text: '用户退款', via: '回访单' },
      { id: 'E2', kind: 'market', text: '竞品广告' },
    ],
    batches: [
      {
        id: 'order1',
        price: 6,
        date: card.date,
        source: '自营',
        proof: '订单 1',
        channel: '门店',
        bias: 'regular',
        reach: 5,
        paid: 1,
        delivered: 1,
        refunded: 1,
        repeat: null,
        spend: 0,
        variable: 2,
        fixed: 0,
      },
    ],
  }
  const before = JSON.stringify({ t, r })
  const rows = lib.assetRecords(t, r)
  assert.deepEqual(
    Array.from(rows, (x) => x.type),
    ['landscape', 'evidence', 'sample', 'supply', 'sale', 'gate', 'experiment', 'technology'],
  )
  assert(rows.filter((x) => !['technology', 'landscape'].includes(x.type)).every((x) => x.negative))
  const content = rows.map((x) => x.body).join(' ')
  assert.match(content, /改封边宽度/)
  assert.match(content, /未达标/)
  assert.match(content, /不再投产/)
  assert.doesNotMatch(content, /竞品广告/)
  assert.equal(JSON.stringify({ t, r }), before)
})
test('已选技术路线与曾经未通过的验证分开检索', () => {
  const t = {
    tech: [{ id: 'route1', title: '防滑握柄', body: '加深纹路', source: '模具记录', tags: '握柄' }],
    technology: {
      selected: 'route1',
      checks: [
        {
          result: 'fail',
          id: 'trial1',
          name: '防滑握柄',
          actual: '跌落两次',
          proof: '测试表',
          date: card.date,
          target: '零跌落',
          method: '湿手握持',
        },
      ],
    },
  }
  const [route, trial] = lib.assetRecords(t)
  assert.match(route.tags, /已选路线/)
  assert.equal(trial.type, 'experiment')
  assert.equal(trial.negative, true)
  assert.match(trial.body, /跌落两次/)
  assert.match(trial.body, /湿手握持/)
})
