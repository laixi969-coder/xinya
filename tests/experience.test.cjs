const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const kit = JSON.parse(fs.readFileSync('data/kit.json'))
const db = JSON.parse(fs.readFileSync('data/cases.json'))
const full = db.items.slice(0, 96)
const api = vm.runInNewContext(
  ['engine', 'notes', 'combine', 'opportunity']
    .map((k) => fs.readFileSync('src/ui/' + k + '.js', 'utf8'))
    .join('\n') +
    '\n;({identify,choose,design,opportunityRoutes,experienceDesign,layerAction,candidatePairs,combineDesign})',
  {
    document: { addEventListener() {} },
    kit,
    full,
    byid: new Map(db.items.map((x) => [x.id, x])),
    unique: (xs) => [...new Set(xs)],
  },
)
const brief = (q) => ({ ...api.identify(q), focus: -1 })
test('完整对象优先于修饰词，明确指定的类型优先于自动档案', () => {
  const examples = {
    venue: [
      '量贩零食店',
      '零食超市（社区店）',
      '食品超市',
      '咖啡馆',
      '书店',
      '社区食堂',
      '宠物医院',
      '健身房',
    ],
    service: ['零食超市配送服务', '上门宠物洗护', '咖啡机维修'],
    content: ['在线课程', '咖啡电子书', '旅行播客'],
    event: ['音乐节', '线下工作坊', '社区马拉松'],
    solution: ['门店综合方案', '未知XYZ'],
    app: ['旅游App', '咖啡预订小程序', '零食超市配送系统', '零食网店'],
    food: ['零食', '零食超市的薯片', '咖啡店咖啡豆'],
    device: ['咖啡店用咖啡机', '超市收银机'],
    house: ['零食超市购物袋', '零食店货架'],
  }
  for (const [t, queries] of Object.entries(examples))
    for (const q of queries) assert.equal(api.identify(q).t, t, q)
  const forced = api.identify('零食超市', 'service')
  assert.equal(forced.t, 'service')
  assert.doesNotMatch(forced.vals.join('/'), /值班室|收银区/)
})
test('从找不到零食的问题出发，三个方向都围绕超市的找货体验', () => {
  const routes = api.opportunityRoutes('problem', '在零食超市里找不到想买的零食')
  assert.equal(new Set(routes.map((b) => b.q)).size, 3)
  assert.ok(routes.every((b) => b.t === 'venue'))
  assert.match(routes[0].start.design, /货架/)
})
const domains = [
  ['零食超市', 'venue'],
  ['图书馆', 'venue'],
  ['共享自习室', 'venue'],
  ['上门保洁服务', 'service'],
  ['排班软件', 'app'],
  ['同城闲置物品撮合平台', 'app'],
  ['在线课程', 'content'],
  ['咖啡电子书', 'content'],
  ['旅行播客', 'content'],
  ['音乐节', 'event'],
  ['社区马拉松', 'event'],
  ['未知XYZ', 'solution'],
]
const material = /undefined|NaN|\{[^}]+\}|用量|包装|装错|磨损|卡扣|零件|随身版本|更换配件|拆件|接触部分/
test('六类非实物对象每个矩阵格都有可观察的动作，手工组合沿用同一动作', () => {
  for (const [q, t] of domains) {
    const b = brief(q)
    assert.equal(b.t, t)
    const actions = new Set()
    for (const { id } of full) {
      const d = api.experienceDesign(b, id)
      for (const k of ['title', 'what', 'trial', 'mock', 'metric', 'action', 'category', 'opportunity'])
        assert.ok(d[k]?.trim(), q + id + k)
      const action = api.layerAction(b, id)
      assert.equal(action, d.action)
      assert.ok(d.what.includes(action))
      assert.ok(d.trial.includes(d.metric))
      assert.doesNotMatch(Object.values(d).join(' '), material)
      if (q === '图书馆') assert.doesNotMatch(d.what, /收银|购物|补货|结账|商品|价格带/)
      if (t !== 'venue') assert.doesNotMatch(d.what, /通道|货架|收银|快选区|岔口/)
      if (t === 'solution') assert.doesNotMatch(d.what, /签到|门店|应用|章节|配件|设备|课后|图书|商品|读者/)
      actions.add(action)
    }
    assert.equal(actions.size, 96)
  }
})
test('任意主方向的三种组合深度都可选择，候选指标与首个新增动作一致', () => {
  for (const q of ['零食超市', '上门保洁服务', '排班软件', '在线课程', '音乐节', '未知XYZ']) {
    const b = brief(q)
    for (const { id } of full)
      for (const depth of [0, 1, 2]) {
        const pairs = api.candidatePairs(b, id, depth, { stage: 'probe' })
        assert.equal(pairs.length, 6)
        const seen = new Set()
        for (const pair of pairs) {
          assert.equal(pair.length, 2, q + id + depth)
          for (const { ids, angle, metric } of pair) {
            assert.equal(ids[0], id)
            assert.equal(metric, api.experienceDesign(b, ids[1]).metric)
            assert.doesNotMatch(angle + metric, material)
            if (depth === 2)
              assert.equal(new Set(ids.map((x) => full.find((a) => a.id === x).sector)).size, 5)
            seen.add(ids.slice().sort().join(','))
          }
        }
        assert.equal(seen.size, 12)
      }
  }
})
test('分清卖场和其他场所，普通卖场不会套用零食分区', () => {
  for (const q of ['便利店式健身房', '超市休息室', '零食展馆']) {
    const b = brief(q)
    assert.equal(b.t, 'venue')
    assert.doesNotMatch(api.layerAction(b, '09D'), /快选区|货架|收银/)
  }
  for (const q of ['书店', '量贩服装店', '化妆品店']) {
    const action = api.layerAction(brief(q), '06D')
    assert.match(action, /货架/)
    assert.doesNotMatch(action, /零食|口味|办公室分享/)
  }
})
test('内容、活动和综合方案均保留主方向，组合按对象选取可核验的对照', () => {
  for (const [q, expected, plan, trial, mock] of [
    ['在线课程', '03F', /试答.*章节.*复述/s, /不同组.*复述/, /试读章节/],
    ['咖啡电子书', '03F', /目录索引.*章节.*复述/s, /不同组.*复述/, /试读章/],
    ['旅行播客', '03F', /播放.*转场/s, /不同组.*片段/, /试播样段/],
    ['音乐节', '09D', /场次.*签到/s, /可比场次.*等待|可比场次.*换场/, /小规模活动/],
    ['社区马拉松', '09D', /组别.*检录.*候赛/s, /可比场次.*检录/, /赛程表/],
    ['未知XYZ', '03A', /难.*试行/s, /资源上限.*独立完成/, /验收标准/],
  ]) {
    const b = brief(q)
    const first = api.choose(b).ids[0]
    assert.equal(first, expected, q)
    const d = api.design(b, first)
    assert.match(d.mock, mock)
    const base = { name: d.title, plan: d.what, goal: b.vals[2], old: b.vals[4], scene: b.vals[1] }
    const result = api.combineDesign(b, [first, b.t === 'solution' ? '06D' : '11E'], base)
    assert.ok(result.plan.startsWith(d.what))
    assert.match(result.plan, plan)
    assert.match(result.trial, trial)
    assert.doesNotMatch(Object.values(result).join(' '), material)
  }
})
test('零食超市组合保留原动线，叠加主题区、导视与人工调整的补货方式', () => {
  const b = brief('零食超市'),
    first = api.choose(b).ids[0],
    d = api.design(b, first)
  assert.equal(first, '09D')
  const base = { name: d.title, plan: d.what, goal: b.vals[2], old: b.vals[4], scene: b.vals[1] }
  const result = api.combineDesign(b, [first, '06D', '11E', '15A'], base, { '15A': '在闭店后补货。' })
  assert.ok(result.plan.startsWith(d.what))
  assert.match(result.plan, /快选.*慢逛/)
  assert.match(result.plan, /办公室分享/)
  assert.match(result.plan, /货架端头/)
  assert.match(result.plan, /在闭店后补货。$/)
  assert.match(result.trial, /跨区折返次数/)
  assert.doesNotMatch(Object.values(result).join(' '), material)
})
test('生鲜卖场的场景分区、称重与补货只用于线下买菜场景', () => {
  for (const q of ['生鲜超市', '社区菜市场', '农贸市场', '果蔬店']) {
    const b = brief(q)
    assert.equal(api.choose(b).ids[0], '09D', q)
    const d = api.design(b, '09D')
    assert.match(d.what, /从入口分出两条动线。照清单买的顾客直达快选区.*收银台前的缓冲区汇合。/)
    const base = { name: d.title, plan: d.what, goal: b.vals[2], old: b.vals[4], scene: b.vals[1] }
    const result = api.combineDesign(b, ['09D', '06D', '11E', '15A'], base)
    assert.ok(result.plan.startsWith(d.what))
    assert.match(result.plan, /早餐快选.*下班做饭.*周末备菜.*称重.*陈列岛端头.*整筐补货/s)
    assert.doesNotMatch(result.plan, /零食|通勤随手吃|办公室分享/)
  }
  assert.match(api.layerAction(brief('水果店'), '06D'), /时令鲜果.*随手即食.*探访礼赠/)
  for (const q of ['生鲜超市App', '生鲜超市自助机', '生鲜超市配送服务', '生鲜超市休息室']) {
    assert.doesNotMatch(api.layerAction(brief(q), '06D'), /早餐快选|陈列岛|称重/)
  }
})
test('上门保洁按受理与交付验证，实物产品仍有原来的结构设计', () => {
  const b = brief('上门保洁服务')
  const d = api.design(b, '10D')
  assert.match(d.what, /服务范围.*时段.*交接单/)
  assert.match(d.mock, /流程图.*交接单.*交付/)
  assert.match(api.layerAction(b, '16F'), /补救/)
  const product = brief('保温杯')
  assert.equal(api.experienceDesign(product, '07A'), null)
  assert.match(api.layerAction(product, '07A'), /磨损/)
})
