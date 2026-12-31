const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const kit = require('../data/kit.json')
const db = require('../data/cases.json')
const full = db.items.slice(0, 96)
const api = vm.runInNewContext(
  ['engine', 'notes', 'combine', 'automatic', 'routes', 'economics', 'commercial', 'team', 'sales', 'req-core', 'relations']
    .map(k => fs.readFileSync('src/ui/' + k + '.js', 'utf8'))
    .join('\n') + '\n;({identify, choose, commercialRoutes, validSet, validEconomics, compareEconomics, autoDemand, routeFactors, validCommercial, routeDrivers})',
  {
    kit, full, byid: new Map(db.items.map(x => [x.id, x])),
    unique: xs => [...new Set(xs)],
  },
)
const operator = (q, main, check, override) => {
  const b = { ...api.identify(q, override), focus: -1 }
  return api.commercialRoutes(b, main || api.choose(b).ids[0], check)
}

test('酸奶的库存和履约机制影响同口径决策，修改试算不污染下次探索', () => {
  const routes = operator('酸奶')
  const rows = routes.map(r => r.row)
  const calc = () => api.compareEconomics(rows)
  assert.match(routes[0].title, /原杯/)
  assert.match(routes[1].title, /分仓/)
  assert.match(routes[2].resource, /自提/)
  assert.deepEqual(Array.from(calc().results, x => x.net), [18000, 16600, 15000])
  assert.equal(calc().results[1].beat, 87)
  assert.equal(calc().results[2].beat, 68)
  rows[2].volume = 68
  assert.deepEqual(Array.from(calc().leaders), [2])
  rows[2].fixed = 180
  assert.equal(calc().results[2].net, 9200)
  rows[2].available = false
  assert.ok(calc().results[2].reason)
  assert.equal(operator('酸奶')[2].row.available, true)
  assert.equal(operator('酸奶')[2].row.volume, 60)
})

test('13 类对象及各档案在切换对照后始终提供三条可单测路径，单一版和新增项维度不冲突', () => {
  const subjects = [
    ...kit.profiles.map(p => p[0].split('|')[0]),
    '吉他', '音乐节', '摄影课程', '健身预约 App', '综合方案', '生鲜超市', '家电维修服务', '双边交易平台', '智能手环', '智能手环配套 App',
  ]
  const types = new Set()
  for (const q of subjects) {
    const b = api.identify(q)
    types.add(b.t)
    for (const {id} of full) {
      const check = { stage: ['cost', 'repair', 'probe'][id.charCodeAt(2) % 3] }
      const routes = api.commercialRoutes(b, id, check)
      assert.equal(routes.length, 3)
      assert.equal(new Set(routes.map(r => r.title)).size, 3)
      assert.equal(new Set(routes.map(r => r.unit)).size, 1)
      for (const r of routes) {
        const ids = [id, ...r.steps.map(s => s.id)]
        const reason = q + ' ' + r.title + ' ' + ids
        assert.ok(api.validSet(ids) && r.steps.length >= 2, reason)
        assert.equal(new Set(ids.map(x => x.slice(0, 2))).size, ids.length, reason)
        assert.equal(new Set(r.steps.map(s => s.action)).size, r.steps.length, reason)
        for (const {action} of r.steps) assert.ok(action.trim() && action.length <= 100, reason)
        assert.ok(api.validEconomics(r.row), reason)
        for (const k of ['title', 'customer', 'offer', 'channel', 'delivery', 'risk', 'test', 'resource', 'unit']) {
          assert.ok(r[k].trim() && r[k].length <= (k === 'unit' ? 8 : 160), reason + ' ' + k)
          assert.doesNotMatch(r[k], /undefined|NaN|低首付|自备工具/)
        }
      }
    }
  }
  assert.equal(types.size, 13)
})

test('按交付对象、人群与具体任务生成，切换第二场景和手工类型后不再套用原类目模板', () => {
  const text = rs => JSON.stringify(rs)
  assert.match(text(operator('记账 App')), /合租/)
  assert.match(text(operator('家电维修')), /返程/)
  assert.match(text(operator('护手霜')), /键帽/)
  assert.match(text(operator('零食超市')), /货架/)
  assert.doesNotMatch(text(operator('零食超市配送小程序')), /货架|试吃|小料仓|低首付/)
  assert.doesNotMatch(text(operator('酸奶', null, {}, 'service')), /脆粒|分仓|上架/)
  const second = text(operator('酸奶', '11E'))
  assert.match(second, /开封日期|记录日期/)
  assert.doesNotMatch(second, /脆粒|最后三口|分仓/)
  const b = { ...api.identify('酸奶'), custom: true }
  b.vals[0] = '家长'
  b.vals[2] = '核对商品来源'
  const edited = text(api.commercialRoutes(b, '07D'))
  assert.match(edited, /家长/)
  assert.match(edited, /核对商品来源/)
  assert.doesNotMatch(edited, /最后三口|分仓/)
})

test('需求阶段影响交付安排，动态关系不会写死在待保存的路径里', () => {
  const pick = (stage, relation) => operator('酸奶', '07D', { stage, relation })[1]
  const probe = pick('probe')
  const cost = pick('cost')
  assert.match(cost.test, /报价/)
  assert.match(cost.steps.at(-1).action, /接单量/)
  assert.ok(cost.steps.length > probe.steps.length)
  assert.match(pick('repair').test, /放弃/)
  const relation = { a: '挂仓', b: '蓝线', kind: 'complement' }
  assert.equal(pick('test', relation).test, pick('test').test)
  assert.equal(pick('test', { ...relation, kind: 'conflict' }).test, pick('test').test)
})

test('资源或技术起点进入每一路履约前提，改写任务和长输入不破坏计量口径', () => {
  const b = { ...api.identify('保温杯'), custom: true, start: { kind: 'resource', seed: '闲置冲压机' } }
  b.vals[2] = '家庭户外短途补给'
  b.vals[9] = '户外取用时间'
  const rs = api.commercialRoutes(b, '01A')
  for (const r of rs) {
    assert.match(r.resource, /闲置冲压机/)
    assert.match(r.test, /户外取用时间/)
  }
  b.start = { kind: 'tech', seed: '材料🐾'.repeat(40) }
  b.vals.fill('材料🐾'.repeat(40))
  for (const r of api.commercialRoutes(b, '01A', { stage:'cost' })) {
    assert.ok(r.resource.length <= 160 && r.test.length <= 160)
    assert.doesNotMatch(JSON.stringify(r), /\\u[dD][89a-fA-F][0-9a-fA-F]{2}/)
  }
})

test('归档拒绝错绑的动作、重复维度、不同口径和伪造排名', () => {
  const routes = operator('酸奶')
  const plan = {
    commercial: { index: 2, routes, period: '营业日', context:{scene:'早餐',pain:'潮湿',old:'原杯'} },
    alternative: true, ...api.routeFactors(routes[2]),
  }
  assert.ok(api.validCommercial(plan,'07D'))
  for (const change of [
    t => { t.commercial.index = 1 },
    t => { t.commercial.index = '2' },
    t => { t.commercial.routes[2].row.available = false },
    t => { t.commercial.routes[2].row.capacity = 5 },
    t => { t.commercial.routes[0].unit = '千克' },
    t => { t.commercial.routes[0].row.net = 9999 },
    t => { t.commercial.routes[0].steps[0].id = '15D' },
    t => { t.commercial.routes[0].steps[0].id = '07F' },
    t => { t.commercial.routes[0].title = t.commercial.routes[1].title },
    t => { t.commercial.leaders = [0] },
    t => { t.commercial.period = '' },
    t => { t.commercial.routes[0].steps[1].action = '' },
    t => { t.moves['13E'] = '错绑动作' },
    t => { delete t.commercial.context },
  ]) {
    const invalid = structuredClone(plan)
    change(invalid)
    assert.equal(api.validCommercial(invalid,'07D'), false, String(change))
  }
})

test('关系只跟随包含对应动作的独立方案，实测成本拆解能回到同一差额', () => {
  const routes = operator('酸奶')
  const own = {ev:[{kind:'use',id:'E1',via:'模拟',text:'挂仓和蓝线搭配后更容易完成加料。'}]}
  const linked = i => api.autoDemand({alternative:true,...api.routeFactors(routes[i])},own)
  assert.equal(linked(1).state.x.kind,'complement')
  assert.equal(linked(1).pair.length,2)
  assert.equal(linked(0).state,null)
  assert.equal(linked(2).state,null)
  routes[2].row.volume = 68
  const {results} = api.compareEconomics(routes.map(r=>r.row))
  const text = api.routeDrivers({routes},2,results)
  assert.match(text,/销售收入 ¥-238.00.*渠道费 \+¥170.00.*售出成本 \+¥85.00.*滞销损耗 \+¥75.00.*本期费用 ¥-90.00.*合计 ¥2.00/)
})
