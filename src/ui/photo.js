const looks = {
  object: {
    title: '材质特写',
    line: '低机位，侧光勾出材质与轮廓',
    set: '与产品用途相符的极简台面，背景色从产品自身提取，主体稳定放置',
    light:
      '以85mm中长焦从略低机位仰拍，真实透视。主体约占画高七成，外轮廓完整。用一条狭长的柔光从右上方擦过曲面，另一侧保留深色反射，边缘出现细亮轮廓。让哑光、细纹、接缝和反光材料呈现不同的高光宽度。背景明暗拉开层次，台座有明确接触阴影。',
  },
  sky: {
    title: '户外主图',
    line: '低角度正面，自然天光衬托包装',
    set: '根据商品用途选择简洁的户外实景，开阔背景，自然光照亮正面',
    light:
      '镜头贴近台面略微仰拍，完整产品居中，占画高约三分之二，正面几乎与感光面平行，只见少许侧面厚度。上方留出开阔空间。单侧硬日光照出印刷色块、边角与轻微起伏，向另一侧投下干净的短斜影。明快饱和的色彩，品牌名在缩略图中依然清楚。',
  },
  flatlay: {
    title: '静物俯拍',
    line: '垂直俯拍，实物烘托风味和触感',
    set: '日光下的彩色桌面，主体斜放，少量相关物件从边缘入画',
    light:
      '镜头垂直向下90度，没有地平线。主体正标朝镜头，沿对角线轻转约12度，占画面长边六成。液体容器密闭，开启的容器保持直立。使用与包装形成色彩对比的哑光台面，日光由左上方斜入，玻璃折射、纤维、食物切面与落影精确。配景不遮住标签。',
  },
  garden: {
    title: '自然光影',
    line: '浅景深，叶隙日光照亮产品',
    set: '选择与产品气味、色彩或使用环境相符的自然实景，台面与瓶身质感形成对比',
    light:
      '从接近标签高度的机位用中长焦拍摄。真实台面承托前景，主体占画高六成，背景化成自然光斑，少量相关前景虚化。清晨侧逆光勾出瓶肩或轮廓，前方柔和反光让标签清晰。纸张保持干燥，耐水容器可有少量自然小水珠。',
  },
}
const photoStyles = {
  auto: '按品类自动匹配',
  ...Object.fromEntries(Object.entries(looks).map(([k, x]) => [k, x.title])),
  shelf: '真实使用场景',
  hero: '简洁棚拍',
  family: '系列陈列',
  detail: '结构细节',
}
const frames = { portrait: '竖版主图', square: '方形主图' }
const hardware = (b) =>
  /音箱|音响|耳机|风扇|加湿器|净化器|台灯|吹风机|剃须刀|咖啡机|榨汁机|磨豆机|水壶|保温杯|充电器|充电宝|键盘|鼠标|手表|speaker|headphone/i.test(
    b.q,
  ) || b.t === 'device'
function preferredLook(b) {
  if (['service', 'app', 'venue'].includes(b.t)) return 'shelf'
  if (hardware(b)) return 'object'
  if (/沐浴|护肤|洗护|洗发|护发|香水|香氛|面霜|护手|精华|body wash|shampoo|perfume/i.test(b.q))
    return 'garden'
  if (/猫粮|狗粮|犬粮|宠物|猫砂|冻干|cat food|dog food/i.test(b.q) || b.t === 'pet') return 'sky'
  if (/咖啡|果汁|茶叶|乳饮|西柚|烘焙|面包|水果|燕麦|巧克力|果酱|果茶|juice|coffee/i.test(b.q))
    return 'flatlay'
  return { food: 'flatlay', care: 'garden', house: 'object', wear: 'flatlay' }[b.t] || 'sky'
}
const activeLook = (p, b = brief) => (p.photo === 'auto' ? preferredLook(b) : p.photo)
function directionScene(p, m, k) {
  if (p.location?.trim()) return p.location.trim()
  if (looks[k]) return looks[k].set
  return {
    shelf: /咖啡|挂耳/.test(brief.q) && choice === '10A' ? '办公室茶水间，细水流落在挂耳滤袋上' : m.scene,
    hero: '简洁中性无缝影棚与柔和渐变背景',
    family: '同品牌三个规格在同一桌面错落陈列',
    detail: '真实台面上，产品打开并展示核心结构',
  }[k]
}
function propNote(q) {
  if (/咖啡|挂耳|coffee/i.test(q)) return '边缘裁入一小杯黑咖啡和几颗真实烘焙咖啡豆，杯沿折射出暖色光线。'
  if (/果汁|果茶|西柚|柑橘|橙汁|juice/i.test(q))
    return '如品名明确了水果种类，摆同一种鲜果和切面，果肉自然透光。未指定水果时只用玻璃杯。'
  if (/茶叶|茶包|乌龙|绿茶/.test(q)) return '以一只薄瓷茶盏和少量茶叶表现冲泡前后的质感。'
  return '只选一至两件与该产品直接相关的道具置于画面边缘，避免暗示未经确认的原料或附赠品。'
}
function packPrompt(p, m = studioContext()) {
  const k = activeLook(p),
    pal = inks[p.ink],
    look = looks[k],
    realDevice = hardware(brief),
    site = directionScene(p, m, k)
  const frame = p.frame === 'square' ? '方形单幅' : '竖版单幅，构图适合3:4画幅，四周留出裁切余地'
  const shot =
    look?.light ||
    {
      hero: '四分之三正面拍摄，主光与反光板塑造体积，背景无杂物。',
      family: '以同一机位呈现可比较的大小和容量，统一品牌字标与视觉节奏，正面互不遮挡。',
      detail: '用微距镜头表现实际部件的咬合、开合或使用反馈，一个主体，保留可辨认的整体轮廓。',
      shelf:
        '按生活尺度呈现实际使用中的关键一步。50mm镜头，现场光和自然投影，产品锐利，环境适当虚化，动作与设计吻合。',
    }[k]
  const subject =
    p.form === 'app'
      ? '手机实际使用中的应用界面，屏幕透视与反光自然。'
      : p.form === 'card'
        ? '在真实交付现场展示服务卡套，纸卡与手部比例自然。'
        : realDevice
          ? '展示可直接使用的成品本体，构造与实际功能吻合。主视觉只保留本体，品牌小面积压印在机身合适位置，省略外包装和所有辅助文字。'
          : brief.t === 'wear'
            ? '服饰或配件实物为主，吊牌上的品牌字清晰，包装退居其次。'
            : '以' +
              packForms[p.form] +
              '为品牌载体。' +
              (k === 'garden' && ['tube', 'bottle'].includes(p.form)
                ? '容器在前、匹配的纸盒在后并排，二者宽高与容量匹配，共用同一套品牌设计。'
                : '')
  const surface = {
    box: '哑光纸纤维、细小折痕、纸张厚度与切边',
    pouch: '热封压纹、实际充填体积、底部折角与少量受力褶皱',
    can: '拉环、罐口卷边和弧形金属反射',
    bottle: '瓶肩、瓶壁厚度、标签贴合、瓶盖或泵头结构及真实折射',
    tube: '软管封边、软性管壁细微起伏与可开启的盖子',
    bag: '提手承力、缝线和真实垂坠感',
    card: '纸卡厚度、油墨与压印',
    app: '屏幕玻璃反射与真实边框',
  }[p.form]
  const identity = realDevice
    ? '品牌仅标「' + p.name + '」，设计名称只作理解。'
    : '品牌「' +
      p.name +
      '」和品名「' +
      p.label +
      '」为正面文字，优先准确简洁。' +
      (p.sub && p.sub !== p.label ? '辅助文字「' + p.sub + '」。' : '') +
      (p.series ? '小字「' + p.series + '」。' : '')
  return [
    '一张可用于新品发布的写实商业摄影，' + frame + '。摄影方向为' + photoStyles[k] + '。',
    '主体为' + brief.q + '「' + p.label + '」。' + subject,
    '布景与动作　' + site + '。',
    shot,
    k === 'flatlay' ? propNote(brief.q) : '',
    '设计资料仅用于理解产品形态与目标场景，不作为画面文字。' +
      (p.location?.trim() ? '' : '目标场景为' + String(m.scene).slice(0, 130) + '。') +
      String(m.plan).slice(0, 410),
    identity,
    '品牌配色采用' +
      pal[0] +
      '，主色 ' +
      pal[1] +
      '、副色 ' +
      pal[2] +
      '、文字 ' +
      pal[3] +
      '、点缀 ' +
      pal[4] +
      '。' +
      (realDevice
        ? '外壳质感符合制作工艺，保留真实接缝和使用部件。'
        : '以' + packStyle[p.style] + '为识别图案，表现' + surface + '。'),
    '真实相机成像，适度微小瑕疵，结构可制造，接触阴影和反射与主光一致。只给一幅完整照片。避免浮空、塑料般的过度磨皮、三维渲染感、样机拼贴、画外标题、平台水印、界面角标、页码。不得虚构配料、营养数字、规格、功效、认证、价格或其他品牌。',
    p.extra,
  ]
    .filter(Boolean)
    .join('\n')
}
