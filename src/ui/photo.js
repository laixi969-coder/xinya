const looks = {
  object: {
    title: '材质特写',
    line: '低机位，侧光勾出材质与轮廓',
    set: '主体稳落在同色系低台上，背景为无缝渐变，台面边沿带一道细亮反射，暗部有色彩和纹理',
    light:
      '以85mm中长焦从略低机位仰拍，真实透视。主体约占画高七成，外轮廓完整。用一条狭长的柔光从右上方擦过曲面，另一侧保留深色反射，边缘出现细亮轮廓。让哑光、细纹、接缝和反光材料呈现不同的高光宽度。背景明暗拉开层次，台座有明确接触阴影。',
  },
  sky: {
    title: '户外主图',
    line: '低角度正面，自然天光衬托包装',
    set: '晴天的浅色石台，饱和蓝天与少量松软白云形成留白，正面有日光，投影斜落在台面上',
    light:
      '镜头贴近台面略微仰拍，完整产品居中，占画高约三分之二，正面几乎与感光面平行，只见少许侧面厚度。上方留出开阔空间。单侧硬日光照出印刷色块、边角与轻微起伏，向另一侧投下干净的短斜影。明快饱和的色彩，品牌名在缩略图中依然清楚。',
  },
  flatlay: {
    title: '静物俯拍',
    line: '垂直俯拍，实物烘托风味和触感',
    set: '明亮斜阳下的彩色哑光桌面，主体斜放，棉质网袋一角从画外伸入，投下疏密自然的网格影子',
    light:
      '镜头垂直向下90度，没有地平线。主体正标朝镜头，沿对角线轻转约12度，占画面长边六成。液体容器密闭，开启的容器保持直立。使用与包装形成色彩对比的哑光台面，日光由左上方斜入，玻璃折射、纤维、食物切面与落影精确。配景不遮住标签。',
  },
  garden: {
    title: '自然光影',
    line: '浅景深，叶隙日光照亮产品',
    set: '花园中微粗的浅色石台，后景为深绿树荫，镜头前一小簇离焦花叶，斑驳透光避开品牌字',
    light:
      '从接近标签高度的机位用中长焦拍摄。真实台面承托前景，主体占画高六成，背景化成自然光斑，少量相关前景虚化。清晨侧逆光勾出瓶肩或轮廓，前方柔和反光让标签清晰。纸张保持干燥，耐水容器可有少量自然小水珠。',
  },
}
const productStyles = {
  auto: '按品类自动匹配',
  ...Object.fromEntries(Object.entries(looks).map(([k, x]) => [k, x.title])),
  shelf: '真实使用场景',
  hero: '简洁棚拍',
  family: '系列陈列',
  detail: '结构细节',
}
const experienceViews = {
  floor: {
    overhead: [
      '平面动线图',
      '从上方对照各分区、出入口与通行路线。',
      '正交俯视完整平面。明确入口、出口、服务节点和相邻区域，分色标注通行方向和停留区域。使用短中文标识和一致的图例。',
    ],
  },
  venue: {
    panorama: [
      '空间全景',
      '从入口看向主要分区，让人能判断前进方向。',
      '在入口以人眼高度使用24mm移轴广角，校正垂直线。前景以入口边缘框景，中景显出核心分区与连续通道，远景保留完整目的地。通过少量自然行动的人物呈现真实尺度，空间占据主体。',
    ],
    interior: [
      '空间品牌主图',
      '让近处的材质成为视线起点，沿真实通道看清空间和使用方式。',
      '站在空间内部，以接近人的视线高度斜向取景，竖线端正。保留一处有辨识度的近景和连续可走的通道，远处人物交代尺度。墙面与顶面留白，画面边缘干净。',
    ],
    entrance: [
      '入口与导视',
      '让初次到访者看清从哪里进入。',
      '从场地外围斜向拍摄真实入口。招牌、入口界面、第一步指引与进入后的可见空间形成连续视线，保留入口两侧环境与人的尺度。',
    ],
    zone: [
      '分区与动线',
      '从转角观察相邻区域如何衔接。',
      '从场地内部的关键选择点观察分区。呈现一条清楚可走的路径、两侧不同功能和能被看见的方向标识。以人物的视线和移动方向体现选择。',
    ],
  },
  content: {
    editorial: [
      '封面与篇章',
      '从主视觉看出内容主题、篇章层级和阅读顺序。',
      '一幅专业编辑设计作品展示。用一个独立的主题图像、克制的标题和清晰的版心呈现封面，辅以一段来自同一作品的篇章预览。遵守媒介实际比例。',
    ],
    excerpt: [
      '内容选段',
      '突出一个可以直接试读或试听的片段。',
      '展示一段有代表性的内容及上下文，保留标题、当前位置和继续入口，字号、行距、对齐方式符合阅读顺序。',
    ],
  },
  event: {
    live: [
      '活动现场',
      '捕捉参与者做出关键动作的真实瞬间。',
      '纪实商业摄影，35mm 现场视角。近景有自然入画的参与者，中景捕捉核心环节，远景交代场地边界和活动标识。人物有不同姿态，运动边缘有轻微动感，焦点落在行动上。',
    ],
    arrival: [
      '签到与入场',
      '交代如何找到入口并加入活动。',
      '从抵达者视角拍摄引导、签到和场内第一个活动触点，保留开阔视线与人流尺度。',
    ],
  },
  solution: {
    delivery: [
      '交付方案图',
      '展示各方如何试行并核对成果。',
      '以精简流程图呈现目标、关键步骤和结果核验。按角色分行，清晰呈现每次交接和验收依据。',
    ],
    roles: [
      '协作分工图',
      '看清参与角色与交接责任。',
      '以角色泳道呈现先后次序、每一步的负责人、交付对象和反馈路径，沿单一方向阅读。',
    ],
  },
  service: {
    encounter: [
      '服务现场',
      '突出用户与服务人员的关键互动。',
      '聚焦服务流程中的一次真实交接。用50mm平视拍摄单一瞬间，手势、视线与回应形成视觉焦点，衣物织纹和皮肤细节自然，侧窗光柔和过渡到背景，远处保留能辨认场景的细节。',
    ],
    journey: [
      '服务流程',
      '从提出要求到完成确认，展示每次交接。',
      '在同一幅画面中横向组织三个连续场景。相同的参与者先说清需求，再完成关键动作，最后共同核对结果。角色、地点与时间关系一致，每一段只强调一个可观察的变化。',
    ],
    handover: [
      '交付确认',
      '展示用户如何核对结果和提出修改。',
      '聚焦完成服务时的双方确认动作。把执行者展示结果、用户核对要求与后续联系入口放在同一场景内，主次清楚。',
    ],
  },
  app: {
    interface: [
      '应用界面',
      '展示用户首次进入时能做的第一件事。',
      '正视呈现一张完整的可操作界面。突出当前任务和一个主要操作，展示与任务有关的内容、导航与清楚的状态。按真实屏幕比例组织信息，预留安全区域。',
    ],
    interaction: [
      '任务流程',
      '并列展示操作前、操作中和完成后的界面。',
      '同一画面中展示相同应用的三个连续界面，从发起操作到确认输入再到获得结果。保持导航、字号、数据与操作对象一致，清楚表现状态变化。',
    ],
    outcome: [
      '结果与反馈',
      '展现完成状态和下一步选择。',
      '正视呈现任务完成后的结果界面。强调已完成的内容、可核对的结果与下一步行动，提供修改或返回入口。保持信息层级清晰。',
    ],
  },
}
const photoStyles = {
  ...productStyles,
  ...Object.fromEntries(
    Object.values(experienceViews).flatMap((views) =>
      Object.entries(views).map(([key, [title]]) => [key, title]),
    ),
  ),
}
function studioPhotos(p, b = brief) {
  const views = experienceViews[studioMode(p, b)]
  return views
    ? { auto: '按表现形式匹配', ...Object.fromEntries(Object.keys(views).map((k) => [k, photoStyles[k]])) }
    : productStyles
}
const frames = { portrait: '竖版主图', square: '方形主图' }
const hardware = (b) =>
  !studioMode(null, b) &&
  (/音箱|音响|耳机|风扇|加湿器|净化器|台灯|吹风机|剃须刀|咖啡机|榨汁机|磨豆机|水壶|保温杯|充电器|充电宝|键盘|鼠标|手表|speaker|headphone/i.test(
    b.q,
  ) ||
    b.t === 'device')
function preferredLook(b) {
  if (freshRetail(b)) return 'interior'
  if (experienceViews[b.t]) return Object.keys(experienceViews[b.t])[0]
  if (suggestedForm(b) === 'product') return b.t === 'wear' ? 'flatlay' : 'object'
  if (hardware(b)) return 'object'
  if (/沐浴|护肤|洗护|洗发|护发|香水|香氛|面霜|护手|精华|body wash|shampoo|perfume/i.test(b.q))
    return 'garden'
  if (/猫粮|狗粮|犬粮|宠物|猫砂|冻干|cat food|dog food/i.test(b.q) || b.t === 'pet') return 'sky'
  if (/咖啡|果汁|茶叶|乳饮|西柚|烘焙|面包|水果|燕麦|巧克力|果酱|果茶|juice|coffee/i.test(b.q))
    return 'flatlay'
  return { food: 'flatlay', care: 'garden', house: 'object', wear: 'flatlay' }[b.t] || 'sky'
}
function activeLook(p, b = brief) {
  const mode = studioMode(p, b)
  const views = experienceViews[mode]
  if (views)
    return Object.hasOwn(views, p.photo) ? p.photo : mode === b.t ? preferredLook(b) : Object.keys(views)[0]
  return !p.photo || p.photo === 'auto' || !Object.hasOwn(productStyles, p.photo) ? preferredLook(b) : p.photo
}
function directionScene(p, m, k, b = brief) {
  if (p.location?.trim()) return p.location.trim()
  if (studioMode(p, b)) return m.scene
  if (p.form === 'product' && k === 'flatlay') return '整洁的哑光桌面，产品自然平铺，接触边缘留有浅影'
  if (p.form === 'product' && k === 'object' && /桌|床|柜|椅|冰箱|洗衣机|空调|汽车/.test(b.q))
    return '宽敞的真实使用空间，保留地面与墙面的关系，展现正确体量'
  if (looks[k]) return looks[k].set
  return {
    shelf:
      b.t === 'food' && /咖啡|挂耳/.test(b.q) && (m.methods?.[0]?.id || m.methods?.[0]) === '10A'
        ? '办公室茶水间，细水流落在挂耳滤袋上'
        : m.scene,
    hero: '简洁中性无缝影棚与柔和渐变背景',
    family: '同品牌三个规格在同一桌面错落陈列',
    detail: '对准产品实际存在的连接处或操作部位，近景展示结构',
  }[k]
}
function propNote(q) {
  if (/咖啡|挂耳|coffee/i.test(q)) return '边缘裁入一小杯黑咖啡和几颗真实烘焙咖啡豆，杯沿折射出暖色光线。'
  if (/果汁|果茶|西柚|柑橘|橙汁|juice/i.test(q))
    return '如品名明确了水果种类，摆同一种鲜果和切面，果肉自然透光。未指定水果时只用玻璃杯。'
  if (/茶叶|茶包|乌龙|绿茶/.test(q)) return '以一只薄瓷茶盏和少量茶叶表现冲泡前后的质感。'
  return '只选一至两件与该产品直接相关的道具置于画面边缘，避免暗示未经确认的原料或附赠品。'
}
// Translate a commercial still life's light and texture to the scale of a room.
// Keep the brand photograph distinct from a facade survey or a floor plan.
function venuePhoto(space, look, q, location) {
  const material = space.vegOnly
    ? '带有细密叶脉的嫩绿叶菜、沾着少量水珠的深绿瓜皮与哑光的菌菇，叶梗透光'
    : space.fruitOnly
      ? '带叶柑橘、红心西柚和青梨，柑橘皮有细密油胞，青梨表面有细小斑点'
      : '橙红的带叶柑橘和层叠的翠绿叶菜，果皮有细密油胞，薄叶边缘透光，只在叶脉上有几滴亮晶晶的水珠'
  const fresh =
    space.fresh &&
    '低矮的弧形鲜货岛上陈列' + material + '。大小、朝向有变化，成片的色块间留有刚被挑走几颗的空隙。'
  if (look !== 'interior') {
    if (fresh) return [fresh, '人物与货架保持日常比例。侧光落在鲜货上，保留自然原色和柔和的接触阴影。']
    return null
  }
  const focus = fresh
    ? '镜头已走进卖场，朝向岛台转角。近处的低岛从画面左下方切入，占下方约三分之一，圆弧向中景延伸。画面右侧留出完整通道，视线能越过岛台看到远处的冷柜、选购的顾客和收银区。'
    : '就近拍摄' + q + '里最能体现用途的一处设施，用边缘线引向正在使用它的人，沿行走动线交代相邻区域。'
  const detail =
    space.library || space.kind === 'book'
      ? '书脊的布纹、翻开的纸页与书架的木纹在侧光下清晰可辨。'
      : space.food
        ? '近处是有细小釉面高光的餐具，视线沿台面过渡到点单、制作和取餐区。'
        : space.sport
          ? '防滑地面保留细密颗粒感，训练器材的握把与支架有不同反光。'
          : space.kind === 'shirt'
            ? '近景织物垂坠柔和，能看清纤维走向，衣架之间留出挑选的空隙。'
            : space.retail && !fresh
              ? '近景货架保留层板边缘的反光与商品之间深浅不同的缝隙。'
              : ''
  const surface = fresh
    ? '奶白色细釉砖包覆岛台，收边处一线拉丝不锈钢。以大面积干净的浅色衬托鲜货本色。'
    : '主材保留真实尺度的纹理，近处收边和接缝清晰，粗糙面与光洁面的反光宽度不同。'
  const light = /夜|傍晚|黄昏|无窗|地下/.test(location)
    ? '从场地一侧的主灯打来有方向的掠射光，其他照明只作轻微补光。'
    : '清晨日光从左侧高窗斜落在近景，亮部清透，投下方向一致、边缘略柔的斜影。'
  return [
    focus,
    fresh,
    detail,
    surface,
    light +
      '哑光表面有柔和明暗过渡，金属只留细窄高光，接触阴影扎实。近景质地锐利，中景动作清楚，背景稍柔且仍可辨认空间关系。白色中性，暗部有层次，避免整场泛黄和过度锐化。',
  ]
}
function experiencePrompt(p, m, b, mode) {
  const look = activeLook(p, b)
  const [title, , shot] = experienceViews[mode][look]
  const [palette, primary, secondary, foreground, accent] = inks[p.ink]
  const space =
    mode === 'floor' || mode === 'venue'
      ? spaceDesign(b.q, m.methods?.some((x) => (x.id || x) === '06D') || /场景分区/.test(m.plan))
      : null
  const location = p.location?.trim() || m.scene
  const interior = look === 'interior'
  const direction = mode === 'venue' && venuePhoto(space, look, b.q, location)
  const service = mode === 'service' ? serviceDesign(b.q) : null
  const app = mode === 'app' ? appTask(b.q) : ''
  const remote = service && ['online', 'subscription'].includes(service.kind)
  const [subject, identity] = {
    floor: [
      '一张建筑空间概念平面图',
      '品牌作为图名，保留白底、清晰边界与路线箭头。不要透视、现场照片或虚构尺寸。',
    ],
    content: [
      '一幅内容与课程的视觉设计图',
      contentMedia(b.q)
        ? '用节目的封面艺术、分集标题和播放进度表达真实收听或观看体验。'
        : '按实际载体安排标题、图文和章节索引，突出编辑节奏，文字清晰。',
    ],
    event: [
      '一张活动与赛事的现场照片',
      '服装纹理、光源方向、落地阴影和环境反射符合现场。只在真实标识处呈现活动名称。',
    ],
    solution: [
      '一张综合方案的交付说明图',
      '采用清晰的信息设计、统一对齐和少量强调色。只描绘已知关系，未知角色和条件标为待确认。',
    ],
    venue: [
      interior
        ? '一张「' + b.q + '」品牌广告实景摄影，空间与人在其中的体验是主体'
        : '一幅具有建筑商业摄影质感的写实空间设计效果图',
      '一张完整的实景照片。入口侧光与室内灯光自然衔接，保留明暗层次和墙地交界的接触阴影。清晰分辨木纹、拉丝金属与地面细微反射。品牌仅出现在入口或导视上，避免平面插画、轴测模型、路线箭头、悬浮文字和拼贴。' +
        (space?.retail
          ? '沿通道呈现不同高度的货架、分区导视与收银区，陈列有真实疏密变化，有顾客选购，镜头始终交代整间店。'
          : ''),
    ],
    service: [
      '一幅具有纪实摄影质感、以人的行动为主的服务体验场景图',
      '品牌仅出现在真实服务触点。用人与人或人与系统的交互动作表达流程，避免无关的摆拍和人物特写。',
    ],
    app: [
      '一幅高保真数字应用界面设计图',
      '以界面内容本身为主体，品牌用于导航或启动区。使用统一网格、可读中文和明确的控件状态，省略设备外观和装饰背景。',
    ],
  }[mode]
  const labels = [
    p.name && '品牌「' + p.name + '」',
    p.label && '名称「' + p.label + '」',
    p.sub && p.sub !== p.label && '辅助文字「' + p.sub + '」',
    p.series && p.series !== studioSeries[mode] && studioModes[mode].series + '「' + p.series + '」',
  ].filter(Boolean)
  return [
    subject + '，' + (p.frame === 'square' ? '方形 1:1' : '竖版 3:4') + '。画面方向为' + title + '。',
    shot,
    ...(direction || [identity]),
    space && space.kind !== 'snack' && '分区可参考' + space.areas.join('、') + '，优先采用实际方案中的名称。',
    service &&
      (remote
        ? '以不同地点的远程交流、线上操作和收到确认的瞬间表现服务，避免安排双方见面。'
        : service.topic + '。' + service.detail + '，人物和道具符合实际项目。'),
    app === 'booking' && '呈现可选时段、预约确认或改期的相应状态，避免混入购物车和配送步骤。',
    app === 'shopping' && '围绕查找商品、核对购物车和查看订单状态组织界面。',
    app === 'device' && '展示设备配对、离线记录和恢复同步。提供配对失败重试、查看待补传记录和确认去重结果的入口。',
    app === 'trading' && '突出卖家发布、买家核对撮合结果、双方验收与交接凭据，在订单中提供争议和退款入口。',
    '围绕「' + b.q + '」呈现' + studioModes[mode].subject + '。使用场景为' + location + '。',
    '使用者希望' + String(m.goal).slice(0, 180) + '。',
    '依据当前方案呈现关键改动，以下内容用于理解设计，无需逐字显示。' + String(m.plan).slice(0, 1000),
    labels.length &&
      (interior
        ? '仅在中景留一处小型品牌标识。可用文字为' +
          labels.join('、') +
          '，品牌名优先。其余由陈列和建筑形态传达，画面不出现门头、海报大字、路线箭头或成排吊牌。'
        : '可用文字为' + labels.join('、') + '。优先保证核心名称准确简洁。'),
    '采用' +
      palette +
      '配色，主色 ' +
      primary +
      '、副色 ' +
      secondary +
      '、文字 ' +
      foreground +
      '、点缀 ' +
      accent +
      '。' +
      (['venue', 'event', 'service'].includes(mode)
        ? '品牌配色只用于实际标识，现场材质与人物保持原色。'
        : '以' + packStyle[p.style] + '统一视觉识别。'),
    '避免画外宣传语、水印和无关品牌。不要编造价格、成效、评价或个人信息。',
    p.extra,
  ]
    .filter(Boolean)
    .join('\n')
}
function packPrompt(p, m = studioContext(), b = brief) {
  const mode = studioMode(p, b)
  if (mode) return experiencePrompt(p, m, b, mode)
  const k = activeLook(p, b),
    pal = inks[p.ink],
    look = looks[k],
    product = p.form === 'product',
    realDevice = product && hardware(b),
    site = directionScene(p, m, k, b)
  const frame = p.frame === 'square' ? '方形单幅' : '竖版单幅，构图适合3:4画幅，四周留出裁切余地'
  const shot =
    (product &&
      {
        flatlay: '垂直向下90度拍摄，整体轮廓完整，侧光照出实际纹理与构造。只放同一款式，避免无关的装饰物。',
        sky: '以蓝天为远景，低机位仰拍完整产品，保留自然比例和地面投影。',
        garden: '树荫间的侧逆光表现材质，背景自然虚化。产品保持干燥，结构和配色真实可见。',
        object: looks.object.light.replace('台座', '支撑面'),
      }[k]) ||
    look?.light ||
    {
      hero: '四分之三正面拍摄，主光与反光板塑造体积，背景无杂物。',
      family: '以同一机位呈现可比较的大小和容量，统一品牌字标与视觉节奏，正面互不遮挡。',
      detail: '用微距镜头表现实际部件的咬合、开合或使用反馈，一个主体，保留可辨认的整体轮廓。',
      shelf:
        '按生活尺度呈现实际使用中的关键一步。50mm镜头，现场光和自然投影，产品锐利，环境适当虚化，动作与设计吻合。',
    }[k]
  const subject =
    p.form === 'card'
      ? '在真实交付现场展示服务卡套，纸卡与手部比例自然。'
      : realDevice
        ? '展示可直接使用的成品本体，构造与实际功能吻合。主视觉只保留本体，品牌小面积压印在机身合适位置，省略外包装和所有辅助文字。'
        : product
          ? '展示可直接使用的产品本体，保持实际用途所需的形态、材质与结构。品牌只在适宜位置少量出现。'
          : '以' +
            packForms[p.form] +
            '为品牌载体。' +
            (k === 'garden' && ['tube', 'bottle'].includes(p.form)
              ? '以容器本身为主体，保留可辨认的整体轮廓。'
              : '')
  const surface = {
    product: b.t === 'wear' ? '真实的织物或配件材质、自然垂坠与连接细节' : '实际材质、边缘和连接细节',
    box: '哑光纸纤维、细小折痕、纸张厚度与切边',
    pouch: '热封压纹、实际充填体积、底部折角与少量受力褶皱',
    can: '拉环、罐口卷边和弧形金属反射',
    cup: '饮品杯壁、杯口与杯盖边缘的真实接合',
    bottle: '瓶肩、瓶壁厚度、标签贴合、瓶盖或泵头结构及真实折射',
    tube: '软管封边、软性管壁细微起伏与可开启的盖子',
    bag: '提手承力、缝线和真实垂坠感',
    card: '纸卡厚度、油墨与压印',
  }[p.form]
  const identity = product
    ? '品牌仅标「' + p.name + '」，设计名称只作理解。'
    : '品牌「' +
      p.name +
      '」和品名「' +
      p.label +
      '」为正面文字，优先准确简洁。' +
      (p.sub && p.sub !== p.label ? '辅助文字「' + p.sub + '」。' : '') +
      (p.series && p.series !== 'S E R I E S   /   01' ? '小字「' + p.series + '」。' : '')
  return [
    '一张可用于新品发布的写实商业摄影，' + frame + '。摄影方向为' + photoStyles[k] + '。',
    '主体为「' + b.q + '」。' + subject,
    '布景与动作　' + site + '。',
    shot,
    k === 'flatlay' && !product ? propNote(b.q) : '',
    k === 'object' && realDevice
      ? '微距级细节，材料真实分界。让金属边缘产生锐利反射，哑光外壳有细密漫反射，保留实际存在的纹理、网孔或接缝，光线沿表面渐隐。'
      : '',
    k === 'sky' && p.form === 'pouch'
      ? '袋身饱满直立，热封边缘略有起伏，底部受力产生细小褶皱和贴紧台面的暗影，印刷层随折面自然明暗变化。'
      : '',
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
