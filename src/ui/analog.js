const analogPairs = [
  [
    'X1',
    '10A',
    '都在解决倒水这一步。小久保把持续注水交给小孔，HARIO 让使用者选两档流速。先分开验证想要省事还是想要控制。',
  ],
  [
    'X4',
    '02C',
    '聚会时不想喝普通啤酒，旅途中没条件冲洗头发。分别找出想保留的体验和想省掉的环节，再测试是否有人主动换用。',
  ],
  [
    'X3',
    '13C',
    '社区小店把晚餐选择放在回家路上，办公室零食架把补给放到楼层里。画出用户原先为一次补给绕了多少路。',
  ],
  [
    'X2',
    '04B',
    '把唇彩插在手机壳里，或把香水挂在包上。两者都借用了出门一定会带的东西。观察一周之后用户是否还愿意带它。',
  ],
  ['10F', '07D', '果蔬配料与搅打设备分开，键盘底座与偏好部件分开。先固定通用部分，把最后选择留给使用者。'],
  [
    '15E',
    '16C',
    '生鲜可以调整直采和交到家门的时间，日用品也可以由零售端反向确定制造规格。比较完整履约费用。',
  ],
  ['01B', 'H19', '收藏者把角色挂在包上，跑者把竞速鞋的外观带入日常训练。看产品能不能进入真实的群体活动。'],
  ['H14', '02E', '林间步道和自助拍照亭都让来访者亲自参与。要区分路过拍照、付费体验和再次到访。'],
  [
    'X5',
    'H23',
    '豆乳把少用一种原料写在正面，蛋白棒则突出每份的营养信息。先核对消费者如何理解，再看盲尝之后还会不会选。',
  ],
  ['08B', '07F', '粉底换成按压取用的气垫结构，玻璃餐盒兼作烹饪容器。跨领域借用的是动作和接口。'],
  ['H22', '11F', '用熟悉的食物轮廓做包，或用日常生活记忆命名气味。遮住标志后再测能否认出风格。'],
  ['04F', '04A', '星形贴让人自主展示，拟音装置帮助保留隐私。同一个社交处境可以有相反的设计。'],
]
function refFor(id) {
  return kit.external[id] || byid.get(id)
}
function refImage(id) {
  const r = refFor(id)
  if (!r?.img) return photo(r)
  return '<img class="real" alt="' + safe(r.product) + '" src="' + r.img + '">'
}
function fullAnalog(id) {
  const r = refFor(id)
  return (
    '<section><h3>' +
    safe(r.brand) +
    '</h3><p>' +
    safe(r.product) +
    '</p>' +
    (r.img
      ? refImage(id) +
        '<div class="credit"><span>' +
        safe(r.market) +
        '</span>' +
        rlink(r.url, '品牌资料与图源') +
        '</div>'
      : visual(r, 'pair')) +
    '<p>' +
    safe(r.design) +
    '</p>' +
    (r.refs ? refs(r) : '') +
    '</section>'
  )
}
function lensList() {
  modal(
    '方法图鉴 · 12 个角度',
    '<p class="muted">每个角度配两种真实做法。点图对照产品与使用场景，再选一个方法用于当前品类。</p><div class="lensgrid">' +
      lenses
        .map((x, i) => {
          const [id, other] = analogPairs[i]
          return (
            '<section>' +
            labButton('contrastLens', refImage(id) + x.name, 'slidebtn', i) +
            '<p>' +
            safe(refFor(id).brand + ' × ' + refFor(other).brand) +
            '</p><div>' +
            labButton('contrastLens', '对照案例 ↗', 'subtle', i) +
            labButton('lens', '用此方法 →', 'linkbtn', i) +
            '</div></section>'
          )
        })
        .join('') +
      '</div>',
  )
}
function contrastLens(i) {
  const [a, b, lesson] = analogPairs[i],
    x = lenses[i]
  modal(
    x.name + ' · 案例对照',
    '<div class="rrow">' +
      labButton('lenslist', '← 方法图鉴', 'linkbtn') +
      labButton('lens', '用此方法推演 →', 'primary', i) +
      '</div><p class="rule">' +
      safe(lesson) +
      '</p><div class="analogPair two">' +
      fullAnalog(a) +
      fullAnalog(b) +
      '</div><p class="muted">验证建议　' +
      x.check +
      '</p><small>方法参考《产品创新之新消费品牌》第 ' +
      x.pages.join('、') +
      ' 页。对照案例与图像另选，见各自来源。</small>',
  )
}
function researchNote(b) {
  const x = lensOf(b)
  if (!x) return ''
  const [id, , lesson] = analogPairs[b.lens],
    r = refFor(id)
  return (
    '<div class="seminar"><div>' +
    labButton('contrastLens', refImage(id), 'slidebtn', b.lens) +
    '<small>' +
    safe(r.brand) +
    ' · ' +
    rlink(r.url || pics[id][0], '图源') +
    '</small></div><div><b>' +
    x.name +
    ' · ' +
    safe(r.brand) +
    ' 与 ' +
    safe(refFor(analogPairs[b.lens][1]).brand) +
    '</b><p>' +
    safe(lesson) +
    '</p><p><b>应用到当前方案</b>　' +
    safe(x.move) +
    '</p><p>' +
    safe(x.check) +
    '</p>' +
    labButton('contrastLens', '看真实案例对照 ↗', 'linkbtn', b.lens) +
    '<small>方法参考第 ' +
    x.pages.join('、') +
    ' 页</small></div></div>'
  )
}
