// Design prompts, not measured performance, supplier recommendations or patent data.
// Each entry carries the analogy, a proposed transfer, its limit and a falsifiable test.
const techCards = [
  [
    '材料',
    '可换吸水衬层',
    '吸水 快干 织物 湿衣 雨具 衬垫 干湿分离',
    '运动毛巾 → 随行收纳',
    '将吸水层从承力外壳分出，尝试可拆洗内衬。',
    '吸满后可能反渗，还需核对拆洗和晾干负担。',
    '邻近物品受潮面积',
    '同量淋水、同样挤压后，用干纸对照受潮面积，另记洗后晾干用时。',
  ],
  [
    '材料',
    '弹性密封圈',
    '防漏 杯盖 水杯 密封 橡胶 硅胶 软硬 接触',
    '管路接头 → 随身容器',
    '只在接合处设置可替换的柔性密封件，让硬壳承担定位。',
    '装配偏差、反复拆卸与残留物都可能改变密封表现。',
    '倒置渗漏量',
    '用等量常温清水对照原盖和样盖，重复开合后测渗漏量及开启力。',
  ],
  [
    '材料',
    '蜂窝夹芯',
    '轻量 减重 抗弯 纸板 包装 承重',
    '物流护板 → 便携平板',
    '将实心板换成面层与蜂窝芯组合，保留受力边框。',
    '边缘、局部压点与受潮后表现需单测。',
    '同载荷下挠度',
    '对照同尺寸样板的重量与挠度，再检查边角压痕。',
  ],
  [
    '材料',
    '可剥离标签',
    '胶粘 标签 留胶 清洁 重贴 包装',
    '展陈标识 → 重复使用包装',
    '局部尝试可移除标签，在边缘留起揭区。',
    '要核对基材和存放时长，短期样品不能代表长时间粘贴。',
    '揭除后残留面积',
    '在实际基材上保存相同时间，比较起翘、揭除用时和残留。',
  ],
  [
    '结构',
    '分区防滑纹',
    '握持 湿手 摩擦 防滑 粗糙 清洁',
    '工具握柄 → 湿手用品',
    '仅在抓握区尝试纹理，其余表面保留平整。',
    '纹理可能藏污，需同时核对清洁时间。',
    '湿手滑脱次数',
    '用相同质量的空壳样件交替握取，比较失手次数和冲洗耗时。',
  ],
  [
    '结构',
    '单向定位卡扣',
    '拆装 注塑 卡扣 防错 反装 固定',
    '连接器 → 模块配件',
    '在接口增加不对称定位，引导单方向装入。',
    '方向过多、视线受阻或磨损后可能难拆。',
    '首次装反次数',
    '让未见过结构的人交替试装，记录错装、拆卸用时和重复装配后的间隙。',
  ],
  [
    '结构',
    '可折叠支撑',
    '折叠 支架 收纳 占地 展开 桌面',
    '折叠展示架 → 小空间工具',
    '展开时增加支撑跨度，收起时让支臂贴合主体。',
    '关注夹手、松动及额外操作，未经验证不能用于承重用途。',
    '收纳占用体积',
    '用等比例模型比较收纳体积、展开动作和复位失败点。',
  ],
  [
    '结构',
    '限位定量腔',
    '计量 取用 单手 乳液 按压 膏体 控量',
    '定量分配器 → 日常取用品',
    '用行程限位或固定容积控制一次取出量。',
    '不同流动性、余量和角度下可能偏差很大。',
    '单次取出量偏差',
    '使用无害替代物，按相同动作称重，比较满量与低余量时的分布。',
  ],
  [
    '工艺',
    '注塑可换镶件',
    '注塑 模具 开模 小批 换型 多规格 工厂',
    '模具换型 → 多规格配件',
    '把不同型号的局部差异集中到可换镶件，复用其余模具。',
    '需由供应方核对可成型性、分型位置、换型精度和费用。',
    '换型时间及首件合格率',
    '用两种规格走查换型，记录人工、首件尺寸和返工，再与分模报价核对。',
  ],
  [
    '工艺',
    '片材模切与折线',
    '模切 纸材 片材 包装 折叠 工序',
    '折叠纸盒 → 平板组装件',
    '把立体围合件展开成片材，在连接区预留折线与插口。',
    '折线处疲劳、开裂与片材方向需另测。',
    '组装耗时',
    '用两版纸样完成相同装配，记录装错、耗时与反复拆合后的裂纹。',
  ],
  [
    '工艺',
    '分件增材打样',
    '3D打印 快速打样 模型 小批 尺寸 原型',
    '快速样件 → 接口验证',
    '先分别制作配合区域的等比例样件，确认接口后再做整机。',
    '样件的外观、精度和强度不代表量产件。',
    '接口配合间隙',
    '使用同一参照件交叉试装，记录尺寸、干涉和返工位置，再用实际工艺复验。',
  ],
  [
    '工艺',
    '装配定位治具',
    '工装 夹具 返工 工位 生产线 组装',
    '装配线 → 手工小批生产',
    '用定位基准与挡块限定工件放置姿态，让不同操作者重复同一动作。',
    '换款可能需要重做定位件，需计入切换工时。',
    '一次装对率',
    '让不同操作者轮换使用与不使用治具，记录返工、节拍和换款时间。',
  ],
  [
    '流程',
    '可视补货信号',
    '库存 缺货 补货 门店 服务 周转',
    '仓储双箱 → 门店耗材',
    '把备用量与在用量分开，启用备用时触发补货。',
    '到货时间波动、重复下单和多点取用会影响效果。',
    '缺货时长',
    '在可比时段试用人工标记，核对缺货时长、库存与重复下单。',
  ],
  [
    '流程',
    '离线暂存与确认',
    '断网 软件 应用 数据 弱网 同步 重复',
    '离线记录 → 现场表单',
    '先保存本地草稿，恢复连接后明确提示待提交、成功与冲突。',
    '不能把本地暂存显示成服务端已接收，须核对并发修改。',
    '重复或遗漏记录数',
    '在测试数据上模拟断线和重试，逐笔比对用户所见与最终记录。',
  ],
  [
    '流程',
    '异常转人工',
    '自动化 模型 客服 识别 误判 服务',
    '质检复核 → 自动处理',
    '常规任务先自动处理，将不确定项留给人工复核。',
    '异常漏检和复核排队可能抵消节省的时间。',
    '遗漏异常数及复核时间',
    '用已核对的匿名样例盲测，分别记录漏判、错判及人工耗时。',
  ],
  [
    '空间',
    '分流与导视试摆',
    '空间 入口 门店 货架 动线 场馆 寻路 访客',
    '站点导视 → 场地试摆',
    '在实际选择路径的岔口放置临时导视，区别通行和停留位置。',
    '熟客记得路线，需单列首次到访者。',
    '到达用时与折返次数',
    '在相同时段请新访客分别从入口寻找指定区域，记录问路、折返和等候。',
    'venue',
  ],
  [
    '服务',
    '受理与交接核对',
    '家政 维修 服务 预约 交接 履约 交付',
    '工单交接 → 客户确认',
    '用一次受理记录串联需求、责任人和结果，变更时请双方确认。',
    '多人交接时要区分最后一次确认与旧记录。',
    '重复说明次数与按约完成率',
    '在相同人员和服务范围内对照两种交接方式，记录漏项与返工。',
    'service',
  ],
  [
    '数字应用',
    '可点击原型与操作反馈',
    'App 应用 软件 交互 预约 保存 任务 界面 小程序',
    '任务走查 → 界面原型',
    '串起首屏、关键操作、完成反馈和错误恢复，避免界面显示与实际结果不一致。',
    '演示数据不能证明生产系统性能。',
    '独立完成率与重试次数',
    '用相同测试数据分别走通正常路径和中断重试，核对界面记录和最终结果。',
    'app',
  ],
  [
    '内容',
    '首段试读与试播',
    '课程 文章 章节 阅读 电子书 播客 试播 片段',
    '节目试播 → 内容理解测试',
    '分别准备两种开场，保留相同的核心篇章和索引。',
    '接触过材料的人会记住答案，需分组测试。',
    '无提示复述正确率与继续体验率',
    '将熟悉程度相近的人分组，每人只读或听一个版本，记录其复述和实际继续行为。',
    'content',
  ],
  [
    '活动',
    '分场次检录与候场',
    '活动 赛事 报名 签到 检录 参与 场次 演出',
    '分批接待 → 活动入场',
    '按场次分开签到和候场位置，给迟到者安排重新确认入口。',
    '场次时长与人手不同时，入场速度不能直接比较。',
    '签到用时与错过场次人数',
    '在相近客流下让不同组按两套指引入场，记录排队和误入次数。',
    'event',
  ],
  [
    '方案',
    '试行范围与验收分工',
    '解决方案 验收 试行 角色 目标 协作',
    '交付清单 → 小范围试行',
    '给每个步骤指定负责人、交接对象和可观察的完成条件。',
    '单个试点通过不能代表所有交付场景。',
    '返工次数与一次验收通过率',
    '选两个条件相近的任务，按原做法和试行步骤分别执行，交由同一标准验收。',
    'solution',
  ],
].map(([group, name, tags, transfer, design, boundary, metric, method, subject], index) => ({
  subject,
  id: 'card' + index,
  group,
  name,
  tags,
  transfer,
  design,
  boundary,
  metric,
  method,
}))

function techLookup(query = '', group = '', context = '', subject) {
  const clean = (x) => x.toLowerCase().replace(/\s/g, '')
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const score = (c) => c.tags.split(' ').filter((k) => clean(context).includes(clean(k))).length
  return techCards
    .filter(
      (c) =>
        (!group || group === c.group) &&
        terms.every((term) => clean(Object.values(c).join(' ')).includes(term)),
    )
    .sort(
      (a, b) =>
        (subject && Number(b.subject === subject) - Number(a.subject === subject)) || score(b) - score(a),
    )
}
const techOrigins = {
  own: '自有技术',
  public: '公开资料',
  patent: '专利线索',
  vendor: '供应方资料',
  card: '本地知识卡',
  reuse: '其他项目借鉴',
}
const techStages = {
  idea: '原理构想',
  bench: '已做原理样',
  prototype: '已做功能样',
  pilot: '已试产',
  release: '已有交付',
}
const techMoves = {
  space: ['空间分离', '把相反要求分配给不同区域。只改发生作用的部分，其余区域保持不变。'],
  time: ['时间分离', '把相反状态安排在不同时间，按准备、使用、复位分段验证。'],
  condition: ['条件分离', '找出触发条件，只在需要时切换状态，另外测试条件未触发或误触发。'],
  split: ['分割', '把经常变化的部分做成可拆换单元，保留不变的主体。'],
  prior: ['预先作用', '把重复准备工作移到出厂、上一次结束或空闲时完成。'],
  medium: ['中介物', '先用一片衬层、一个夹具或一次中间交接隔开相互干扰的对象。'],
}
const techLabels = {
  name: '技术路线',
  role: '需要完成的功能',
  improve: '要改善的指标',
  protect: '不能牺牲的指标',
  opposite: '物理矛盾 · 同一对象的同一属性需要相反状态',
  transfer: '借鉴行业与可迁移机制',
  design: '本产品怎样实现',
  boundary: '适用边界与待验问题',
  metric: '验证指标',
  target: '达标条件',
  method: '对照与验证方法',
  resource: '所需设备、材料或伙伴',
  cost: '成本估计与口径',
  source: '资料出处或编号',
  url: '公开资料或专利链接',
  tags: '检索关键词',
}
const techRequired = ['name', 'role', 'design', 'metric', 'method']
const techLimit = (k) =>
  ['design', 'method', 'boundary'].includes(k) ? 1800 : k === 'url' ? 1200 : k === 'name' ? 100 : 400
const techKey = (x) => typeof x === 'string' && /^[\w-]{1,64}$/.test(x)
function techLink(url) {
  if (!url) return true
  try {
    const link = new URL(url)
    return /^https?:\/\//i.test(url) && !link.username && !link.password && !/[\s<>]/.test(url)
  } catch {
    return false
  }
}
function validTechnology(data) {
  if (data === undefined) return true
  if (
    !Array.isArray(data?.routes) ||
    !Array.isArray(data?.checks) ||
    data.routes.length > 80 ||
    data.checks.length > 200
  )
    return false
  const seen = new Set()
  const text = (v, max = 4000) => typeof v === 'string' && v.trim() && v.length <= max
  const known = (table, k) => typeof k === 'string' && Object.hasOwn(table, k)
  for (const a of data.routes) {
    if (
      !techKey(a?.id) ||
      seen.has(a.id) ||
      !Number.isSafeInteger(a.revision) ||
      a.revision < 1 ||
      !known(techOrigins, a.origin) ||
      !known(techStages, a.stage) ||
      !known(techMoves, a.move) ||
      !Object.keys(techLabels).every((k) => typeof a[k] === 'string' && a[k].length <= techLimit(k)) ||
      !techRequired.every((k) => a[k].trim()) ||
      !techLink(a.url) ||
      (a.origin !== 'own' && !a.url && !a.source.trim())
    )
      return false
    seen.add(a.id)
  }
  if (data.selected !== '' && !seen.has(data.selected)) return false
  for (const c of data.checks) {
    if (
      !techKey(c?.id) ||
      seen.has(c.id) ||
      !techKey(c.routeId) ||
      !Number.isSafeInteger(c.revision) ||
      c.revision < 1 ||
      !(c.specId === '' || techKey(c.specId)) ||
      !['pass', 'fail'].includes(c.result) ||
      !text(c.actual) ||
      !text(c.proof) ||
      (c.integrationId !== undefined && (!techKey(c.integrationId) || c.general || c.deviceVersion || !c.specId)) ||
      (c.deviceVersion !== undefined && (!validDeviceVersion(c.deviceVersion) || !validPhoneOS(c.phoneOS))) ||
      (c.phoneOS !== undefined && !c.deviceVersion) ||
      (c.general !== undefined && (!text(c.general, 240) || c.sampleId || c.deviceVersion)) ||
      (c.failedSampleId !== undefined && (c.result !== 'fail' || !c.specId || !techKey(c.failedSampleId))) ||
      !text(c.date, 10) ||
      !/^\d{4}-\d\d-\d\d$/.test(c.date) ||
      !Number.isFinite(Date.parse(c.date)) ||
      new Date(c.date).toISOString().slice(0, 10) !== c.date ||
      c.date > new Date().toLocaleDateString('sv-SE')
    )
      return false
    const route = data.routes.find((a) => a.id === c.routeId)
    if (
      !route ||
      c.revision > route.revision ||
      !['name', 'metric', 'target', 'method', 'design'].every(
        (k) => text(c[k], techLimit(k)) && (c.revision !== route.revision || route[k] === c[k]),
      )
    )
      return false
    if (
      c.sampleId !== '' &&
      (!techKey(c.sampleId) ||
        !c.specId ||
        !text(c.sampleName, 240) ||
        !Number.isSafeInteger(c.index) ||
        c.index < 0 ||
        c.index >= 40)
    )
      return false
    seen.add(c.id)
  }
  return true
}

function techChoice(t) {
  const data = t.technology
  return data?.routes.find((a) => a.id === data.selected)
}
function technologyDraft(t, r) {
  const a = techChoice(t)
  if (!a) return null
  const { name, design, metric, target, method, resource, cost } = a
  return { name, design, metric, target, method, resource, cost }
}
function technologyAssets(t) {
  return (t.technology?.routes || []).map((a) => ({
    id: a.id,
    title: a.name,
    body: [a.design, a.transfer, a.boundary, '待验指标　' + a.metric, a.target, a.method]
      .filter(Boolean)
      .join('\n'),
    source: [techOrigins[a.origin], a.source, a.url].filter(Boolean).join(' · '),
    tags: a.tags || a.metric,
  }))
}
function techSampleMatches(t, c) {
  if (!c.sampleId) return true
  const s = latestSample(t)
  const v = s?.checks[c.index]
  return (
    !!s &&
    s.id === c.sampleId &&
    s.name === c.sampleName &&
    s.date === c.date &&
    s.source === c.proof &&
    v?.result === c.result &&
    v.actual === c.actual &&
    s.spec.items[c.index].metric === c.metric &&
    s.spec.items[c.index].target === c.target &&
    s.spec.items[c.index].method === c.method
  )
}
// Historical records can be entered later. For the same day, retain the
// order of real retests, but replaying a proof cannot overturn a failure.
function techEvidence(t, a, checks = t.technology.checks) {
  const device = t.spec?.deviceVersion && (latestSample(t) || t.spec)
  const version = t.spec && latestSample(t)
  const contract = version?.stage === '方案试行'
  let latest
  // A shared principle and the tested combination can fail independently.
  // Each needs a passing retest in its own scope.
  const byScope = new Map()
  const proofs = new Set()
  const samples = new Set()
  for (const c of checks) {
    if (c.routeId !== a.id || c.revision !== a.revision || c.specId !== (t.spec?.id || '')) continue
    const proof = c.proof.normalize('NFKC').replace(/\s/g, '').toLowerCase()
    const reused = (c.sampleId && samples.has(c.sampleId)) || (device && proofs.has(proof))
    if (c.sampleId) samples.add(c.sampleId)
    if (contract && c.result === 'pass' && proofs.has(proof)) continue
    proofs.add(proof)
    if (c.integrationId && c.integrationId !== version?.id) continue
    if (contract && !c.sampleId && c.integrationId !== version.id) continue
    if (device && !c.general && (!sameDeviceVersion(c.deviceVersion, device.deviceVersion) || c.phoneOS !== device.phoneOS)) continue
    const scope = !!c.general
    const prior = byScope.get(scope)
    if (prior && c.date < prior.date) continue
    if (prior?.result === 'fail' && c.result === 'pass' &&
        (reused || (c.sampleId && c.sampleId === prior.failedSampleId))) continue
    byScope.set(scope, c)
    if (!latest || (c.date || '') >= (latest.date || '')) latest = c
  }
  const current = [...byScope.values()].find(c => c.result === 'fail') || latest
  return { current, byScope }
}
function techRouteState(t, a) {
  const { current: c } = techEvidence(t, a)
  const base = { done: false, blocked: false }
  if (!c && !t.technology.checks.some(x => x.routeId === a.id))
    return {
      ...base,
      label: '待验证',
      detail: a.name + ' · ' + (a.target ? '请按对照方法记录实测结果。' : '先补充可检验的达标条件。'),
    }
  if (!c || !techSampleMatches(t, c))
    return {
      ...base,
      label: '需复测',
      stale: true,
      detail: t.spec?.deviceVersion
        ? '技术路线、规格、实测组合或手机系统范围已变化，请按当前组合重新验证。'
        : '技术路线、规格或引用样品已变化，旧结果只作参照。',
    }
  const briefText = (s) => (s.length > 100 ? s.slice(0, 99) + '…' : s)
  const detail =
    a.name + ' · ' + briefText(c.metric) + '　' + briefText(c.actual) + '（' + briefText(c.proof) + '）' +
    (c.deviceVersion ? ' · ' + deviceScopeText(c) : c.general ? ' · 通用依据　' + c.general : '')
  if (c.result === 'fail') return { ...base, label: '验证未通过', detail, blocked: true }
  return {
    label: t.spec ? '技术验证通过' : '原理试验通过',
    detail: detail + (t.spec ? '' : '。制定规格后请复验。'),
    done: !!t.spec,
    blocked: false,
  }
}
function technologyStatus(t, r) {
  const a = techChoice(t)
  if (!a)
    return {
      label: t.technology?.routes.length ? '待选路线' : '待探索',
      detail: '先明确要改善的指标和不能牺牲的表现，再比较可行路线。',
      done: false,
      blocked: false,
    }
  return techRouteState(t, a)
}

function techProposal(t, m, r, start, card, asset) {
  const seed = ['tech', 'resource'].includes(start?.kind) ? start.seed : ''
  const item = t.spec?.items[0] || (m.serviceTarget && serviceCriteria(m)[0])
  const begins = seed || m.part || m.name
  const product = m.name
  const role = item?.promise || r?.task || m.goal
  const metric = card?.metric || item?.metric || m.metric
  const [move, opposite, protect] =
    m.delivery?.tension ||
    [card?.name, seed, product, m.part, metric]
      .filter(Boolean)
      .map(techPrompt)
      .find((x) => x[1]) ||
    techPrompt('')
  const route = {
    name: asset?.title || card?.name || seed || '',
    role,
    improve: metric,
    protect: t.spec?.items[1]?.metric || protect,
    opposite,
    move,
    transfer: card?.transfer || '',
    design:
      asset?.body ||
      (card
        ? '在「' + product + '」中试用「' + card.name + '」。' + card.design
        : seed
          ? '将「' + seed + '」用于「' + product + '」。' + (start.design || m.plan)
          : m.plan),
    boundary: card?.boundary || m.pain,
    metric,
    target: item && item.metric === metric ? item.target : m.acceptance && metric === m.metric ? solutionCriteria(m)[0].target : '',
    method: card?.method || item?.method || start?.test || m.trial,
    resource: seed || begins,
    cost: '',
    origin: asset ? 'reuse' : card ? 'card' : 'own',
    stage: 'idea',
    source: asset?.source || (asset ? '其他项目 · 待复核' : card ? '内置启发 · ' + card.name : ''),
    url: '',
    tags: asset?.tags || card?.tags || '',
  }
  for (const k of Object.keys(techLabels)) route[k] = String(route[k] || '').slice(0, techLimit(k))
  return route
}
function techIdea(v) {
  const contrast = v.opposite.trim() ? '同一对象需要兼顾「' + v.opposite + '」。' : ''
  return (
    '围绕「' +
    (v.role || '目标功能') +
    '」，改善「' +
    (v.improve || v.metric || '主要指标') +
    '」，同时保住「' +
    (v.protect || '原有性能') +
    '」。' +
    contrast +
    techMoves[v.move][1] +
    (v.transfer ? ' 借鉴「' + v.transfer + '」，先核对使用条件。' : '')
  )
}

function techPrompt(text) {
  if (/吸水|湿|雨衣|收纳/.test(text)) return ['time', '收纳时要封闭，晾干时要敞开', '收纳体积及晾干用时']
  if (/密封|杯盖|水杯|防漏/.test(text))
    return ['space', '接口在贴合区需要柔软，在定位区需要刚硬', '开启力与清洗难度']
  if (/轻量|减重|承重|抗弯/.test(text)) return ['space', '承力区需要厚，非承力区需要薄', '局部压痕与变形']
  if (/注塑|换型|模具/.test(text)) return ['split', '基准位置要固定，型号接口要可变', '换型工时与尺寸偏差']
  if (/自动|软件|提交|服务/.test(text))
    return ['condition', '常规流程要自动，异常步骤要能暂停', '错判与人工复核耗时']
  return ['split', '', '使用步骤与交付成本']
}
function techButton(op, label, id = '', cls = 'linkbtn') {
  return `<button type="button" data-tech="${op}" data-tid="${safe(id)}" class="${cls}">${safe(label)}</button>`
}
function techSearchButton(term) {
  return `<button type="button" class="linkbtn" data-tech-search="${safe(term.slice(0, 120))}">查资料 →</button>`
}
function techReference(a) {
  return (
    [techOrigins[a.origin], a.source].filter(Boolean).map(safe).join(' · ') +
    (a.url
      ? '　<a target="_blank" rel="noopener noreferrer" href="' + safe(a.url) + '">查看原资料 ↗</a>'
      : '')
  )
}
function techLibrary(context, query = '', group = '') {
  const cards = techLookup(query, group, context, brief.t)
  return `<p class="rdNote">共 ${cards.length} 条 · 优先匹配设计对象和项目关键词。仅作设计启发，需对照实际试点与原资料。</p>
    <div class="techLibrary">${cards
      .map(
        (c) => `<details class="techCard">
    <summary>${c.group} · ${safe(c.name)}<small>${safe(c.transfer)}</small></summary>
    <p>${safe(c.design)}</p><p><b>适用边界</b>　${safe(c.boundary)}</p>
    <p><b>怎么验证</b>　${safe(c.method)}</p>
    <div class="rdActions">${techButton('use', '转为技术路线', c.id, 'outlined')}${techSearchButton(c.name)}</div></details>`,
      )
      .join('')}</div>
    ${!cards.length ? '<p class="rdNote">试试“密封”“注塑”或“断网”，也可以新增自己的技术。</p>' : ''}`
}
function techCompare(t) {
  const routes = t.technology?.routes || []
  if (!routes.length) return ''
  const rows = [
    ['实现方式', (a) => a.design],
    ['关键约束', (a) => [a.protect, a.opposite].filter(Boolean).join(' · ')],
    ['迁移与边界', (a) => [a.transfer, a.boundary].filter(Boolean).join(' · ')],
    ['成熟度（自报）', (a) => techStages[a.stage]],
    ['资源与成本', (a) => [a.resource, a.cost].filter(Boolean).join(' · ')],
    ['验证指标', (a) => a.metric + ' · ' + (a.target || '待定标准')],
    ['验证方法', (a) => a.method],
    ['实测', (a) => techRouteState(t, a).label],
  ]
  return `<div class="techTable" role="region" aria-label="技术路线对照" tabindex="0"><table>
    <thead><tr><th>技术路线</th>${routes.map((a) => '<th scope="col">' + safe(a.name) + ' · V' + a.revision + '</th>').join('')}</tr></thead>
    <tbody><tr><th scope="row">操作</th>${routes.map((a) => `<td><div class="rdActions">${a.id === t.technology.selected ? '<b>已选</b>' : techButton('choose', '选用', a.id, 'outlined')}${techButton('edit', '编辑', a.id)}${techButton('copy', '另拟一条', a.id)}</div></td>`).join('')}</tr>
    ${rows.map(([name, value]) => '<tr><th scope="row">' + name + '</th>' + routes.map((a) => '<td>' + safe(value(a) || '待补充') + '</td>').join('') + '</tr>').join('')}
    <tr><th scope="row">资料依据</th>${routes.map((a) => '<td>' + techReference(a) + '</td>').join('')}</tr>
    </tbody></table></div>`
}
function techCheckLine(t, c) {
  const a = t.technology.routes.find((v) => v.id === c.routeId)
  const active = techEvidence(t, a).current === c && techSampleMatches(t, c)
  return [
    c.date,
    c.name + ' V' + c.revision,
    (c.sampleId ? '样品 ' + c.sampleName : c.integrationId ? '独立试验 · 限原集成版本' : '独立试验') +
      (c.deviceVersion ? ' · ' + deviceScopeText(c) : c.general ? ' · 通用依据　' + c.general : ''),
    c.result === 'pass' ? '通过' : '未通过',
    active ? '最近一次' : '历史参照',
    c.metric + ' · ' + c.actual,
    '依据 ' + c.proof,
  ].join('　')
}
function techContext(m) {
  return [brief.start?.seed, brief.q, m.name, m.part, m.goal, m.metric].filter(Boolean).join(' ')
}
function technologyPanel(t, m, r) {
  const a = techChoice(t)
  const state = technologyStatus(t, r)
  const records = t.technology?.checks || []
  return `<div class="rdHead"><div><h3>技术路线与验证</h3><p>${safe(state.detail)}</p></div>
    <div class="rdActions">${techButton('add', '＋ 新增技术路线', '', 'primary')}${rdButton('assets', '借鉴历史技术 →')}</div></div>
    <p class="rdNote">当前任务　${safe(m.goal)} · ${safe(t.spec?.items[0]?.metric || m.metric)}
    ${brief.start?.seed ? ' · 起点 ' + safe(brief.start.seed) : ''}</p>
    ${
      a
        ? `<div class="rdSection"><h4>已选 · ${safe(a.name)}</h4><p>${safe(a.design)}</p>
    <p class="rdNote">${safe(a.metric)}　${safe(a.target || '请在编辑路线中补充达标条件')} · ${safe(a.method)}</p>
    <div class="rdActions">${a.target ? techButton('verify', '记录技术验证', a.id, 'primary') : techButton('edit', '补充达标条件', a.id, 'primary')}
      <button type="button" data-tech-spec class="outlined">带入研发任务书</button>
      ${rdButton('sample', '查看样品')}${techSearchButton(a.name + ' ' + a.tags)}</div></div>`
        : ''
    }
    ${techCompare(t)}
    ${
      records.length
        ? `<details class="rdSection"><summary>验证记录 · ${records.length} 次</summary>${[...records]
            .reverse()
            .map((c) => '<p class="rdNote">' + safe(techCheckLine(t, c)) + '</p>')
            .join('')}</details>`
        : ''
    }
    <div class="rdSection"><div class="rdHead"><div><h4>${m.delivery ? '试点与交付方法' : '材料、结构与工艺'}知识卡</h4><p>选一条跨行业参考，用当前产品的指标设计对照试验。</p></div>${rdButton('market', '市场研究 →')}</div>
      <div class="techFilter"><input id="techFind" type="search" aria-label="检索材料和工艺" placeholder="${m.delivery ? '如界面、检录、导视' : '如吸水、注塑、定位'}"><select aria-label="筛选类别" id="techGroup"><option value="">全部类别</option>${[...new Set(techCards.map((c) => c.group))].map((group) => '<option>' + group + '</option>').join('')}</select></div>
      <div id="techMatches">${techLibrary(techContext(m))}</div></div>
    <p class="rdNote">公开文件和专利线索用于研究。技术成熟度、权利范围和实际可用性需要分别核实。</p>`
}

function technologyText(t, m, r) {
  const d = t.technology
  if (!d?.routes.length) return ''
  return [
    '## 技术与工艺 · ' + m.name,
    technologyStatus(t, r).detail,
    ...d.routes.map((a) =>
      [
        '### ' + a.name + ' V' + a.revision + (a.id === d.selected ? ' · 已选' : ''),
        '资料类型　' + techOrigins[a.origin] + '　成熟度（自报）　' + techStages[a.stage],
        'TRIZ 启发　' + techMoves[a.move][0],
        ...Object.entries(techLabels)
          .filter(([k]) => k !== 'name' && a[k])
          .map(([k, label]) => label + '　' + a[k]),
        '技术判断　' + techRouteState(t, a).label,
      ].join('\n'),
    ),
    ...d.checks.map(
      (c) =>
        '试验　' +
        techCheckLine(t, c) +
        '\n原路线　' +
        c.design +
        '\n达标条件　' +
        c.target +
        '\n验证方法　' +
        c.method,
    ),
    '技术资料、权利状态和验证结果需分别核实。',
  ].join('\n\n')
}
function techSelect(name, label, items, val) {
  return (
    '<label>' +
    label +
    '<select name="' +
    name +
    '">' +
    Object.entries(items)
      .map(
        ([k, v]) =>
          '<option value="' + safe(k) + '"' + (k === val ? ' selected' : '') + '>' + safe(v) + '</option>',
      )
      .join('') +
    '</select></label>'
  )
}
function techFooter(label) {
  return (
    '<div class="rdError" role="alert"></div><div class="rdActions"><button type="submit" class="primary">' +
    label +
    '</button>' +
    techButton('close', '取消') +
    '</div>'
  )
}
function saveTechnology(data, msg) {
  if (!validTechnology(data)) {
    const error = $('modal').querySelector('.rdError')
    if (error) error.textContent = '请核对各项内容及来源。每个方案最多保留 80 条路线和 200 次验证。'
    return false
  }
  return commitRD({ technology: data }, msg)
}
function openTechnologyDraft(asset) {
  if (rdView !== 'technology') switchDevelopment('technology')
  techRouteForm(null, null, asset)
}
function techRouteForm(prior, card, asset, copy = false) {
  const m = model(brief, choice, temp)
  const old = prior && !copy ? prior : null
  const init = prior || techProposal(temp, m, linkName(temp), brief.start, card, asset)
  const field = (key, hint = '', lines = 0) => {
    const label = techLabels[key] + (techRequired.includes(key) ? ' *' : '')
    const attrs = `name="${key}" maxlength="${techLimit(key)}" placeholder="${safe(hint)}" ${techRequired.includes(key) ? 'required' : ''}`
    return `<label>${label}${lines ? `<textarea rows="${lines}" ${attrs}>${safe(init[key])}</textarea>` : `<input ${attrs} value="${safe(init[key])}" ${key === 'url' ? 'type="url"' : ''}>`}</label>`
  }
  modal(
    old ? '编辑技术路线' : '拟定技术路线',
    `<form id="techRoute" class="rdForm">
    <p class="rdNote">围绕「${safe(m.name)}」比较可行做法。带 * 项必填。保存后可将指标和方法带入任务书。</p>
    ${asset && (asset.title.length > techLimit('name') || asset.body.length > techLimit('design') || asset.source.length > techLimit('source')) ? '<p class="rdNote">原卡片较长，草稿只带入可容纳的部分。请对照原卡重新核实条件和出处。</p>' : ''}
    <div class="fields">${field('name', '如分区密封杯盖')}${field('role')}</div>
    <div><h4>技术矛盾</h4><p class="rdNote">哪项改善可能让另一项变差？若同一属性同时需要相反状态，进一步写下物理矛盾。</p></div><div class="fields">${field('improve', '如密封性')}${field('protect', '如单手开合难度')}</div>
    ${field('opposite', '物理矛盾，例如同一个接口既要硬以定位，又要软以贴合')}
    ${techSelect('move', 'TRIZ 启发 · 分离方法与发明原理选例', Object.fromEntries(Object.entries(techMoves).map(([k, [label]]) => [k, (['space', 'time', 'condition'].includes(k) ? '分离方法 · ' : '发明原理 · ') + label])), init.move)}
    ${field('transfer', '其他行业怎样解决类似问题，哪些条件相同？')}
    <div class="techIdea"><p id="techHint"></p>${techButton('apply', '把启发加入实现草稿')}</div>
    ${field('design', '试制版本与旧做法有何区别？', 3)}
    ${field('boundary', '可能失效的场景、待核实的工程限制', 2)}
    <div class="fields">${field('metric')}${field('target', '先写明阈值再验证')}</div>
    ${field('method', '注明对照组、测试条件和观察方法', 2)}
    <div class="fields">${field('resource')}${field('cost', m.delivery ? '如每次交付新增人力和资源费用' : '如单件增加材料费，待询价')}</div>
    <div class="fields">${techSelect('stage', '技术成熟度 · 自报', techStages, copy ? 'idea' : init.stage)}${techSelect('origin', '资料类型', techOrigins, init.origin)}</div>
    ${field('source', '公开资料、专利线索等需填写资料出处或链接')}
    ${field('url', 'https://…')}${field('tags', '用空格分隔')}
    <p class="rdNote">${old ? '编辑技术路线后，原验证结果只作历史参照。' : '建议和借入资料只用于拟定假设。'} 公开资料不作为本项目的测试结果。</p>
    ${techFooter(old ? '保存修改' : '保存并选用')}</form>`,
  )
  const form = $('techRoute')
  const values = () => Object.fromEntries(Array.from(new FormData(form), ([k, v]) => [k, v.trim()]))
  const update = () => {
    $('techHint').textContent = techIdea(values())
  }
  form.oninput = update
  form.onchange = update
  update()
  form.querySelector('[data-tech=apply]').onclick = () => {
    const field = form.elements.design,
      idea = $('techHint').textContent
    if (!field.value.includes(idea)) {
      const next = [field.value, idea].filter(Boolean).join('\n')
      if (next.length > techLimit('design')) return toast('请先缩短实现草稿')
      field.value = next
    }
    field.focus()
  }
  form.onsubmit = (e) => {
    e.preventDefault()
    const v = values(),
      warn = form.querySelector('.rdError')
    if (!techLink(v.url))
      return (warn.textContent = '请输入完整的 HTTP 或 HTTPS 公开链接，不要包含登录信息。')
    if (v.origin !== 'own' && !v.source && !v.url)
      return (warn.textContent = '请填写资料出处或可核对的链接。')
    const data = temp.technology || { routes: [], selected: '', checks: [] }
    const changed = old && Object.keys(v).some((k) => v[k] !== old[k])
    const route = {
      ...v,
      id: old?.id || crypto.randomUUID(),
      revision: old ? old.revision + Number(changed) : 1,
    }
    const routes = old ? data.routes.map((a) => (a.id === old.id ? route : a)) : [...data.routes, route]
    saveTechnology({ ...data, routes, selected: old ? data.selected : route.id }, '已保存技术路线')
  }
}

function techReferences(t, a) {
  const sample = latestSample(t)
  if (!sample?.source.trim()) return []
  return sample.spec.items.flatMap((item, index) => {
    const test = sample.checks[index]
    if (
      test.result === 'pending' ||
      !test.actual.trim() ||
      item.metric !== a.metric ||
      item.target !== a.target ||
      item.method !== a.method
    )
      return []
    return [
      {
        sampleId: sample.id,
        sampleName: sample.name,
        index,
        actual: test.actual,
        result: test.result,
        proof: sample.source,
        date: sample.date,
      },
    ]
  })
}
function techVerification(t, a) {
  const sources = techReferences(t, a)
  const device = t.spec?.deviceVersion && (latestSample(t) || t.spec)
  const version = t.spec && latestSample(t)
  const before = techEvidence(t, a)
  const failed = before.current?.result === 'fail'
  const applicable = Object.fromEntries(
    sources.map((s, i) => [String(i), '引用样品「' + s.sampleName + '」第 ' + (s.index + 1) + ' 项']),
  )
  modal(
    '记录技术验证',
    `<form id="techCheck" class="rdForm">
    <div><h4>${safe(a.name)} · V${a.revision}</h4><p>${safe(a.metric)}　${safe(a.target)}</p><p class="rdNote">${safe(a.method)}</p></div>
    ${techSelect('basis', '验证方式', { manual: '独立试验记录', ...applicable }, 'manual')}
    ${version?.integration ? '<p class="rdNote">仅适用当前试点　' + safe(version.name + ' · ' + version.integration) +
      '。独立试验也须按新版复核。</p>' : ''}
    ${device ? `<p class="rdNote">适用组合　${safe(deviceScopeText(device))}</p>
    <label class="techConfirm"><input type="checkbox" name="universal"> 独立试验验证通用原理，可在同规格下跨组合沿用</label>
    <label hidden>跨组合适用依据<input name="general" maxlength="240" disabled placeholder="说明为何不受固件、App 和手机系统变化影响"></label>` : ''}
    ${failed ? '<p class="rdNote">上次验证未通过。请在同一范围重新测试，核实新凭据后再确认通过。旧凭据不能解除失败。</p>' : ''}
    <p class="rdNote">${t.spec ? '可引用当前规格最新样品中指标、条件、方法均一致的实测项。' : '当前仍在原理探索阶段。制定任务书后需要按规格复验。'} 本次技术判断不会替代整体验收。</p>
    <div class="fields"><label>试验日期<input type="date" name="date" max="${dayR()}" value="${dayR()}" required></label>
    ${techSelect('result', '判断', { '': '请选择', pass: '通过', fail: '未通过' }, '')}</div>
    <label>实测结果<textarea name="actual" required rows="3" maxlength="4000" placeholder="注明对照、样本、测量结果以及失败情况"></textarea></label>
    <label>试验依据<textarea name="proof" required rows="2" maxlength="4000" placeholder="报告编号、原始记录和复核人"></textarea></label>
    <label class="techConfirm"><input type="checkbox" required name="confirmed"> 已核实本次测试使用此路线，且结果与原始记录一致</label>
    ${techFooter('保存验证')}</form>`,
  )
  const form = $('techCheck'),
    f = form.elements
  const reference = () => sources[f.basis.value]
  function scopeChange() {
    f.universal.disabled = !!reference()
    if (f.universal.disabled) f.universal.checked = false
    f.general.parentElement.hidden = f.general.disabled = !f.universal.checked
    f.general.required = f.universal.checked
    f.confirmed.checked = false
  }
  if (device) f.universal.onchange = scopeChange
  f.basis.onchange = () => {
    const ref = reference()
    f.result.disabled = !!ref
    f.result.value = ref?.result || ''
    for (const key of ['actual', 'proof', 'date']) {
      f[key].readOnly = !!ref
      f[key].value = ref?.[key] || (key === 'date' ? dayR() : '')
    }
    if (device) scopeChange()
    f.confirmed.checked = false
  }
  form.onsubmit = (e) => {
    e.preventDefault()
    const ref = reference()
    if (!f.confirmed.checked || !f.result.value || !f.actual.value.trim() || !f.proof.value.trim())
      return (form.querySelector('.rdError').textContent = '请核对结果、试验依据及判断。')
    const record = {
      id: crypto.randomUUID(),
      routeId: a.id,
      revision: a.revision,
      specId: t.spec?.id || '',
      name: a.name,
      design: a.design,
      metric: a.metric,
      target: a.target,
      method: a.method,
      ...(device && (f.universal.checked
        ? { general: f.general.value.trim() }
        : { deviceVersion: device.deviceVersion, phoneOS: device.phoneOS })),
      ...(version?.stage === '方案试行' && { integrationId: version.id }),
      ...(ref || {
        sampleId: '',
        actual: f.actual.value.trim(),
        proof: f.proof.value.trim(),
        date: f.date.value,
        result: f.result.value,
      }),
    }
    if (record.general === '') return (form.querySelector('.rdError').textContent = '请说明通用依据。')
    // An uncited sample already on file at the time of failure is not a same-day retest.
    if (device && device !== t.spec && record.result === 'fail') record.failedSampleId = device.id
    const checks = [...t.technology.checks, record]
    const { current, byScope } = techEvidence(t, a, checks)
    const scope = !!record.general
    if (record.integrationId && record.result === 'pass' && byScope.get(scope) !== record)
      return (form.querySelector('.rdError').textContent = '请按当前集成版本提供独立的新凭证，旧版依据不能重复使用。')
    if (record.result === 'pass' && current?.result === 'fail' &&
        (before.byScope.get(scope)?.result !== 'fail' || byScope.get(scope) !== record))
      return (form.querySelector('.rdError').textContent = '当前技术验证仍未通过。请核对适用范围，录入失败后的新测试与凭据。')
    const status = current === record ? '技术验证已保存' : byScope.get(scope) === record && current?.result === 'fail'
      ? '已保存，另一个验证范围仍未通过' : '已保存为历史参照，当前验证结论不变'
    saveTechnology({ ...t.technology, checks }, status)
  }
}
function techFilter(e) {
  if (e.target.id !== 'techFind' && e.target.id !== 'techGroup') return
  $('techMatches').innerHTML = techLibrary(
    techContext(model(brief, choice, temp)),
    $('techFind').value,
    $('techGroup').value,
  )
}
if (typeof document !== 'undefined') {
  document.addEventListener('input', techFilter)

  document.addEventListener('click', (e) => {
    const button = e.target.closest('[data-tech]')
    if (!button || button.disabled) return
    const { tech: op, tid } = button.dataset
    const data = temp.technology
    const route = data?.routes.find((a) => a.id === tid)
    switch (op) {
      case 'add':
        return techRouteForm()
      case 'use':
        return techRouteForm(
          null,
          techCards.find((c) => c.id === tid),
        )
      case 'edit':
        if (route) techRouteForm(route)
        break
      case 'copy':
        if (route) techRouteForm(route, null, null, true)
        break
      case 'choose':
        if (route) saveTechnology({ ...data, selected: route.id }, '已切换技术路线')
        break
      case 'verify':
        if (route && route.id === data.selected && route.target) techVerification(temp, route)
        break
      case 'close':
        $('modal').close()
        break
    }
  })
}
