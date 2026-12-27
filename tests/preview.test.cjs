const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const { packSvg, packForms, inks } = vm.runInNewContext(
  fs.readFileSync('src/ui/engine.js', 'utf8') +
    '\n;' +
    fs.readFileSync('src/ui/preview.js', 'utf8') +
    '\n;({packSvg,packForms,inks})',
  {
    byid: new Map(require('../data/cases.json').items.map((x) => [x.id, x])),
    kit: JSON.parse(fs.readFileSync('data/kit.json', 'utf8')),
    safe: (s) =>
      String(s ?? '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('"', '&quot;'),
  },
)
const base = {
  name: '微光小站',
  label: '周末体验',
  sub: '一日慢游',
  series: '一号线',
  style: 'rings',
  ink: 0,
}
const render = (form, q, ids = [], plan = '', patch = {}) =>
  packSvg({ ...base, form, context: { q, plan, methods: ids.map((id) => ({ id })) }, ...patch })
test('零食超市按动线和组合内容显示入口、分区、取货与收银', () => {
  const original = render('venue', '零食超市', ['09D'])
  for (const word of ['入口', '出口', '快选通道', '慢逛', '坚果果干', '收银台', '膨化零食', '饼干烘焙'])
    assert.ok(original.includes(word), word)
  const grouped = render('venue', '零食超市', ['09D', '06D', '10D', '15A'])
  for (const word of ['通勤随手吃', '办公室分享', '周末聚会', '取货区', '错峰补货'])
    assert.ok(grouped.includes(word), word)
  assert.doesNotMatch(original, /通勤随手吃|办公室分享|周末聚会|取货区|错峰补货/)
  const single = render('venue', '零食超市', ['06D'], '观影、办公室分享、聚会')
  assert.match(single, /观影/)
  assert.doesNotMatch(single, /通勤随手吃/)
  assert.match(render('venue', '零食超市', ['06D'], '通勤随手吃、办公室分享、周末聚会'), /通勤随手吃/)
})
test('一般场地、图书馆、餐厅不复用商超收银和零食分区', () => {
  const lib = render('venue', '图书馆', ['09D'])
  assert.match(lib, /阅览区/)
  assert.match(lib, /自助借还区/)
  assert.match(render('venue', '咖啡店'), /点单取餐/)
  assert.match(render('venue', '社区活动中心', ['09D']), /停留区/)
  for (const q of ['图书馆', '健身房', '咖啡厅', '社区活动中心'])
    assert.doesNotMatch(render('venue', q), /零食|收银结账|快选通道/)
})
test('服务和应用展示不同触点，方案变化落到验收、进度与保存', () => {
  const home = render('service', '上门保洁', ['10D', '11E', '16B'])
  for (const label of ['受理与排期', '上门清洁', '交接与回访', '进度已更新'])
    assert.ok(home.includes(label), label)
  assert.match(render('service', '家电维修', ['08D']), /故障诊断.*验收与补救/)
  assert.match(render('service', '宠物寄养'), /宠物照护/)
  assert.match(render('app', '记账 App', ['10D']), /账目.*确认并保存/)
  assert.match(render('app', '零食超市配送小程序'), /订单已提交/)
})
const experienceForms = ['app', 'venue', 'floor', 'service', 'content', 'event', 'solution']
test('课程、电子书与播客分别提供试看、试读与试听，按方法更新选章和练习', () => {
  const course = render('content', '在线课程', ['03F', '06D', '11E'])
  for (const word of ['章节目录', '先试答一道题', '同一案例分步练习', '复述关键观点', '试看'])
    assert.ok(course.includes(word), word)
  const book = render('content', '摄影电子书', ['02D'])
  assert.match(book, /试读.*书签续读/)
  assert.doesNotMatch(book, /试听|试看/)
  const audio = render('content', '历史播客', ['03F', '06D', '11E'])
  assert.match(audio, /悬念开场.*沿线索串联片段.*时间索引.*试听/)
  assert.doesNotMatch(audio, /试读|试看/)
})
test('音乐节、展会、马拉松、工作坊展示各自现场与参与流程', () => {
  assert.match(render('event', '音乐节', ['09D', '10D']), /主舞台.*签到领指引.*分场次入场.*舞台互动/)
  assert.match(render('event', '户外用品展会', ['02A', '11E']), /主题展位.*错峰签到.*核对场次.*观展体验/)
  assert.match(render('event', '马拉松'), /起点.*起跑参赛/)
  assert.match(render('event', '木雕工作坊'), /材料区.*作品展示.*动手体验/)
})
test('综合方案关联参与人、流程与交付清单，也支持未细分的项目', () => {
  const svg = render('solution', '社区解决方案', ['03F', '06D', '16B'])
  for (const word of [
    '需求方',
    '先定标准',
    '实施团队',
    '分步试行',
    '阶段记录',
    '验收人',
    '复核效果',
    '验收单',
    '约期再试',
  ])
    assert.ok(svg.includes(word), word)
  assert.match(render('solution', '一个想法'), /明确目标.*执行方案.*核对结果/)
})
test('空副标题不重复对象名，自定义副标题优先于方案名', () => {
  for (const form of experienceForms) {
    const context = { q: '零食超市', title: '零食超市 · 新的动线' }
    const blank = packSvg({ ...base, form, context, label: context.q, sub: '' })
    assert.match(blank, />新的动线/)
    assert.doesNotMatch(blank, />零食超市 · 新的动线</)
    const custom = packSvg({ ...base, form, context, label: context.q })
    assert.ok(custom.includes(base.sub))
    assert.doesNotMatch(custom, /新的动线/)
  }
  const store = render('venue', '零食超市', ['09D'], '', { label: '零食超市', sub: '' })
  assert.equal(store.match(/>零食超市<\//g).length, 1)
})
test('原商品模板和新形式均保留标识、配色和画布尺寸，文本转义后输出', () => {
  for (const form of Object.keys(packForms)) {
    const svg = render(form, '上门清洁')
    assert.match(svg, /width="1200" height="960"/)
    for (const label of ['微光小站', '周末体验', '一日慢游', '一号线'])
      assert.ok(svg.includes(label), form + label)
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/)
  }
  for (const form of experienceForms)
    for (const [i, palette] of inks.entries()) {
      const svg = render(form, '<svg onload="x">', [], '', { name: '<script>&', ink: i })
      assert.ok(svg.includes(palette[1]))
      assert.ok(svg.includes('&lt;script>&amp;'))
      assert.doesNotMatch(svg, /<script|<svg onload/)
    }
})
test('实物示意采用真实类别的轮廓，未知款只提供配色参考', () => {
  for (const q of [
    '蓝牙音箱',
    '电动牙刷',
    '背包',
    '保温杯',
    '智能手机',
    '衬衫',
    '雨天跑鞋',
    '猫砂盆',
    '咖啡机',
  ]) {
    const svg = render('product', q, [], '', { series: '' })
    assert.match(svg, /产品形态示意/)
    assert.doesNotMatch(svg, /NaN|Infinity|undefined|纸盒|手提袋/)
  }
  assert.match(render('product', '非标检测装置'), /外形待确认/)
})
test('空间全景和平面动线按实际场所区分商品与区域', () => {
  for (const [q, zone] of [
    ['水果店', '时令鲜果'],
    ['药店', '药品咨询'],
    ['服装店', '上装'],
    ['文具店', '书写工具'],
    ['书店', '文学'],
    ['宠物医院', '候诊区'],
  ]) {
    for (const form of ['venue', 'floor']) {
      const svg = render(form, q, ['09D', '06D'])
      assert.ok(svg.includes(zone), q + form)
      assert.doesNotMatch(svg, /冷藏饮品|休闲食品|通勤随手吃|零食|饼干烘焙|蔬菜/)
    }
  }
})
test('生鲜卖场分区在全景与动线图同步，保留称重位置和门店范围', () => {
  for (const form of ['venue', 'floor']) {
    for (const q of ['生鲜超市', '社区菜市场', '农贸市场', '果蔬店']) {
      const base = render(form, q, ['09D'])
      assert.match(base, /时令鲜果.*应季蔬菜.*当日精选.*称重区/)
      assert.doesNotMatch(base, /早餐快选|下班做饭|周末备菜|咨询台/)
      const scene = render(form, q, ['09D', '06D', '11E', '15A'])
      assert.match(scene, /早餐快选.*下班做饭.*周末备菜.*称重区/)
      assert.match(scene, /错峰补货/)
      assert.doesNotMatch(scene, /零食|糖果|饼干|通勤随手吃|NaN|undefined/)
    }
    const fruit = render(form, '水果店', ['09D', '06D'])
    assert.match(fruit, /时令鲜果.*随手即食.*探访礼赠/)
    assert.doesNotMatch(fruit, /蔬菜|下班做饭|周末备菜/)
    const veg = render(form, '蔬菜店', ['09D'])
    assert.match(veg, /新鲜叶菜.*瓜果根茎.*菌菇香料/)
    assert.doesNotMatch(veg, /鲜果|果切区/)
  }
})
test('预约与购物操作独立，线上和周期服务保持实际交付场景', () => {
  for (const q of ['健身房预约平台', '服装店预约小程序', '宠物医院预约平台']) {
    const svg = render('app', q, ['10D'])
    assert.match(svg, /选择时段.*预约已确认.*申请改期/)
    assert.doesNotMatch(svg, /订单|配送|购物车|力量训练/)
  }
  assert.match(render('app', '零食超市配送小程序', ['10D']), /购物车.*提交订单.*订单已提交/)
  assert.match(render('service', '在线咨询服务'), /远程沟通.*线上|线上.*远程沟通/)
  assert.match(render('service', '护手霜订阅服务'), /订阅管理.*续订或暂停/)
  assert.match(render('service', '陪诊服务'), /陪同就诊/)
})
