const { profiles, moves, steps, pics } = kit
const needs = [
  [
    '功能效率',
    '步骤多|费劲|太慢|麻烦|耗时|难用|返工|溢|漏|费时|不方便|太久|速度|磨损|不好用|洗不干净',
    '03C 10A 05C 10D 03B 06D',
    '用户为了完成同一件事，要反复准备或返工',
    '删去一次准备，保留出错后能补救的动作',
    '完成时间、返工次数',
    '哪一步让你停下来重做了？能带我走一遍吗？',
  ],
  [
    '情绪慰藉',
    '治愈|孤独|放松|愉悦|安抚|心情|焦虑|仪式|慰藉|陪伴|压力|解压|疲惫|安慰|舒缓|情绪|开心',
    '11F 12B 04D 11D 04A 03D',
    '用户可能想借一个熟悉的小动作，暂时从紧张或疲惫中抽身',
    '给开始和结束各留一个由本人控制的仪式，允许跳过',
    '无提醒再次使用、跳过仪式的次数',
    '最近一次觉得舒服一点是什么时候？你当时做了什么？',
  ],
  [
    '社交表达',
    '送礼|尴尬|社交|晒|礼物|体面|炫耀|好看|表达|评价|同事|朋友|分享|送人|情侣|面子|认同|社恐|生日',
    '04B 01F 04A 04D 04F 04C',
    '面对别人时，用户对展示什么、隐藏什么有自己的分寸',
    '让使用者决定什么时候公开、露出哪一部分，另备低调版本',
    '主动展示、送出或改回私密版的次数',
    '有人在旁边的时候，你做得有什么不同？',
  ],
  [
    '安心掌控',
    '担心|不敢|不确定|害怕|失误|怕|不放心|安心|忘|不清楚|犹豫|错误|确认|浪费钱|后悔|安全',
    '11E 05A 03F 16F 04E 08F',
    '用户在看不到结果或无法撤回时，可能会反复检查或索性放弃',
    '把当前状态、下一步和出错时的退路放在同一处',
    '反复检查次数、误判率、中途放弃',
    '上次不确定有没有做好时，你是怎么确认的？',
  ],
  [
    '感官审美',
    '触感|香味|味道|刺鼻|颜值|色彩|颜色|质感|手感|声音|噪音|太吵|口感|气味|美观|审美|太甜|太苦',
    '11A 11D 11C 11B 12D 09A',
    '同一种感官刺激可能让一部分人喜欢，却让另一部分人躲开',
    '只改变一个可感知变量，保留弱刺激对照版',
    '盲选偏好的一致性、持续使用和旁观者反馈',
    '如果遮住牌子，哪处细节会让你选另一个？',
  ],
  [
    '成本可及',
    '太贵|贵|便宜|价格|预算|买不起|划不来|划算|省钱|付费|低频|偶尔|性价比|成本|太少用',
    '14A 14E 14B 13B 14F 14C',
    '用户或许只需要一次结果，却要先负担整套成本',
    '提供一次体验与长期拥有两种报价，展示真实总价',
    '实际付费、再次付费、每单贡献',
    '你上次为哪项结果付了多少钱？之后还用了几次？',
  ],
  [
    '便利与包容',
    '单手|带娃|出门|携带|赶时间|异地|无障碍|长辈|老人|儿童|新手|通勤|不方便带|买不到|找不到|排队|旅行|没地方|不合身',
    '02C 01A 13C 01C 10E 02D',
    '现场条件可能让一部分原本想用的人不得不改用别的办法',
    '去掉一项现场前提，让用户能独立开始和收尾',
    '受限环境下的独立完成率、求助次数',
    '当时缺什么？你临时找了什么来凑合？',
  ],
  [
    '维护与循环',
    '浪费|回收|坏了|维修|丢弃|闲置|囤积|环保|清洁|替换|丢了|收纳|一次性|补充|用不完|占地方',
    '07E 06B 08C 13F 15C 16B',
    '用户完成任务后，可能还要承担清理、存放或换整件的负担',
    '把最先耗尽或最难处理的部分独立出来，交代去向',
    '一轮使用的剩余量、清理时长、实际补充次数',
    '上一次用完后，剩下的东西去了哪里？',
  ],
  [
    '交易与交付',
    '库存|断货|缺货|货架|加盟|渠道|发货|交接|供应|损耗|门店|预约|物流|配送|预售|履约',
    '15D 15A 13E 16D 15F 16E',
    '有人想买却等不到合适规格，供应方又承担过早备货的风险',
    '通用部分提前备好，差异化部分等用户确认后再做',
    '准时交付率、滞销损耗、退换和净贡献',
    '最后一次没买成，在哪一步断了？随后买了什么？',
  ],
].map(([label, re, ids, hyp, doit, metric, ask]) => ({
  label,
  re: new RegExp(re, 'i'),
  ids: ids.split(' '),
  hyp,
  doit,
  metric,
  ask,
}))
const types = {
  food: [
    '食品饮料',
    '食|饮|果|米|茶|汤|糖|奶|饼|酒|肉|糕|酱|豆|咖啡|粉条|燕麦|麦片|坚果|面条|泡面|苏打|饮料|汽水|沙拉|巧克力|面包',
    '一份内容物与包装',
    '份量和风味',
    '取用餐具',
    '货架前',
    '密封收好剩余部分',
    '小份包装',
    '包装正面',
    '开封声与包装触感',
    '分区包装',
    '独立小份',
    '空包装',
    '按份领取',
    'H05',
  ],
  care: [
    '美妆清洁',
    '美妆|痘痘贴|睫毛膏|漱口水|牙线|洁面|洗面奶|清洁|洗护|沐浴|护理|爽肤|护发|彩妆|眼影|护肤|洁|刷|香氛|香薰|美甲|护唇|化妆|去污',
    '取用口与内容物',
    '一次取用量',
    '随身收纳包',
    '试用台',
    '清理出口并盖好',
    '外包装',
    '瓶身',
    '气味强度',
    '分量控制结构',
    '单次小样',
    '用完的空瓶',
    '分次领取',
    '10E',
  ],
  device: [
    '数码家电',
    '电器|手机|硬件|平板|机器|音响|蓝牙|无人机|家电|电子|智能|数码|电脑|鼠标|键盘|相机|灯|充电|手环',
    '主机和控制面板',
    '操作模式',
    '充电或收纳底座',
    '体验店',
    '退出模式并归位',
    '保护套',
    '操作面板',
    '反馈音与按键阻力',
    '实体限位结构',
    '便携组件',
    '旧配件',
    '租用',
    'H06',
  ],
  wear: [
    '服饰配件',
    '衣|裤|鞋|帽|袜|巾|裙|眼镜|首饰|珠宝|项链|背包|手袋|羽绒服|配饰|穿戴|饰品|手镯',
    '贴身主体',
    '尺码与贴合度',
    '随身小包',
    '试穿区',
    '整理收好',
    '收纳袋',
    '外侧',
    '面料纹理',
    '可调节织带',
    '折叠款',
    '旧件',
    '试穿租用',
    'H19',
  ],
  house: [
    '家居日用',
    '家具|杯|壶|餐具|床|垫|桌|椅|厨房|锅|枕|盒|纸|家具|收纳|伞|家居|日用|露营|笔|婴儿车|婴儿用品',
    '主体与取用位置',
    '尺寸和固定位置',
    '日常收纳件',
    '生活用品店',
    '清理后放回原位',
    '收纳盒',
    '外表面',
    '手感与表面纹理',
    '可逆卡扣',
    '折叠小件',
    '旧配件',
    '短期借用',
    '09B',
  ],
  pet: [
    '宠物用品',
    '宠物|猫|狗|犬|仓鼠|宠主',
    '取用和收纳部分',
    '规格或份量',
    '外出收纳袋',
    '宠物店',
    '清点剩余并收好',
    '收纳袋',
    '外包装',
    '开合声与表面手感',
    '独立分隔',
    '单次用量包',
    '用完的外包装',
    '按次领取',
    '02B',
  ],
  app: [
    '数字应用',
    '软件|应用程序|小程序|网页|网站|客户端|移动端|操作界面|用户界面|智能体|互联网产品|在线商城|手机银行|数字产品|数字应用|数字工具|应用商店|应用市场|手机应用|移动应用|互联网平台|桌面应用|网游|手游|电子游戏|微信支付|企业微信',
    '任务入口与结果页',
    '任务模板',
    '分享页',
    '首次使用页面',
    '保存进度并退出',
    '任务卡',
    '首屏',
    '动效和提示音',
    '状态快照',
    '快捷入口',
    '旧版使用记录',
    '按次使用',
    'H30',
  ],
  venue: [
    '空间场所',
    '店|馆|餐厅|商场|门店|酒吧|网吧|书屋|健身房|超市|乐园|书房|空间|市集|公园|街区|展厅|卖场|自习室|工作室|候车室|休息区|商圈|社区中心|运动场',
    '体验区与服务台',
    '服务时段',
    '预约凭证',
    '进店接待处',
    '交接并复位场地',
    '预约卡',
    '柜台',
    '灯光和环境声',
    '可移动服务台',
    '快闪体验位',
    '使用过的凭证',
    '短时预约',
    'H01',
  ],
  service: [
    '服务体验',
    '服务|托管|维修|护理师|旅游|旅行社|培训|教育|咨询|租赁|送货|物流|摄影|外卖|快递|出行|打车|家政',
    '服务交接单',
    '交付时间与范围',
    '预约确认单',
    '下单确认页',
    '确认结果并归档',
    '服务凭证',
    '确认页',
    '文字语气与提示音',
    '标准确认单',
    '单次服务卡',
    '完成凭据',
    '单次预约',
    '01E',
  ],
  content: [
    '内容与课程',
    '电子书|有声书|播客|知识专栏|录播课|在线课程|纪录片|音频课',
    '核心篇章',
    '案例与延伸阅读',
    '索引与书签',
    '首次阅读或收听时',
    '回顾重点',
    '导读',
    '开篇',
    '叙事节奏',
    '章节模块',
    '试读片段',
    '阅读记录',
    '按篇获取',
    '03F',
  ],
  event: [
    '活动与赛事',
    '音乐节|马拉松|演唱会|博览会|展销会|工作坊|主题活动|脱口秀',
    '现场参与',
    '场次与席位',
    '签到与引导',
    '报名入口',
    '离场与回顾',
    '入场凭证',
    '签到点',
    '现场声光',
    '体验环节',
    '小场试办',
    '参与记录',
    '单场体验',
    '10D',
  ],
  solution: [
    '综合方案',
    '综合方案|解决方案|一体化方案|软硬一体|软硬件一体|系统集成',
    '关键步骤与验收标准',
    '可选模块',
    '角色分工与支持',
    '首次试行',
    '复盘结果',
    '试行清单',
    '试行入口',
    '过程反馈',
    '交付单元',
    '最小试点',
    '试行记录',
    '分阶段试行',
    '03A',
  ],
  other: [
    '其他实物',
    '^$',
    '完成任务必需的部分',
    '使用规格',
    '常用配套物品',
    '首次接触点',
    '收拾并复位',
    '配套载体',
    '第一接触面',
    '触感与提示',
    '可拆分结构',
    '轻量样品',
    '旧件',
    '按次体验',
    '01C',
  ],
}
const norm = (t) =>
  t
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/[\s·-]/g, '')
// Sector describes the market. Only a complete case name can select
// the curated delivery format, e.g. camera lens rental is a service.
const caseSubjects = new Map(Array.from(byid.values(), (c) => [norm(c.product), c.subject]))
const caseBrands = new Set(
  Array.from(byid.values()).flatMap((c) => [c.brand, c.short].filter(Boolean).map(norm)),
)
const alias = profiles
  .flatMap((p, i) => p[0].split('|').map((a) => [norm(a), i]))
  .sort((a, b) => b[0].length - a[0].length)
// Resolve the thing being designed before matching words describing its contents.
// 零食 → 零食超市 → 零食超市配送服务 → 零食超市配送小程序.
const physicalTypes = ['pet', 'wear', 'device', 'care', 'food', 'house', 'other']
// Generic hints are weak evidence. Match a final noun, not an arbitrary
// character in the name of a brand, an audience or a place of use.
const subjectHints = ['solution', 'event', 'content', 'app', 'venue', 'service', ...physicalTypes]
  .filter((t) => t !== 'other')
  .map((t) => [t, new RegExp('(?:' + types[t][1] + ')$')])
const venueEnding =
  /(?:店铺|店|馆|厅|卖场|超市|商超|空间|门市|商场|广场|购物中心|购物城|商业街|街区|市集|集市|市场|食堂|酒店|民宿|医院|餐饮空间|博物院|剧院|书院|美术馆|电影院|影院|幼儿园|养老院|停车场|公园|乐园|园区|展区|展位|展台|公寓|拍照亭|大堂|摄影棚|演播厅|养老社区|度假村|展览馆|剧场|水族馆|商厦|工厂|服务台|展销中心|商业中心|教培中心|专柜|档口|摊位|校园|书房|客房|体育场|健身房|咖啡吧|酒吧|书屋|诊所|驿站|洗衣房|办公室|阅览室|自习室|休息室|工作室|会议室|候车室|实验室|教室|体验中心|服务中心|活动中心|社区中心|小卖部|菜场|商铺|快闪店|门店布局|店面设计|空间设计|卖场设计|门店动线|装修布局)$/
const objectEndings = [
  [
    'solution',
    /(?:解决方案|一体化方案|综合方案|整体方案|配套方案|软硬一体|软硬件一体|系统集成|产品服务系统|服务体系|综合体方案|商业模式|商业方案|供应体系)$/,
  ],
  [
    'service',
    /(?:社区助老|助老|上门探访|定期探访|公益服务|服务|上门|家政|保洁|清洗|代办|代购|陪诊|陪护|托管|咨询|租赁|租用|出租|寄存|配送|送货|外卖|外送|送餐|维修|安装|保养|培训|私教|教学|辅导|导览|订阅|寄养|预约|预订|策划|代运营|跑腿|搬家|洗车|洗衣|遛狗|喂猫|家教|保险|保险理赔|咨询顾问|体检|托育|代驾|翻译服务|配送员|包月服务|上门做饭|康复训练|陪跑|理发|接送|定制开发|软件开发|app开发|共享汽车|共享单车|共享充电宝租赁|健康险|意外险|财产险|车险|旅游团|跟团游|一日游|社区团购|会员权益|付费社群|会员社群|会员计划|付费会员|社群运营|入户维修|预约挂号|儿童托管|维修保修|售后支持|上门送餐)$/,
  ],
  [
    'event',
    /(?:活动|工作坊|体验课|读书会|分享会|见面会|节庆|音乐节|艺术节|咖啡节|美食节|市集节|电影节|演出|赛事|展会|展览|展销会|博览会|嘉年华|线下聚会|演唱会|音乐会|发布会|脱口秀|大会|峰会|研讨会|比赛|锦标赛|联赛|挑战赛|马拉松|训练营|培训营|夏令营|冬令营|沙龙|团建|派对|巡演|市集活动|球赛|婚礼|画展|美术展|个展|摄影展|车展|行业展|艺术展|主题论坛)(?:线[上下]版)?(?:第[\d一二三四五六七八九十百零〇]+[期场届]|(?:线上|线下|工作日|周末|上午|下午|晚|入门|进阶|团体|亲子)场)?(?:门票|入场券|体验券|团体票)?$/,
  ],
  [
    'content',
    /(?:课程|网课|录播课|音频课|视频课|公开课|咖啡课|瑜伽课|线上课|微课|电子书|有声书|图书|书籍|绘本|教材|故事书|小说|专栏|播客|短视频|纪录片|电影|短剧|杂志|期刊|音频节目|视频节目|漫画|剧集|内容产品|数字内容|数字商品|数字出版物|网络课程|视频专栏|图文专栏|音频专辑|学习资料|通讯刊物|知识库|线上英语课|英语课|美术课|数学课|视频教程|教程|纸质书|连载|短片|专题片|系列课|培训课|教学视频|教学片|网络电台|听书)$/,
  ],
  [
    'device',
    /(?:自助机|售货机|收银机|打印机|平板|扫码器|小票机|显示屏|传感器|终端机|学习机|游戏机|主机|游戏手柄|录音夹|拟音装置|干燥座|美容仪|键盘|鼠标|门锁|录音笔|阅读器|豆浆机|破壁机|护理机|面包机|鲜榨机|咖啡机|搅拌机|榨汁机|制冰机|饮水机|电动工具|台式机|充电桩|(?:工业|扫地|擦窗|清洁|配送|送餐|服务|陪伴|搬运|教育|家用)机器人|零售柜|售货柜|自提柜|快递柜|智能马桶|智能门铃|储能系统|空调系统|暖通系统|智能插座|摄像头|智能音箱|打印设备|智能家电|数码产品|电池平台|升降平台|音响系统|动力系统|制动系统|airpods)$/,
  ],
  [
    'device',
    /(?:(?:烘干|干衣|投影|售卖|借阅|净水|过滤)(?:机|仪|器)|净化器|加湿器|显示器|冷藏柜|保温柜|烤箱|电扇|充电线|数据线|电源适配器|电路板|面包板)$/,
  ],
  ['care', /(?:沐浴|洁面|洗手|护肤|护发|身体|洗发|清洁|护理|防晒|保湿)(?:露|乳|水|液|霜|膏|皂|油|喷雾)$/],
  [
    'pet',
    /(?:(?:宠物|猫|狗|犬)(?:窝|笼|爬架|食盆|食碗|抓板|玩具|项圈|饮水器|厕所|背带|胸背带)|猫砂(?:盆|铲|机|箱|垫)|喂食器|喂水器|牵引绳)$/,
  ],
  [
    'house',
    /(?:桌子|椅子|床单|被套|毛巾|洗衣袋|收纳袋|滤纸|茶具|餐具|杯盖|茶叶罐|衣架|手机支架|平板支架|手机保护膜)$/,
  ],
  ['food', /(?:粥|酱油|食用油|面粉|牛肉干|豆腐)$/],
  [
    'food',
    /(?:自热火锅|方便火锅|火锅底料|果蔬饮|果汁|蔬菜汁|西柚汁|柠檬汁|橙汁|葡萄汁|椰汁|桃汁|番茄汁|西瓜汁|果饮|冰饮|可乐|雪碧|饮品|饮料|豆浆|鲜奶|牛奶|奶茶|咖啡豆|咖啡粉|曲奇|饼干|糖果|蛋糕|薯片|面包|果冻|零食礼包|蛋白棒|便当|三明治|早餐奶|草莓|咖啡饮料|果奶|沙拉|曲奇饼干|面包片|盒饭|凉白开|茶粉|巧克力棒)$/,
  ],
  [
    'house',
    /(?:购物袋|环保袋|纸袋|包装袋|包装盒|礼品盒|购物篮|货架|展示架|购物车|收纳箱|保鲜盒|餐具|水壶|托盘|桌椅|招牌|价签|雨衣|杯子|咖啡杯|马克杯|手动工具|工具箱)$/,
  ],
  [
    'other',
    /(?:自行车|电动汽车|汽车|轿车|摩托车|轮胎|乐器|吉他|钢琴|工业零件|芯片|实体桌游|桌游|机床|五金工具|自行车配件|工业设备|球拍|篮球|足球|滑板|机械零件|体育用品|工艺品|潮玩|盲盒|文创产品|毛绒公仔|螺丝刀|扳手|建材|商品|实物)$/,
  ],
  [
    'app',
    /(?:app|小程序|平台|软件|系统|应用|应用程序|应用市场|应用商店|网页|网站|独立站|saas|客户端|移动端|安卓端|ios端|web端|数字工具|公众号|网店|线上商城|网上商城|在线商城|网游|手游|游戏|网约车平台|小组件|插件|手机银行|小程序商城|移动支付|智能体|crm|erp|oa系统|h5|chatgpt|小工具|协作工具|分析工具|ai工具|生成工具|拍照工具|效率工具|绘图工具|办公工具|ai生图|ai绘图|ai写作|内容生成器|照片生成器|在线工具|设计工具|用户端|管理后台|操作界面|用户界面|交互界面|商品详情页|商品列表页|小程序页面|数字产品)$/,
  ],
  ['app', /(?:手机|线上|在线|微信|扫码|自助)(?:点餐|点单|下单|报修|支付|签到|选座|领券)$/],
  ['venue', venueEnding],
]
// Peel presentation qualifiers off the right-hand noun. Keep a new object
// intact, e.g. an app's shopping cart, an app development service, a shop's till.
const digitalCarrier =
  /app|小程序|应用程序|应用|软件|网站|网页|平台|系统|客户端|saas|手机银行|移动端|手游|游戏|crm|erp/g
const digitalView =
  /^(?:产品|首页|主页|首屏|页面|界面|购物车|订单|会员|登录|注册|搜索|预约|付款|下单|结账|支付|收银台|导航|后台|个人|功能|原型|ui|ux|交互|安卓|ios|移动|新|商家|用户|客户端|图标|详情|结果|展示|小组件|内购|体验|使用|操作|设计|改版|升级|优化|更新|引导|欢迎|结算|消息|中心|卡|页|版|端)+$/
const digitalAction =
  /^(?:搜索|下单|付款|支付|登录|注册|购买|预订|预约|挂号|查找|结账|退款|打开|提交|点单|点餐|点外卖|找不到|闪退|卡顿|崩溃|加载|同步|转账|订|买|查|选|搜|看)/
// A marketplace may be the product or just the channel for another object.
// Strip role and pricing modifiers only when they qualify a marketplace.
const tradingCarrier = /(?:交易|撮合|双边|供需匹配|二手|闲置(?:物品)?)(?:平台|小程序|app|网站|应用|软件|客户端)(?:小程序|app|网站|客户端)?$/
const tradingQualifier = /^(?:(?:买家|卖家|商家|广告主|供给方|需求方|校园|同城自提|寄售|验货|担保|面交|端|版|会员|订阅|付费|收费|包月|包年|按月|按年|按单|按次|按?成交额?|抽佣|收佣|佣金|广告|投放|收入|模式|\d+(?:\.\d+)?%)+|[^的]{0,12}专区)$/
function isTradingPlatform(q, subject) {
  return !!q && (!subject || subject === 'app') && tradingCarrier.test(digitalSubject(objectName(q)))
}
// A bundle owns the device even if the last component is its app or a
// membership. A stand-alone app, plan, strap or repair has its own subject.
const wearableName = /(?:手环|智能手表|运动手表|智能腕表)/
const connectedHardware = /(?:智能硬件|智能设备|蓝牙耳机|智能门锁|智能音箱|智能体脂秤|运动相机|扫地机器人|智能插座|智能灯泡|智能水杯|智能戒指|传感器|硬件)/
const devicePart = /^(?:硬件(?:买断)?|本体|套装|整机|设备|买断|软硬件?一体|(?:ota)?固件(?:更新)?|升级包)$/
const deviceApp = /^(?:配套|控制|手机|移动端|伴侣)?(?:app|应用|小程序)(?:会员订阅|会员|订阅|免费|升级|套装)?$/
function isConnectedDevice(q, subject) {
  if (!q || (subject && subject !== 'device') || /路演|演讲|讲台/.test(q)) return false
  const name = objectName(norm(q).replace(/\((?:含|带)?((?:配套|控制|手机)?(?:app|应用|小程序)|固件)\)$/, '+$1'))
  const wearable = name.match(wearableName)
  const match = wearable || name.match(connectedHardware)
  if (!match || /(?:手工|编织|饰品|银饰|珠宝|非智能)手环/.test(name)) return false
  const tail = name.slice(match.index + match[0].length)
  if (!wearable && !/app|应用|固件|小程序|软硬/.test(name)) return false
  const [direct, ...bundle] = tail.split(/[+、,和与及]|含有?|搭配|附带|带/)
  // A direct suffix describes a separate app. Only a joined app is a component.
  return (!direct || devicePart.test(direct)) &&
    bundle.every(part => devicePart.test(part) || deviceApp.test(part) || /^(?:会员订阅|会员|订阅)$/.test(part))
}
const firstPairProtocol = '首次配对采用独立分组。将未配对设备与首次使用者一一对应后随机分组，每台设备和每人只体验一种方案，按设备计数。'
function isFirstPair(b, metric, target, goal) {
  if (!isConnectedDevice(b.q, b.t) && !(b.t === 'app' && appTask(b.q) === 'device')) return false
  // A dedicated reconnect test may follow a first-pair study on the same project.
  for (const text of [[metric, target].join(' '), b.signal, b.q, goal]) {
    if (!text) continue
    if (/(?:(?:首次|初次|第一次|新设备|新用户|首台|初始).{0,8}|秒内完成)(?:配对|绑定|连接|激活)/.test(text)) return true
    if (/重连|重新(?:配对|绑定|连接)|换绑|升级/.test(text)) return false
    if (/配对|绑定/.test(text)) return true
  }
  return false
}
const deviceUpgrade = /固件(?:升级|更新)?$|ota|升级/i
function deviceBrief(q) {
  const upgrade = deviceUpgrade.test(q)
  if (!wearableName.test(q)) return [
    '同时使用设备与配套 App 的用户',
    '首次配对或设备断线恢复时',
    '完成设备绑定，断线后恢复连接并同步状态',
    '连接中断后无法核实设备是否收到指令，容易重复操作。',
    '直接查看设备状态并手动重试',
    '设备与 App 的配对确认', '离线状态记录', '配套 App 和固件', '设备试用与首次绑定现场',
    '首次配对成功率、重连同步时间和重复执行次数',
  ]
  return [
    '使用手环或手表记录运动的佩戴者',
    upgrade ? '升级后重连设备并核对运动记录时' : '首次配对，或离线运动后重新连接手机时',
    upgrade ? '升级后恢复连接，同步记录且不重复计步' : '完成设备配对，恢复连接后同步记录且不重复计步',
    '配对失败后不清楚从哪一步重试，重连时运动记录可能缺失或重复。',
    '重新连接设备，在手机里手动核对运动记录',
    '设备与配套 App 的配对确认',
    '离线记录与自动补传',
    '配套 App 和固件',
    upgrade ? '已配对设备的升级入口' : '设备试戴与首次绑定现场',
    upgrade ? '升级后重连成功率、补传时间和重复记录数' : '首次配对成功率与耗时、离线恢复后首次同步耗时及重复记录数',
  ]
}
function digitalSubject(s) {
  for (const m of s.matchAll(digitalCarrier)) {
    const end = m.index + m[0].length
    const rest = s.slice(end)
    if (!rest) continue
    const tail = rest
      .replace(/^(?:v?\d+(?:\.\d+)+|v\d+)(?:版)?/, '')
      .replace(/^(?:里面|里|上|中|内)?(?:的)?(?:在线|手机|我的|想要|想)?/, '')
    if (tradingCarrier.test(s.slice(0, end)) && tradingQualifier.test(tail)) return s.slice(0, end)
    if (digitalView.test(tail) || /(?:页面|界面|流程|入口|详情页|列表页|商品页|直播间)$/.test(tail))
      return s.slice(0, end)
    // An action in the app still belongs to the app. A new deliverable
    // ("App开发服务", "App上买的耳机") has its own subject.
    if (digitalAction.test(tail) && !/(?:服务|设备|系统|软件|小程序|app)$|的.+$/.test(tail))
      return s.slice(0, end)
  }
  return s
}
// Version tokens can stack in either order ("Pro 2.1", "V2 测试款").
// Strip only complete trailing qualifiers. A new carrier such as 旗舰店 stays.
const versionTail =
  /(?:(?:v?\d+(?:\.\d+)+|v\d+|pro|max|plus|mini|lite|ultra)(?:版)?|(?:20\d\d年?|测试|试验|试用|体验|试销|试制|实验|样机|升级|便携|限量|经典|新|基础|专业|标准|旗舰|联名)(?:款|版|装)|新品|试用品|测试品)$/
// Hours, admission passes and zones qualify a place only when the remaining
// name is itself a place. An app, service or event has its own final noun.
const venueQualifier =
  /(?:\d{1,2}小时(?:营业)?|全天候|无人值守|预约制|(?:分时|团体|团体分时)预约|(?:早|午|晚|上午|下午|夜间|通宵|工作日|周末|假日|高峰|低峰)场|(?:静音|安静|自习|学习|讨论|休息|阅读|办公|训练|共享|独立)区|分区|入口|动线|(?:月|季|年|周|日|会员|小时|[\d一二三四五六七八九十百]*次)卡(?:套餐)?|包月版?|日票|体验券)$/
function objectName(q) {
  let name = norm(q)
    .replace(/[！!？?。.，,、]+$/g, '')
    // Keep an explicit edition as part of the column, before stripping incidental notes.
    .replace(/专栏(?:\((图文|音频|视频)版?\)|(图文|音频|视频)版?)$/, '$1$2专栏')
    .replace(/\((?:单独|仅|只做)(?:配套)?(app|小程序|应用|会员订阅)\)$/, '$1')
    .replace(/\((app|小程序|软件|网站|课程|活动|服务|空间)\)$/, '$1')
    .replace(/\([^()]*\)$/, '')
    .replace(/(?:改版|设计|优化|升级|开发需求|体验优化|界面设计|设计需求)$/, '')
  while (versionTail.test(name)) name = name.replace(versionTail, '')
  let place = name
  while (venueQualifier.test(place)) {
    place = place.replace(venueQualifier, '')
    if (venueEnding.test(place)) return place
  }
  return name
}
function isStudySpace(q) {
  return /(?:自习室|自习空间|学习空间)(?:[^的里内]{0,12}店)?$/.test(objectName(q))
}
function isRetailSpace(b) {
  return (
    b.t === 'venue' &&
    !isStudySpace(b.q) &&
    !/(?:健身房|休息室|工作室|办公室|展台|展厅|展馆|博物馆|体验馆|图书馆|电影院|酒店|餐厅|咖啡馆|食堂|医院|学校|公园|乐园|停车场|运动场|大堂|会议室|摄影棚|教室|养老社区)$/.test(
      objectName(b.q),
    ) &&
    /超市|零售|卖场|便利店|商店|集合店|量贩|杂货|专卖店|折扣店|生鲜店|水果店|零食|食品店|商超|药店|母婴店|小卖部|菜场|菜市场|农贸市场|农贸市集|蔬菜店|果蔬市场|水果市场|鲜果店|果蔬店|文具店|服装店|服饰店|书店|专柜|化妆品店|鞋店|百货店|玩具店|宠物用品店|零食铺|零食铺子/.test(
      b.q,
    )
  )
}
function freshRetail(b) {
  if (!isRetailSpace(b) || !/生鲜|果蔬|蔬果|菜场|菜市场|农贸|水果|蔬菜|鲜果/.test(b.q)) return null
  return /水果|鲜果/.test(b.q) ? ['时令鲜果', '随手即食', '探访礼赠'] : ['早餐快选', '下班做饭', '周末备菜']
}
function designObject(b) {
  return physicalTypes.includes(b.t) ? '实物商品' : types[b.t][0]
}
// The delivery channel and the user's task are independent.
function appTask(q) {
  if (isTradingPlatform(q)) return 'trading'
  if (isConnectedDevice(q) || (q && (wearableName.test(q) || connectedHardware.test(q)) &&
      /(?:配对|同步|绑定|固件|配套|控制|手环|手表|腕表)(?:升级)?(?:app|小程序|应用)/.test(objectName(q)))) return 'device'
  if (/进销存|库存管理|排班|考勤|会员管理|管理后台|商家端|财务管理/.test(q)) return ''
  if (/预约|预订|约课|挂号|订酒店|排期/.test(q)) return 'booking'
  if (/商城|购物|配送|外卖|点餐|点单|订餐|电商|买菜|网店|网购/.test(q)) return 'shopping'
  if (/酒店|旅游|旅行|维修|保洁|家政|上门|寄养/.test(q)) return 'booking'
  if (/下单/.test(q) || isRetailSpace({ q, t: 'venue' })) return 'shopping'
  return ''
}
// Follow the medium of the work itself, even when it teaches another medium.
function contentMedia(q) {
  const name = objectName(q)
  if (/(?:电子书|纸质书|绘本|期刊|书籍|杂志|图文(?:付费)?专栏)$/.test(name)) return ''
  if (/视频(?:付费)?专栏$/.test(name)) return 'video'
  if (/播客|音频|有声|电台|听书/.test(name)) return 'audio'
  return /视频|影视|电影|剧集|短剧|纪录片|短片|专题片|录播|教学片/.test(name) ? 'video' : ''
}
function experienceBrief(q, t) {
  const digital = t === 'app' && appTask(q)
  if (digital === 'device') return deviceBrief(q)
  if (digital === 'trading')
    return [
      '发布供给的卖家和寻找合适交易的买家',
      '卖家发布后，买家核对交易条件时',
      '买卖双方核对约定，完成撮合并确认交接',
      '发布信息不全，双方反复询问，直到交接时才发现条件不符。',
      '在群里发布，私聊核对后约定交接',
      '卖家发布、买家匹配和双方确认交接',
      '争议处理与退款',
      '交易凭据与履约状态',
      '发布页与撮合记录',
      '双边撮合率、实际交接率与争议率',
    ]
  if (digital === 'shopping')
    return [
      '首次来选购的用户',
      '打开应用查找想买的商品时',
      '找到合适的商品，核对购物车并确认下单',
      '搜索结果缺少库存和可选规格，结算前反复退出确认。',
      '翻看分类列表或询问客服',
      '搜索、选购、购物车与订单确认',
      '收藏与再次购买',
      '库存提示和下单反馈',
      '首页与购物车',
      '首次下单完成率与返回修改次数',
    ]
  if (digital === 'booking')
    return [
      '需要提前安排时间的用户',
      '打开应用查询可预约时段时',
      '选定时段，收到预约确认，需要时能改期',
      '到最后一步才得知没有余位，改期还要重复填写资料。',
      '打电话或发消息逐次确认',
      '查询时段、预约与改期',
      '偏好和到期提醒',
      '预约记录与冲突提示',
      '预约首页与个人订单',
      '独立预约成功率与改期耗时',
    ]
  const media = t === 'content' && contentMedia(q)
  if (media)
    return [
      media === 'audio' ? '首次收听的听众' : '首次观看的观众',
      '打开「' + q + '」选择片段时',
      '找到感兴趣的片段，中断后能接着播放并复述重点',
      '片段标题相似，离开后找不到上次播放的位置。',
      '来回拖动进度条寻找片段',
      '开场、核心片段与收尾',
      '延伸节目与补充资料',
      '时间索引、播放进度和续播入口',
      '节目封面与播放页',
      '首段完成率、复述准确率与续播率',
    ]
  if (t === 'content')
    return [
      '第一次接触主题的读者或听众',
      '打开「' + q + '」挑选第一段时',
      '找到感兴趣的篇章，理解重点并能复述或应用',
      '标题看起来相似，不清楚先看哪一段，中断后也很难接上。',
      '逐篇翻看或搜索零散解读',
      '导读、核心篇章与示例',
      '拓展内容与练习',
      '索引、书签与回顾',
      '首次阅读或收听时',
      '首段完成率、复述准确率与再次打开率',
    ]
  if (t === 'event')
    return [
      '第一次参加的人',
      '报名并到场参加「' + q + '」时',
      '选好场次，顺利入场并参与核心环节',
      '报名信息与现场安排脱节，到了现场仍不清楚如何参与。',
      '在群里问主办方或跟随他人',
      '报名、签到、参与与离场',
      '场次、席位与互动环节',
      '入场凭证与现场引导',
      '报名入口与活动现场',
      '到场率、等待时长与核心环节参与率',
    ]
  if (t === 'solution')
    return [
      '希望解决当前问题的人',
      '首次试行「' + q + '」时',
      '明确要解决的问题，试行关键步骤并核对结果',
      '各方对目标和验收方式理解不同，难以判断是否值得继续。',
      '沿用现有做法，遇到问题临时协调',
      '目标、试行步骤与验收标准',
      '可选模块与后续支持',
      '角色分工与进度记录',
      '实际试行场景',
      '独立完成率、返工次数与验收结果',
    ]
  if (isRetailSpace({ q, t }))
    return [
      '第一次到店的顾客',
      '进店寻找清单上的商品时',
      '找到目标货架，选好商品并顺利结账',
      '分区指引不清，顾客在货架间折返，结账队列占用了通道。',
      '逐排寻找或请店员带路',
      '入口、货架与收银出口',
      '快选区和主题陈列区',
      '分区导视和补货通道',
      q + '入口与卖场',
      '找货时长、折返次数与排队时长',
    ]
  if (t === 'venue')
    return [
      '第一次到访的人',
      '从入口进入' + q + '时',
      '独立找到目的区域，完成体验后顺利离开',
      '入口看不到分区，停留的人和穿行的人相互阻挡。',
      '在入口询问工作人员或跟随人流',
      '入口、主要活动区与出口',
      '分区与停留位置',
      '导视、休息点与服务台',
      q + '现场',
      '独立到达率、绕行与问路次数',
    ]
  if (t === 'service' && publicService(q))
    return ['提出申请的受益人','向服务点申请帮助时','按约完成服务并由本人确认','交接遗漏后无法及时确认服务进度。','电话联系服务点核实进度',
      '预约与服务','排班','回访与补位','社区服务点','按约完成并由本人确认的服务次数']
  if (t === 'service')
    return [
      '首次使用' + q + '的客户',
      '从咨询到确认交付时',
      '一次说清要求，按约定完成服务并核对结果',
      '接待和执行人员反复询问同一件事，交付内容和时间也不明确。',
      '逐次联系不同人员确认进度',
      '受理、履约与验收',
      '预约时段与服务范围',
      '交接记录和异常处理',
      '首次咨询与实际交付现场',
      '重复说明次数、等待时长与按约完成率',
    ]
}
function publicService(q, context='') {
  return /公益|助老|助残|志愿者|志愿服务|义工|义诊|助困|无偿探访/.test(q || '') ||
    /公益|捐赠支持|志愿者|志愿服务|政府购买服务|免费探访/.test(context)
}
// Treat deployment plus joint acceptance as an integration, even if the title ends in “App”.
function enterpriseDelivery(q, context = '') {
  const name = (q || '').normalize('NFKC')
  return /企业解决方案|系统集成|(?:智能|自动化)(?:仓储|物流|制造|分拣)(?:系统|解决方案)(?:$|[（(+])/.test(name) ||
    (/部署|实施|集成|联调/.test(context) && /联签|联合签收|联合验收|终验|分期验收/.test(context) &&
      /接口|系统|终端|软件|ERP|WMS|MES/i.test(name + context))
}
function identify(q, override = '', context = '') {
  const raw = objectName(q)
  const s = caseBrands.has(raw) ? '' : digitalSubject(raw.replace(/(app)(?:单独|单独版|独立版)$/, '$1'))
  const connected = isConnectedDevice(q, override)
  const suffix = alias.find(
    ([a]) => s.endsWith(a) && (s === a || (a.length > 1 && !/^[a-z0-9]{1,3}$/.test(a))),
  )
  // Preserve word boundaries before treating a trailing acronym as a noun.
  // SERP is not ERP. A spaced label or camel-case name can still be explicit.
  const suffixCode = s.match(/[a-z](app|crm|erp|saas)$/)
  const embeddedCode =
    suffixCode &&
    !/(?:^|[^a-z])(?:app|crm|erp|saas)/i.test(q.normalize('NFKC')) &&
    !/[a-z](?:App|APP|CRM|ERP|SaaS)|[A-Z](?:App|SaaS)/.test(q) &&
    !alias.some(([a]) => a + suffixCode[1] === s)
  const rule = !embeddedCode && objectEndings.find(([, re]) => re.test(s))
  const ending =
    rule?.[0] ||
    (/上门.*(?:洗护|护理|清洁|美甲|美容|喂养|收纳|理发|代做家常菜|做饭|做菜|做家务|开锁)$/.test(s)
      ? 'service'
      : '')
  // Prefer a more specific object at the same boundary, e.g. 洁面粉 vs 面粉.
  const profileType = profiles[suffix?.[1]]?.[1]
  const moreSpecific = rule && suffix && suffix[0].length > s.match(rule[1])[0].length
  const explicit =
    override ||
    (enterpriseDelivery(q, context) && 'solution') ||
    (connected && 'device') ||
    caseSubjects.get(norm(q)) ||
    caseSubjects.get(s) ||
    (moreSpecific ? profileType : ending) ||
    profileType
  const appName = s.replace(/(?:小程序|软件|应用程序|应用|客户端)$/, 'app')
  const hit =
    profileType === explicit
      ? suffix
      : explicit === 'app'
        ? alias.find(([a, i]) => profiles[i][1] === 'app' && a === appName)
        : undefined
  const i = hit?.[1],
    p = profiles[i]
  const detected = explicit || subjectHints.find(([, re]) => re.test(s))?.[0]
  const t = detected || 'solution'
  const [label, , part, opt, pair, where] = types[t]
  const task =
    {
      app: '独立完成第一个任务并带走结果',
      food: '取到合适的一份并收好余量',
      care: '取到一次合适的用量',
      wear: '选到合身的款式并独立穿戴',
      device: '不看说明就能启动常用功能',
      pet: '备好宠物下一次要用的物品',
      house: '方便取用并放回原处',
    }[t] || '独立完成第一次使用'
  const vals = t === 'device' && connected ? deviceBrief(q) : p
    ? p.slice(2, 12)
    : experienceBrief(q, t) || [
        '首次尝试' + q + '的人',
        '第一次选择' + q + '时',
        task,
        '需要反复询问或临时找配套，可能在开始前就放弃。',
        '请熟人帮忙或沿用原来的做法',
        part,
        opt,
        pair,
        where,
        '首次独立完成的比例',
      ]
  return { q, i, t, label, vals, uncertain: !detected, match: connected ? '设备与配套 App' : p?.[0].split('|')[0], similar: types[t][14] }
}
const labels = [
  '目标用户',
  '触发场景',
  '想完成的事',
  '遇到的阻碍',
  '目前的替代做法',
  '核心部件或服务',
  '可选部分',
  '常用配套',
  '接触或购买地点',
  '关键指标',
]
const routes = {
  food: '06D 09E 11D 04D 13B 15A',
  care: '03A 11A 09A 04B 13B 07E',
  device: '05C 07D 11C 01D 14A 16F',
  wear: '01A 09B 04B 11A 15D 13D',
  house: '09B 08C 04B 07D 13D 16B',
  pet: '01D 04E 10A 06D 14A 13C',
  app: '05A 03C 04C 05F 13E 14E',
  venue: '09D 10A 06D 11E 02A 13D',
  service: '10D 03F 16F 13E 04C 14D',
  content: '03F 06D 05F 11E 02D 13D',
  event: '09D 10D 02A 11E 15D 16F',
  solution: '03A 03F 06D 10A 12C 16B',
  other: '01C 03C 04D 06D 13D 14E',
}
const family = [6, 6, 0, 2, 0, 0, 7, 7, 6, 0, 4, 1, 6, 5, 8, 8]
function intent(x) {
  return needs.findIndex((n) => n.ids.includes(x.id)) < 0
    ? family[x.r]
    : needs.findIndex((n) => n.ids.includes(x.id))
}
function choose(b) {
  const connected = isConnectedDevice(b.q, b.t)
  let lead = connected ? (deviceUpgrade.test(b.q) ? '16F' : '09D') : profiles[b.i]?.[14],
    signal = b.signal || '',
    inferred = needs.findIndex((n) => n.re.test(signal)),
    focus = b.focus >= 0 ? b.focus : inferred,
    base = (isRetailSpace(b) ? '09D 06D 11E 10D 15A 02A' : routes[b.t]).split(' ')
  const s = b.custom || connected ? null : kit.second[b.i],
    lens = lenses[b.lens],
    other = s?.[0]
  const hints = [
    [/尴尬|害羞|隐私/, '04A'],
    [/送礼|送人|礼物/, '01F'],
    [/噪音|太吵/, '11C'],
    [/缺货|库存/, '15A'],
    [/替换|补充|更换/, '07E'],
    [/太贵|买不起|偶尔/, '14A'],
    [/携带|随身/, '07C'],
    [/等待|排队/, '10F'],
    [/丢了|清洗|清洁/, '08C'],
    [/忘记|不确定|反复确认/, '11E'],
    [/单手|新手/, '10A'],
    [/浪费|用不完/, '06C'],
    [/拍照|分享/, '04B'],
    [/解压|放松|仪式感/, '12B'],
  ]
  const direct = b.focus < 0 ? hints.find(([r]) => r.test(signal))?.[1] : null
  const top = focus < 0 ? [lead, other, ...base] : [s && s[1] === focus ? other : null, ...needs[focus].ids]
  let ids = unique(
    [b.from, ...(lens ? lens.ids : [b.focus < 0 && b.start?.method, direct, ...top]), ...base].filter(
      Boolean,
    ),
  )
  return { focus, inferred, ids: ids.slice(0, 6) }
}
function design(b, id, measure) {
  const connected = isConnectedDevice(b.q, b.t)
  const a = byid.get(id),
    p = !connected && profiles[b.i],
    featured = p && p[14] === id && !b.custom,
    { focus } = choose(b)
  const s = !connected && kit.second[b.i],
    second = s && s[0] === id && !b.custom
  const k = second ? s[1] : focus >= 0 ? focus : intent(a),
    n = needs[k],
    v = types[b.t]
  const experience = experienceDesign(b, id, measure)
  if (experience) {
    const result = { id, ...experience, n, featured, second, k }
    // Explicit briefs and curated scenarios own their design and success criteria.
    const origin =
      b.start?.method === id
        ? [b.q, b.start.design, b.start.test]
        : featured
          ? [p[12], p[13], p[15]]
          : second
            ? [s[2], s[8], s[9]]
            : null
    if (origin) {
      ;[result.title, result.what, result.trial] = origin
      result.metric = second ? s[10] : b.vals[9]
    }
    return result
  }
  const [人, 景, 事, 阻, 旧, 件, 选, 伴, 点, 量] = b.vals,
    品 = b.q
  const tags = {
    人,
    景,
    事,
    旧,
    件,
    选,
    伴,
    点,
    品,
    尾: v[6],
    载: v[7],
    面: v[8],
    感: v[9],
    材: v[10],
    小: v[11],
    回: v[12],
    租: v[13],
    静: '可遮住使用状态的素面外层',
    连: '翻折或扣回结构',
    场名: 景.replace(/时$/, '') + '用的' + 品,
  }
  const [short, change, test] = moves[a.r * 6 + a.c].map((s) =>
    s.replace(/\{(.)\}|\{(场名)\}/g, (_, k, j) => tags[k || j]),
  )
  let title = featured ? p[12] : 品 + ' · ' + short,
    what = featured ? p[13] : change,
    trial = featured ? p[15] : test
  if (second) {
    title = s[2]
    what = s[8]
    trial = s[9]
  }
  if (b.start?.method === id) {
    title = b.q
    what = b.start.design
    trial = b.start.test
  }
  let category = [
    '专用款',
    '场景套装',
    '任务工具',
    '表达载体',
    '单项工具',
    '任务组合',
    '模块系统',
    '适配款',
    '便携形态',
    '流程助手',
    '感官版本',
    '用途专版',
    '即时服务',
    '用量方案',
    '按需供给',
    '交付服务',
  ][a.r]

  const opportunity = [
    '按实际使用限制区分顾客',
    '按出现需求的时刻选购',
    '围绕一次任务而非整套功能选购',
    '把表达或保留隐私变成购买理由',
    '围绕关键操作选版本',
    '按一次使用所需的组合购买',
    '让主体和变化件分开选购',
    '按使用条件比较实现方式',
    '按占用空间和取放动作选择',
    '围绕减少准备或善后选购',
    '按可以感知的差异来选',
    '用具体用途重新组织货架',
    '按到手的时机与方式选择',
    '让支出单位跟使用节奏一致',
    '让需求确认与供给节奏相配',
    '把交付责任和售后也放进比较范围',
  ][a.r]
  const physicalSample = b.start?.method === id && ['house', 'wear', 'device', 'pet'].includes(b.t)
  const mock = physicalSample
    ? '制作「' + 件 + '」样件，保留原方案作对照。随样交付操作说明和「' + 量 + '」测试记录。'
    : a.r >= 12
      ? '用一张报价单和一次人工交付试跑，记录接单、交接和售后成本。'
      : b.t === 'food' || b.t === 'care'
        ? '先用空包装与现有成品做等比例样品，验证取用动作和选择理由。配方、功效与安全需另行验证。'
        : '先做等比例模型或可拆样件。保留旧版，对比两者从第一次接触到复位的完整过程。'
  return { id, title, what, trial, n, category, opportunity, mock, featured, second, k }
}
