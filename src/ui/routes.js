// Reference scenarios use the same unit and period across three routes.
// Price, cost and volumes are editable examples. No ledger or study is mutated.
function businessExcerpt(s, limit = 40) {
  return s.length > limit ? s.slice(0, limit - 1).replace(/[\uD800-\uDBFF]$/, '') + '…' : s
}
function commercialCases(b, main) {
  const profile = profiles[b.i]
  const curated = !b.custom && profile?.[1] === b.t
  const second = curated && kit.second[b.i]?.[0] === main ? kit.second[b.i] : null
  const subject = curated && !second && profile[0].split('|')[0]
  // An edited task can invalidate an untouched example's metric, options and
  // alternatives. Explicitly changed fields still belong to the new task.
  const retarget = b.custom && profile && (b.vals[2] !== profile[4] || b.vals[1] !== profile[3])
  const defaults = {
    0: '目标用户', 4: '现有做法', 5: types[b.t][2], 6: types[b.t][3],
    8: '本次场景的试点渠道', 9: '独立完成率与返工次数',
  }
  const [user, , goal, , old, part, option, , point, metric] = b.vals.map((v, i) => {
    const value = retarget && defaults[i] && v === profile[i + 2] ? defaults[i] : v
    return businessExcerpt(value.trim() || labels[i] + '待核对')
  })
  const customer = second ? businessExcerpt(second[3]) : user
  const task = second ? businessExcerpt(second[5]) : goal
  const core = second ? businessExcerpt(second[2]) : part
  const channel = second ? businessExcerpt(second[11]) : point
  const monitor = second ? businessExcerpt(second[10]) : metric
  const pilot = (price, cost, volume, capacity, fixed = 0, fee = 0, stock = 0) =>
    ({ price, cost, volume, capacity, fixed, fee, stock, available: true })

  if (isConnectedDevice(b.q, b.t)) return {
    unit: '台', customer: user,
    paths: [
      {
        deviceMode: 'hardware', title: '购机含免费同步', offer: '一次购机，配套 App 免费绑定和同步',
        channel: '运动体验店', delivery: '现场激活配对，核实回家后的首次同步',
        resource: '试产设备与配对支持', risk: '签收后无法配对，引发退货和支持支出',
        test: '按未退设备跟进激活和首次同步，核实退货、补发和支持成本。',
        steps: [
          ['06A 08A', '把配对指引和设备一起交给用户'],
          ['15A 13A', '首次同步完成后再确认交付效果'],
        ],
        row: pilot(199, 108, 20, 40, 100),
      },
      {
        deviceMode: 'hardware', title: '离线增强套装', offer: '一次购机含离线记录、断线恢复与升级支持',
        channel: '品牌直营店', delivery: '按机型预检，离线使用后重连验证',
        resource: '离线缓存与固件兼容测试', risk: '记录重复、升级失败和换机成本抵消溢价',
        test: '断网记录后重连，对照原始记录查重，另算升级回退和换机支出。',
        steps: [
          ['05C 03A', '断开手机时设备继续保存带编号的记录'],
          ['14E 10F', '重连后只补传缺失的记录并核对结果'],
        ],
        row: pilot(249, 138, 17, 40, 180),
      },
      {
        deviceMode: 'bundle', title: '硬件＋会员订阅', offer: '购机含免费同步，进阶分析单独订阅，取消会员保留基础功能',
        channel: '设备商城', delivery: '先激活同步，再按会员权益开通和续费',
        resource: '设备支持与会员服务', risk: '购机加购掩盖会员流失，退货后仍扣费',
        test: '按台比较硬件收支，另核对跨渠道会员到期、续费、支持成本和退款。两项收入分行记账。',
        steps: [
          ['06A 03C', '按设备记录激活和首次同步，基础同步免费'],
          ['13E 02E', '首次同步后由用户选择是否另购分析会员'],
          ['14B 16D', '按到期权益核对续费，退订时确认权益终止'],
        ],
        row: pilot(199, 108, 20, 40, 100),
      },
    ],
  }

  // Curated variants have different operating constraints even if the matrix
  // happens to recommend the same method. Keep alternative scenarios separate.
  if (subject === '酸奶') return {
    unit: '杯', customer,
    paths: [
      {
        title: '原杯＋独立料包', offer: '两小袋谷物分次撒，保留原杯和现有零售价',
        channel: '便利店冷藏早餐架', delivery: '按架位备货，闭店核销未售杯',
        resource: '冷柜架位和分袋产能', risk: '料包遗失或滞销报损吃掉毛利',
        test: '在相同时段轮换上架，记下第二袋开启率、实销和报损，盲评最后三口的脆感。',
        steps: [
          ['06A 08A', '把同量脆谷物分装成两小袋，随杯交给顾客'],
          ['15A 13A', '只在早餐时段小批上架，按逐店售罄时间调整补货'],
        ],
        row: pilot(10, 5, 85, 100, 0, 20, 100),
      },
      {
        title: '分仓盖溢价零售', offer: '先吃一格，半杯再开第二格，靠口感而非加量争取溢价',
        channel: '同店同冷柜轮换标价', delivery: '试装分仓盖，批次检查密封再上架',
        resource: '分仓封口与冷藏试装条件', risk: '加价后实销不足以覆盖新盖与损耗',
        test: '同量盲评最后三口并记录洒漏，再轮换标价试卖，核对增量结余后再决定开模。',
        steps: [
          ['09D 08D', '在杯沿挂仓，脆粒分两格独立封装并检查密封'],
          ['11E 10A', '用半杯蓝线提示何时打开第二格，观察是否主动加料'],
          ['14D 12C', '合并杯和分仓盖报价，标出总价，保持谷物克重不变'],
        ],
        row: pilot(12, 6.5, 85, 100, 0, 20, 100),
      },
      {
        title: '写字楼早餐团订', customer: '同楼早餐客按杯自付', offer: '提前订原杯和分次料包，到楼下顺路取',
        channel: '写字楼集中预订', delivery: '截单后按量备货，一趟冷送到自提点',
        resource: '获准使用的集中自提点和冷送', risk: '同楼订单稀疏，配送费和取消损失难分摊',
        test: '先取得自提许可和冷送报价，再收一轮可退预订。核对实际取杯、到手温度、取消与门店转单。',
        steps: [
          ['13E 02E', '在一栋楼定时收单，公布到楼时段和取消规则'],
          ['15F 03C', '截单后按确认量配原杯和两袋脆粒，避免多备'],
          ['16D 10D', '合并一趟冷送，指定交接人核温并按单核销'],
        ],
        row: pilot(9, 5, 60, 100, 90),
      },
    ],
  }
  if (subject === '护手霜') return {
    unit: '支', customer,
    paths: [
      {
        title: '软管手背点涂', offer: '保留原配方，管尾示意手背互抹，减少手心沾油',
        channel: '办公楼便利店', delivery: '沿用原管，随货加点涂图示',
        resource: '现有软管和试用台', risk: '用户看懂图示，实际仍用手心推开',
        test: '同量试用后按压玻璃，对比油印面积和回购，不把试用人数计为销量。',
        steps: [
          ['11D 12C', '在管尾画出手背对手背的涂法和单次用量'],
          ['13B 02E', '办公楼设置试用位，允许用户涂后先试打字再决定购买'],
        ],
        row: pilot(25, 11, 40, 60, 50, 20),
      },
      {
        title: '定量滚涂笔', offer: '限流滚头直接贴手背，旋紧后不渗漏',
        channel: '同一试用台独立标价', delivery: '试制滚头并逐支复核密封',
        resource: '小批滚头试制和防漏检验', risk: '堵塞、清洗和退货抵消溢价',
        test: '在固定乳霜量下比较指节覆盖和键帽油印，再核对漏液退货与标价成交。',
        steps: [
          ['09A 08D', '按手背宽度试制滚头，边缘留窄面涂指节'],
          ['07D 05D', '把限流与锁紧合到旋环中，换向后检查渗漏'],
          ['16B 03B', '收回故障样件记录堵塞次数，按实测补计换新成本'],
        ],
        row: pilot(39, 19, 34, 60, 130, 20),
      },
      {
        title: '工位按需补领', customer: '单位采购，职员各领一支', offer: '个人专用点涂小管，按实际领用结算',
        channel: '行政采购清单', delivery: '集中送到工位，按空管反馈补货',
        resource: '愿意试单的采购方和领用点', risk: '集中采购价低，领用后闲置',
        test: '让一个部门按实际领用试结算，复核油印、复领、配送和闲置量。',
        steps: [
          ['14F 01E', '由行政确认每支限价，职员自主选择是否领取'],
          ['06A 09E', '把点涂装按人独立密封，避免多人共用接触头'],
          ['15D 13E', '汇总申领后一批送到，下一批只补已用完的数量'],
        ],
        row: pilot(18, 10, 55, 80, 90),
      },
    ],
  }
  if (subject === '零食超市') return {
    unit: '单', customer,
    paths: [
      {
        title: '畅销货架直达', offer: '让有清单的顾客少折返，保留原货架和收银区',
        channel: '进店入口', delivery: '高峰前补齐畅销品，按原价结账',
        resource: '可更新的货架号和入口导视', risk: '找货变快，但收银队列仍堵住入口',
        test: '同价同面积轮换入口图，记录找货、排队、弃购和实付客单。',
        steps: [
          ['11E 05A', '入口列高频零食和货架号，在端头重复同一编号'],
          ['15A 02A', '在下班客流到来前补货，移开通道中的补货车'],
        ],
        row: pilot(32, 23, 110, 150, 120),
      },
      {
        title: '快选直道与新品环线', offer: '直达常买品，慢逛顾客沿外圈试吃，汇合处留排队空间',
        channel: '卖场双动线', delivery: '按两路客流调班，试吃成本计入当期',
        resource: '可移动货架和独立等候区', risk: '新品联购不足，外圈多占面积',
        test: '高峰轮换两套布局，分客群计折返、等待、新品联购及增加的人工。',
        steps: [
          ['06A 01A', '把快选架放在入口和收银区之间，按清单直接拿取'],
          ['07D 12D', '外圈用可移动陈列串起试吃点，给慢逛顾客留出停留位'],
          ['15D 10D', '按队尾长度增开收银位，避免汇合口堵塞'],
        ],
        row: pilot(38, 27, 108, 140, 260),
      },
      {
        title: '清单预拣到店取', offer: '熟客提前交清单，到店核对后可顺路加购新品',
        channel: '门店预订与取货台', delivery: '按时段限单，后台预拣、到店核销',
        resource: '拣货员和独立取货台', risk: '拣货工时高，缺货替换导致退单',
        test: '限定一个取货时窗，对照相近清单，核算拣货、弃单和原有到店订单的转移。',
        steps: [
          ['13E 02B', '开放清单预约，按可用人手限定各时段接单量'],
          ['15F 03C', '确认库存后预拣，缺货先询问能否替换'],
          ['10D 09A', '在侧边取货台核对和结账，另留自选新品位'],
        ],
        row: pilot(35, 25, 95, 120, 150),
      },
    ],
  }
  if (subject === '家电维修' && !/清洗/.test(b.q)) return {
    unit: '单', customer,
    paths: [
      {
        title: '带件派单', offer: '让预约时核对过的备件随工单到人',
        channel: '售后预约台', delivery: '按原价派单，领件后才通知到达时段',
        resource: '可锁定的备件库存', risk: '账面有货，出发时已被其他工单领走',
        test: '先用历史工单模拟领件，试点时对比缺件返程、预约流失和实际领件工时。',
        steps: [
          ['15D 07A', '把已核对的备件按工单编号预留，改期即释放'],
          ['04E 16D', '师傅领件后再通知到达时段，异常由原接单人跟进'],
        ],
        row: pilot(180, 110, 12, 16, 120, 5),
      },
      {
        title: '常见故障备件包', offer: '为高频机型准备可退的备选件，只按实用件收费',
        channel: '品牌售后预约页', delivery: '按机型领套件，完工按件回库',
        resource: '兼容清单和可退库备件', risk: '多带的件占用资金，退库磨损',
        test: '同一机型轮换单件和套件派单，比较一次完工、返程、损耗与最终结算。',
        steps: [
          ['06D 07D', '从返程工单选一种高频机型，把兼容备件组成随车包'],
          ['14E 12C', '开工前逐项确认费用，未使用的备件不收费'],
          ['16B 15C', '完工后扫描未用件退库，记录磨损和缺件'],
        ],
        row: pilot(200, 122, 13, 16, 210, 5),
      },
      {
        title: '片区集中上门', customer: '同小区住户逐单付费', offer: '同区预约合并行程，备件在附近周转',
        channel: '社区服务点预约', delivery: '按楼栋排时段，按户验收结算',
        resource: '社区服务点和周转库存', risk: '订单密度不足或集中排期延长等待',
        test: '选一个片区收可改期预约，比较每次咨询带来的完工结余、等待时长与二次上门。',
        steps: [
          ['13E 02A', '在社区服务点收同日预约，保留急单分流'],
          ['15E 07B', '按已确认机型将共用备件提前调到片区周转点'],
          ['10D 16D', '串联同区行程，按户单独验收和处理返工'],
        ],
        row: pilot(165, 100, 14, 18, 150),
      },
    ],
  }
  if (subject === '记账App') return {
    unit: '账期', customer,
    paths: [
      {
        title: '逐行认领清单', offer: '垫付者按合租户每期付一次，室友只核对共享项',
        channel: '账单分享页', delivery: '逐行确认后生成本期分摊单',
        resource: '逐行授权和撤销权限', risk: '少了追问，但垫付者不愿付费',
        test: '用仿真小票对照原表格，计追问与误分享，再单独试收一期费用。',
        steps: [
          ['05A 03A', '让垫付者逐行标记共享项，私人项默认不展示'],
          ['10D 07D', '认领后只汇总已确认项目，未确认项留待核对'],
        ],
        row: pilot(6, 1, 70, 120, 160, 10),
      },
      {
        title: '混合小票预分账', offer: '按户收进阶账期费，识别小票后人工核准再分账',
        channel: '本期小票导入页', delivery: '本地识别，授权后才分享，保留撤回',
        resource: '可本地试用的识别能力', risk: '错分和核对工时抵消自动化价值',
        test: '用同批仿真票比较用时和误分率，若私人项外露则停试，再看真实付费。',
        steps: [
          ['08D 03C', '在设备上拆出商品行，先由付款人确认可分享范围'],
          ['05D 07D', '将公用行与分摊规则配对，金额合计异常时暂停出单'],
          ['16F 10F', '出单前展示每人可见的范围，允许撤回重算'],
        ],
        row: pilot(12, 3, 48, 100, 240, 10),
      },
      {
        title: '公寓按户代购账期', customer: '公寓运营方按户付费，室友自行使用',
        offer: '按实际开通的合租户账期计费，运营方仅看开通数量',
        channel: '公寓入住服务', delivery: '住户自愿启用，退租关闭下一期',
        resource: '公寓试点方和独立权限隔离', risk: '签约户数虚高，实际开通率低',
        test: '先分离付款人与数据权限，再试结算一个账期，核对有效开通、次期留用和支持成本。',
        steps: [
          ['14F 01E', '按实际启用的户数由运营方购买账期，禁止查看住户明细'],
          ['13E 02E', '入住服务提供可选入口，由住户确认后建立私有账本'],
          ['16B 10B', '退租时允许住户带走本人记录并停用后续账期'],
        ],
        row: pilot(5, 1, 95, 150, 180),
      },
    ],
  }

  // For other briefs, compose the concrete task, fulfilment and payer before
  // assigning methods. The user's facts take precedence over sample copy.
  const asset = second ? '配套服务' : option
  const before = second ? businessExcerpt(second[7]) : old
  const exercise = '与「' + before + '」轮换，记录' + monitor + '及实付。'
  if (b.t === 'service') return {
    unit: '单', customer,
    paths: [
      {
        title: '定范围单次服务', offer: '按单确认「' + core + '」的交付范围',
        channel, delivery: '一人受理，沿用同一确认单到验收',
        risk: '范围未说清，交接后重复返工', resource: '能按单跟进的负责人', test: exercise,
        steps: [
          ['03F 05A', '受理时写清「' + task + '」的完成条件和不包含项目'],
          ['16D 10D', '由同一负责人交接结果，返工沿原单追踪'],
        ],
        row: pilot(120, 70, 18, 24, 150, 10),
      },
      {
        title: '分段验收服务包', offer: '将「' + asset + '」与核心交付分段打包报价',
        channel, delivery: '首段验收通过再约下一段，逐单核算支持工时',
        risk: '多次交接拖慢完成时间', resource: '分段验收和返工人手',
        test: '仅试一批同类工单，记录' + monitor + '、实收和返工成本。',
        steps: [
          ['06D 07D', '把「' + core + '」和可选支持分成两个可核对的里程碑'],
          ['14D 12C', '分别列出服务范围及单价，再给出整单总价'],
          ['16F 10F', '开工前讲清失败补救和退款条件，按验收结果结算'],
        ],
        row: pilot(165, 96, 16, 20, 200, 10),
      },
      {
        title: '固定时窗拼单', offer: '同类客户共同预约一段时间，按单验收',
        channel: '同一服务点集中预约', delivery: '确认单量再排班，单独保留改期入口',
        risk: '拼单等待劝退急需客户', resource: '可合并排班的同类工单',
        test: '试开一个时窗，跟踪等待、取消、每单工时和' + monitor + '。',
        steps: [
          ['13E 02A', '在同一时窗收集「' + task + '」的预约'],
          ['15F 07B', '确认预约量后共享准备工作，按人手封顶接单'],
          ['10D 16D', '拆回个人工单，逐单验收、结算和处理改期'],
        ],
        row: pilot(100, 62, 21, 26, 180),
      },
    ],
  }
  if (isTradingPlatform(b.q, b.t)) return {
    unit: '笔', customer: '成交后支付佣金的卖家',
    paths: [
      {
        billing: 'commission', title: '成交佣金', offer: '按退款后净成交额抽佣，只把佣金计为平台收入',
        channel, delivery: '双方核对凭据并确认交接，按约定费率结算，退款时核对退佣',
        resource: '撮合、验收和结算记录', risk: '未交接就结算，或把代收货款当作收入',
        test: '按同一费率核对每笔成交额、退款与净佣金，另查' + monitor + '。',
        steps: [
          ['05A 03A', '卖家发布交易条件，买家核对凭据后匹配，双方确认交接'],
          ['14E 10F', '交接后按净成交额结算佣金，争议单先核实退款与退佣'],
        ],
        row: pilot(10, 2, 80, 100, 200),
      },
      {
        billing: 'subscription', title: '卖家会员订阅', customer: '按期订阅的卖家', offer: '按期提供发布管理和匹配提醒，买家免费核对',
        channel: '卖家会员页', delivery: '按约开通会员，逐期核对权益使用、到期及同客续费',
        resource: '会员权益、到期清单与双边撮合记录', risk: '卖家付费后缺少买家匹配，次期未续费',
        test: '逐期核实会员实收、实际交接和同客续费，另查' + monitor + '。',
        steps: [
          ['06A 03C', '明确免费发布和会员发布管理的边界，买家可查看相同交易凭据'],
          ['13E 02E', '有买家匹配时通知卖家，跟踪交接和争议'],
          ['14B 16D', '到期前列出撮合与交接记录，核对自愿续费和退款'],
        ],
        row: pilot(29, 5, 25, 40, 170),
      },
      {
        billing: 'ads', title: '广告主投放', customer: '按约定购买广告位的广告主', offer: '买卖双方免费撮合，广告位单独报价',
        channel: '标明推广的广告位', delivery: '按广告订单核对投放和广告主验收，独立核实双方交接',
        resource: '可售广告位、投放凭据与验收记录', risk: '曝光未获得广告主验收，或广告挤占正常交易',
        test: '核实广告主实收与退款，在投放前后对照' + monitor + '。',
        steps: [
          ['14F 01E', '向广告主列明投放费用和验收标准，免费用户另计'],
          ['04C 09C', '广告与自然匹配分开展示，能跳过推广继续撮合与交接'],
          ['16D 10D', '按投放凭据获得广告主验收，分别复核广告费和买卖双方的履约'],
        ],
        row: pilot(120, 35, 6, 8, 150),
      },
    ],
  }
  if (b.t === 'app') {
    const transaction = appTask(b.q)
    if (transaction === 'device') return {
      unit: '户', customer,
      paths: [
        {
          title: '厂商配套授权', customer: '采购配套应用的设备厂商', offer: '按激活账户授权，基础绑定和同步对用户免费',
          channel: '设备激活页', delivery: '首次配对并同步后向厂商对账',
          resource: '兼容机型与同步支持', risk: '设备重置后重复统计同一账户',
          test: '对照激活凭据和首次同步，核实重复绑定、退货和支持费用。',
          steps: [['05C 03A', '首屏展示配对码和设备确认'], ['14E 10F', '按授权账户去重，换机后重新同步']],
          row: pilot(5, 1, 100, 200, 160),
        },
        {
          title: '换机恢复服务', offer: '保留免费同步，按账户提供一次换机迁移支持',
          channel: '换机恢复页', delivery: '重连后核对离线数据，迁移失败可退款',
          resource: '迁移工具和人工支持', risk: '中断重试引发重复扣费',
          test: '核实迁移前后记录、配对耗时、重复扣款与退款。',
          steps: [['05F 02D', '从中断位置恢复迁移'], ['03D 10D', '确认同步完整且没有重复后结算']],
          row: pilot(12, 4, 60, 100, 160),
        },
        {
          title: '增值会员订阅', offer: '基础同步免费，可选按月订阅趋势分析',
          channel: '配套 App 会员页', delivery: '按账户开通，续费与取消均保留基础同步',
          resource: '分析服务和账户支持', risk: '换机后权益丢失或重复收费',
          test: '核实实际到期会员的续费、退款和服务支出，硬件销量单列。',
          steps: [['06A 03C', '分开免费记录与增值分析'], ['13E 02E', '首次同步后再提供订阅选项']],
          row: pilot(19, 5, 32, 100, 180),
        },
      ],
    }
    const outcome = transaction === 'booking' ? '预约确认' : transaction ? '订单确认' : '任务结果'
    return {
      unit: '次', customer: transaction ? '商户按有效交易付费' : customer,
      paths: [
        {
          title: outcome + '按次版', offer: '只计完成「' + task + '」的次数',
          channel, delivery: '结果页确认，失败不扣次',
          risk: '只试用，完成后无付费意愿', resource: '可核验完成状态的记录', test: exercise,
          steps: [
            ['05C 03A', '首屏只保留「' + core + '」的必需项'],
            ['14E 10F', '收到' + outcome + '后才计一次，重复提交不重复收费'],
          ],
          row: pilot(5, 1, 100, 200, 160, 10),
        },
        {
          title: '中断接续与纠错版', offer: '将「' + asset + '」与异常恢复打包计次',
          channel, delivery: '保存可恢复草稿，失败可修正后重试',
          resource: '可撤销的草稿和重复核验', risk: '恢复逻辑出错引发重复扣费',
          test: '模拟中断再续办，核对重复计费、付费增量和' + monitor + '。',
          steps: [
            ['05F 02D', '中断后由本人选择是否从上次确认处继续'],
            ['03D 10D', '恢复时复核「' + core + '」的变化项，确认前不执行'],
            ['16F 07A', '按同一任务编号撤销重复计费，提供异常申诉入口'],
          ],
          row: pilot(8, 2, 92, 180, 240, 10),
        },
        {
          title: '合作方按量结算', customer: '渠道合作方按有效完成次数付费',
          offer: '让合作方采购「' + task + '」的单次能力',
          channel: '合作方现有入口', delivery: '用户授权后接续，仅回传结算所需数量',
          resource: '试点合作方与最小授权接口', risk: '接入后实际有效使用量太少',
          test: '先用模拟数据核对权限，再按有效次数试结算，复查' + monitor + '和接入维护费。',
          steps: [
            ['14F 01E', '由合作方支付有效使用费，明确失败和取消不计费'],
            ['13E 02E', '用户从合作入口自愿启用「' + core + '」'],
            ['16D 10D', '汇总去重后的完成次数结算，保留异议核对通道'],
          ],
          row: pilot(3, 0.8, 185, 300, 220),
        },
      ],
    }
  }
  if (b.t === 'venue') return {
    unit: '人次', customer,
    paths: [
      {
        title: '高峰直达线', offer: '不改场地，先让顾客独立完成「' + task + '」',
        channel, delivery: '入口临时引导，原位置交付',
        resource: '可调整的指引和现场人员', risk: '只是把队伍从入口移到出口', test: exercise,
        steps: [
          ['03A 12C', '在入口只标出去往「' + core + '」的关键路径'],
          ['11D 05A', '岔口重复图文标记，出口留一处纠错指引'],
        ],
        row: pilot(48, 29, 70, 100, 450),
      },
      {
        title: '独立体验区', offer: '将「' + asset + '」与主通道分开，提供可选增值体验',
        channel: '现场独立分区', delivery: '高峰按客流调整面积和排班',
        resource: '可调分区与机动人员', risk: '占用原有面积，新增体验购买不足',
        test: '固定总面积，轮换区域和人员，比较每平米结余与' + monitor + '。',
        steps: [
          ['06A 09A', '分出「' + asset + '」体验位，避免占用主通道'],
          ['14D 12D', '入口同时列出基础和附加体验的价格及总耗时'],
          ['15D 07D', '按两侧实际队列临时调配人手'],
        ],
        row: pilot(65, 36, 56, 80, 660),
      },
      {
        title: '低峰预约专场', offer: '利用闲置时段集中承接同一类需求',
        channel: '到访前预约', delivery: '限额接待，按确认到场量排班',
        resource: '可售低峰时段和预约入口', risk: '原价客转移到折价时段',
        test: '仅开放一个低峰时段，区分新客与转移客，核对到场结余和' + monitor + '。',
        steps: [
          ['13A 02A', '选一个低峰时段开放「' + task + '」预约'],
          ['15F 07D', '按确认量排班和预留区域，未满保留现场接待'],
          ['10D 16D', '入口核销后直达指定区域，未到场及时释放名额'],
        ],
        row: pilot(38, 22, 85, 100, 410),
      },
    ],
  }
  if (b.t === 'content' || b.t === 'event') {
    const live = b.t === 'event'
    const item = live ? '场次' : '篇章'
    const end = live ? '实际参与' : '完成首段'
    return {
      unit: live ? '人次' : '份', customer,
      paths: [
        {
          title: live ? '单场入门版' : '单篇入门版', offer: '只购买「' + core + '」的核心体验',
          channel, delivery: live ? '单场核验入场并引导参与' : '单次购买后保留阅读或播放位置',
          risk: '体验后无人继续选择', resource: live ? '可独立举办的场次' : '可独立授权的篇章', test: exercise,
          steps: [
            ['06A 03A', '选一个可以单独体验的' + item + '，公开体验要求'],
            ['10A 12C', '给出到' + end + '的简明指引，明确其他部分可跳过'],
          ],
          row: pilot(39, 9, 60, 100, 850, 10),
        },
        {
          title: live ? '小组互动场' : '带反馈的练习版', offer: '将「' + asset + '」与一次反馈打包售卖',
          channel, delivery: '按带领人可反馈的人数限量交付',
          resource: '可以逐人反馈的带领人', risk: '反馈工时超出加价收入',
          test: '轮换自助和有反馈两版，核对' + monitor + '、加价成交以及人均答疑时长。',
          steps: [
            ['06D 07D', '将「' + core + '」与一个自选互动环节衔接'],
            ['04A 10B', '参与者自愿提交反馈请求，允许私下回应'],
            ['15D 16D', '按反馈能力设人数上限，记录每人实际支持工时'],
          ],
          row: pilot(68, 20, 45, 55, 1150, 10),
        },
        {
          title: live ? '组织团体预约' : '机构按份授权', customer: '组织采购，成员自主参与',
          offer: '围绕「' + task + '」由组织统一采购',
          channel: '组织定向邀约', delivery: live ? '按确认人数安排场次与候补' : '按激活份数结算，独立授权',
          resource: '组织采购方与明确的使用范围', risk: '采购人数和真实参与人数脱节',
          test: '找一个组织试办，核对有效付费、' + end + '与' + monitor + '。',
          steps: [
            ['14F 01E', '统一报价给组织，约定计费单位和未使用名额的处理'],
            ['13E 02E', '由成员自愿确认名额，独立领取凭证'],
            ['15F 16D', '按确认量安排交付，逐一核对' + end + '与结算数量'],
          ],
          row: pilot(30, 8, 80, 100, 960),
        },
      ],
    }
  }
  if (b.t === 'solution') return {
    unit: '项', customer,
    paths: [
      {
        title: '单点试行', offer: '只交付「' + task + '」的一次可验收结果',
        channel, delivery: '按现有流程人工试行，验收后结算',
        risk: '范围不清导致追加返工', resource: '可以签收结果的负责人', test: exercise,
        steps: [
          ['03A 05A', '选「' + core + '」中最易失败的一步先做'],
          ['12C 10A', '把「' + monitor + '」写入双方核对单，交付时逐项确认'],
        ],
        row: pilot(800, 420, 6, 10, 800),
      },
      {
        title: '模块化交付', offer: '把「' + asset + '」做成按需选取的交付模块',
        channel, delivery: '核心与扩展分别验收，整项报价',
        risk: '定制太多，模块无法复用', resource: '可复用的模块和验收样例',
        test: '在两个同类项目复用一次，核对返工成本、实收和' + monitor + '。',
        steps: [
          ['07A 06A', '将「' + core + '」固化为一个可复用模块'],
          ['05D 15D', '只在确认需要时接入「' + asset + '」，先试完整流程'],
          ['14D 12D', '列出模块价和整项报价，明确哪些变更需重新确认'],
        ],
        row: pilot(1250, 610, 5, 8, 1450),
      },
      {
        title: '伙伴代交付', customer: '渠道伙伴按验收项目采购',
        offer: '合作方承接本地交付，项目方提供「' + core + '」并复核',
        channel: '合作伙伴现有客户', delivery: '按通过验收的项目逐项结算',
        risk: '转包后责任不清，支持工时超支', resource: '具有执行能力的试点伙伴',
        test: '先演练一次异常交接，再跟踪合格结算、支持工时和' + monitor + '。',
        steps: [
          ['13E 01E', '由一个伙伴承接「' + task + '」，明确执行边界'],
          ['16D 10D', '统一交接和返工责任，保留最终用户核验环节'],
          ['14E 03B', '按通过验收的项目数结算，单列支持成本'],
        ],
        row: pilot(580, 320, 9, 14, 920),
      },
    ],
  }

  const [unit, upgrade, resource, defect] = {
    food: ['份', '分量试配', '小批分装和储运条件', '报损'],
    care: ['件', '取用方式试装', '可试装和检验的样品', '试用损耗'],
    device: ['台', '常用功能预设', '可复位的测试机', '售后返修'],
    wear: ['件', '试穿调节', '样衣或试戴样件', '尺码退换'],
    house: ['件', '收纳适配', '可反复取放的样件', '退换'],
    pet: ['份', '分场景选配', '独立试用条件', '未使用余量'],
    other: ['件', '配套适配', '可试装样件', '返工'],
  }[b.t]
  const perishable = b.t === 'food'
  return {
    unit, customer,
    paths: [
      {
        title: '单规格试卖', offer: '只保留满足「' + task + '」的常用规格',
        channel, delivery: '小批试卖，按实际售出量补货',
        risk: '选择变少，部分顾客转买替代品', resource: '原渠道的小批试卖位', test: exercise,
        steps: [
          ['06A 03A', '从「' + core + '」选出一种可独立使用的规格'],
          ['15A 13A', '固定一个试卖点，逐批记录缺货、未售和改选'],
        ],
        row: pilot(50, 26, 65, 100, 150, 15, perishable ? 80 : 0),
      },
      {
        title: upgrade + '组合款', offer: '让用户现场比较「' + asset + '」带来的实际差异',
        channel, delivery: '先试样再定规格，整套明码标价',
        risk: '新增' + defect + '抵消溢价', resource,
        test: '同场对照' + monitor + '，再看明码加价后的实付与' + defect + '。',
        steps: [
          ['07D 06D', '围绕「' + core + '」试做一套' + upgrade + '样品'],
          ['11A 05E', '保留其他条件，只改变「' + asset + '」，让顾客同场试选'],
          ['14D 12C', '列清整套与基础版的到手价，记录实际改选和退换'],
        ],
        row: pilot(68, 36, 55, 90, 300, 15, perishable ? 70 : 0),
      },
      {
        title: '预约合单直供', offer: '先确认规格再集中备货，按单交接',
        channel: '同一区域预约点', delivery: '设截单时间，合并运输与交接',
        risk: '单量分散，节约的渠道费不够支付运输', resource: '可合并交付的预约点',
        test: '试收一批可退预约，核对到手后的' + monitor + '、取消和实际交接成本。',
        steps: [
          ['13E 02E', '在一个预约点列出「' + core + '」可订规格和取货时间'],
          ['15F 03C', '截单后按已确认数量备货，提前说明取消规则'],
          ['16D 10D', '合并同一地点的运输，逐单签收并处理未取件'],
        ],
        row: pilot(42, 26, 72, 100, 380),
      },
    ],
  }
}

function commercialRoutes(b, main, check = {}) {
  const { unit, customer, paths } = commercialCases(b, main)
  const input = ['resource', 'tech'].includes(b.start?.kind) ? b.start.seed.trim() : ''
  return paths.map((path) => {
    const reserved = new Set([main.slice(0, 2)])
    const steps = []
    // Two relevant readings of each operating decision. Reserve the control's
    // dimension as well, so a route never adds an inverse of the control.
    function add(codes, action) {
      const id = codes.split(' ').find(code => !reserved.has(code.slice(0, 2)))
      if (!id) throw Error('方案动作缺少独立的验证维度。')
      reserved.add(id.slice(0, 2))
      steps.push({ id, action })
    }
    for (const [codes, action] of path.steps) add(codes, action)
    const context = {
      probe: '先请目标用户复现上次困难，',
      pause: '暂停投入，先复核反证，',
      repair: '先查中途放弃的原因，',
      cost: '先用真实报价核对单次成本和交付上限，',
    }
    if (check.stage === 'cost')
      add('15A 16A 14D 03F 12C', '按可兑现的交付能力限定接单量，超额先候补，不预收款')
    if (check.stage === 'repair')
      add('01A 05C 03A 10A 04A', '首次选择仅展示总价和交付条件，保留详情和直接退出选项')
    const test = path.test.replace(/。$/, '')
    const resource = input ? '「' + businessExcerpt(input, 80) + '」及' + path.resource : path.resource
    return { unit, customer, ...path, steps, resource, test: (context[check.stage] || '') + test }
  })
}
