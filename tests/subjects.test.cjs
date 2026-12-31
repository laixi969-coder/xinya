const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const kit = require('../data/kit.json')
const db = require('../data/cases.json')
const full = db.items.slice(0, 96)
const { identify, choose, design, opportunityRoutes, designObject, isRetailSpace, contentMedia, isConnectedDevice } = vm.runInNewContext(
  ['engine', 'notes', 'combine', 'opportunity']
    .map((f) => fs.readFileSync('src/ui/' + f + '.js', 'utf8'))
    .join('\n;') + '\n;({identify,choose,design,opportunityRoutes,designObject,isRetailSpace,contentMedia,isConnectedDevice})',
  {
    kit,
    full,
    byid: new Map(db.items.map((a) => [a.id, a])),
    unique: (xs) => [...new Set(xs)],
    document: { addEventListener() {} },
  },
)
test('所有品类档案、全部别名和带界面或版本说明的名称都指向正确对象', () => {
  for (const [i, [list, type]] of kit.profiles.entries()) {
    for (const q of list.split('|')) {
      const b = identify(q)
      assert.equal(b.t, type, q)
      assert.equal(b.i, i, q)
      for (const tail of [
        'App',
        ' App 首页',
        'ＡＰＰ！',
        'app 2.0',
        'App购物车',
        '应用程序',
        '小程序界面',
        'App安卓版',
        'App改版',
        'App端',
        'App设计',
      ]) {
        const query = q + tail
        const view = identify(query)
        assert.equal(view.t, 'app', query)
        assert.equal(view.uncertain, false)
        if (view.i != null) assert.equal(kit.profiles[view.i][1], 'app', query)
      }
    }
    const q = list.split('|')[0]
    for (const [tail, type] of Object.entries({
      体验店: 'venue',
      配送服务: 'service',
      收银机: 'device',
      购物袋: 'house',
      电子书: 'content',
      音乐节: 'event',
      综合方案: 'solution',
    })) {
      assert.equal(identify(q + tail).t, type, q + tail)
    }
  }
})
test('联网设备保留整机交付，单独的应用、会员、配件和明确的控时场景各自识别', () => {
  for (const q of [
    '智能手环', '运动手环', '智能手表＋配套 App', '智能手环 + 配套App', '智能手环（含配套 App）',
    '智能手环与手机 App', '配套 App＋智能手环', '智能手环＋App 会员订阅', '智能手环·硬件买断',
    '智能手环＋固件＋App', '智能手环硬件与固件', '智能手环固件', '手环固件升级', '智能手环 OTA 固件',
    '硬件＋配套 App', '智能门锁＋控制 App', '智能门锁（含配套 App）', '智能音箱＋固件＋App',
  ]) {
    const b = identify(q)
    assert.equal(b.t, 'device', q)
    assert.equal(isConnectedDevice(q, b.t), true, q)
    assert.match(b.vals.join(' '), /配对|重连/, q)
    assert.doesNotMatch(b.vals.join(' '), /路演|讲台|演讲/, q)
  }
  const fw = identify('手环固件升级')
  assert.match(design(fw, choose(fw).ids[0]).what, /升级.*回退.*重连/)
  for (const q of [
    '手环配套 App', '智能手环 App', '智能手环的配套 App', '手环 App 单独', '智能手环（单独 App）',
    '智能手环绑定小程序', '手环固件升级 App', '手环 App 的配对界面', '智能门锁控制 App',
  ]) {
    assert.equal(identify(q).t, 'app', q)
    assert.equal(isConnectedDevice(q), false, q)
    assert.match(identify(q).vals.join(' '), /配对|重连/, q)
  }
  for (const q of ['智能手环的数据订阅服务', '智能手环会员订阅', '手环维修服务']) {
    assert.equal(identify(q).t, 'service', q)
    assert.equal(isConnectedDevice(q), false, q)
  }
  for (const q of ['智能手环表带', '智能手环充电器', '手工手环', '智能手环体验店', '智能手表上门维修'])
    assert.equal(isConnectedDevice(q), false, q)
  assert.match(identify('路演者的智能手表').vals.join(' '), /路演/)
  assert.equal(isConnectedDevice('智能手环＋App', 'app'), false)
})
test('双边平台按主交付对象识别，角色和收费描述不改变撮合任务', () => {
  for (const name of [
    '二手交易平台', '同城闲置物品撮合平台', '双边平台', '校园二手交易小程序', '二手交易 App',
    '二手交易平台·买家端', '二手交易平台·卖家端', '二手交易平台·商家端', '二手交易平台·教材专区',
    '二手交易平台（按成交抽佣）', '二手交易平台·按成交抽佣', '二手交易平台·按成交额收佣 5%',
    '二手交易平台·按月订阅', '二手交易平台·卖家会员版', '二手交易平台·广告收入', '交易平台·广告主投放',
  ]) {
    const b = identify(name)
    assert.equal(b.t, 'app', name)
    assert.match(b.vals[2], /撮合.*交接/, name)
  }
  for (const [name, type] of [
    ['交易平台上的二手自行车', 'other'], ['二手交易平台的验货服务', 'service'],
    ['二手交易平台的验货 App', 'app'], ['电商平台', 'app'], ['记账 App', 'app'],
  ]) {
    const b = identify(name)
    assert.equal(b.t, type, name)
    assert.doesNotMatch(b.vals[2], /撮合/, name)
  }
})
test('付费专栏按明确的发行媒介识别，保留主题和最终交付对象的区别', () => {
  for (const [edition, medium] of [['图文', ''], ['音频', 'audio'], ['视频', 'video']]) {
    for (const q of [edition + '付费专栏', '付费专栏（' + edition + '版）', '付费专栏·' + edition + '版']) {
      assert.equal(identify(q).t, 'content', q)
      assert.equal(contentMedia(q), medium, q)
    }
  }
  assert.equal(contentMedia('播客入门专栏（视频版）'), 'video')
  assert.equal(contentMedia('视频剪辑专栏·图文版'), '')
  assert.equal(identify('付费专栏（音频版）App').t, 'app')
  assert.equal(identify('付费专栏·视频版制作服务').t, 'service')
})
test('活动名后的场次和入场凭证属于活动，新的交付对象仍独立识别', () => {
  for (const q of [
    '工作坊·线下版', '摄影工作坊·线下场', '线下摄影工作坊·周末场', '线下工作坊第一期',
    '陶艺工作坊·入门场', '工作坊门票', '线下工作坊团体票', '摄影工作坊入场券', '线下工作坊体验券',
    '摄影工作坊·第2场门票', '咖啡节·下午场', '音乐节门票', '演唱会门票',
  ]) {
    assert.equal(identify(q).t, 'event', q)
    assert.equal(identify(q).uncertain, false, q)
  }
  for (const [q, type] of Object.entries({
    '摄影工作坊报名 App': 'app', 工作坊门票小程序: 'app', 工作坊录播课: 'content',
    工作坊配套电子书: 'content', 工作坊策划服务: 'service', 线下工作坊场地租赁: 'service',
  })) assert.equal(identify(q).t, type, q)
  assert.notEqual(identify('电子书第一期').t, 'event')
})
test('行业修饰词不覆盖最终的设计对象，曾有冲突的别名也保留识别', () => {
  const cases = {
    app: [
      'App',
      '旅游App',
      '旅行App',
      '旅游平台',
      '旅游软件',
      '维修平台',
      '零食超市App内购物车',
      '跑腿小程序支付页',
      '手机银行',
      '企业CRM',
      'SaaS',
      '咖啡（App）',
      '上门服务APP首页',
      'ERP',
      '应用市场',
      '手机应用商店',
      '健身App安卓版',
      'AI工具',
      '汽车租赁应用程序',
      '智能家居管理软件改版',
    ],
    venue: [
      '零食商超',
      '化妆品专柜',
      '社区影院',
      '展台',
      '咖啡馆',
      '养老院',
      '超市休息室',
      '便利店式健身房',
      '零食展馆',
      '仓储式会员超市',
      '医院',
      '书店',
      '音乐节体验馆',
    ],
    service: [
      '企业服务',
      'App开发服务',
      '非接触式上门洗衣',
      '换季衣物寄存',
      '快餐外送',
      '上门代做家常菜',
      '行李箱租用',
      '空调安装',
      '宠物上门洗护',
      '配送小程序开发服务',
      '上门喂猫',
      '咖啡订阅',
      '会展服务',
      '搬家',
      '自助洗车',
      '陪诊',
    ],
    device: [
      '录音笔',
      'AI录音笔',
      '游戏主机',
      '阅读器',
      '电子书阅读器',
      '游戏鼠标',
      '游戏手柄',
      '电动工具',
      '衣物护理机',
      '破壁豆浆机',
      '电池平台',
      '智能音箱',
      'AI玩具',
      '学习机',
    ],
    food: ['门店现打果蔬饮', '自热火锅', '咖啡店的咖啡豆', '便利店薯片'],
    house: ['零食超市购物车', '咖啡店货架'],
    content: ['在线课程', '健身App训练课程', '旅行播客', '亲子绘本', '摄影电子书', '手机摄影教程'],
    event: ['马拉松', '读书会活动', '艺术展', '咖啡节', '宠物展会', '咖啡工作坊'],
    solution: ['养老院数字化解决方案', '软硬件一体化方案'],
  }
  for (const [type, queries] of Object.entries(cases))
    for (const q of queries) {
      const b = identify(q)
      assert.equal(b.t, type, q)
      assert.equal(b.uncertain, false, q)
      assert.equal(b.vals.length, 10)
      for (const name of Object.keys(cases)) assert.equal(identify(q, name).t, name, q)
    }
  for (const q of ['超市休息室', '便利店式健身房', '零食展馆'])
    assert.equal(isRetailSpace(identify(q)), false, q)
  for (const q of ['零食商超', '化妆品专柜', '书店']) assert.equal(isRetailSpace(identify(q)), true, q)
  assert.equal(identify('记账小程序').match, '记账App')
})
test('版本与款式不改变档案，增加门店或应用后改按新对象识别', () => {
  for (const [i, [list, t]] of kit.profiles.entries()) {
    for (const name of list.split('|')) {
      for (const end of ['测试款', '试验装', '新品', ' Pro', ' Pro Max 2.0', 'V2 测试款', ' 2026款']) {
        const b = identify(name + end)
        assert.equal(b.i, i, b.q)
        assert.equal(b.t, t, b.q)
      }
      assert.equal(identify(name + '旗舰店').t, 'venue', name)
      assert.equal(identify(name + '测试款App').t, 'app', name)
    }
  }
  assert.ok(isRetailSpace(identify('零食超市旗舰店')))
})
test('宠物用品、配套硬件和线上服务各自保留设计对象', () => {
  for (const q of ['猫砂盆', '猫砂铲', '猫砂机', '喂食器', '牵引绳', '宠物自动喂食器', '自动猫砂盆']) {
    const b = identify(q)
    assert.equal(b.t, 'pet', q)
    assert.notEqual(b.match, '猫砂', q)
    assert.equal(identify(q + 'App').t, 'app', q)
    assert.equal(identify(q + '上门维修').t, 'service', q)
  }
  for (const q of ['宠物烘干机', '小米净水器', '图书馆借阅机', '饮料售卖机', '门店投影机'])
    assert.equal(identify(q).t, 'device', q)
})
test('不明名称提醒确认，手选后立即生效', () => {
  for (const q of ['Rainforest', 'Apple', 'Project AIR', '新芽XYZ', 'SERP', 'Trapp']) {
    const b = identify(q)
    assert.ok(b.uncertain, q)
    assert.equal(designObject(b), '综合方案')
    const other = identify(q, 'other')
    assert.equal(designObject(other), '实物商品')
    assert.equal(other.uncertain, false)
  }
})
test('品牌、人群和使用地点不替代对象，名称末尾的具体物品优先', () => {
  const brands = new Set(db.items.flatMap(({ brand, short }) => [brand, short]).filter(Boolean))
  for (const q of [
    ...brands,
    '小米',
    '米家',
    '盒马',
    '零食爱好者',
    '奶茶店的顾客',
    '安装软件的工程师',
    '手机用户',
    '咖啡店用的X7',
    '咖啡店里的新品',
    '办公室白领',
    '茶文化',
    '苹果公司',
  ]) {
    const b = identify(q)
    assert.equal(b.uncertain, true, q)
    assert.equal(b.match, undefined, q)
    assert.equal(identify(q, 'app').t, 'app', q)
  }
  for (const [t, queries] of Object.entries({
    device: ['小米手环', '宠物烘干机', '酒店投影仪', '咖啡店显示器', '面包板', 'App上买的蓝牙耳机'],
    food: ['小米粥', '牛奶面粉', '在小程序买的咖啡豆', '咖啡馆的杯子蛋糕'],
    care: ['洁面粉', '旅行洁面粉', '酒店洗手液', '沐浴露'],
    house: ['咖啡滤纸', '酒店床单', '奶茶店纸杯', '牙刷杯', '办公用桌子', '超市衣架'],
    content: ['健身App里的训练课程', '零食小程序里的电子书'],
    event: ['App举办的音乐节'],
    venue: ['小米体验店', '超市休息室'],
  })) {
    for (const q of queries) assert.equal(identify(q).t, t, q)
  }
})
test('同一品类在应用内操作、提供开发服务、购买实物时分别指向实际对象', () => {
  const endings = {
    App里买咖啡豆: 'app',
    小程序在线点单: 'app',
    App预约课程: 'app',
    'APP 2.0 我的订单': 'app',
    'App v2.1 会员中心': 'app',
    App闪退: 'app',
    APP开发服务: 'service',
    App上买的咖啡豆: 'food',
    App控制的游戏主机: 'device',
    App提供的电子书: 'content',
  }
  for (const [list] of kit.profiles) {
    const topic = list.split('|')[0]
    for (const [end, t] of Object.entries(endings)) {
      const b = identify(topic + end)
      assert.equal(b.t, t, b.q)
      assert.equal(b.uncertain, false, b.q)
    }
  }
})
test('问题入口按使用载体和实际动作分流，未知场景不套入其他行业', () => {
  for (const [t, queries] of Object.entries({
    app: [
      '零食超市App闪退',
      '在零食超市App里买零食，提交订单总是失败',
      '用旅游App订酒店经常无法付款',
      '在手机银行转账总是失败',
      '在湿衣代洗小程序下单无法付款',
      '咖啡店的小程序点单后一直无法取消',
      '美团App点外卖很慢',
      '智能手表连接手机App后无法同步',
      '我在酒店使用App时连接不上网络',
    ],
    venue: ['宠物店里买猫粮排队太久', '在图书馆借书时找不到入口'],
    service: ['上门维修咖啡机时预约改期太慢', 'App开发服务经常拖期'],
    content: ['在线课程学习到一半无法继续', '手机上读电子书时无法续读', '咖啡App内的在线课程播放失败'],
    event: ['在音乐节签到时找不到入口', '马拉松检录时排队太久'],
    solution: ['XYZ工作遇到阻碍', '小米', '气味图书馆', 'Rainforest'],
  })) {
    for (const q of queries) {
      const options = opportunityRoutes('problem', q)
      assert.equal(new Set(options.map((b) => b.q)).size, 3, q)
      for (const b of options) {
        assert.equal(b.t, t, q)
        assert.equal(b.start.seed, q)
        assert.equal(b.vals[3], q)
      }
    }
  }
  const fromContext = opportunityRoutes('problem', '找不到返回入口', '零食超市小程序')
  assert.ok(fromContext.every((b) => b.t === 'app'))
  for (const [q, expected] of [
    ['酒店点餐App', /购物车/],
    ['健身房预约系统', /预约/],
    ['零食超市排班系统', /任务/],
  ]) {
    const b = { ...identify(q), focus: -1 }
    const d = design(b, choose(b).ids[0])
    assert.match(d.mock, expected, q)
  }
})
test('从使用问题进入时保留数字产品的任务、推演与验收', () => {
  for (const [q, match] of [
    ['在零食超市App搜索找不到想买的薯片', /购物车|选购|商品/],
    ['在咖啡小程序里付款总是失败', /首屏|任务|界面/],
    ['旅游APP下单后无法改期', /预约|时段/],
  ]) {
    const directions = opportunityRoutes('problem', q)
    assert.equal(directions.length, 3)
    for (const b of directions) {
      assert.equal(b.t, 'app', q)
      assert.match(b.start.design + b.start.test, match)
    }
  }
  for (const [q, pattern] of [
    ['零食超市App首页', /购物车/],
    ['家电维修App', /预约/],
  ]) {
    const b = { ...identify(q), focus: -1 }
    const d = design(b, choose(b).ids[0])
    for (const value of [d.what, d.mock, d.trial]) assert.match(value, pattern)
  }
})
test('案例名称沿用实际交付形式，行业和类似字样不改变新对象', () => {
  for (const { product, subject } of db.items) {
    const b = identify(product)
    assert.ok(subject, product)
    assert.equal(b.uncertain, false, product)
    assert.equal(b.t, subject, product)
    assert.equal(identify(product + '配送服务').t, 'service', product)
    assert.equal(identify(product + 'App 首页').t, 'app', product)
    assert.equal(identify(product, 'venue').t, 'venue', product)
  }
  for (const [q, t] of Object.entries({
    定焦镜头租赁: 'service',
    加盟门店与物料供应体系: 'solution',
    'Claude Code': 'app',
    'Crossplay 双人拼词': 'app',
    便利店式健身房: 'venue',
    'Nintendo Switch 2 游戏主机': 'device',
    门店现打果蔬饮: 'food',
  }))
    assert.equal(identify(q).t, t, q)
})

test('场所内的设备、出行服务、活动及其录播内容按交付对象区分', () => {
  for (const [name, type] of Object.entries({
    酒店大堂: 'venue',
    商品摄影棚: 'venue',
    社区无人零售柜: 'device',
    酒店送餐机器人: 'device',
    擦窗机器人: 'device',
    街区共享单车: 'service',
    智能马桶: 'device',
    手机芯片: 'other',
    亲子桌游: 'other',
    陶艺培训营: 'event',
    陶艺培训课: 'content',
    咖啡机教学视频: 'content',
    共享单车App: 'app',
    零食超市商品详情页: 'app',
  }))
    assert.equal(identify(name).t, type, name)
})

test('集成交付以部署和联合验收为依据，保留独立软件和手动类型', () => {
  const context = '部署扫码终端，软件和 ERP 接口联调，由仓管和信息部联合签收。'
  for (const name of [
    '智能仓储系统', '智能仓储解决方案', '智能仓储系统（企业解决方案）',
    '智能仓储系统＋部署服务', '智能仓储系统＋配套 App', '智能仓储系统＋软件＋硬件', '智能仓储系统集成',
    '工厂追溯平台', '门店补货软件',
  ]) assert.equal(identify(name, '', context).t, 'solution', name)
  assert.equal(identify('智能仓储系统', 'app', context).t, 'app')
  assert.equal(identify('仓储管理 App').t, 'app')
  assert.equal(identify('仓储管理系统', '', '企业员工在浏览器核对库存。').t, 'app')
  assert.equal(identify('智能手环＋配套 App').t, 'device')
})
