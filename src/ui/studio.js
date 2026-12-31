const artButton = (op, txt, cl = 'outlined', key = '') =>
  `<button type="button" class="${cl}" data-art="${op}" data-aval="${safe(key)}">${txt}</button>`
// The subject belongs to the brief. Its representation can change without
// changing the proposal itself (for instance, show the service inside a venue).
const studioModes = {
  content: {
    title: '内容设计',
    subject: '内容与课程',
    label: '作品名称',
    design: '封面与篇章',
    render: 'AI 内容效果图',
    series: '章节标识',
    location: '媒介与版式',
    hint: '如 朗朗上口、读者能记住主题',
    note: '用首段试读或试听核对内容顺序和理解难点。',
    names: '见微 一册 一知 行间 听见 新章 于页 小节 漫读',
    ideas: ['从作品中最小的观察入手。', '用完整的叙事单元建立记忆。', '强调读者或听众能带走的收获。'],
  },
  event: {
    title: '活动设计',
    subject: '活动与赛事',
    label: '活动名称',
    design: '现场与参与',
    render: 'AI 活动现场图',
    series: '活动环节',
    location: '现场与时刻',
    hint: '如 易于口头邀约、具有现场感',
    note: '用小场试办核对签到、参与、离场与人员分工。',
    names: '此刻 相逢 来一场 同频 热场 赴约 此间 齐聚 正当时',
    ideas: ['把参与的时刻作为记忆点。', '强调共同参与的体验。', '让邀请听起来像日常对话。'],
  },
  solution: {
    title: '方案设计',
    subject: '综合方案',
    label: '方案名称',
    design: '分工与交付',
    render: 'AI 交付方案图',
    series: '试行阶段',
    location: '试行场景与分工',
    hint: '如 简洁、便于团队协作时使用',
    note: '先和参与者核对目标、交付边界和验收方式。',
    names: '有序 合力 初步 共识 见成 同步 一起做 合向 进一程',
    ideas: ['把试行步骤说清楚。', '让协作各方记住同一个目标。', '用第一步行动降低尝试门槛。'],
  },
  venue: {
    title: '空间设计',
    subject: '空间场所',
    label: '空间名称',
    design: '空间与导视',
    render: 'AI 空间效果图',
    series: '分区标识',
    location: '视角与动线',
    hint: '如 邻里感、远处能认出招牌',
    note: '用实际场地尺寸核对分区、动线与标识位置。',
    names: '转角里 邻间 小停 一隅 回廊 近岸 前庭 向里 遇见巷',
    ideas: [
      '从入口和转角建立地点记忆。',
      '让初次到访者也能说清会合地点。',
      '试读这个名字，看看是否容易向朋友介绍这个去处。',
    ],
  },
  service: {
    title: '服务设计',
    subject: '服务体验',
    label: '服务名称',
    design: '服务流程与触点',
    render: 'AI 服务场景图',
    series: '服务环节',
    location: '人物与动作',
    hint: '如 预约时容易说出口，语气亲切',
    note: '与服务双方走一遍流程，核对交接、等待和确认环节。',
    names: '应声 有约 妥帖 接力 同行 到时 顺手办 好商量 安步',
    ideas: ['让人想到提出要求后能得到回应。', '从双方约定的时间与行动切入。', '用交付后的感受建立记忆。'],
  },
  app: {
    title: '界面设计',
    subject: '数字应用',
    label: '应用名称',
    design: '界面与交互',
    render: 'AI 界面效果图',
    series: '页面标识',
    location: '界面与操作',
    hint: '如 两个字、便于搜索和口述',
    note: '在目标设备上核对文字、操作区域和完成反馈。',
    names: '归页 一点 轻序 见格 即合 清简 叠页 直达 一览',
    ideas: [
      '从用户整理或找回内容的动作起名。',
      '把首次操作的手势变成记忆点。',
      '传达完成任务后思路清楚的感受。',
    ],
  },
}
studioModes.floor = {
  ...studioModes.venue,
  render: 'AI 平面动线图',
  location: '平面布局',
  note: '概念布局仅供试点讨论，尺寸与通道条件需实地测量。',
}
function studioTitle(b = brief) {
  return studioModes[b?.t]?.title || (b && suggestedForm(b) === 'product' ? '产品设计' : '品牌包装')
}
function studioMode(p, b = brief) {
  if (!Object.hasOwn(studioModes, b.t)) return p?.form === 'app' ? 'app' : ''
  return Object.hasOwn(studioModes, p?.form) ? p.form : b.t
}
function studioVisual(p, m = studioContext(), b = brief) {
  return {
    ...p,
    context: {
      q: b.q,
      t: b.t,
      title: m.name,
      plan: m.plan,
      methods: m.methods,
      scene: m.scene,
      goal: m.goal,
    },
  }
}
function studioForms(b) {
  return Object.fromEntries(
    Object.entries(packForms).filter(([key]) =>
      studioMode(null, b)
        ? key === b.t || ['app', 'service', 'venue', 'floor'].includes(key)
        : key === 'app' ||
          (key === 'product' ? suggestedForm(b) === 'product' : !Object.hasOwn(studioModes, key)),
    ),
  )
}
const nameSeeds = [
  [
    /咖啡|挂耳|拿铁/,
    '匀滴 漾刻 迟半拍 午间岛 小滴历 醒一隅 云下杯 日间隙 沿杯',
    '把水滴或冲泡动作变成可以识别的图形',
    '把冲泡的片刻当成工作中的小休息',
    '让人想到一杯咖啡留给自己的时间',
  ],
  [
    /香水|香氛|气味|精油|蜡烛/,
    '气笺 昨日屿 微驻 风来信 闻一页 留白岛 漫雾 捎香 轻闻',
    '借气味传递一条私人消息',
    '把记忆与特定地点联系起来',
    '强调留香带来的情绪变化',
  ],
  [
    /沐浴|洗发|护肤|护手|乳液|精华|面膜/,
    '云沫 肌刻 淡汐 小润集 抚日 柔隙 水畔 薄棉 日雾',
    '从质地和触感切入',
    '强调照料自己的固定时刻',
    '用细腻意象表达温和感',
  ],
  [
    /猫|狗|犬|宠物/,
    '绒里 爪伴 慢呼噜 跟脚 尾声集 窝一刻 扑扑 轻爪 小围屋',
    '用毛发和动作建立宠物识别',
    '指向与宠物共处的日常',
    '把陪伴感留在声音或空间里',
  ],
  [
    /茶|果汁|饮料|可乐|汽水/,
    '浮叶 午后调 轻汀 初沫 一盏间 沿溪 小津 沁时 拾露',
    '选择一处可辨认的饮品细节',
    '突出饮用的具体时段',
    '让入口感受有一幅可想象的画面',
  ],
  [
    /杯|水壶|水瓶/,
    '掌湾 随行刻 温屿 拾饮 路上集 指隙 一捧 水途 轻沿',
    '从握持的手感找名字',
    '让补水自然嵌入出行',
    '借一小处安稳的空间表达陪伴',
  ],
  [
    /账|效率|笔记|清单/,
    '分格 小日序 轻结 拾项 片刻簿 简合 每页 手边计 对半',
    '把信息分开再归拢',
    '借每天都会出现的小动作形成习惯',
    '表达理清负担后的轻松',
  ],
]
const familyWords = {
  food: '食 口 味',
  other: '物 用 造',
  device: '触 键 机',
  wear: '织 衣 形',
  house: '居 角 家',
  pet: '爪 伴 尾',
  care: '柔 颜 润',
}
function brandNames(b, m, set = 0) {
  const mode = studioModes[b.t]
  const device = isConnectedDevice(b.q, b.t) || (b.t === 'app' && appTask(b.q) === 'device')
  if (mode || device) {
    let { names, ideas } = mode || {}
    if (device) {
      names = '同频 随行记 续连 相应 一路记 连起 双拍 轻记 接力'
      ideas = [
        '让设备与配套 App 确认彼此，强调配对的回应。',
        '从「' + m.scene.slice(0, 48) + '」取意，突出离线时仍能记录。',
        '从恢复连接后的同步取意，强调记录接得上。',
      ]
    } else if (isTradingPlatform(b.q, b.t)) {
      names = '相交集 双方见 约好交 易手集 两相合 有约集 合意集 交个好 对上了'
      ideas = [
        '让名字体现买卖双方在这里相遇。',
        '从双方都看过并同意的交易条件取意。',
        '强调约定之后的实际交接。',
      ]
    } else if (isRetailSpace(b) && /零食|食品|生鲜|便利店|量贩/.test(b.q)) {
      names = '巷口集 寻味里 逛一圈 近邻铺 味道街 顺路集 小街口 百味巷 走走铺'
      ideas = [
        '把入口当作熟悉的街角，方便相约碰面。',
        '借逛街选味的过程，给不同分区取一组相互呼应的名字。',
        '读出走走停停的节奏，突出到店挑选的乐趣。',
      ]
    } else if (b.t === 'service' && /上门|家政|到家/.test(b.q)) {
      names = '到家应 约好 安心交 敲门见 准点来 妥当家 家里帮 约个钟 好收尾'
      ideas = [
        '让预约者一听就知道服务会送到哪里。',
        '强调双方约定上门时间。',
        '把服务结束时当面确认的动作放进名字里。',
      ]
    }
    return names
      .split(' ')
      .slice((set % 3) * 3, (set % 3) * 3 + 3)
      .map((name, i) => [name, ideas[i]])
  }
  const exact = nameSeeds.find((x) => x[0].test(b.q))
  let pool = exact?.[1].split(' ')
  if (!pool) {
    const [a, c, d] = (familyWords[b.t] || familyWords.other).split(' '),
      n = Array.from(b.q.replace(/[^一-鿿]/g, '')).at(-1) || a
    pool = [
      a + '纹',
      n + '间',
      '自在' + c,
      '拾' + n,
      c + '一刻',
      '轻' + d,
      '初' + c,
      '日' + n,
      '好' + d + '里',
    ]
  }
  const endings = [
    '试着把这个字形和产品关键动作组合成标志。',
    '用「' + m.scene + '」作为名字的第一幅场景。',
    '测试它能否让人联想到「' + m.goal + '」的感受。',
  ]
  return pool.slice((set % 3) * 3, (set % 3) * 3 + 3).map((n, i) => [n, exact ? exact[i + 2] : endings[i]])
}
let packDraft,
  packBusy = null,
  artShots = [],
  artIndex = -1
// A draft keeps its image history when first saved. Only an exact match
// may appear automatically. Other packaging variants require an explicit click.
function artOwner() {
  return temp.artId || active
}
function artVersion(p, b = brief, method = choice, m) {
  // Even with a hand-written prompt, a revised layout or a different
  // combination of methods must not inherit an earlier scene.
  const context = m || studioContext()
  return JSON.stringify([
    b.q,
    method,
    p.name,
    p.label,
    p.sub,
    p.series,
    p.form,
    p.ink,
    p.style,
    p.frame,
    p.photo,
    p.location,
    p.prompt,
    b.t,
    context.plan,
    context.scene,
    context.goal,
    context.methods?.map((x) => x.id || x),
  ])
}
function projectShots(form = temp.brandPack?.form) {
  const owner = artOwner()
  return artShots.filter((s) => owner && s.owner === owner && s.form === form)
}
function planCover(modelData) {
  const m = modelData || studioContext()
  const p = currentPack(temp.brandPack, brief, m)
  const mode = studioMode(p)
  if (!p.customPrompt) p.prompt = packPrompt(p, m)
  const version = artVersion(p, brief, choice, m)
  const sample = sampleFor(p)
  const pic =
    (temp.brandPack && projectShots(p.form).find((s) => s.version === version)) ||
    ((sample?.featured || (temp.brandPack && !mode)) && sample)
  if (pic)
    return (
      artButton(
        'enter',
        `<img class="real" alt="${safe(pic.name)} AI 概念图" src="${pic.image}">`,
        pic.featured ? 'pic studioCover' : 'pic',
      ) + (pic.featured ? '<small>内置 AI 样片 · 编辑设计 ↗</small>' : '<small>AI 概念图</small>')
    )
  if (mode || p.form === 'product') {
    // Both inline previews can live in the same document. Scope the SVG
    // definitions so that a hidden cover cannot recolour the editable design.
    const svg = packSvg(studioVisual(p, m)).replace(/(\bid="|url\(#)/g, '$1cover-')
    return artButton(
      'enter',
      svg +
        '<small>' +
        (p.form === 'product' ? 'AI 产品图待生成' : packForms[p.form] + '示意') +
        ' · 编辑设计 ↗</small>',
      'studioCover',
    )
  }
  return artButton(
    'enter',
    `<svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m3 18 5-4 3 2 5-5 5 5"/></svg>产品图待生成`,
    'pendingShot',
  )
}
function studioContext() {
  return model(brief, choice, temp)
}
function suggestedForm(b) {
  if (studioMode(null, b)) return b.t
  const q = b.q
  if (/购物袋|纸袋|环保袋|手提袋/.test(q)) return 'bag'
  if (/包装盒|礼品盒|纸盒/.test(q)) return 'box'
  if (/包装袋|袋装/.test(q)) return 'pouch'
  if (
    ['device', 'wear', 'house', 'other'].includes(b.t) ||
    (b.t === 'pet' &&
      (!/猫粮|犬粮|狗粮|宠粮|猫砂|冻干|主粮|零食/.test(q) ||
        /砂盆|砂铲|粮桶|喂食|饮水|粮碗|猫砂机/.test(q))) ||
    /牙刷|剃须刀|吹风机|美容仪|口红|睫毛膏|气垫|护理棒|晶石香薰/.test(q)
  )
    return 'product'
  if (/罐装/.test(q)) return 'can'
  if (/瓶装|矿泉水|纯净水|饮用水|凉白开|沐浴液|洗衣液|香氛/.test(q)) return 'bottle'
  if (/奶茶|杯装|酸奶|现打.*饮/.test(q)) return 'cup'
  if (/饮料|果饮|饮品/.test(q)) return 'bottle'
  if (/卫生巾|纸巾|面膜|湿巾|痘痘贴|贴片/.test(q)) return 'pouch'
  if (/香水|洗发|沐浴|精华|调味汁|果汁|西柚汁|橙汁|椰汁|桃汁|柠檬汁|葡萄汁|西瓜汁|洗手液|护发素/.test(q))
    return 'bottle'
  if (/护手霜|洁面|洗面奶|防晒霜|牙膏|软膏/.test(q)) return 'tube'
  if (/汽水|可乐|气泡|啤酒/.test(q)) return 'can'
  if (/零食|猫砂|猫粮|狗粮|咖啡豆|麦片|薯片/.test(q)) return 'pouch'
  return { pet: 'pouch', care: 'bottle' }[b.t] || 'box'
}
const studioSeries = {
  floor: '入口 / 分区 / 离场',
  venue: '入口 / 分区 / 离场',
  service: '发起 / 服务 / 确认',
  app: '开始 / 操作 / 完成',
  content: '导读 / 篇章 / 回顾',
  event: '入场 / 参与 / 离场',
  solution: '目标 / 试行 / 验收',
}
function defaultPack(b = brief, m = studioContext()) {
  const names = brandNames(b, m),
    mode = studioMode(null, b),
    demoCoffee = b.q === '咖啡' && m.name === '挂耳分水桥',
    look = preferredLook(b),
    palette = { object: 6, sky: 1, flatlay: 5, garden: 7, panorama: 6, interior: 7, encounter: 7, live: 3 }
  return {
    ...(mode ? { medium: mode } : {}),
    name: names[0][0],
    names,
    label: (demoCoffee ? m.name : b.q).slice(0, 28),
    sub: demoCoffee ? '挂耳咖啡   /   DRIP COFFEE' : '',
    series: appTask(b.q) === 'device' ? '配对 / 离线 / 同步' : isTradingPlatform(b.q, b.t) ? '发布 / 撮合 / 交接' : studioSeries[mode] || (demoCoffee ? 'S E R I E S   /   01' : ''),
    pref: '',
    ink: demoCoffee ? 0 : (palette[look] ?? 0),
    style: demoCoffee ? 'rings' : look === 'garden' ? 'petals' : 'slope',
    form: suggestedForm(b),
    photo: 'auto',
    frame: mode && mode !== 'app' ? 'square' : 'portrait',
    location: '',
    round: 0,
    extra: '',
    ai: false,
  }
}
function currentPack(saved, b, m) {
  if (!saved) return defaultPack(b, m)
  const p = { frame: 'square', ...structuredClone(saved) }
  const mode = studioMode(null, b)
  // Upgrade former bag/card/bottle presets once. Preserve custom copy, colours,
  // brand, location and any manually authored prompt.
  if (mode && p.medium !== mode) {
    const base = defaultPack(b, m)
    p.form = p.medium = mode
    if (!p.ai) p.names = base.names
    if (p.sub === '挂耳咖啡   /   DRIP COFFEE') p.sub = base.sub
    if (p.series === 'S E R I E S   /   01') p.series = base.series
  }
  if (!Object.hasOwn(studioForms(b), p.form)) p.form = suggestedForm(b)
  if (p.form === 'app' && p.series === 'S E R I E S   /   01') p.series = studioSeries.app
  if (!Object.hasOwn(studioPhotos(p, b), p.photo)) p.photo = 'auto'
  return p
}
function packText(saved, b = brief, m = studioContext()) {
  const p = currentPack(saved, b, m)
  const mode = studioModes[studioMode(p, b)]
  return [
    mode
      ? '## 品牌与' + mode.title + '概念'
      : p.form === 'product'
        ? '## 品牌与产品概念'
        : '## 品牌与包装概念',
    [p.name, p.label, p.sub].filter(Boolean).join('　/　'),
    '形式　' + packForms[p.form] + ' · ' + packStyle[p.style] + ' · ' + inks[p.ink].join(' / '),
    '候选名，仅供讨论，未查商标',
    ...(p.names || []).map((pair) => pair.join('　')),
    (mode ? '画面方向　' : '摄影方式　') + photoStyles[activeLook(p, b)] + ' · ' + frames[p.frame],
    '画面说明',
    !p.customPrompt ? packPrompt(p, m, b) : p.prompt || '',
  ].join('\n\n')
}
function artDownload(url, name) {
  const link = document.createElement('a')
  link.href = url
  link.download = name.replace(/[<>:"/\\|?*]/g, '-')
  document.body.appendChild(link)
  link.click()
  link.remove()
}
function packField(k, label, max, hint = '') {
  return `<label>${label}<input type="text" data-pack="${k}" maxlength="${max}" value="${safe(packDraft[k] || '')}" placeholder="${safe(hint)}"></label>`
}
function packSelect(k, label, opts) {
  return `<label>${label}<select data-pack="${k}">${option(Object.entries(opts), packDraft[k])}</select></label>`
}
function namePanel() {
  const p = packDraft
  return `<div class="brandList">${p.names.map(([name, reason], i) => artButton('pickName', '<b>' + safe(name) + '</b><span>' + safe(reason) + '</span>', 'nameOpt' + (name === p.name ? ' selected' : ''), i)).join('')}</div>`
}
function showStudio(preferSample = true) {
  document.querySelector('[data-page=studio]').textContent = studioTitle(brief)
  if (!artOwner()) temp.artId = crypto.randomUUID()
  if (!artBusy && !atlasJob) artNote = ''
  const m = studioContext()
  packDraft = currentPack(temp.brandPack, brief, m)
  const p = packDraft
  const mode = studioModes[studioMode(p)]
  if (!p.customPrompt) p.prompt = packPrompt(p, m)
  $('studio').innerHTML =
    `<div class="rheading"><h1>${mode ? '品牌与' + mode.title : p.form === 'product' ? '品牌与产品设计' : '品牌与包装'}</h1><div class="rbuttons">${artButton('config', '出图接口', 'outlined')}${artButton('save', '保存方案', 'primary')}</div></div>
 <div class="scontext"><div><small>当前方案</small><b>${safe(m.name.startsWith(brief.q) ? m.name : brief.q + '　/　' + m.name)}</b></div><div>${artButton('projects', '切换方案', 'linkbtn')}${artButton('return', '回到推演 ↗', 'linkbtn')}</div></div>
 <div class="packLayout">
 <div class="packInputs">
 <section class="spane"><div class="sline"><h2>品牌名建议</h2>${artButton('moreNames', '换一组', 'linkbtn')}</div>
 <div id="nameResults">${namePanel()}</div>
 <div class="packFields">${packField('name', '品牌名', 18)}${packField('label', mode?.label || '产品名称', 28)}</div>
 ${routeChip('name')}<div class="nameRefine">${packField('pref', '命名偏好', 80, mode?.hint || '如 两个字、有水感、读起来轻快')}${artButton('aiNames', packBusy ? '起名中…' : 'AI 起名')}</div>
 <small id="nameMessage" role="status">${p.ai ? safe(p.namedBy || 'AI 候选') : '本地创意候选'} · 商标待查</small></section>
 <section class="spane"><div class="sline"><h2>${mode?.design || (p.form === 'product' ? '产品形态与配色' : '包装设计')}</h2>${artButton('previewNow', '查看预览 ↑', 'linkbtn seePackage')}</div>
 <div class="packFields">${packSelect('form', '表现形式', studioForms(brief))}${packSelect('style', '图形语言', packStyle)}${packField('sub', '辅助文字', 40)}${packField('series', mode?.series || '系列标识', 30)}</div>
 ${temp.category?.mode === 'explore' ? `<div class="rdActions"><small>切换辅助文字</small>${artButton('categoryLabel', 'A 旧品类', 'linkbtn', 'old')}${artButton('categoryLabel', 'B 新品类', 'linkbtn', 'name')}${artButton('categoryReturn', '返回品类验证 →', 'linkbtn')}</div>` : ''}
 <div class="colorHead">配色 <span id="inkLabel">${inks[p.ink][0]}</span></div><div class="swatches">${inks.map(([name, c1, c2, c3, c4], i) => `<button type="button" aria-pressed="${i === p.ink}" data-art="palette" data-aval="${i}" aria-label="${name}" title="${name}"><span style="background:linear-gradient(110deg,${c1} 53%,${c2} 53% 80%,${c4} 80%)"></span></button>`).join('')}</div></section>
 </div>
 <div class="packStage"><section class="spane">
 <div class="sline"><h2 id="shotType">本地示意图</h2><div class="artSwitch">${artButton('sample', 'AI 样片', 'artTab')}${artButton('local', ['venue', 'floor'].includes(p.form) ? '空间全景' : '本地示意', 'artTab')}${['venue', 'floor'].includes(p.form) ? artButton('floor', '平面动线图', 'artTab') : ''}${artButton('remote', '生成记录', 'artTab')}</div></div>
 <div id="packImage"></div><div id="shotFoot"></div></section>
 <section class="spane renderForm"><div class="sline"><h2>${mode?.render || 'AI 产品摄影'}</h2>${artButton('config', '配置接口 ↗', 'linkbtn')}</div>
 <div id="renderLine"></div><div class="packFields">${packSelect('photo', mode ? '画面方向' : '摄影方式', studioPhotos(p))}${packSelect('frame', '画幅', frames)}</div>
 <small id="lookNote" style="margin-top:8px"></small><small>画面方向用于 AI 提示词，本地示意图只预览布局和配色。</small><div id="locationField">${packField('location', (mode?.location || '布景与动作') + ' · 选填', 145, '')}</div><details id="artBrief"><summary>编辑提示词</summary><textarea rows="7" maxlength="3600" aria-label="完整提示词" id="packPrompt"></textarea><div class="sline">${artButton('resetPrompt', '按当前方案重写', 'linkbtn')}${artButton('copyPrompt', '复制提示词', 'linkbtn')}</div></details>
 <div class="renderTools"><small>${sessionNonce ? '确认后调用图片模型' : '可离线复制提示词'}</small>${artButton('render', '预览并生成 →', 'primary')}</div>
 <small id="artMessage" role="status"></small><div id="jobActions"></div></section></div></div>
 <div class="sfoot">${artButton('downloadPlan', '导出品牌设计说明 ↓', 'outlined')}<small>${mode?.note || '打样前请核对文字与尺寸。'}</small></div>`
  $('packPrompt').value = p.prompt || packPrompt(p, m)
  const version = artVersion(p, brief, choice, m)
  artIndex = projectShots(p.form).findIndex((s) => s.version === version)
  const sample = sampleFor(p)
  if (preferSample && artIndex < 0 && sample && (!mode || sample.featured)) artIndex = -2
  studioRefresh(false, m)
  renderStatus()
}
function studioRefresh(changed = true, m = studioContext()) {
  const p = packDraft
  if (changed) {
    artIndex = -1
    if (!artBusy && !atlasJob) {
      artNote = ''
      renderStatus()
    }
    if (!p.customPrompt) $('packPrompt').value = packPrompt(p, m)
    else $('artMessage').textContent = '已保留自定义提示词。若要带入新改动，请按当前方案重写。'
  }
  p.prompt = $('packPrompt').value
  temp.brandPack = structuredClone(p)
  $('inkLabel').textContent = inks[p.ink][0]
  document
    .querySelectorAll('.swatches button')
    .forEach((el, i) => el.setAttribute('aria-pressed', i === p.ink))
  document
    .querySelectorAll('.nameOpt')
    .forEach((el, i) => el.classList.toggle('selected', p.names[i][0] === p.name))
  paintShot(m)
}
function paintShot(m = studioContext()) {
  const shots = projectShots(packDraft.form),
    pic = shots[artIndex],
    p = packDraft,
    mode = studioMode(p),
    sample = sampleFor(p),
    show = artIndex === -2 && sample
  const key = activeLook(p)
  $('lookNote').textContent = p.customPrompt
    ? '当前使用手动提示词。要带入最新设置，请按当前方案重写。'
    : (p.photo === 'auto' ? '自动匹配 · ' : '') +
      photoStyles[key] +
      (mode
        ? '　' + experienceViews[mode][key][1]
        : p.form === 'product'
          ? '　以产品本体为主，核对实际结构和比例。'
          : looks[key]
            ? '　' + looks[key].line
            : '')
  document.querySelector('[data-pack=location]').placeholder = directionScene({ ...p, location: '' }, m, key)
  document.querySelector('[data-art=sample]').hidden = !sample
  const oldImage = pic && pic.version !== artVersion(p, brief, choice, m)
  const origin = pic && { none: '纯文字', layout: '布局参考', texture: '质感参考' }[pic.source]
  $('shotType').textContent = show
    ? '内置样片'
    : pic
      ? (oldImage ? '此前版本 · ' : '') + 'AI 生成图'
      : '本地示意图'
  $('packImage').innerHTML = pic
    ? `<img alt="${safe(pic.name)} 云端生成效果图" src="${pic.image}">`
    : packSvg(studioVisual(p, m))
  $('shotFoot').innerHTML = pic
    ? `<div><b>${safe(pic.name)}</b><small>${safe(pic.model)} · ${origin ? origin + ' · ' : ''}${artIndex + 1} / ${shots.length}</small></div><div>${shots.length > 1 ? artButton('cycle', '上一张', 'linkbtn') : ''}${artButton('imageFile', '下载原图 ↓', 'linkbtn')}</div>`
    : `<div><b>${safe(p.name || '品牌名')} · ${packForms[p.form]}</b><small>仅用于核对布局与配色${sample || shots.some((s) => s.version === artVersion(p, brief, choice, m)) ? '' : mode ? ' · AI 效果图待生成' : ' · AI 产品图待生成'}</small></div>${artButton('png', '下载示意图 PNG ↓', 'linkbtn')}`
  if (show) {
    $('packImage').innerHTML =
      `<img class="roomSample" alt="${safe(sample.name)} AI 概念图" src="${sample.image}">`
    $('shotFoot').innerHTML =
      `<b>${safe(sample.name)} · AI 示例图</b>` + artButton('sampleFile', '下载样片 ↓', 'linkbtn')
  }
  document
    .querySelectorAll('.artTab')
    .forEach((el) =>
      el.setAttribute(
        'aria-pressed',
        el.dataset.art === (show ? 'sample' : pic ? 'remote' : p.form === 'floor' ? 'floor' : 'local'),
      ),
    )
  const tab = document.querySelector('.artTab[data-art=remote]')
  tab.textContent = '生成记录 ' + shots.length
  tab.disabled = !shots.length
}
function updateNames(n, ai, modelName = '') {
  packDraft.namedBy = modelName
    ? (modelName === sessionInfo.model ? '本机 AI 候选 · ' : 'AI 候选 · ') + modelName
    : ''
  packDraft.names = n
  packDraft.ai = ai
  $('nameResults').innerHTML = namePanel()
  $('nameMessage').textContent = (ai ? packDraft.namedBy : '本地创意候选') + ' · 商标待查'
  temp.brandPack = structuredClone(packDraft)
}
async function suggestNames() {
  if (!sessionNonce) return connectionInfo()
  if (packBusy) return
  const p = packDraft,
    pref = p.pref,
    names = p.names,
    m = studioContext(),
    button = document.querySelector('[data-art=aiNames]')
  packBusy = p
  button.disabled = true
  button.textContent = '起名中…'
  try {
    const res = await textRun(
      'name',
      '/names',
      {
        品类: brief.q,
        设计对象: designObject(brief),
        方案: m.name,
        人群: m.user,
        场景: m.scene,
        任务: m.goal,
        设计: m.plan,
        品牌偏好: p.pref,
        已有候选: p.names.map((x) => x[0]).join('、'),
      },
      130000,
    )
    if (p === packDraft && view === 'studio') {
      if (p.pref === pref && p.names === names) updateNames(res.names, true, res.model)
      else $('nameMessage').textContent = '命名条件已改变，已保留当前候选。'
    }
  } catch (e) {
    if (p === packDraft) $('nameMessage').textContent = tellError(e)
  } finally {
    packBusy = null
    const el = document.querySelector('[data-art=aiNames]')
    if (el) {
      el.disabled = false
      el.textContent = 'AI 起名'
    }
  }
}
function packProjects() {
  modal(
    '切换方案',
    `<div class="rform"><p>切换前请保存修改。</p>
 <div class="tools2">${artButton('save', '保存当前方案', 'outlined')}${artButton('return', '去推演其他方案 ↗', 'linkbtn')}</div>
 ${projects.map((z) => `<div class="summary"><b>${safe(model(z.brief, z.choice, z.temp).name)}</b><small>${safe(z.brief.q)} · ${safe(z.temp?.brandPack?.name || '还未命名')}</small>${artButton('load', '打开方案 →', 'linkbtn', z.uid)}</div>`).join('')}</div>`,
  )
}
document.addEventListener('input', (e) => {
  const t = e.target,
    id = t.dataset.pack
  if (id && packDraft) {
    if (id === 'form' && packDraft.form !== t.value) {
      const old = packDraft.form
      const p = { ...packDraft, form: t.value, photo: 'auto' }
      if (!p.series || p.series === studioSeries[old] || p.series === 'S E R I E S   /   01')
        p.series = studioSeries[p.form] || ''
      // Keep manual directions with the view they describe.
      const edits = { ...p.formEdits }
      if (p.customPrompt || p.location || packDraft.photo !== 'auto')
        edits[old] = {
          prompt: p.customPrompt ? p.prompt : null,
          location: p.location,
          photo: packDraft.photo,
        }
      else delete edits[old]
      const previous = edits[p.form]
      delete edits[p.form]
      p.formEdits = edits
      p.customPrompt = typeof previous?.prompt === 'string'
      if (p.customPrompt) p.prompt = previous.prompt
      p.location = previous?.location ?? ''
      p.photo = previous?.photo ?? 'auto'
      const expanded = $('artBrief').open
      temp.brandPack = p
      showStudio(false)
      $('artBrief').open = expanded
      document.querySelector('[data-pack=form]').focus({ preventScroll: true })
      return
    }
    packDraft[id] = t.value
    studioRefresh()
  }
  if (t.id === 'packPrompt') {
    packDraft.customPrompt = true
    artIndex = -1
    packDraft.prompt = t.value
    paintShot()
    temp.brandPack = structuredClone(packDraft)
  }
})
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-art]')
  if (!el || el.disabled) return
  const { art, aval } = el.dataset,
    p = packDraft
  switch (art) {
    case 'enter':
      go('studio')
      break
    case 'categoryLabel': {
      const subtitle = temp.category.definition[aval]
      const input = document.querySelector('#studio [data-pack=sub]')
      if (subtitle.length > input.maxLength) return toast('类名超出辅助文字上限，请先在品类定义中精简。')
      p.sub = input.value = subtitle
      studioRefresh()
      break
    }
    case 'categoryReturn':
      go('lab')
      switchDevelopment('category')
      break
    case 'return':
      $('modal').close()
      go('lab')
      $('labResult').scrollIntoView()
      break
    case 'projects':
      packProjects()
      break
    case 'load': {
      const z = projects.find((x) => x.uid === aval)
      if (!z) return
      ;({ brief, choice, temp, uid: active } = structuredClone(z))
      demo = false
      $('modal').close()
      showStudio()
      break
    }
    case 'save':
      if (!p.name.trim()) {
        toast('请先填品牌名')
        return
      }
      $('modal').close()
      savePlan()
      break
    case 'downloadPlan':
      downloadR('# ' + p.name + ' · ' + brief.q + '\n\n' + packText(p), '品牌设计说明-' + p.name + '.md')
      break
    case 'palette':
      p.ink = +aval
      studioRefresh()
      break
    case 'pickName':
      p.name = p.names[+aval][0]
      document.querySelector('[data-pack=name]').value = p.name
      studioRefresh()
      break
    case 'aiNames':
      suggestNames()
      break
    case 'moreNames':
      p.round++
      updateNames(brandNames(brief, studioContext(), p.round), false)
      break
    case 'png':
      try {
        await savePreview(studioVisual(p))
      } catch {
        toast('预览导出失败，请检查内容后重试')
      }
      break
    case 'previewNow':
      artIndex = -1
      paintShot()
      $('packImage').scrollIntoView({ block: 'center' })
      break
    case 'sample':
      artIndex = -2
      paintShot()
      break
    case 'sampleFile': {
      const sample = sampleFor(p)
      if (sample) artDownload(sample.image, sample.file)
      break
    }
    case 'floor':
    case 'local': {
      const form = document.querySelector('#studio [data-pack=form]')
      const next = art === 'floor' ? 'floor' : p.form === 'floor' ? 'venue' : p.form
      if (p.form !== next) {
        form.value = next
        form.dispatchEvent(new Event('input', { bubbles: true }))
        document.querySelector('[data-art=' + art + ']').focus({ preventScroll: true })
      } else {
        artIndex = -1
        paintShot()
      }
      break
    }
    case 'remote':
      artIndex = 0
      paintShot()
      break
    case 'cycle':
      artIndex = (artIndex + 1) % projectShots().length
      paintShot()
      break
    case 'imageFile': {
      const s = projectShots()[artIndex]
      if (!s) return
      artDownload(s.image, s.name + '.' + s.image.split('/')[1].split(';')[0])
      break
    }
    case 'copyPrompt':
      try {
        await navigator.clipboard.writeText(p.prompt)
        toast('已复制画面描述')
      } catch {
        $('packPrompt').select()
        toast('已选中提示词，可手动复制')
      }
      break
    case 'resetPrompt':
      p.customPrompt = false
      studioRefresh()
      $('artMessage').textContent = '提示词已按当前方案重写。'
      break
    case 'config':
      artSettings()
      break
    case 'render':
      confirmArt()
      break
    case 'confirmArt':
      startArt()
      break
    case 'resume':
      resumeAtlas()
      break
    case 'close':
      $('modal').close()
      break
  }
})
