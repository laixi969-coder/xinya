const packForms = {
  product: '产品本体',
  box: '纸盒',
  pouch: '自立袋',
  bottle: '圆肩瓶',
  can: '易拉罐',
  cup: '饮品杯',
  tube: '软管',
  bag: '手提袋',
  card: '服务卡套',
  venue: '空间全景',
  floor: '平面动线图',
  service: '服务流程',
  app: '应用界面',
  content: '封面与章节',
  event: '活动现场',
  solution: '交付方案图',
}
const inks = [
  ['群青与晴空', '#1a34ad', '#a1c6ff', '#ffffff', '#ff683d'],
  ['珊瑚与樱桃', '#ed5239', '#ffadab', '#331126', '#fff4ed'],
  ['炭黑与银灰', '#272832', '#bac4d0', '#ffffff', '#e3ff70'],
  ['葡萄与紫藤', '#422267', '#c4a9fa', '#ffffff', '#ffbca4'],
  ['雪白与钴蓝', '#fafaff', '#b0d6fa', '#0a217b', '#0e4ee9'],
  ['酒红与粉雾', '#831939', '#fda2ad', '#fff6fa', '#ffd5ce'],
  ['暖铜与琥珀', '#8b451f', '#f1c28e', '#fff7ea', '#ffc358'],
  ['森林与苔绿', '#174f40', '#a0ceae', '#f6ffee', '#e3e878'],
]
const packStyle = { rings: '涟漪曲线', slope: '几何叠色', petals: '花瓣放射' }
// Unrecognised products get a material/identity board, never an invented enclosure.
function productShape(q) {
  const shapes = {
    speaker: /音箱|音响|扬声器|speaker/i,
    headphones: /头戴.*耳机|headphones/i,
    earbuds: /耳机|airpods/i,
    brush: /牙刷/,
    lipstick: /口红/,
    coffee: /咖啡机/,
    screen: /手机$|阅读器|平板电脑|学习机/,
    shirt: /衬衫|上衣|服装|卫衣|短袖|体恤|T恤|外套|球衣/i,
    shoe: /运动鞋|跑鞋|板鞋|球鞋/,
    backpack: /背包|书包/,
    flask: /保温杯|保温壶|水瓶|水壶/,
    mug: /杯子|水杯|马克杯|咖啡杯/,
    desk: /书桌|餐桌|办公桌|茶几|桌子/,
    cushion: /枕头|抱枕|坐垫|靠垫/,
    tray: /收纳盒|收纳箱|猫砂盆|保鲜盒/,
  }
  return Object.keys(shapes).find((key) => shapes[key].test(q)) || ''
}
function packSvg(p) {
  const [_, ink, light, fg, accent] = inks[p.ink],
    form = p.form
  const escapeText = (t) => safe(String(t || '').replace(/[\u0000-\u001f]/g, ' '))
  const field = (
    x,
    y,
    str,
    size,
    max,
    fill = fg,
    weight = 500,
    font = 'Arial, PingFang SC, sans-serif',
    align = 'middle',
  ) => {
    const n = Array.from(str).reduce((z, c) => z + (/[^\x00-\xff]/.test(c) ? 1 : 0.61), 0)
    return `<text x="${x}" y="${y}" font-family="${font}" font-weight="${weight}" fill="${fill}" font-size="${Math.min(size, max / Math.max(0.1, n)).toFixed(2)}" text-anchor="${align}">${escapeText(str)}</text>`
  }
  const path = (d, color, more = '') => `<path d="${d}" fill="${color}" ${more}/>`,
    box = (x, y, w, h, color, r = 0) =>
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${color}"/>`,
    oval = (x, y, rx, ry, col) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${col}"/>`
  const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('')
  const gradient = (id, steps, vert = false) =>
    `<linearGradient id="${id}" x2="${vert ? 0 : 1}" y2="${vert ? 1 : 0}">${steps.map(([pos, col, o]) => `<stop offset="${pos}" stop-color="${col}" stop-opacity="${o ?? 1}"/>`).join('')}</linearGradient>`
  const defs =
    gradient(
      'bg',
      [
        [0, '#e2e6ef'],
        [0.46, '#f5f6fa'],
        [1, '#dadee8'],
      ],
      true,
    ) +
    gradient('foil', [
      [0, '#071330', 0.36],
      [0.04, '#030515', 0.11],
      [0.19, '#fff', 0.21],
      [0.36, '#fff', 0.04],
      [0.76, '#151326', 0.02],
      [0.95, '#0c1026', 0.28],
      [1, '#fff', 0.22],
    ]) +
    gradient('metal', [
      [0, '#647080'],
      [0.12, '#e9edf4'],
      [0.4, '#acb2bd'],
      [0.73, '#e2e6f2'],
      [0.94, '#777986'],
      [1, '#c5cad0'],
    ]) +
    gradient(
      'paper',
      [
        [0, '#fff', 0.12],
        [0.55, '#fff', 0],
        [1, '#030822', 0.08],
      ],
      true,
    ) +
    gradient('shade', [
      [0, '#111933', 0.16],
      [1, '#0f1838', 0.35],
    ])
  const mark =
    p.style === 'petals'
      ? `<g transform="translate(203 348)">${repeat(14, (i) => `<ellipse cy="-111" rx="30" ry="112" transform="rotate(${(i * 360) / 14})" fill="${i % 3 === 1 ? accent : light}"/>`)}${oval(0, 0, 54, 54, ink)}${oval(0, 0, 33, 33, fg)}</g>`
      : p.style === 'slope'
        ? oval(287, 301, 75, 75, accent) +
          path('M-15 446 Q30 167 212 340 T420 254 V511 H-15Z', light) +
          path('M-15 420 Q121 467 236 374 T424 382 V510 H-15Z', fg) +
          path('M-15 456 Q200 383 240 449 T420 405 V520 H-10Z', accent)
        : oval(280, 293, 68, 68, accent) +
          repeat(16, (i) =>
            path(
              `M-10 ${242 + 14 * i} Q70 ${202 + 10 * i} 169 ${318 + 10 * i} T420 ${228 + 17 * i}`,
              'none',
              `stroke="${i > 10 ? fg : light}" stroke-width="${5 + i * 0.26}"`,
            ),
          )
  const title = p.name || '品牌名',
    label = p.label || '产品名称'
  if (form === 'floor') return floorSvg(p, { ink, fg, box, field, path, repeat, title, label })
  if (['product', 'venue', 'service', 'app', 'content', 'event', 'solution'].includes(form))
    return experienceSvg(p, {
      ink,
      light,
      fg,
      accent,
      box,
      field,
      path,
      oval,
      repeat,
      gradient,
      title,
      label,
    })
  const print = `<g>${box(0, 0, 400, 600, ink)}
 ${field(31, 51, p.series || '01 / EDITION', 17, 255, fg, 600, 'Arial, PingFang SC, sans-serif', 'start')}
 ${repeat(3, (i) => box(321 + 16 * i, 27 + 6 * (i % 2), 12, 22 - 6 * (i % 2), i === 1 ? accent : fg, 6))}
 ${box(30, 69, 340, 1.5, fg)}
 ${field(200, 174, title, 86, 338, fg, 800, p.style === 'petals' ? 'Songti SC,serif' : 'Arial,PingFang SC,sans-serif')}
 <g clip-path="url(#band)">${mark}</g>
 ${field(200, 533, label, 32, 342, fg, 620)}
 ${field(200, 572, p.sub, 18, 342, fg, 450)}${box(0, 0, 400, 600, 'url(#paper)')}</g>`
  const artwork = (x, y, w, h) =>
    `<g transform="translate(${x} ${y}) scale(${w / 400} ${h / 600})">${print}</g>`
  let body = '',
    shadow = 260,
    ground = 842
  if (form === 'box') {
    body = `<g transform="translate(346 152)">
 ${path('M0 0 L93 -38 L510 -15 L424 23 Z', light)}
 ${path('M424 23 L510 -15 V620 L424 680Z', ink)}${path('M424 23 L510 -15 V620 L424 680Z', 'url(#shade)')}
 <g transform="matrix(1.06 .0575 0 1.095 0 0)">${print}</g>
 <g transform="matrix(.89 -.47 0 1 441 64)">${field(28, 30, title, 21, 64)}${repeat(6, (i) => box(0, 60 + i * 9, 55 - (i % 3) * 6, 2, fg))}${repeat(23, (i) => box(3 + i * 2.5, 508, 1 + (i % 2) * 0.6, i % 7 === 2 ? 37 : 32, fg))}</g>
 ${path('M424 24V679', 'none', 'stroke="#fff" stroke-width="2" opacity=".4"')}</g>`
    ground = 824
  } else if (form === 'pouch') {
    const bag =
      'M348 119 Q598 131 852 119 L851 174 Q834 183 851 191 L843 253 Q846 302 860 710 L868 811 Q616 870 332 811 L340 710 Q354 300 357 253 L349 191 Q366 183 349 174 Z'
    body = `<clipPath id="skin">${path(bag, 'black')}</clipPath><g clip-path="url(#skin)">${path(bag, ink)}${artwork(343, 205, 514, 598)}
  ${repeat(5, (i) => box(345, 140 + i * 6, 508, 2, light))}${box(345, 191, 508, 4, light)}
  ${path(bag, 'url(#foil)')}${path('M349 208 L390 304 L359 627 L403 790 L337 675 Z M848 176 L811 332 L857 778 L840 465Z', '#fff', 'opacity=".09"')}
  ${path('M339 812 Q556 749 865 806 L901 870 H299Z', '#080915', 'opacity=".11"')}</g>`
  } else if (form === 'cup') {
    const shape = 'M362 242H838L785 802Q599 840 415 802Z'
    body =
      box(647, 72, 32, 197, light, 8) +
      oval(663, 77, 14, 4, ink) +
      '<clipPath id="skin">' +
      path(shape, 'black') +
      '</clipPath><g clip-path="url(#skin)">' +
      artwork(367, 241, 466, 599) +
      path(shape, 'url(#foil)') +
      '</g>' +
      box(345, 223, 510, 31, ink, 12) +
      box(345, 223, 510, 31, 'url(#foil)', 12) +
      oval(600, 221, 252, 13, light)
    ground = 821
  } else if (form === 'can' || form === 'bottle') {
    const bottle = form === 'bottle',
      w = bottle ? 329 : 365,
      x = 600 - w / 2,
      y = bottle ? 301 : 180,
      h = 790 - y
    shadow = w * 0.6
    const top = bottle
      ? path(
          `M${x} 312 Q${x} 250 510 227 Q536 221 536 188 H664 Q664 222 690 227 Q${x + w} 250 ${x + w} 312 Z`,
          light,
        ) +
        box(521, 92, 158, 110, ink, 15) +
        box(522, 93, 156, 110, 'url(#foil)', 15) +
        repeat(25, (i) => box(527 + i * 6, 107, 1, 81, light))
      : path('M418 185 L442 127 H758 L782 185Z', 'url(#metal)') +
        oval(600, 125, 165, 19, '#c0c4cd') +
        oval(600, 122, 162, 17, '#f9fbff') +
        oval(600, 121, 149, 13, '#9297a3') +
        oval(599, 124, 38, 7, '#c8ced4')
    body =
      top +
      box(x, y - 5, w, h + 41, bottle ? light : 'url(#metal)', 20) +
      oval(600, 821, w * 0.455, 16, bottle ? light : '#999ca6') +
      artwork(x, y, w, h) +
      box(x, y, w, h + 39, 'url(#foil)', 9) +
      oval(600, 790, w / 2, 13, ink) +
      oval(600, 790, w / 2, 13, 'url(#foil)') +
      box(x, y, w, h + 6, 'url(#foil)', 2)
  } else if (form === 'tube') {
    const shape = 'M399 113 H801 L731 707 Q602 782 469 707Z'
    shadow = 157
    body =
      box(470, 683, 260, 151, light, 24) +
      box(470, 684, 260, 151, 'url(#foil)', 24) +
      box(472, 792, 256, 2, '#8f9bab') +
      `<clipPath id="skin">${path(shape, 'black')}</clipPath><g clip-path="url(#skin)">${path(shape, ink)}${artwork(446, 163, 308, 524)}${path(shape, 'url(#foil)')}${repeat(61, (i) => box(406 + i * 6.4, 118, 1.6, 21, light))}</g>`
  } else if (form === 'bag') {
    body =
      path('M314 275 H875 L946 243 L932 793 L873 839 H314Z', ink) +
      path('M875 275 L946 243 L932 793 L873 839Z', 'url(#shade)') +
      path('M314 275 L385 243 H946 L875 275Z', '#262830') +
      path('M455 317 C457 13 731 13 730 317', 'none', `stroke="${ink}" stroke-width="17"`) +
      artwork(314, 275, 561, 563) +
      oval(455, 310, 9, 9, light) +
      oval(730, 310, 9, 9, light)
    shadow = 321
  } else {
    body = `<g transform="rotate(-9 600 500)">${box(278, 309, 682, 411, light, 15)}${artwork(201, 249, 677, 449)}${box(876, 250, 5, 448, 'url(#shade)', 3)}</g>`
    ground = 766
    shadow = 358
  }
  return `<svg width="1200" height="960" viewBox="0 0 1200 960" xmlns="http://www.w3.org/2000/svg"><defs>${defs}<clipPath id="band"><rect y="218" width="400" height="256"/></clipPath><filter id="soft" x="-60%" y="-120%" width="220%" height="340%"><feGaussianBlur stdDeviation="19"/></filter></defs>${box(0, 0, 1200, 960, 'url(#bg)')}<g filter="url(#soft)" opacity=".24">${oval(654, ground + 3, shadow * 1.38, 28, '#334166')}${oval(600, ground, shadow, 19, '#142541')}</g>${body}</svg>`
}
async function previewCanvas(p, w) {
  const im = new Image()
  im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(packSvg(p))
  await im.decode()
  const c = document.createElement('canvas')
  c.width = w
  c.height = w * 0.8
  c.getContext('2d').drawImage(im, 0, 0, c.width, c.height)
  return c
}
async function savePreview(p) {
  const c = await previewCanvas(p, 2400)
  const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/png'))
  if (!blob) throw Error('预览导出失败')
  const uri = URL.createObjectURL(blob)
  artDownload(uri, p.name + '-' + packForms[p.form] + '-设计预览.png')
  setTimeout(() => URL.revokeObjectURL(uri), 4000)
}

// The default plan title includes the subject already printed on the first line.
function previewSubtitle(p, fallback) {
  if (p.sub) return p.sub
  const { q = '', title = '' } = p.context || {}
  const focus = title.startsWith(q + ' · ') ? title.slice(q.length + 3) : title
  return (
    [focus, q, fallback].find((line) => line && line !== p.label && line !== p.name && line !== p.series) ||
    ''
  )
}
// Reuse one set of zones for the perspective, plan and image brief.
function spaceDesign(q, themed = false) {
  if (isStudySpace(q))
    return { kind: 'study', areas: ['静音区', '讨论区', '休息区'], service: '座位登记' }
  const place = { q, t: 'venue' }
  const retail = isRetailSpace(place)
  const fresh = freshRetail(place)
  if (fresh) {
    const fruitOnly = /水果|鲜果/.test(q)
    const vegOnly = !fruitOnly && /蔬菜店|蔬菜市场|蔬菜专柜/.test(q)
    return {
      retail,
      library: false,
      food: false,
      sport: false,
      fresh: true,
      fruitOnly,
      vegOnly,
      kind: 'fruit',
      areas: themed
        ? fresh
        : vegOnly
          ? ['新鲜叶菜', '瓜果根茎', '菌菇香料']
          : ['时令鲜果', fruitOnly ? '果切区' : '应季蔬菜', '当日精选'],
      west: '称重区',
      east: '挑选区',
    }
  }
  const library = !retail && /图书|阅览|书房/.test(q)
  const food = !retail && /咖啡|茶饮|餐厅|餐饮|食堂|烘焙|面馆|饭店|酒吧|奶茶/.test(q)
  const sport = !retail && /健身|运动|瑜伽|体育|球馆/.test(q)
  const catalog = [
    [/服装|服饰|衣服|时装/, 'shirt', '上装 下装 配饰 试衣区 新款展示'],
    [/药店|药房/, 'box', '药品咨询 分类陈列 护理用品 咨询台 取药区'],
    [/书店/, 'book', '文学 人文社科 少儿读物 新书推荐 主题书架'],
    [/文具/, 'box', '书写工具 纸品 办公用品 试写区 新品展示'],
    [/化妆品|美妆/, 'bottle', '护肤 彩妆 洗护 试用区 新品展示'],
    [/零食|薯片|糖果|坚果|食品|量贩/, 'snack', '膨化零食 饼干烘焙 糖果巧克力 坚果果干 冷藏饮品'],
  ]
  const [_, kind, zones] = retail
    ? catalog.find(([re]) => re.test(q)) || [null, 'box', '日常精选 主题陈列 新品推荐 热门商品 分类选购']
    : [
        null,
        library ? 'book' : '',
        library
          ? '馆藏书架 自习区 共读区'
          : food
            ? '点单区 制作区 座席区'
            : sport
              ? '热身区 训练区 拉伸区'
              : /医院|门诊|诊所/.test(q)
                ? '登记区 候诊区 诊室'
                : /酒店|民宿/.test(q)
                  ? '前台 等候区 客房区'
                  : '接待区 主要活动区 休息区',
      ]
  const [a, b, c, west, east] = zones.split(' ')
  return { retail, fresh: false, library, food, sport, kind, areas: [a, b, c], west, east }
}
function serviceDesign(q) {
  const services = [
    [/订阅|包月/, 'subscription', '订阅管理', '选择周期，确认续订或暂停'],
    [/陪诊|陪护|就医/, 'escort', '陪同就诊', '核对就诊安排与会合地点'],
    [/远程|在线|线上|视频咨询/, 'online', '远程沟通', '在线核对问题与下一步'],
    [/维修|修理|安装|售后|检修|修复/, 'repair', '故障诊断', '核对故障与报价后再处理'],
    [/快递|跑腿|配送|搬家|送货|物流|外卖/, 'delivery', '揽收配送', '交接物品，跟踪运送状态'],
    [/家政|保洁|清洁|整理|收纳|小时工/, 'home', '上门清洁', '按清单清洁，记录重点区域'],
    [/宠物|遛狗|洗护犬|寄养/, 'pet', '宠物照护', '核对照护要求，记录服务过程'],
    [/教育|辅导|课程|培训|课堂/, 'teach', '现场辅导', '完成练习，记录需要再讲的内容'],
  ]
  const [, kind, topic, detail] = services.find(([re]) => re.test(q)) || [
    null,
    '',
    '现场服务',
    '双方核对服务范围与进度',
  ]
  return { kind, topic, detail }
}
// Shared drawing primitives for experience scenes.
function experienceSvg(
  p,
  { ink, light, fg, accent, box, field, path, oval, repeat, gradient, title, label },
) {
  const c = p.context || {}
  const q = c.q || p.sub || label
  const text = [c.plan, c.goal, c.scene, label, p.sub].filter(Boolean).join(' ')
  const methods = (c.methods || []).map((m) => String(typeof m === 'string' ? m : m?.id || ''))
  const rows = methods.map((id) => Number(id?.slice(0, 2)))
  const has = (re, ...indices) => re.test(text) || indices.some((i) => rows.includes(i))
  const dark = '#223147',
    chalk = '#fffdf5',
    warm = '#c78d5c',
    leaf = '#398578'
  const wallInk = p.ink === 4 ? fg : ink
  const group = (at, body, attrs = '') => `<g transform="${at}" ${attrs}>${body}</g>`
  const at = (x, y, body, s = 1) => group('translate(' + x + ' ' + y + ') scale(' + s + ')', body)
  const stroke = (d, color, w = 2, attrs = '') =>
    path(
      d,
      'none',
      `stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${attrs}`,
    )
  const left = (x, y, s, h, w, color = dark, weight = 600) =>
    field(x, y, s, h, w, color, weight, 'Arial,PingFang SC,sans-serif', 'start')
  const fade = (body, opacity) => '<g opacity="' + opacity + '">' + body + '</g>'
  const tone = (id, a, b) =>
    gradient(
      id,
      [
        [0, a],
        [1, b],
      ],
      true,
    )
  const defs =
    tone('sceneBg', '#e8e7e1', '#fbf9f4') +
    tone('ceiling', '#cec3ac', '#fff6df') +
    tone('floor', '#c9bda7', '#f9edda') +
    tone('counter', '#fff0ce', '#cd985f') +
    tone('window', '#aeccd7', '#f3f1d7') +
    tone('fabric', '#faf9ed', '#d6ddd7') +
    tone('plinth', '#515559', '#2c303b') +
    gradient('glass', [
      [0, '#fff', 0.45],
      [0.45, '#d8f0ff', 0.04],
      [1, '#65909a', 0.27],
    ]) +
    gradient('ambient', [
      [0, '#0b1430', 0.16],
      [0.5, '#fffffc', 0.04],
      [1, '#121324', 0.22],
    ]) +
    '<filter id="cast" x="-40%" width="180%" y="-160%" height="420%"><feGaussianBlur stdDeviation="8"/></filter>'
  const shadow = (x, y, rx, ry) => fade(oval(x, y, rx, ry, '#4b372e'), 0.18)
  const logo =
    p.style === 'petals'
      ? repeat(8, (i) => group('rotate(' + i * 45 + ')', oval(0, -15, 7, 13, i % 2 ? fg : light))) +
        oval(0, 0, 7, 7, accent)
      : p.style === 'slope'
        ? path('M-30 19L-8 -25H8L-14 19Z', fg) + path('M-6 19L16 -25L31 19Z', accent)
        : repeat(3, (i) =>
            stroke(
              'M' + (-26 + 9 * i) + ' 17q0 -38 ' + (48 - 9 * i) + ' -38',
              i === 1 ? accent : fg,
              5,
              'transform="translate(0 ' + (8 * i - 5) + ')"',
            ),
          )
  const header = (y, h, fallback) =>
    box(0, y, 1200, h, ink) +
    at(84, y + h / 2, logo, 1.16) +
    left(142, y + h * 0.65, title, 62, 400, fg, 800) +
    fade(box(604, y + h * 0.22, 2, h * 0.56, fg), 0.3) +
    left(646, y + h * 0.43, label, 32, 493, fg, 650) +
    left(646, y + h * 0.73, previewSubtitle(p, fallback), 22, 490, fg, 500)
  // Figures face right in local coordinates. Their feet sit on the supplied floor point.
  function person(x, y, s, kind, coat, reverse = false, action = 'stand') {
    const long = kind % 2 === 1,
      uniform = kind === 2
    const skin = ['#dfa37a', '#f2bf97', '#e8b085', '#af765c'][kind % 4]
    const pants = uniform ? '#202f42' : long ? '#3e5568' : '#303649'
    const run = action === 'run'
    const walk = action === 'basket' || action === 'walk'
    const far = walk ? -44 : -18
    const near = walk ? 29 : 15
    const hair = kind === 3 ? '#643b2a' : '#2e2931'
    const sleeve = uniform ? chalk : coat
    const fore = run
      ? 'M-10 -191L-61 -169L-46 -124'
      : action === 'phone'
        ? 'M-8 -184Q-8 -158 4 -147L49 -182'
        : action === 'basket'
          ? 'M-8 -182Q-10 -153 4 -136L29 -108'
          : action === 'stand'
            ? 'M-10 -189 Q-15 -158 -6 -117'
            : 'M-10 -184L2 -152L58 -162'
    const hand = run
      ? [-46, -124]
      : action === 'phone'
        ? [49, -182]
        : action === 'basket'
          ? [29, -108]
          : action === 'stand'
            ? [-6, -117]
            : [58, -162]
    const shoe = (x, y) =>
      at(x, y, path('M-8 -8H8L24 0Q26 4 20 5H-10Z', '#242d39') + box(-10, 3, 34, 4, '#f5eee0', 2))
    const legs = run
      ? stroke('M-12 -125L-28 -62L-85 -81', pants, 23) +
        group('translate(-87 -81) rotate(85)', shoe(0, 0)) +
        stroke('M4 -126L53 -86L23 -24', pants, 23) +
        group('translate(21 -22) rotate(28)', shoe(0, 0))
      : path(`M-20 -129H7L${far + 12} -10H${far - 9}L-17 -69Z`, pants) +
        fade(path(`M-20 -129H7L${far + 12} -10H${far - 9}L-17 -69Z`, '#091124'), 0.27) +
        path(`M-8 -123L20 -130L${near + 5} -67L${near + 10} -10H${near - 10}L-4 -61Z`, pants) +
        shoe(far, -5) +
        shoe(near, -5)
    const head =
      path('M-11 -247L-9 -219L10 -214L13 -228Z', skin) +
      path('M-17 -257Q-10 -281 12 -274Q25 -269 24 -252L28 -244L24 -243Q22 -225 8 -230L-12 -239Z', skin) +
      path(
        'M-18 -238Q-33 -265 -13 -277Q4 -290 24 -274L28 -264Q10 -266 4 -257L-2 -246L-6 -254L-10 -233Z',
        hair,
      ) +
      oval(-4, -247, 4, 6, skin) +
      oval(17, -253, 1.6, 2, dark) +
      stroke('M17 -238L21 -239', '#914f3a', 1.4) +
      (uniform
        ? path('M-24 -257Q-26 -285 8 -281Q20 -280 25 -261Z', wallInk) +
          path('M0 -263L40 -260L40 -257H0Z', wallInk)
        : '')
    const basket =
      action === 'basket'
        ? at(
            29,
            -106,
            stroke('M-24 19L0 0L26 19', dark, 3) +
              path('M-35 16H35L28 53H-28Z', '#e96b42') +
              box(-38, 15, 76, 6, '#af3e30', 2) +
              repeat(7, (i) => box(-24 + i * 7.6, 26, 4, 18, '#ffc7a0', 1)),
          )
        : ''
    return group(
      `translate(${x} ${y}) scale(${reverse ? -s : s} ${s})`,
      shadow(0, 0, 59, 9) +
        legs +
        (long ? path('M-20 -269Q-25 -236 -37 -218Q-19 -201 -3 -221L1 -247Z', hair) : '') +
        stroke(run ? 'M12 -205L48 -168L79 -209' : 'M12 -205Q27 -175 30 -153L44 -132', skin, 14) +
        stroke(run ? 'M12 -205L37 -179' : 'M12 -205L28 -168', sleeve, 21) +
        path('M-11 -224Q-28 -220 -28 -193L-30 -122Q-7 -114 26 -122L21 -177Q20 -219 8 -223Z', sleeve) +
        (uniform ? path('M-9 -222H-3L7 -197H21L29 -115H-12Z', wallInk) + box(6, -187, 14, 8, chalk, 1) : '') +
        fade(path('M-19 -211L-9 -157L-1 -118L-29 -123Z', '#172334'), 0.12) +
        head +
        (action === 'phone'
          ? group(
              'translate(52 -197) rotate(12)',
              box(-7, -12, 18, 33, dark, 3) + box(-5, -9, 13, 24, light, 2),
            )
          : '') +
        stroke(fore, skin, 14) +
        stroke(run ? 'M-15 -206L-34 -181' : 'M-13 -207L-11 -181', sleeve, 23) +
        fade(stroke('M-18 -197L-17 -176', '#1b1721', 4), 0.1) +
        basket +
        oval(...hand, 8, 8, skin),
    )
  }
  function plant(x, y, s = 1) {
    return at(
      x,
      y,
      shadow(0, 0, 43, 8) +
        repeat(8, (i) =>
          group(
            'translate(0 -45) rotate(' + (i % 2 ? -1 : 1) * (14 + 8 * i) + ')',
            path('M0 0Q-27 -61 0 -96Q25 -49 0 0', ['#4b846b', '#8ca877', '#397361', '#67984d'][i % 4]) +
              stroke('M0 0V-75', '#b4c589', 1),
          ),
        ) +
        path('M-32 -50H32L23 0H-23Z', 'url(#fabric)') +
        box(-34, -55, 68, 9, chalk, 3),
      s,
    )
  }
  function monitor(x, y, s = 1) {
    return at(
      x,
      y,
      oval(0, 0, 31, 5, dark) +
        box(-6, -26, 12, 24, dark) +
        box(-39, -66, 78, 52, dark, 5) +
        box(-34, -61, 68, 41, light, 3) +
        box(-27, -54, 36, 6, chalk) +
        repeat(3, (i) => box(-27, -42 + 6 * i, 40 - i * 6, 3, chalk)) +
        box(17, -48, 11, 17, wallInk, 2),
      s,
    )
  }
  function sofa(x, y, s, col) {
    return at(
      x,
      y,
      shadow(0, 0, 119, 14) +
        box(-89, -27, 10, 27, warm) +
        box(78, -27, 10, 27, warm) +
        box(-104, -114, 208, 77, col, 18) +
        fade(box(-104, -100, 208, 77, dark, 15), 0.12) +
        path('M-101 -70H101L119 -40H-119Z', col) +
        box(-117, -43, 234, 23, col, 5) +
        fade(box(-117, -43, 234, 23, dark, 5), 0.11) +
        box(-119, -83, 23, 61, col, 9) +
        box(96, -83, 23, 61, col, 9) +
        group('translate(-62 -87) rotate(-9)', box(-22, -18, 47, 41, chalk, 7)),
      s,
    )
  }
  function pendant(x, y, len, s = 1) {
    return at(
      x,
      y,
      stroke('M0 0V' + len, dark, 2) +
        oval(0, len + 16, 12, 12, '#fff9cd') +
        path(`M-33 ${len + 16}Q-26 ${len - 13} 0 ${len - 11}Q26 ${len - 13} 33 ${len + 16}Z`, wallInk) +
        oval(0, len + 16, 33, 5, '#ffe6a9'),
      s,
    )
  }
  const {
    retail,
    fresh,
    fruitOnly,
    vegOnly,
    library,
    food,
    sport,
    kind: stock,
    service: reception,
    areas,
    west,
    east,
  } = p.form === 'venue' ? spaceDesign(q, methods.includes('06D') || /场景分区/.test(c.plan)) : {}
  const quick = has(/快选|快取|即取|快线|便捷|赶时间/, 10, 13) || methods.includes('09D')
  const pickup = has(/取货|预订|预留|自提|交接/, 16) || methods.includes('10D')
  const taste = has(/试吃|试饮/)
  const assist = has(/自助结账|自助收银|扫码付|无人收银|无人店/)
  const supply = has(/错峰补货|补货作业|补货时段|仓储区|库存区/, 15)
  const guided = has(/导览|分区|路线|指引|动线/, 2, 9, 12)
  const oriented = has(/导视|价签|导航|看板/, 11)
  const scenes = has(/场景分区|按场景|追剧|野餐|夜宵|观影|办公室分享/, 6)
  const movie =
    /观影/.test(text) || (methods.length === 1 && methods[0] === '06D' && !/通勤随手吃/.test(text))
  const schedule = has(/分时|时段|高峰快选/, 2)
  const goods = [
    '#f3c342',
    '#de5437',
    '#f0db9e',
    '#9bb759',
    '#4e8fa2',
    '#f7a04a',
    '#9e4141',
    '#f7edc0',
    '#ce7947',
    '#6c9d8c',
    '#fbdf65',
    '#f08177',
    wallInk,
  ]
  function produce(radius, variant) {
    if (!fruitOnly && (variant === 1 || (vegOnly && variant === 2)))
      return (
        oval(-radius * 0.42, -radius, radius * 0.56, radius, '#417044') +
        oval(radius * 0.42, -radius, radius * 0.56, radius, '#63913f') +
        oval(0, -radius * 0.8, radius * 0.49, radius * 0.8, '#98b94d')
      )
    return (
      oval(0, -radius, radius, radius, ['#ce5335', '#91b643', '#f49a24'][variant]) +
      oval(-radius * 0.34, -radius * 1.47, radius * 0.22, radius * 0.13, '#fed899') +
      oval(radius * 0.33, -2 * radius, radius * 0.39, radius * 0.19, leaf)
    )
  }
  // Project a bay between two depth stations. Shelf edges and the feet of every
  // product share the same vanishing point, including the return sides.
  function bay(x1, x2, y1, y2, h1, h2, n, cols, seed, kind = 'snack') {
    if (stock && stock !== 'snack') kind = stock
    if (kind === 'shirt') {
      n = Math.max(1, Math.floor(n / 3))
      cols = Math.max(3, Math.ceil(cols / 4))
    }
    const Y = (t, u) => y1 + (y2 - y1) * t - (h1 + (h2 - h1) * t) * u
    const strip = (u, v, col) => path(`M${x1} ${Y(0, u)}L${x2} ${Y(1, u)}V${Y(1, v)}L${x1} ${Y(0, v)}Z`, col)
    const w = (x2 - x1) / cols
    const book = kind === 'book',
      bottle = kind === 'bottle'
    return (
      strip(0, 1, book ? '#7f6046' : fresh ? '#6b573e' : '#504636') +
      repeat(n, (i) => {
        const base = i / n
        return (
          strip(base, base + 0.16 / n, fresh ? '#a0784b' : '#353d45') +
          repeat(cols, (j) => {
            const t = (j + 0.5) / cols,
              x = x1 + w * (j + 0.5),
              k = seed * 3 + Math.floor(j / (book ? 1 : 3)) * 7 + i * 5 + Math.floor(i / 2)
            const col = goods[k % goods.length],
              h = ((h1 + (h2 - h1) * t) / n) * (0.68 + (k % 5) * 0.035)
            const bottom = Y(t, base + 0.12 / n)
            const ink2 = k % 3 ? '#fff8df' : '#fff6ea'
            const a = Number((w * 0.44).toFixed(3)),
              b = Number(h.toFixed(2))
            if (kind === 'fruit') {
              // Two offset rows in shallow crates, leaving gaps where produce has been picked.
              const variant = (i + seed + Math.floor(j / 5)) % 3
              const radius = Math.min(a, b / 3.8)
              return at(
                x.toFixed(1),
                bottom.toFixed(1),
                ((j + seed + 2 * i) % 7 && j + 1 < cols
                  ? at(radius * 0.76, -radius * 1.4, produce(radius, variant))
                  : '') + produce(radius * (0.94 + (j % 3) / 20), variant),
              )
            }
            const shape =
              kind === 'shirt'
                ? group(
                    'scale(' + a / 12 + ' ' + b / 24 + ')',
                    path('M-4 -24L-12 -19V-12L-7 -14V0H7V-14L12 -12V-19L4 -24Q0 -18 -4 -24', col) +
                      stroke('M-5 -24L0 -28L5 -24', chalk, 1),
                  )
                : kind === 'box'
                  ? box(-a, -b, 2 * a, b, ink2, 1) + box(-a, -b * 0.72, 2 * a, b * 0.28, col)
                  : book
                    ? box(-a, -b, a * 2, b, col, 0.7) + box(-a * 0.7, -b * 0.76, a * 1.4, b * 0.06, ink2)
                    : bottle
                      ? box(-a * 0.47, -b, a * 0.94, b * 0.25, col, 1) +
                        box(-a * 0.85, -b * 0.85, 1.7 * a, b * 0.85, col, 3) +
                        box(-a * 0.8, -b * 0.6, a * 1.6, b * 0.34, ink2, 2)
                      : path(
                          `M${-a} 0l${a * 0.13} ${-b * 0.25}L${-a} ${-b}H${a}L${a * 0.92} ${-b * 0.48}L${a} 0Z`,
                          col,
                        ) +
                        oval(0, -b * 0.48, a * 0.73, b * 0.19, ink2) +
                        box(-a * 0.7, -b * 0.84, a * 1.4, 1.5, k % 2 ? '#bd5934' : '#fff2b2')
            return at(x.toFixed(1), bottom.toFixed(1), shape)
          }) +
          strip(base, base + 0.105 / n, book || fresh ? '#cd9d73' : '#fff7e5') +
          (!book
            ? repeat(Math.floor(cols / 3), (j) => {
                const t = (j * 3 + 1) / cols
                return box(x1 + t * (x2 - x1), Y(t, base) - 2, w * 1.25, 4, '#f6bc4c')
              })
            : '')
        )
      }) +
      strip(0.99, 1.015, book ? warm : chalk) +
      stroke(`M${x1} ${y1}v${-h1}M${x2} ${y2}v${-h2}`, book ? '#b88963' : '#fff5df', 4)
    )
  }
  function room() {
    const study = stock === 'study'
    const key = retail && !library
    const snack = stock === 'snack'
    const double = has(/慢逛|双动线|快慢|分流/, 9)
    const routes = double || quick
    const shop = key || library
    const signs = key
      ? [
          schedule ? '分时快选' : quick ? '快选区' : taste ? '试吃区' : '人气推荐',
          ...(snack && scenes
            ? [movie ? '观影' : '通勤随手吃', '办公室分享', movie ? '聚会' : '周末聚会']
            : areas),
        ]
      : library
        ? ['新书推荐', '文学', '人文社科', '借阅区']
        : food
          ? ['点单', '制作', '取餐', '座席']
          : sport
            ? ['热身', '训练', '拉伸', '补给']
            : [study ? '空座导引' : '咨询', ...areas]
    const noun = reception || (key
      ? assist
        ? '自助结账'
        : '收银结账'
      : library
        ? pickup
          ? '预约取书'
          : '借还服务'
        : food
          ? '点单取餐'
          : pickup
            ? '咨询登记'
            : '服务台')
    const xL = 75,
      xR = 1125,
      backL = 323,
      backR = 877
    const ceiling =
      path('M56 155H1144L877 285H323Z', 'url(#ceiling)') +
      repeat(18, (i) =>
        stroke(`M${-700 + i * 155} 136 L${600 + (-1300 + i * 155) * 0.36} 285`, '#a88a66', 3),
      ) +
      repeat(4, (i) => {
        const d = [0.93, 0.76, 0.61, 0.49][i]
        return box(600 - 550 * d, 363 - 197 * d, 1100 * d, 10 * d, '#fffcee', 4)
      })
    const floor =
      path('M0 859H1200L877 571H323Z', 'url(#floor)') +
      fade(
        repeat(15, (i) => stroke(`M600 339L${-352 + 136 * i} 864`, '#a7927f', 1.4)) +
          [590, 612, 639, 676, 724, 790, 847].map((y) => stroke(`M0 ${y}H1200`, '#aa9379', 1.3)).join(''),
        0.53,
      )
    const roomWalls =
      path('M75 165L323 285V581L75 840Z M1125 165L877 285V581L1125 840Z', '#e7d3ae') +
      box(backL, 279, 554, 306, '#f5e7ce') +
      repeat(25, (i) => box(326 + 22 * i, 279, 2, 303, '#deceb5')) +
      stroke('M74 286L323 330H877L1126 286', '#fffbe9', 9)
    const rear = shop
      ? repeat(3, (i) => {
          const x = 323 + i * 185
          return (
            bay(
              x,
              x + 184,
              585,
              585,
              190,
              190,
              5,
              library ? 23 : 13,
              i + 2,
              library ? 'book' : i === 2 ? 'bottle' : 'snack',
            ) +
            box(x, 350, 183, 41, i === 1 ? wallInk : '#fdf4e0') +
            field(
              x + 91,
              378,
              (oriented ? '0' + (i + 1) + '  ' : '') + signs[i + 1],
              22,
              158,
              i === 1 ? chalk : dark,
              650,
            )
          )
        }) +
        box(324, 298, 552, 44, '#fff5df') +
        field(
          600,
          336,
          supply
            ? library
              ? '错峰还书上架'
              : '错峰补货  ·  后场通道 →'
            : oriented
              ? '01     /     02     /     03'
              : library
                ? '馆藏分类'
                : '分区选购',
          19,
          410,
          wallInk,
          700,
        )
      : repeat(3, (i) => {
          const x = 332 + i * 183
          return (
            box(x, 336, 168, 231, 'url(#window)', 6) +
            box(x + 79, 336, 6, 231, chalk) +
            box(x, 416, 168, 5, chalk) +
            fade(path(`M${x} 342h70l-70 90Z`, chalk), 0.48) +
            repeat(3, (j) =>
              at(
                x + 25 + 54 * j,
                535,
                box(-20, -50 - j * 10, 46, 70 + j * 10, '#bac2b0') + oval(0, -14, 27, 28, '#91ad84'),
              ),
            )
          )
        }) +
        box(323, 278, 554, 60, wallInk) +
        field(600, 328, signs.join('  ·  '), 20, 480, chalk, 650)
    const sidewalls = shop
      ? bay(xL, backL, 823, 586, 447, 234, 6, library ? 22 : 14, 3, library ? 'book' : 'snack') +
        bay(backR, xR, 586, 823, 234, 447, 6, library ? 22 : 14, 8, library ? 'book' : 'bottle') +
        path('M75 288L323 333V350L75 368Z M1125 288L877 333V350L1125 368Z', wallInk) +
        field(176, 341, library ? '馆藏书架' : west, 24, 157, chalk, 700) +
        field(1026, 341, library ? '专题书目' : east, 24, 157, chalk, 700) +
        fade(path('M77 368L323 352V585L77 823Z M1125 368L877 352V585L1125 823Z', dark), 0.1)
      : repeat(2, (i) =>
          group(
            i ? 'translate(1200 0) scale(-1 1)' : '',
            repeat(18, (j) => {
              const x = 80 + j * 14
              return box(x, 182 + j * 6, 8, 618 - j * 19, '#b88962')
            }) +
              path('M118 349L279 370V568L118 670Z', chalk) +
              path('M130 365L266 381V559L130 643Z', light) +
              oval(192, 443, 37, 41, '#ffe295') +
              path('M130 579L199 483L234 507L266 474V559L130 644Z', wallInk),
          ),
        )
    const mid = study
      ? repeat(4, (i) => at(386 + 142 * i, 623,
          shadow(0, 0, 70, 9) +
          box(-58, -99, 116, 80, '#dfc29a', 4) +
          box(-62, -74, 124, 77, warm, 4) +
          box(-58, -67, 116, 60, '#f0d7b5', 3) +
          box(-30, -50, 60, 46, leaf, 8) +
          box(-25, -28, 50, 32, '#376b65', 5) +
          box(-30, -119, 60, 28, wallInk, 4) +
          field(0, -98, 'A0' + (i + 1), 18, 50, chalk, 700)
        ))
      : shop
      ? person(574, 629, 0.6, 1, '#ee9266', false, 'reach') +
        person(742, 612, 0.65, 0, '#e2eae2', true, 'walk')
      : food
        ? sofa(462, 619, 0.95, leaf) +
          sofa(728, 619, 0.95, '#c97b4e') +
          person(602, 659, 0.73, 2, ink, true, 'reach')
        : sport
          ? repeat(3, (i) => path(`M${302 + i * 214} 613h135l4 60h-175Z`, i % 2 ? wallInk : leaf)) +
            person(445, 649, 0.64, 1, '#e58b52', false, 'stand') +
            person(743, 647, 0.6, 0, '#faecbe')
          : sofa(540, 625, 1.01, leaf) +
            plant(351, 629, 0.94) +
            person(690, 640, 0.63, 1, '#d47548', true, 'walk')
    const aisle =
      key || routes
        ? fade(
            stroke('M492 842C492 757 485 687 514 642', wallInk, 14) +
              stroke('M495 650L515 636L523 657', wallInk, 10) +
              (routes
                ? stroke('M492 841C504 762 622 723 637 646', '#d66c3c', 14) +
                  stroke('M621 654L638 637L648 657', '#d66c3c', 10)
                : '') +
              stroke('M767 785V825M755 815L767 829L779 815', dark, 8),
            0.78,
          )
        : ''
    function island(x, w, y, h, title, idx) {
      if (fresh) h *= 0.7
      const dx = x < 600 ? 1 : -1
      const backY = 611,
        rearX = 600 + (x - 600) * 0.64,
        sideX = dx > 0 ? x + w : x
      const side =
        dx > 0 ? [sideX, rearX + w * 0.64, y, backY, h, h * 0.64] : [rearX, sideX, backY, y, h * 0.64, h]
      return (
        shadow(x + w / 2, y, w * 0.7, 19) +
        path(`M${x} ${y - h}L${rearX} ${backY - h * 0.64}h${w * 0.64}L${x + w} ${y - h}Z`, '#eddbb8') +
        bay(...side, fresh ? 2 : 3, 8, idx + 5, library ? 'book' : 'snack') +
        bay(
          x,
          x + w,
          y,
          y,
          h,
          h,
          fresh ? 2 : 3,
          library ? 18 : fresh ? 8 : 10,
          idx,
          library ? 'book' : 'snack',
        ) +
        box(x - 7, y - h - 37, w + 14, 36, wallInk, 3) +
        field(x + w / 2, y - h - 11, title, 22, w - 18, chalk, 700) +
        box(x - 4, y, w + 8, 14, 'url(#plinth)')
      )
    }
    const shelfLeft = island(232, 177, 737, 158, signs[0], 0)
    const shelfRight = island(
      760,
      142,
      675,
      125,
      pickup ? '取货区' : supply ? '补货区' : snack ? '人气组合' : fresh ? '当季推荐' : '主题区',
      6,
    )
    function table(x, y, s) {
      return at(
        x,
        y,
        shadow(0, 0, 104, 15) +
          box(-13, -99, 26, 89, '#575451') +
          oval(0, -8, 54, 11, '#53483e') +
          oval(0, -94, 110, 27, '#996642') +
          oval(0, -100, 110, 27, '#e2bd87') +
          (library
            ? path('M-53 -116L9 -108L38 -90L-23 -95Z', chalk) + stroke('M-18 -111L9 -93', warm, 2)
            : box(-38, -134, 32, 31, chalk, 6) +
              oval(-22, -134, 16, 5, '#75503e') +
              box(19, -122, 31, 23, chalk, 4)),
        s,
      )
    }
    const sideFurniture = key
      ? shelfLeft + shelfRight
      : library
        ? island(213, 174, 714, 154, '新书推荐', 4) + table(698, 681, 0.85)
        : sport
          ? plant(191, 706, 1.02) +
            repeat(3, (i) =>
              at(
                269 + 84 * i,
                705,
                box(-27, -53, 54, 54, leaf, 13) + oval(0, -48, 26, 9, wallInk) + oval(0, -48, 13, 4, light),
              ),
            )
          : sofa(306, 727, 1.1, food ? '#e1a061' : '#798e98') + table(392, 763, 0.98) + plant(142, 766, 1.23)
    function desk() {
      const x = 805,
        y = 678,
        w = 264
      return (
        shadow(932, 795, 162, 22) +
        (assist ? '' : person(965, 753, 0.84, 2, wallInk, true, 'reach')) +
        path('M764 655L1025 655L1071 686H805Z', '#e9d2ac') +
        path('M764 655L805 686V801L764 755Z', '#8a644e') +
        box(x, y, w, 120, 'url(#counter)', 4) +
        repeat(19, (i) => box(x + 5 + i * 14, y + 10, 2, 100, '#bc8a5e')) +
        box(x, y, w, 11, '#fff4db', 2) +
        box(x, y + 108, w, 12, '#64554c') +
        box(831, 708, 210, 59, wallInk, 6) +
        field(936, 748, noun, 30, 174, chalk, 700) +
        monitor(868, 669, 1) +
        (assist
          ? monitor(1014, 671, 0.72)
          : key
            ? box(997, 635, 28, 35, '#af3536', 3) + box(1026, 640, 21, 30, '#ffb95b', 3)
            : plant(1021, 672, 0.43))
      )
    }
    const front =
      person(712, 779, 0.94, 0, '#e4a251', false, 'phone') +
      desk() +
      person(193, 786, 0.99, 1, '#faf4dc', false, key ? 'basket' : 'phone') +
      (key ? person(412, 821, 1.04, 0, '#537c81', false, 'basket') : '') +
      (taste && key ? table(327, 814, 0.72) : '')
    const mounted = (x, y, w, label) => {
      const stalk = 36
      return at(
        x,
        y,
        stroke(`M18 -${stalk}V0M${w - 18} -${stalk}V0`, dark, 3) +
          box(3, 6, w, 56, '#262535', 5) +
          box(0, 0, w, 56, wallInk, 5) +
          field(w / 2, 38, label, 25, w - 26, chalk, 650),
      )
    }
    const overhead =
      mounted(
        128,
        251,
        205,
        study ? areas[0] + ' ↑' : key
          ? quick
            ? '快选通道 ↑'
            : scenes
              ? '场景选购 ↑'
              : '选购区 ↑'
          : library
            ? '自助借还区 ↑'
            : double
              ? '直达区 ↑'
              : signs[0] + ' ↑',
      ) +
      mounted(873, 251, 198, key ? (pickup ? '取货 / 结账' : '收银台 →') : noun + ' →') +
      (guided || routes
        ? mounted(
            477,
            249,
            246,
            study ? areas[1] + ' ↑' : key
              ? double
                ? '慢逛 · 主题区 ↑'
                : taste
                  ? '试吃体验区 ↑'
                  : '分区导览 ↑'
              : library
                ? '阅览区 ↑'
                : double
                  ? '停留区 ↑'
                  : '导览 ↑',
          )
        : '') +
      (shop ? '' : pendant(385, 216, 173, 0.8) + pendant(803, 216, 169, 0.8))
    const portal =
      box(0, 0, 1200, 50, '#e8ded0') +
      repeat(24, (i) => box(23 + i * 50, 0, 3, 50, '#d6cabc')) +
      box(0, 851, 1200, 109, '#dedbd4') +
      path('M0 842H1200V877H0Z', '#aaa393') +
      path('M0 840H1200L1128 856H70Z', '#f2ece3') +
      box(0, 860, 1200, 7, '#bbb5aa') +
      box(0, 158, 75, 699, 'url(#plinth)') +
      box(1125, 158, 75, 699, 'url(#plinth)') +
      box(53, 158, 14, 681, '#c5bbab') +
      box(1133, 158, 14, 681, '#c5bbab') +
      header(34, 138, key && double ? '快选与慢逛双动线' : signs[0] + '  /  ' + noun) +
      box(0, 172, 1200, 14, '#293143') +
      box(0, 186, 1200, 6, '#fef2c8') +
      fade(box(77, 192, 1046, 31, 'url(#ambient)'), 0.35) +
      path('M313 842H872L891 879H293Z', wallInk) +
      field(490, 871, '↑  入口', 24, 171, chalk, 650) +
      field(759, 871, '出口  ↓', 24, 171, chalk, 650) +
      field(600, 928, p.series || '入口  /  分区  /  离场', 23, 890, dark, 650)
    return (
      floor + ceiling + roomWalls + rear + sidewalls + aisle + mid + sideFurniture + front + overhead + portal
    )
  }
  function journey(app) {
    const { kind, topic, detail } = serviceDesign(q)
    const delivery = kind === 'delivery'
    const remote = kind === 'online' || kind === 'subscription'
    const flow = appTask(q)
    const booking = flow === 'booking'
    const trading = app && flow === 'trading'
    const device = app && flow === 'device'
    const memo = /笔记|待办|日程|任务|清单|计划/.test(q)
    const money = /记账|账本|开销|预算/.test(q)
    const exercise = !booking && /运动|健身|跑步|体能/.test(q)
    const back = has(/回访|复查|跟进|返工/, 16)
    const pair = has(/合并|合一|一次受理|排期|同屏/, 10)
    const rework = has(/异常|返工|补救|改约/, 8)
    const progress = has(/进度|状态|可查|跟踪/, 5, 11)
    const price = has(/报价|计费|结算/, 14)
    const shopApp = flow === 'shopping'
    const task = booking
      ? '预约'
      : shopApp
        ? '订单'
        : money
          ? '账目'
          : exercise
            ? '训练'
            : memo
              ? '日程'
              : '任务'
    const submit = booking ? '确认预约' : shopApp ? '提交订单' : pair ? '确认并保存' : '保存' + task
    const steps = device ? ['设备配对', '离线记录', '恢复同步'] : trading ? ['卖家发布', '买家核对', '双方确认交接'] : app
      ? [
          quick ? '快捷入口' : '首页概览',
          booking
            ? '选择时段'
            : shopApp
              ? '核对购物车'
              : has(/编辑|修改|自定义/, 7)
                ? '编辑' + task
                : '新建' + task,
          booking
            ? '预约结果'
            : shopApp
              ? '确认下单'
              : has(/同步|共享|导出/, 16)
                ? '同步结果'
                : pair
                  ? '确认并保存'
                  : '确认保存',
        ]
      : [
          remote ? '提出需求' : pair ? '受理与排期' : '预约受理',
          topic,
          rework
            ? '验收与补救'
            : back
              ? '交接与回访'
              : delivery
                ? '签收确认'
                : remote
                  ? '结果确认'
                  : '交付验收',
        ]
    const details = device ? ['核对设备后确认绑定', '断开连接仍可记录', '重连后补传并去重'] : trading ? ['附上凭据，说明交易条件', '核对撮合结果，预约交接', '双方验收，留存交接凭据'] : app
      ? booking
        ? ['查询可约时段', '选择时间并核对信息', '查看预约，可申请改期']
        : shopApp
          ? ['查看可选商品', '核对清单和收货方式', '查看订单状态']
          : ['查看当前' + task + '与进度', '填写必要信息，核对内容', '查看结果，可返回修改']
      : [
          remote
            ? '选择服务，线上说明需求'
            : pair
              ? '一次确认需求、时间与负责人'
              : '顾客说明需求，确认预约时间',
          detail,
          rework
            ? '核对异常，确认补救安排'
            : back
              ? '核对结果，预约后续回访'
              : price
                ? '核对服务明细，签收并结算'
                : '顾客验收或提出修改要求',
        ]
    const timeline = repeat(3, (i) => {
      const x = 200 + 400 * i
      return (
        (i < 2 ? stroke(`M${x + 34} 208h325l-9 -8m9 8l-9 8`, wallInk, 2) : '') +
        oval(x, 208, 28, 28, wallInk) +
        field(x, 217, '0' + (i + 1), 24, 50, chalk, 700) +
        field(x, 278, steps[i], 30, 328, dark, 720) +
        field(x, 840, details[i], 21, 355, dark, 550)
      )
    })
    const check = (x, y, s, bg = wallInk) =>
      at(x, y, oval(0, 0, 19, 19, bg) + stroke('M-8 0L-3 6L10 -7', chalk, 4), s)
    const sheet = (x, y, s) => {
      return at(
        x,
        y,
        box(-56, -67, 116, 149, dark, 10) +
          box(-50, -61, 104, 137, chalk, 7) +
          box(-22, -73, 47, 16, wallInk, 6) +
          repeat(
            3,
            (i) =>
              check(-27, -27 + i * 38, 0.6, leaf) +
              box(-9, -31 + i * 38, 47, 5, dark, 2) +
              box(-9, -19 + i * 38, 33, 3, '#bbc8c9', 1),
          ),
        s,
      )
    }
    const calendar = (x, y, s) =>
      at(
        x,
        y,
        box(0, 0, 165, 161, chalk, 10) +
          box(0, 0, 165, 39, wallInk, 10) +
          box(0, 24, 165, 16, wallInk) +
          field(82, 28, pair ? '可选时段' : '预约日期', 19, 134, chalk, 600) +
          repeat(12, (i) =>
            at(
              26 + 37 * (i % 4),
              65 + 36 * Math.floor(i / 4),
              (i === 6 ? oval(0, 0, 16, 16, leaf) : '') +
                field(0, 6, String(11 + i), 17, 27, i === 6 ? chalk : dark, 550),
            ),
          ),
        s,
      )
    function serviceScene() {
      const background =
        box(26, 310, 1148, 480, '#eee6d9', 12) +
        repeat(3, (i) => {
          const x = 54 + i * 398
          return (
            box(x, 351, 289, 267, 'url(#window)', 8) +
            repeat(5, (j) => box(x + 11 + 55 * j, 523 - (j % 3) * 29, 48, 98, '#a7bdbe')) +
            repeat(3, (j) => oval(x + 44 + 103 * j, 587, 42, 46, j % 2 ? '#a1b789' : '#6f937e')) +
            box(x + 139, 351, 9, 267, chalk) +
            box(x, 456, 289, 8, chalk) +
            fade(path(`M${x} 351h142L${x} 532Z`, chalk), 0.25) +
            box(x - 6, 616, 301, 12, chalk, 3)
          )
        }) +
        box(26, 643, 1148, 147, 'url(#floor)') +
        repeat(9, (i) => stroke(`M${30 + i * 142} 785l${(4 - i) * 14} -140`, '#cebda8', 1)) +
        repeat(2, (i) => box(407 + i * 393, 310, 7, 345, '#e1d4c0'))
      const first =
        sofa(202, 677, 1.24, '#d78b59') +
        plant(88, 735, 0.89) +
        person(174, 744, 1.15, 1, '#ffefce', false, 'phone') +
        fade(path('M247 520L236 551L276 520Z', chalk), 0.88) +
        (remote ? sheet(296, 444, 0.85) : calendar(236, 375, 0.87))
      const mid = () => {
        if (remote)
          return (
            box(474, 425, 247, 157, dark, 10) +
            box(482, 433, 231, 141, chalk, 7) +
            field(600, 474, topic, 22, 194, wallInk, 700) +
            repeat(3, (i) => box(508, 495 + i * 21, 154 - i * 20, 8, light, 4)) +
            monitor(600, 645, 1) +
            box(449, 646, 316, 25, warm, 8) +
            person(505, 757, 0.84, 0, leaf, false, 'phone')
          )
        if (kind === 'home')
          return (
            sofa(590, 679, 1.11, light) +
            plant(721, 685, 0.79) +
            person(538, 752, 1.04, 2, wallInk, false, 'reach') +
            stroke('M577 534L644 750', '#61686c', 8) +
            group(
              'translate(645 748) rotate(-8)',
              box(-57, -6, 114, 18, '#375d6f', 7) + box(-61, 9, 121, 10, chalk, 3),
            ) +
            repeat(3, (i) =>
              at(
                661 + i * 37,
                706 - (i % 2) * 21,
                path('M0 -14L3 -3L13 0L3 3L0 14L-3 3L-13 0L-3 -3Z', chalk),
              ),
            )
          )
        if (kind === 'repair')
          return (
            (/咖啡机/.test(q)
              ? at(671, 626, coffeeMachine(), 0.43)
              : /洗衣机/.test(q)
                ? box(590, 519, 169, 205, 'url(#fabric)', 8) +
                  box(600, 528, 148, 32, wallInk, 4) +
                  oval(674, 639, 60, 60, dark) +
                  oval(674, 639, 48, 48, 'url(#window)') +
                  oval(723, 545, 10, 10, chalk)
                : sheet(678, 585, 1.18)) +
            person(508, 742, 0.99, 2, wallInk, false, 'reach') +
            at(
              580,
              739,
              box(-38, -38, 76, 40, '#e06c3f', 5) +
                stroke('M-15 -38V-48H15V-38', dark, 5) +
                box(-37, -25, 74, 4, dark),
            )
          )
        if (kind === 'pet')
          return (
            person(548, 741, 1.04, 2, wallInk, false, 'reach') +
            stroke('M607 569Q644 601 621 670', '#ae5536', 4) +
            at(
              669,
              705,
              shadow(0, 12, 72, 10) +
                path('M36 -33Q71 -80 76 -49L55 -33Z', warm) +
                repeat(4, (i) => box(-44 + 26 * i, -19, 16, 33, warm, 7)) +
                oval(0, -21, 60, 35, warm) +
                oval(-44, -58, 33, 34, '#e6b17c') +
                oval(-63, -67, 11, 19, '#9c5b36') +
                oval(-20, -68, 12, 19, '#9c5b36') +
                oval(-62, -53, 3, 4, dark) +
                oval(-72, -43, 7, 6, dark),
            )
          )
        if (delivery)
          return (
            person(496, 741, 1.02, 2, wallInk, false, 'reach') +
            stroke('M548 565H593V717H741', dark, 10) +
            repeat(
              2,
              (i) =>
                oval(616 + i * 94, 727, 13, 13, dark) +
                box(605, 589 + i * 65, 110, 61, warm, 2) +
                box(649, 589 + i * 65, 22, 61, '#f0cd92'),
            )
          )
        return (
          box(485, 392, 238, 162, '#fff8e7', 6) +
          repeat(
            4,
            (i) => box(538, 426 + i * 27, 151 - i * 9, 6, light, 3) + check(515, 428 + i * 27, 0.44),
          ) +
          person(507, 739, 0.96, 2, wallInk, false, 'reach') +
          person(689, 743, 0.94, 0, '#c97756', true, 'stand')
        )
      }
      const last = remote
        ? person(903, 737, 1.02, 1, '#ffefce', false, 'phone') +
          sheet(1056, 529, 0.99) +
          check(1059, 412, 1.32, leaf)
        : plant(1117, 686, 0.89) +
          person(898, 747, 1.05, 1, '#ffefce', false, 'reach') +
          person(1075, 740, 1.08, 2, wallInk, true, 'reach') +
          group('translate(982 547) rotate(-6)', sheet(0, 0, 0.7)) +
          check(981, 409, 1.88, leaf)
      const tracking =
        progress || price || rework || back
          ? at(
              605,
              375,
              box(-113, -27, 226, 55, wallInk, 9) +
                check(-87, 0, 0.78, leaf) +
                field(
                  10,
                  8,
                  progress ? '进度已更新' : price ? '核对报价' : rework ? '异常处理' : '交接记录',
                  22,
                  160,
                  chalk,
                  650,
                ),
            )
          : ''
      return background + first + mid() + last + tracking
    }
    function statusPanel(i) {
      const secondhand = /二手|闲置|成色|验货|瑕疵/.test(text)
      const handover = /面交|自提|当面/.test(text) ? '预约面交' : '预约交接'
      const titles = device ? ['确认绑定', '连接中断', '同步完成'] : [secondhand ? '物品信息' : '可用供给', '匹配成功', '交接完成']
      const rows = device ? [
        ['核对设备编号', '查看配对码', '配对失败重试'],
        ['记录保存在设备上', '待同步记录', '重连后补传'],
        ['已恢复连接', '记录已去重', '查看同步明细'],
      ][i] : [
        [secondhand ? '成色与瑕疵' : '供给说明', '上传凭据', '交接条件'],
        ['查看卖家凭据', handover, '修改或取消'],
        ['卖家已确认', '买家已验收', '争议与退款'],
      ][i]
      return (
        box(17, 112, 274, 105, wallInk, 16) +
        left(34, 150, label, 16, 232, chalk) +
        left(34, 193, titles[i], 30, 190, chalk, 700) +
        check(249, 181, 0.8, leaf) +
        repeat(3, (j) =>
          box(17, 238 + j * 75, 274, 63, '#fff', 10) +
          left(33, 277 + j * 75, rows[j], 18, 197) +
          (i === 2 && j < 2 ? check(261, 269 + j * 75, 0.6, leaf) : field(261, 276 + j * 75, '›', 24, 18, dark)),
        )
      )
    }
    function screen(i) {
      const primary = wallInk,
        base = '#eff1f6'
      const icon = (x, y) =>
        at(x, y, box(0, 0, 35, 35, primary, 10) + stroke('M10 12H25M10 19H21M10 26H18', chalk, 2))
      const content = trading || device ? statusPanel(i) :
        i === 0
          ? box(17, 112, 274, 119, primary, 16) +
            left(34, 151, '今日' + task, 20, 140, chalk) +
            left(34, 204, '2 / 3', 40, 122, chalk, 700) +
            stroke('M200 189A36 36 0 1 1 253 171', light, 10) +
            check(224, 171, 0.86, leaf) +
            left(22, 272, '最近记录', 19, 184) +
            repeat(
              3,
              (j) =>
                box(17, 286 + 63 * j, 275, 55, '#fff', 10) +
                icon(27, 296 + 63 * j) +
                left(
                  73,
                  320 + 63 * j,
                  (booking
                    ? ['可约时段', '预约记录', '改期申请']
                    : shopApp
                      ? ['商品分类', '购物车', '我的订单']
                      : [
                          money ? '交通' : exercise ? '晨练' : memo ? '项目安排' : label,
                          money ? '餐食' : exercise ? '力量训练' : '本周计划',
                          money ? '日用' : exercise ? '放松' : '待确认事项',
                        ])[j],
                  16,
                  151,
                ) +
                field(265, 322 + 63 * j, '›', 23, 16, dark),
            )
          : i === 1
            ? repeat(
                3,
                (j) =>
                  left(
                    25,
                    142 + j * 97,
                    [
                      booking ? '预约项目' : shopApp ? '商品清单' : task + '名称',
                      booking ? '可约时段' : shopApp ? '收货方式' : money ? '金额' : '日期',
                      '备注',
                    ][j],
                    16,
                    150,
                    '#627188',
                  ) +
                  box(19, 156 + j * 97, 268, 49, '#fff', 10) +
                  left(
                    33,
                    187 + j * 97,
                    [
                      label,
                      booking ? '明天 · 上午' : shopApp ? '送货上门' : money ? '¥ 28.00' : '今天',
                      p.sub || '选填',
                    ][j],
                    17,
                    237,
                  ),
              ) +
              check(36, 439, 0.59, leaf) +
              left(
                56,
                446,
                booking
                  ? '已核对预约时段'
                  : pair
                    ? '已核对以上内容'
                    : shopApp
                      ? '确认配送信息'
                      : '保存后查看结果',
                16,
                193,
              )
            : check(154, 198, 2.56, leaf) +
              field(
                154,
                296,
                task + (booking ? '已确认' : shopApp ? '已提交' : '已保存'),
                25,
                250,
                dark,
                700,
              ) +
              box(21, 327, 266, 114, '#fff', 14) +
              left(42, 360, label, 18, 221) +
              left(42, 401, p.sub || details[2], 15, 218, '#575e71')
      return at(
        46 + i * 400,
        307,
        shadow(154, 481, 158, 9) +
          box(0, 0, 308, 488, dark, 35) +
          box(8, 8, 292, 472, base, 29) +
          box(117, 14, 74, 14, dark, 7) +
          left(20, 32, '9:41', 12, 44) +
          box(257, 20, 23, 11, dark, 2) +
          left(25, 84, i === 0 ? title : i === 1 ? steps[i] : '完成', 26, 220, primary, 700) +
          (i === 0 ? at(255, 70, logo, 0.52) : '') +
          group('translate(0 13) scale(1 .85)', content) +
          box(26, 421, 256, 41, primary, 15) +
          field(
            154,
            449,
            device ? ['确认配对', '重新连接', '查看记录'][i] : trading ? ['发布并匹配', '确认预约', '查看交易记录'][i] : [
              steps[1],
              submit,
              booking ? '申请改期' : shopApp ? '查看订单' : back ? '同步给成员' : '返回首页',
            ][i],
            17,
            216,
            chalk,
            600,
          ) +
          box(110, 469, 88, 4, dark, 2),
      )
    }
    return (
      box(0, 0, 1200, 960, 'url(#sceneBg)') +
      header(0, 145, app ? '操作流程' : '服务流程') +
      timeline +
      (app ? repeat(3, screen) : serviceScene()) +
      box(66, 881, 1068, 1, '#c1bcb4') +
      field(600, 927, p.series || steps.join('  /  '), 22, 1050, dark, 550)
    )
  }
  function coffeeMachine() {
    return (
      box(-164, -219, 328, 440, ink, 42) +
      box(-144, -63, 288, 237, dark, 12) +
      box(-175, -158, 350, 116, light, 17) +
      box(-160, -141, 320, 82, wallInk, 10) +
      at(0, -101, logo, 0.98) +
      stroke('M58 -17H208', dark, 21) +
      box(-59, -42, 119, 46, wallInk, 6) +
      box(-21, 2, 42, 24, '#98a6ab', 7) +
      stroke('M62 68C135 48 130 140 64 129', chalk, 16) +
      path('M-81 52H80Q80 164 29 164H-29Q-81 164 -81 52', chalk) +
      oval(0, 53, 80, 9, '#dfb884') +
      oval(0, 55, 67, 8, '#74462d') +
      box(-167, 166, 334, 24, light, 6)
    )
  }
  function productView() {
    const kind = productShape(c.q || label)
    const front = (x, y, w, h, r = 15) => box(x, y, w, h, ink, r) + box(x, y, w, h, 'url(#ambient)', r)
    const shape = (d) => path(d, ink) + path(d, 'url(#ambient)')
    const silhouettes = {
      speaker: () =>
        front(-288, -166, 576, 332, 56) +
        repeat(2, (i) =>
          at(
            i ? 132 : -132,
            0,
            oval(0, 0, 117, 117, dark) +
              oval(0, 0, 104, 104, 'url(#plinth)') +
              oval(0, 0, 86, 86, 'url(#ambient)') +
              oval(0, 0, 41, 41, light) +
              oval(0, 0, 41, 41, 'url(#ambient)'),
          ),
        ) +
        repeat(3, (i) => box(-59 + 44 * i, -173, 31, 8, wallInk, 4)) +
        at(0, 132, logo, 0.52),
      coffee: coffeeMachine,
      brush: () =>
        box(-14, -239, 28, 226, wallInk, 14) +
        repeat(8, (i) => box(9, -231 + i * 10, 50 - (i % 3) * 3, 8, light, 3)) +
        front(-45, -60, 90, 302, 36) +
        oval(0, 16, 20, 20, fg) +
        oval(0, 16, 14, 14, ink) +
        at(0, 168, logo, 0.73),
      lipstick: () =>
        path('M-74 0V-215Q-68 -290 74 -181V0Z', '#b52b50') +
        group('rotate(23 0 -207)', oval(0, -207, 80, 25, '#e97681')) +
        box(-84, -80, 168, 132, light, 7) +
        front(-99, 15, 198, 225, 7) +
        at(0, 128, logo, 1.44),
      earbuds: () =>
        repeat(2, (i) =>
          group(
            'translate(' + (i ? 111 : -111) + ' 0) rotate(' + (i ? 17 : -17) + ')',
            front(-34, -96, 68, 256, 29) +
              oval(0, -93, 89, 77, ink) +
              oval(0, -93, 89, 77, 'url(#ambient)') +
              oval(i ? -61 : 61, -93, 38, 45, dark) +
              at(0, 78, logo, 0.66),
          ),
        ),
      headphones: () =>
        stroke('M-182 81V-15A182 182 0 1 1 182 -15V81', dark, 50) +
        stroke('M-182 42V-15A182 182 0 1 1 182 -15V42', ink, 35) +
        repeat(2, (i) =>
          at(
            i ? 163 : -163,
            106,
            box(-57, -108, 114, 212, dark, 44) +
              front(i ? -23 : -69, -98, 92, 195, 38) +
              at(i ? 22 : -22, 0, logo, 0.81),
          ),
        ),
      screen: () =>
        box(-142, -249, 284, 498, dark, 36) +
        box(-131, -238, 262, 476, ink, 28) +
        box(-31, -229, 62, 13, dark, 8) +
        at(0, -15, logo, 2.4) +
        box(-60, 218, 120, 6, fg, 3) +
        box(-131, -238, 262, 476, 'url(#glass)', 28),
      shirt: () =>
        shape(
          'M-67 -221L-145 -191L-241 -55L-145 7L-108 -41L-119 217H119L108 -41L145 7L241 -55L145 -191L67 -221Q0 -165 -67 -221Z',
        ) +
        stroke('M-68 -221Q0 -104 68 -221M-222 -75L-137 -19M222 -75L137 -19M-115 197H115', light, 6) +
        (/衬衫|外套/.test(q)
          ? stroke('M0 -166V204M-57 -210L-66 -137L0 -174L66 -137L57 -210', fg, 4) +
            repeat(6, (i) => oval(13, -124 + i * 56, 4, 4, fg))
          : '') +
        at(62, -79, logo, 0.79),
      shoe: () =>
        shape('M-283 -105Q-230 -49 -159 -78L-89 -155L57 -63Q116 -8 235 16Q291 27 285 98H-284Z') +
        path('M-288 58Q-200 78 -88 61T288 61V111H-288Z', light) +
        repeat(5, (i) => stroke('M' + (-119 + i * 26) + ' ' + (-94 + i * 16) + 'l38 -34', fg, 10)) +
        at(-197, 0, logo, 1.1),
      backpack: () =>
        stroke('M-50 -162Q-50 -292 51 -162', wallInk, 21) +
        front(-173, -190, 346, 409, 73) +
        stroke('M-147 -2V-86Q-147 -165 -68 -165H68Q147 -165 147 -86V-2', light, 5) +
        box(-134, 37, 268, 141, light, 22) +
        box(-118, 64, 236, 7, dark) +
        box(-98, 65, 13, 36, wallInk, 4) +
        at(0, -67, logo, 1.48),
      flask: () =>
        front(-111, -144, 222, 373, 31) +
        front(-109, -222, 218, 75, 19) +
        box(-98, -156, 196, 15, light) +
        at(0, 42, logo, 1.4),
      mug: () =>
        stroke('M119 -96Q253 -118 234 4T117 85', wallInk, 33) +
        shape('M-176 -154H144V97Q144 166 88 166H-116Q-176 166 -176 98Z') +
        oval(-16, -154, 160, 25, light) +
        oval(-16, -154, 148, 17, 'url(#plinth)') +
        at(-16, 9, logo, 1.44),
      desk: () =>
        repeat(4, (i) => front((i % 2 ? 1 : -1) * (i < 2 ? 210 : 259) - 16, i < 2 ? -111 : -48, 32, 276, 4)) +
        shape('M-252 -165H252L333 -78V-40H-333V-78Z') +
        path('M-252 -165H252L333 -78H-333Z', light) +
        at(0, -60, logo, 0.53),
      cushion: () =>
        shape('M-278 -153Q0 -208 278 -153Q235 0 278 153Q0 208 -278 153Q-235 0 -278 -153Z') +
        stroke('M-255 -137Q0 -183 255 -137Q221 0 255 137Q0 183 -255 137Q-221 0 -255 -137Z', light, 4) +
        at(0, 0, logo, 1.32),
      tray: () =>
        shape('M-258 -92H258L228 139H-228Z') +
        path('M-258 -92L-202 -165H202L258 -92Z', light) +
        path('M-226 -107L-193 -152H193L226 -107Z', dark) +
        at(0, 19, logo, 1.4),
    }
    const art = kind
      ? silhouettes[kind]()
      : box(-310, -185, 620, 221, ink, 10) +
        at(0, -74, logo, 2.48) +
        [ink, light, fg, accent].map((color, i) => box(-310 + i * 158, 56, 146, 83, color, 9)).join('') +
        field(0, 197, '标识与配色参考 · 产品外形待确认', 23, 650, dark)
    const ground = {
      speaker: 166,
      coffee: 221,
      brush: 242,
      lipstick: 240,
      earbuds: 160,
      headphones: 212,
      screen: 249,
      shirt: 217,
      shoe: 111,
      backpack: 219,
      flask: 229,
      mug: 166,
      desk: 228,
      cushion: 181,
      tray: 139,
    }[kind]
    const scale = ground < 185 ? 1.32 : 1.12
    const y = 498 + (ground || 0) * scale
    return (
      box(0, 0, 1200, 960, 'url(#sceneBg)') +
      fade(box(0, 0, 1200, 960, light), 0.18) +
      header(0, 144, '产品本体') +
      (kind ? '<g filter="url(#cast)">' + shadow(600, y, 294, 19) + '</g>' : '') +
      at(600, 498, art, scale) +
      box(66, 858, 1068, 1, '#b2aaa4') +
      field(600, 914, p.series || (kind ? '产品形态示意' : '品牌视觉示意'), 24, 1070, dark)
    )
  }
  function publication() {
    const media = contentMedia(q)
    const audio = media === 'audio'
    const video = !audio && (media || /课|教学|教程|培训/.test(q))
    const topic = has(/分主题|主题索引|按场景|按主题/)
    const sample = has(/示例|案例|试读|试看|试听/)
    const mark = has(/书签|断点|续读|进度/) || methods.includes('02D')
    const quiz = methods.includes('03F')
    const thread = methods.includes('06D')
    const recap = methods.includes('11E')
    const prompt = quiz ? '先试答，再带着疑问读。' : thread ? '用一个案例串起全章。' : '带着一个问题读下去。'
    const type = audio
      ? '音频专辑'
      : video
        ? /课|教学|教程|培训/.test(q)
          ? '在线课程'
          : '视频专辑'
        : '电子读物'
    const headings = [
      quiz
        ? media
          ? '悬念开场'
          : '先试答一道题'
        : sample
          ? '从一个案例开始'
          : audio
            ? '开篇导听'
            : video
              ? '开场介绍'
              : '开篇导读',
      thread
        ? media
          ? '沿线索串联片段'
          : '同一案例分步练习'
        : topic
          ? '按主题查找内容'
          : video
            ? '核心步骤与演示'
            : '重点与解读',
      recap
        ? media
          ? '时间索引与回看'
          : '复述关键观点'
        : methods.includes('05F')
          ? media
            ? '片段回放'
            : '暂停复习'
          : quiz
            ? media
              ? '揭晓线索'
              : '换一道题再试'
            : has(/练习|作业|实操/)
              ? '动手练习'
              : '回顾与延伸',
    ]
    const skyline =
      oval(359, 455, 76, 76, accent) +
      repeat(7, (i) =>
        fade(
          stroke(
            'M92 ' +
              (469 + i * 13) +
              'Q239 ' +
              (283 + i * 13) +
              ' 390 ' +
              (457 + i * 13) +
              'T600 ' +
              (443 + i * 13),
            fg,
            1.7,
          ),
          0.46,
        ),
      ) +
      path('M92 527L164 483L207 516L348 421L445 508L497 479L600 551V681H92Z', light) +
      path('M92 513L164 531L233 498L408 598L511 528L600 582V681H92Z', wallInk) +
      path('M92 584L174 631L277 563L367 606L512 541L600 608V681H92Z', dark) +
      repeat(6, (i) =>
        fade(
          stroke(
            'M93 ' +
              (634 + 8 * i) +
              ' Q240 ' +
              (545 + 13 * i) +
              ' 419 ' +
              (634 + 8 * i) +
              ' T599 ' +
              (650 + 6 * i),
            light,
            2,
          ),
          0.48,
        ),
      ) +
      path('M303 533L313 534L321 526L318 539Z M330 510L345 514L355 502L348 520Z', dark)
    const play = (x, y, s) => at(x, y, oval(0, 0, 34, 34, dark) + path('M-8 -14L14 0L-8 14Z', chalk), s)
    const samplePage = audio
      ? play(699, 620, 1.05) +
        repeat(54, (i) => {
          const h = 11 + Math.abs(Math.cos(i * 5.3) * Math.sin(i / 6)) * 92
          return box(757 + i * 5.5, 620 - h / 2, 3.5, h, i < 19 ? wallInk : '#b8b8bb', 2)
        })
      : video
        ? box(663, 543, 392, 163, 'url(#window)', 8) +
          box(733, 561, 203, 94, dark, 4) +
          left(747, 595, headings[0], 21, 175, chalk) +
          repeat(3, (i) => box(747, 609 + 10 * i, 151 - 28 * i, 3, light, 1.5)) +
          plant(692, 686, 0.41) +
          person(956, 682, 0.47, 3, ink, true, 'reach') +
          play(857, 633, 0.83) +
          box(663, 688, 392, 19, dark, 4) +
          box(684, 696, 349, 3, '#7b8294') +
          box(684, 696, 82, 3, chalk) +
          oval(766, 697, 5, 5, chalk)
        : box(664, 554, 4, 131, wallInk) +
          left(695, 593, prompt, 29, 364, dark, 700) +
          left(695, 642, '在这一章中，你最想弄懂什么？', 23, 364, dark, 450) +
          left(695, 678, '试着用自己的话记下答案。', 23, 364, dark, 450)
    return (
      box(0, 0, 1200, 960, 'url(#sceneBg)') +
      fade(box(0, 0, 1200, 960, light), 0.21) +
      gradient('fold', [
        [0, dark, 0],
        [0.47, dark, 0.2],
        [0.51, '#141521', 0.34],
        [1, dark, 0],
      ]) +
      '<g filter="url(#cast)" opacity=".28">' +
      box(84, 117, 1047, 756, dark, 11) +
      '</g>' +
      box(79, 104, 1042, 754, ink, 6) +
      repeat(5, (i) => box(88, 100 - i * 3, 1024, 751, i % 2 ? '#d7d1c7' : chalk, 4)) +
      box(92, 88, 508, 747, ink, 4) +
      box(600, 88, 509, 747, chalk, 4) +
      at(164, 163, logo, 1.07) +
      left(219, 173, type, 25, 232, fg, 550) +
      box(141, 207, 397, 2, fg) +
      left(135, 303, title, 85, 413, fg, 800) +
      left(140, 357, label, 32, 394, fg) +
      skyline +
      left(140, 746, previewSubtitle(p, headings[0]), 28, 402, fg, 600) +
      left(140, 791, p.series || '第一辑', 20, 410, fg, 500) +
      box(558, 88, 85, 747, 'url(#fold)') +
      (mark ? path('M1005 88H1044V172L1025 158L1005 172Z', wallInk) : '') +
      left(660, 184, topic ? '主题索引' : '章节目录', 45, 302, dark, 800) +
      repeat(3, (i) =>
        at(
          662,
          213 + i * 76,
          box(0, 0, 392, 1.5, '#d7d1c7') +
            left(0, 49, '0' + (i + 1), 22, 60, wallInk, 700) +
            left(66, 50, headings[i], 27, 272, dark, 600) +
            (audio || video ? play(367, 40, 0.42) : stroke('M361 32l8 8-8 8', wallInk, 3)),
        ),
      ) +
      box(663, 444, 392, 2, '#d7d1c7') +
      left(662, 511, (audio ? '试听' : video ? '试看' : '试读') + '  /  01', 25, 232, wallInk, 720) +
      (mark ? left(899, 510, audio ? '继续收听' : video ? '继续观看' : '书签续读', 22, 148, dark) : '') +
      samplePage +
      left(661, 765, c.goal || q, 21, 396, dark, 500) +
      box(661, 785, 394, 1, '#d7d1c7')
    )
  }
  function liveEvent() {
    const race = /马拉松|田径|路跑|长跑|跑步|跑团|越野跑|运动会|夜跑/.test(q)
    const show = /音乐节|音乐会|演唱|演出|舞台|戏剧|脱口秀|话剧|摇滚|舞会|演奏|晚会|演艺/.test(q)
    const expo = /展会|博览|展销|市集|集市|展览|博会|展$/.test(q)
    const workshop = /工作坊|工坊|研学|沙龙|手作/.test(q)
    const split = has(/分流|双通道|分区入场/) || methods.includes('09D')
    const check = has(/签到合并|签到完成/) || methods.includes('10D')
    const signs = has(/场次状态|候场提示/) || methods.includes('11E')
    const end = has(/回顾|回访|反馈/)
    const zoneName = race
      ? '起跑参赛'
      : show
        ? '舞台互动'
        : expo
          ? '观展体验'
          : workshop
            ? '动手体验'
            : '现场参与'
    const night = '#101731'
    const backdrop = (x, y, w, h) =>
      at(
        x,
        y,
        box(0, 0, w, h, ink, 5) +
          at(w / 2, h * 0.15, logo, h / 420) +
          field(w / 2, h * 0.52, title, Math.min(90, h * 0.26), w * 0.87, fg, 850) +
          field(w / 2, h * 0.72, label, 33, w * 0.85, fg, 650) +
          field(w / 2, h * 0.88, previewSubtitle(p, zoneName), 22, w * 0.84, fg, 530),
      )
    const truss = (x, y, w) =>
      at(
        x,
        y,
        box(0, 0, w, 5, '#a3b5c7') +
          box(0, 31, w, 5, '#8893a9') +
          repeat(Math.floor(w / 48), (i) => at(i * 48, 2, stroke('M0 0L24 31L48 0', '#abb4c4', 4))),
      )
    function stage() {
      const audience = repeat(3, (j) =>
        repeat(20, (i) => {
          const col = ['#33305a', '#201e40', '#0a1028'][j]
          return at(
            11 + (i + 0.3 * (j % 2)) * 62,
            672 + ((i * 31) % 37) + 58 * j,
            oval(0, 0, 21, 25, col) +
              path('M-45 112L-39 49Q-33 17 0 16T41 50L48 115Z', col) +
              ((i + j) % 4 === 0
                ? stroke('M-12 39L-35 11L-44 -34', col, 14) +
                  stroke('M-44 -34L-51 -65', i % 2 ? light : '#ff9978', 5)
                : ''),
            0.83 + 0.22 * j,
          )
        }),
      )
      return (
        tone('dusk', night, '#776391') +
        gradient(
          'beam',
          [
            [0, '#fffaf0', 0.75],
            [1, light, 0.02],
          ],
          true,
        ) +
        box(0, 0, 1200, 960, 'url(#dusk)') +
        repeat(74, (i) => oval((i * 79) % 1200, (i * 67) % 413, 1.8, 1.8, chalk)) +
        box(64, 93, 1072, 550, night) +
        truss(72, 81, 1056) +
        repeat(2, (i) => group('translate(' + (i ? 1136 : 101) + ' 95) rotate(90)', truss(0, 0, 528))) +
        repeat(2, (i) =>
          at(
            i ? 924 : 116,
            165,
            box(0, 0, 160, 389, wallInk) +
              repeat(10, (j) =>
                at(0, 112 + 18 * j, stroke('M0 38Q69 -61 160 12', j % 2 ? light : accent, 6)),
              ) +
              field(80, 55, i ? '互动区' : '主舞台', 26, 136, chalk, 720),
          ),
        ) +
        backdrop(302, 160, 596, 307) +
        repeat(9, (i) =>
          at(
            139 + 115 * i,
            116,
            box(-12, 0, 24, 20, dark, 6) +
              oval(0, 20, 10, 5, chalk) +
              path('M-7 18H7L' + ((i % 2 ? 1 : -1) * 127 + 84) + ' 488h-168Z', 'url(#beam)'),
          ),
        ) +
        path('M84 549H1116L1200 631H0Z', '#65618b') +
        box(0, 631, 1200, 10, light) +
        box(0, 641, 1200, 198, night) +
        repeat(2, (i) =>
          at(
            i ? 967 : 136,
            490,
            box(0, 0, 97, 131, dark, 6) +
              repeat(
                2,
                (j) => oval(48, 35 + j * 61, 26, 26, night) + oval(48, 35 + j * 61, 11, 11, '#4b5267'),
              ),
          ),
        ) +
        person(441, 574, 0.41, 0, '#dca869', false, 'reach') +
        person(753, 575, 0.41, 1, light, true, 'reach') +
        repeat(2, (i) =>
          at(
            i ? 698 : 397,
            518,
            stroke('M12 54L93 4M93 54L12 4', night, 5) +
              box(0, -8, 102, 17, dark, 2) +
              repeat(19, (j) => box(5 + 5 * j, 0, 3, 7, chalk)),
          ),
        ) +
        person(589, 600, 0.49, 3, chalk, false, 'reach') +
        stroke('M607 480L622 485V597M609 597H635', night, 4) +
        oval(605, 480, 6, 5, night) +
        audience
      )
    }
    function track() {
      return (
        tone('sky', '#9dcdf1', '#fff7d9') +
        box(0, 0, 1200, 850, 'url(#sky)') +
        oval(1013, 146, 67, 67, '#fff5d3') +
        repeat(23, (i) => {
          const y = 288 + ((i * 119) % 115)
          return (
            box(55 * i, y, 52, 236, i % 3 ? '#a6baba' : '#c8cfcd') +
            repeat(6, (j) => box(6 + 55 * i, y + 9 + 17 * j, 39, 9, '#829ba2'))
          )
        }) +
        repeat(22, (i) => oval(i * 59, 455 + ((i * 71) % 52), 55, 84, i % 2 ? leaf : '#80a579')) +
        box(0, 511, 1200, 336, '#848b9a') +
        path('M294 511H906L1275 850H-75Z', '#bd6453') +
        repeat(7, (i) => stroke('M' + (294 + i * 102) + ' 511L' + (-75 + i * 225) + ' 850', chalk, 4)) +
        box(228, 529, 744, 8, chalk) +
        repeat(2, (i) =>
          at(
            i ? 935 : 132,
            102,
            box(0, 0, 133, 470, ink, 8) +
              box(-19, 455, 171, 33, dark, 5) +
              at(66, 270, logo, 1.25) +
              field(66, 382, '起点', 32, 115, fg, 750),
          ),
        ) +
        backdrop(132, 56, 936, 234) +
        repeat(6, (i) =>
          person(
            319 + i * 111,
            546 + (i % 2) * 29,
            0.41,
            i % 2,
            [light, chalk, '#ff9a58'][i % 3],
            false,
            'run',
          ),
        ) +
        person(418, 721, 0.83, 0, ink, false, 'run') +
        person(764, 785, 0.94, 3, light, false, 'run') +
        repeat(2, (i) =>
          at(
            i ? 765 : 418,
            i ? 602 : 560,
            box(-24, 0, 52, 26, chalk, 4) + field(2, 21, i ? '02' : '01', 20, 43, dark, 800),
          ),
        )
      )
    }
    function hall() {
      const zone = expo ? ['主题展位', '互动体验'] : workshop ? ['材料区', '作品展示'] : ['签到处', '交流区']
      return (
        box(0, 0, 1200, 565, 'url(#window)') +
        box(0, 510, 1200, 345, 'url(#floor)') +
        path('M0 0H1200V117L822 246H378L0 117Z', 'url(#ceiling)') +
        repeat(7, (i) => stroke('M' + i * 200 + ' 0L' + (360 + i * 80) + ' 245', chalk, 8)) +
        repeat(7, (i) => stroke('M' + (261 + i * 113) + ' 511L' + (-410 + i * 335) + ' 850', '#d5cabe', 3)) +
        backdrop(319, 85, 562, 257) +
        path('M321 468H879L935 519H265Z', '#998879') +
        box(265, 519, 670, 22, dark) +
        person(560, 488, 0.53, 1, ink, false, 'reach') +
        box(587, 413, 78, 82, 'url(#counter)') +
        monitor(623, 416, 0.51) +
        repeat(2, (i) =>
          at(
            i ? 892 : 19,
            207,
            box(0, 0, 289, 392, chalk) +
              box(0, 0, 289, 79, ink) +
              field(145, 52, zone[i], 32, 243, fg, 800) +
              repeat(
                3,
                (k) =>
                  box(15 + 88 * k, 104, 80, 124, k === 1 ? ink : light) + at(56 + 88 * k, 165, logo, 0.9),
              ) +
              person(144, 365, 0.6, 2, ink, !!i, 'reach') +
              box(0, 284, 289, 108, ink) +
              box(0, 281, 289, 11, 'url(#counter)') +
              at(147, 340, logo) +
              plant(20, 400, 0.8),
          ),
        ) +
        person(323, 677, 0.78, 3, '#d58c65', true, 'phone') +
        person(862, 657, 0.78, 0, chalk, false, 'reach') +
        person(499, 761, 0.86, 1, ink, false, 'walk') +
        person(666, 795, 0.92, 0, '#5b8d82', true, 'stand') +
        (workshop
          ? at(
              578,
              663,
              stroke('M-81 0V114M81 0V114', dark, 13) +
                box(-103, -8, 206, 25, 'url(#counter)') +
                repeat(4, (i) => box(-66 + i * 34, -17, 28, 13, i % 2 ? ink : light)),
            )
          : '')
      )
    }
    const flow = [
      methods.includes('02A') ? '错峰签到' : check ? '签到领指引' : '签到入场',
      split ? '分场次入场' : signs ? '核对场次' : '现场引导',
      zoneName,
      methods.includes('16F') ? '异常补救' : end ? '离场回顾' : '离场',
    ]
    return (
      (race ? track() : show ? stage() : hall()) +
      box(0, 835, 1200, 125, night) +
      repeat(4, (i) =>
        at(
          85 + i * 284,
          887,
          oval(0, -10, 21, 21, light) +
            field(0, -3, '0' + (i + 1), 17, 34, night, 800) +
            left(42, 0, flow[i], 29, 144, chalk, 600) +
            (i === 3 ? '' : stroke('M197 -11H224M216 -19L224 -11L216 -3', light, 3)),
        ),
      ) +
      field(600, 938, p.series || '入场  /  参与  /  离场', 21, 1000, light, 500)
    )
  }
  function blueprint() {
    const modular = has(/分步试行|拆成准备/) || methods.includes('06D')
    const pilot = has(/试点|试行|小范围/, 3)
    const follow = has(/复盘|后续支持|跟进/)
    const retest = methods.includes('16B')
    const stages = [
      [
        '需求方',
        methods.includes('03A')
          ? '锁定难点'
          : methods.includes('03F')
            ? '先定标准'
            : methods.includes('12C')
              ? '单一目标'
              : '明确目标',
        '需求清单',
        '使用场景',
        '验收标准',
      ],
      [
        '实施团队',
        modular ? '分步试行' : methods.includes('10A') ? '示范后试行' : pilot ? '小范围试行' : '执行方案',
        modular ? '阶段记录' : '实施记录',
        '步骤与分工',
        modular ? '继续条件' : '问题与处理',
      ],
      [
        '验收人',
        retest ? '复核效果' : follow ? '验收与复盘' : '核对结果',
        '验收单',
        '逐项对照',
        retest ? '约期再试' : follow ? '复盘与跟进' : '通过或返工',
      ],
    ]
    const deliverable = ([, , file, one, two]) =>
      group('rotate(-6)', box(-116, 9, 225, 162, '#d9dcd8', 5)) +
      box(-109, 17, 218, 161, '#ffffff', 5) +
      path('M-109 23Q-109 17 -103 17H103Q109 17 109 23V67H-109Z', ink) +
      field(0, 51, file, 25, 190, fg, 750) +
      repeat(2, (i) =>
        at(
          -79,
          86 + i * 39,
          stroke('M0 0H17V17H0Z', wallInk, 2) + left(36, 17, i ? two : one, 21, 136, dark, 500),
        ),
      )
    return (
      box(0, 0, 1200, 960, '#f6f5ef') +
      '<pattern id="dotGrid" width="25" height="25" patternUnits="userSpaceOnUse">' +
      oval(12, 12, 1.2, 1.2, '#d1d4cf') +
      '</pattern>' +
      box(0, 0, 1200, 960, 'url(#dotGrid)') +
      header(0, 143, '角色、流程与交付物') +
      left(65, 203, '试行目标', 24, 157, wallInk, 750) +
      left(238, 203, c.goal || q, 26, 886, dark, 600) +
      repeat(3, (i) =>
        at(
          243 + i * 357,
          526,
          fade(oval(0, -164, 119, 119, light), 0.56) +
            (i === 0
              ? person(-18, -84, 0.68, 1, wallInk, false, 'phone')
              : i === 1
                ? person(-50, -86, 0.65, 0, ink, false, 'reach') +
                  person(43, -89, 0.63, 3, leaf, true, 'reach')
                : person(9, -84, 0.68, 0, leaf, true, 'phone')) +
            box(-93, -111, 186, 46, dark, 23) +
            field(0, -79, stages[i][0], 26, 165, chalk, 700) +
            stroke('M0 -65V-40M0 40V77', dark, 3, 'stroke-dasharray="5 6"') +
            box(-146, -40, 292, 80, ink, 8) +
            field(-103, 10, '0' + (i + 1), 23, 55, fg, 650) +
            fade(box(-68, -20, 1.5, 40, fg), 0.55) +
            field(39, 11, stages[i][1], 31, 183, fg, 730) +
            (i === 2 ? '' : stroke('M156 0H200M189 -9L200 0L189 9', dark, 5)) +
            at(0, 65, deliverable(stages[i])),
        ),
      ) +
      stroke('M1109 526H1154V826H46V526H77M67 516L77 526L67 536', wallInk, 3, 'stroke-dasharray="7 8"') +
      box(380, 800, 440, 52, '#f6f5ef') +
      field(600, 835, '未达到标准，调整后再试', 24, 417, dark, 600) +
      box(0, 876, 1200, 84, dark) +
      field(600, 928, p.series || '角色  /  流程  /  交付物', 25, 1060, chalk, 550)
    )
  }
  const views = {
    product: productView,
    venue: room,
    content: publication,
    event: liveEvent,
    solution: blueprint,
    app: () => journey(true),
    service: () => journey(false),
  }
  const body = views[p.form]()
  const renderResult = `<svg width="1200" height="960" viewBox="0 0 1200 960" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${safe(q + ' · ' + packForms[p.form])}"><defs>${defs}</defs>${body}</svg>`
  return renderResult
}

// Conceptual circulation, not a measured survey. Both views use the same brief and methods.
function floorSvg(p, { ink, fg, box, field, path, repeat, title, label }) {
  const { q = p.sub || label, plan = '', methods = [] } = p.context || {}
  const codes = methods.map((x) => x.id || x)
  const themes = codes.includes('06D') || /观影|场景分区|通勤随手吃/.test(plan)
  const { retail: store, fresh, library, food: cafe, kind, areas: baseAreas, service: reception } = spaceDesign(q, themes)
  const two = codes.includes('09D') || /慢逛|双动线|快慢|分流/.test(plan)
  const supply = codes.includes('15A') || /错峰补货/.test(plan)
  const pickup = codes.includes('10D') || /取货|自提/.test(plan)
  const signs = codes.includes('11E') || /货架导视|陈列岛导视|颜色编码/.test(plan)
  const service = reception || (store ? (pickup ? '取货与收银' : '收银台') : library ? '借还台' : cafe ? '取餐台' : '服务台')
  const movie = /观影/.test(plan) || (codes.length === 1 && codes[0] === '06D' && !/通勤/.test(plan))
  const areas =
    kind === 'snack' && themes
      ? [movie ? '观影' : '通勤随手吃', '办公室分享', movie ? '聚会' : '周末聚会']
      : baseAreas
  const dark = '#172f4c',
    blue = p.ink === 4 ? fg : ink,
    orange = '#bc4922'
  const line = (d, color = dark, width = 3, attrs = '') =>
    path(
      d,
      'none',
      `stroke="${color}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round" ${attrs}`,
    )
  const text = (x, y, s, sz = 25, w = 192, fill = dark) => field(x, y, s, sz, w, fill, 650)
  const arrow = (x, y, deg, color) =>
    `<path transform="translate(${x} ${y}) rotate(${deg})" d="M-15 -14 L12 0 -15 14 Z" fill="${color}"/>`
  const bay = (x, y, w, h, s, fill = '#e2e9ee') =>
    box(x, y, w, h, fill, 8) +
    line(`M${x + 12} ${y + 9}h${w - 24}`, '#ffffff', 3) +
    text(x + w / 2, y + h / 2 + 10, s, 24, w - 14)
  const islands = areas
    .map((area, i) => {
      const x = 254 + i * 257
      const color = themes || signs ? ['#ffe3cb', '#c8e4db', '#c9dff9'][i] : '#e4e9ed'
      return (
        box(x, 359, 175, 166, color, 7) +
        repeat(2, (j) => repeat(5, (k) => box(x + 9 + k * 32, 370 + 112 * j, 29, 32, '#ffffff', 3))) +
        text(x + 87, 452, (signs ? '0' + (i + 1) + '  ' : '') + area, 25, 160)
      )
    })
    .join('')
  const front = store
    ? [two ? '快选区' : '入口导视', /试吃/.test(plan) ? '试吃区' : fresh ? '称重区' : '咨询台']
    : [kind === 'study' ? '空座导引' : '入口导视', library ? '新书推荐' : '等候区']
  const drawing = [
    box(0, 0, 1200, 960, '#f5f6f3'),
    box(0, 0, 1200, 120, ink),
    text(168, 72, title, 43, 260, fg),
    text(733, 62, label, 32, 790, fg),
    text(
      733,
      98,
      [previewSubtitle(p, '平面动线图'), p.series].filter(Boolean).join('    /    '),
      20,
      770,
      fg,
    ),
    box(48, 154, 1104, 634, '#ffffff'),
    repeat(27, (i) => line('M' + (66 + 41 * i) + ' 154v630', '#edf1f1', 1)),
    repeat(15, (i) => line('M48 ' + (185 + 41 * i) + 'H1152', '#edf1f1', 1)),
    line('M150 788H48V154H1152V788H971M856 788H269', dark, 9),
    bay(
      78,
      179,
      1044,
      63,
      store ? (supply ? '错峰补货  /  后场通道' : '后场  /  补货通道') : '后场  /  员工通道',
    ),
    repeat(
      4,
      (i) => box(78, 278 + 123 * i, 66, 111, '#dde4ea', 4) + box(1056, 278 + 123 * i, 66, 111, '#dde4ea', 4),
    ),
    islands,
    bay(266, 646, 172, 94, front[0], two ? '#d4e4fe' : '#e2e9ee'),
    bay(464, 646, 172, 94, front[1]),
    bay(690, 646, 170, 94, service, '#cbe5dc'),
    line('M204 817V610Q204 586 228 586H888Q912 586 912 610V813', blue, 10),
    arrow(204, 665, -90, blue),
    arrow(552, 586, 0, blue),
    arrow(912, 774, 90, blue),
    line(
      'M204 586V319Q204 295 228 295H976Q1000 295 1000 319V562Q1000 586 976 586H913',
      orange,
      8,
      'stroke-dasharray="17 14"',
    ),
    arrow(204, 449, -90, orange),
    arrow(558, 295, 0, orange),
    arrow(1000, 466, 90, orange),
    text(204, 853, '入口'),
    text(912, 853, '出口'),
    line('M72 911h66', blue, 9),
    text(244, 920, two ? (store ? '快选动线' : '直达动线') : '主要动线'),
    line('M376 911h70', orange, 8, 'stroke-dasharray="16 11"'),
    text(550, 920, store ? '慢逛环线' : '环游动线'),
    text(933, 920, '概念布局 · 未按实际比例绘制', 22, 400, '#475d72'),
  ].join('')
  return `<svg width="1200" height="960" viewBox="0 0 1200 960" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${safe(q)} · 平面动线图">${drawing}</svg>`
}
