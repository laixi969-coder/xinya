const test = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const fs = require('node:fs')
const kit = JSON.parse(fs.readFileSync('data/kit.json', 'utf8'))
const studio = vm.runInNewContext(
  ['engine', 'preview', 'studio', 'photo']
    .map((file) => fs.readFileSync('src/ui/' + file + '.js', 'utf8'))
    .join('\n;\n') +
    '\n;({identify,studioTitle,studioVisual,studioForms,studioPhotos,defaultPack,currentPack,artVersion,packPrompt,packText,brandNames,packSvg,activeLook})',
  {
    kit,
    byid: new Map(require('../data/cases.json').items.map((x) => [x.id, x])),
    structuredClone,
    document: { addEventListener() {} },
    safe: (s) => String(s).replaceAll('<', '&lt;').replaceAll('>', '&gt;'),
  },
)
const m = {
  name: '邻里体验',
  plan: '为第一次来访的人提供引导',
  scene: '第一次来访',
  goal: '顺利完成体验',
  methods: [{ id: '04D' }, { id: '06D' }],
}
const forbidden = /产品摄影|棚拍|卡套|包装|系列陈列|自立袋|瓶身|卷边|哑光纸|挂耳咖啡|单品|货物/
for (const [q, t, title, match] of [
  ['零食超市', 'venue', '空间设计', /全景|入口|动线/],
  ['咖啡馆', 'venue', '空间设计', /全景|入口|动线/],
  ['咖啡机上门维修', 'service', '服务设计', /服务|交接|确认/],
  ['护手霜订阅服务', 'service', '服务设计', /服务|交接|确认/],
  ['零食超市小程序', 'app', '界面设计', /界面|操作|任务/],
  ['宠物医院预约平台', 'app', '界面设计', /界面|操作|任务/],
]) {
  test(q + ' 按实际设计对象给出名称、模板、提示词和离线预览', () => {
    const b = studio.identify(q)
    assert.equal(b.t, t)
    assert.equal(studio.studioTitle(b), title)
    const p = studio.defaultPack(b, m)
    assert.equal(p.form, t)
    assert.deepEqual(Object.keys(studio.studioForms(b)).sort(), ['app', 'floor', 'service', 'venue'])
    assert.doesNotMatch(JSON.stringify(p.names), forbidden)
    assert.equal(new Set([0, 1, 2].flatMap((i) => studio.brandNames(b, m, i).map((x) => x[0]))).size, 9)
    for (const [photo, label] of Object.entries(studio.studioPhotos(p, b))) {
      const prompt = studio.packPrompt({ ...p, photo }, m, b)
      assert.match(prompt, match)
      assert.doesNotMatch(prompt, forbidden)
      assert.ok(prompt.includes(m.plan))
      if (photo !== 'auto') assert.ok(prompt.includes(label))
    }
    const text = studio.packText(p, b, m)
    assert.ok(text.includes(title))
    assert.doesNotMatch(text, forbidden)
    const preview = studio.studioVisual(p, m, b)
    assert.equal(preview.context.methods, m.methods)
    assert.equal(preview.context.plan, m.plan)
    assert.equal(preview.context.t, t)
    assert.equal(preview.context.q, q)
    assert.equal(p.context, undefined)
    const svg = studio.packSvg(preview)
    assert.match(svg, /^<svg/)
    assert.doesNotMatch(svg, /undefined|NaN|\[object Object\]/)
  })
}
test('手动切换表现形式时改用对应画面，手写提示词、字段和旧版原档不受影响', () => {
  const b = studio.identify('零食超市')
  const old = {
    ...studio.defaultPack(studio.identify('零食'), m),
    name: '我自己的名字',
    sub: '自定文字',
    series: '东门',
    pref: '不要谐音',
    photo: 'flatlay',
    location: '北侧入口',
    ink: 4,
    customPrompt: true,
    prompt: '手写描述',
  }
  const migrated = studio.currentPack(old, b, m)
  assert.equal(migrated.form, 'venue')
  assert.equal(migrated.photo, 'auto')
  assert.equal(old.photo, 'flatlay')
  for (const key of ['name', 'sub', 'series', 'pref', 'location', 'ink', 'prompt', 'customPrompt'])
    assert.equal(migrated[key], old[key])
  const service = studio.currentPack({ ...migrated, form: 'service' }, b, m)
  assert.equal(service.form, 'service')
  assert.match(studio.packText(service, b, m), /手写描述/)
  assert.match(studio.packPrompt(service, m, b), /服务流程/)
  assert.match(studio.packPrompt(service, m, b), /北侧入口/)
  assert.notEqual(studio.artVersion(migrated, b, '04D', m), studio.artVersion(service, b, '04D', m))
  for (const update of [{ plan: '改成两条动线' }, { methods: [{ id: '04D' }] }])
    assert.notEqual(
      studio.artVersion(migrated, b, '04D', m),
      studio.artVersion(migrated, b, '04D', { ...m, ...update }),
    )
})
test('实物商品保留包装选项、摄影方向和默认方案', () => {
  for (const [q, form, photo] of [
    ['咖啡', 'box', 'flatlay'],
    ['护手霜', 'tube', 'garden'],
    ['零食', 'pouch', 'flatlay'],
    ['香水', 'bottle', 'garden'],
  ]) {
    const b = studio.identify(q)
    const p = studio.defaultPack(b, m)
    assert.equal(studio.studioTitle(b), '品牌包装')
    assert.equal(p.form, form)
    assert.equal(studio.activeLook(p, b), photo)
    assert.equal(p.frame, 'portrait')
    assert.ok('hero' in studio.studioPhotos(p, b))
    assert.ok('pouch' in studio.studioForms(b))
    if (q === '咖啡') assert.equal(p.name, '匀滴')
  }
})
test('摄影按当前对象生成，导出也使用同一份镜头、光线和材质要求', () => {
  for (const [name, look, words] of [
    ['蓝牙音箱', 'object', ['85mm', '暖铜', '微距', '接触阴影', '接缝']],
    ['猫粮', 'sky', ['蓝天', '仰拍', '热封', '褶皱', '短斜影']],
    ['西柚汁', 'flatlay', ['90度', '棉质网袋', '鲜果', '折射']],
    ['沐浴露', 'garden', ['花园', '侧逆光', '水珠', '纸张保持干燥']],
  ]) {
    const b = studio.identify(name)
    const p = studio.defaultPack(b, m)
    const prompt = studio.packPrompt(p, m, b)
    assert.equal(studio.activeLook(p, b), look)
    for (const word of words) assert.ok(prompt.includes(word), name + word)
    assert.ok(prompt.includes(name))
    assert.ok(studio.packText(p, b, m).includes(prompt))
    assert.doesNotMatch(prompt, /S E R I E S|undefined|NaN/)
    assert.match(studio.packPrompt({ ...p, location: '定制地点' }, m, b), /定制地点/)
  }
})
test('实景、示意与原生界面使用各自构图和交付物', () => {
  for (const [q, look, match] of [
    ['零食超市', 'panorama', /24mm[\s\S]*接触阴影[\s\S]*货架/],
    ['上门清洁', 'encounter', /50mm[\s\S]*交接|单一瞬间/],
    ['门店预约小程序', 'interface', /数字应用界面/],
    ['在线课程', 'editorial', /篇章/],
    ['旅游播客', 'editorial', /播放进度/],
    ['自然纪录片', 'editorial', /播放进度/],
    ['插画录播课', 'editorial', /播放进度/],
    ['视频剪辑电子书', 'editorial', /章节索引/],
    ['露天音乐节', 'live', /现场照片/],
    ['门店整体方案', 'delivery', /交付说明图/],
  ]) {
    const b = studio.identify(q)
    const p = studio.defaultPack(b, m)
    assert.ok(p.form in studio.studioForms(b))
    assert.equal(studio.activeLook(p, b), look)
    const prompt = studio.packPrompt(p, m, b)
    assert.match(prompt, match)
    assert.doesNotMatch(prompt, forbidden)
    assert.doesNotMatch(prompt, /undefined|NaN|S E R I E S/)
    assert.ok(studio.packText(p, b, m).includes(prompt))
    for (const photo of Object.keys(studio.studioPhotos(p, b)))
      assert.ok(studio.packPrompt({ ...p, photo }, m, b).includes(m.plan))
  }
})
test('设备、家居与服装优先展示产品，手动选择包装时遵守当前形式', () => {
  for (const q of ['蓝牙音箱', '咖啡机', '背包', '衬衫', '保温杯', '餐桌', '电动牙刷']) {
    const b = studio.identify(q)
    const p = studio.defaultPack(b, m)
    assert.equal(p.form, 'product', q)
    const body = studio.packPrompt(p, m, b)
    assert.match(body, /成品本体|产品本体/)
    assert.doesNotMatch(body, /以纸盒|手提袋|棉质网袋|食品切面/)
    const manual = { ...p, form: 'box' }
    const pkg = studio.packPrompt(manual, m, b)
    assert.match(pkg, /以纸盒为品牌载体/)
    assert.doesNotMatch(pkg, /成品本体|产品本体|省略外包装/)
    assert.equal(studio.currentPack(manual, b, m).form, 'box')
  }
})
test('手选界面跟随当前表现形式，修复不兼容的旧档摄影方式时不改原始记录', () => {
  const b = studio.identify('蓝牙音箱')
  const old = {
    ...studio.defaultPack(b, m),
    form: 'app',
    photo: 'hero',
    customPrompt: true,
    prompt: '手动改写',
    location: '屏幕中间',
  }
  const current = studio.currentPack(old, b, m)
  assert.equal(current.form, 'app')
  assert.equal(current.photo, 'auto')
  assert.equal(old.photo, 'hero')
  assert.equal(current.location, old.location)
  assert.equal(studio.activeLook(current, b), 'interface')
  assert.match(studio.packText(current, b, m), /手动改写/)
  const prompt = studio.packPrompt(current, m, b)
  assert.match(prompt, /应用界面/)
  assert.doesNotMatch(prompt, /成品本体|摄影方向|棚拍|纸盒/)
})
test('香水、猫粮与奶茶沿用所选容器，不额外要求其它容器', () => {
  for (const [q, form, word] of [
    ['香水', 'bottle', '瓶肩'],
    ['猫粮', 'pouch', '热封'],
    ['奶茶', 'cup', '饮品杯壁'],
  ]) {
    const b = studio.identify(q),
      p = studio.defaultPack(b, m)
    assert.equal(p.form, form)
    const prompt = studio.packPrompt(p, m, b)
    assert.ok(prompt.includes(word), q)
    assert.doesNotMatch(prompt, /纸盒|产品本体/)
  }
})
test('用户手写摄影说明时也隔离实物方案版本与方法组合', () => {
  const b = studio.identify('咖啡机')
  const p = { ...studio.defaultPack(b, m), customPrompt: true, prompt: '不变的手写提示' }
  const version = (methods) => studio.artVersion(p, b, '10A', { ...m, methods })
  assert.notEqual(version(['10A', '06D']), version(['10A', '07D']))
  assert.equal(version(['10A']), version([{ id: '10A' }]))
})
test('空间品牌主图把材质、光线与动线放在一起，其他视图保持各自用途', () => {
  const brief = studio.identify('生鲜超市')
  const draft = studio.defaultPack(brief, m)
  const photo = (patch = {}, model = m) => studio.packPrompt({ ...draft, ...patch }, model, brief)
  assert.equal(studio.activeLook(draft, brief), 'interior')
  const body = photo()
  assert.match(body, /品牌广告实景摄影/)
  for (const detail of ['通道', '冷柜', '叶脉', '果皮', '收银区', '不锈钢', '接触阴影', m.plan])
    assert.ok(body.includes(detail), detail)
  assert.doesNotMatch(body, /门框|空间设计效果图|整间店|单品摄影|包装设计/)
  assert.match(photo({ location: '夜间营业，店内无窗' }), /主灯/)
  assert.doesNotMatch(photo({ location: '夜间营业，店内无窗' }), /清晨日光/)
  assert.match(photo({ photo: 'panorama' }), /入口.*24mm/)
  assert.match(photo({ photo: 'entrance' }), /场地外围/)
  for (const form of ['app', 'floor', 'service']) assert.doesNotMatch(photo({ form }), /果皮|薄叶|高窗|釉砖/)
  const layered = { ...m, methods: [{ id: '09D' }, { id: '06D' }] }
  for (const form of ['venue', 'floor']) {
    const s = photo({ form }, layered)
    assert.match(s, /早餐快选、下班做饭、周末备菜/)
    assert.doesNotMatch(s, /时令鲜果、应季蔬菜、当日精选/)
  }
})
test('水果、蔬菜、其他场所的品牌主图不互相借商品', () => {
  for (const [q, yes, no] of [
    ['水果店', /青梨/, /叶菜|菌菇/],
    ['蔬菜店', /菌菇/, /柑橘|西柚/],
    ['书店', /正在使用/, /叶菜|青梨|果皮|冷柜/],
    ['健身房', /接缝/, /货架|鲜货|收银区/],
  ]) {
    const b = studio.identify(q)
    const s = studio.packPrompt({ ...studio.defaultPack(b, m), photo: 'interior' }, m, b)
    assert.match(s, yes)
    assert.doesNotMatch(s, no)
  }
})
