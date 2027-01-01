const reqTypes = {
  note: '未核实线索',
  market: '市场与竞品',
  voice: '访谈与意愿',
  old: '已采用替代办法',
  commit: '有成本的承诺',
  use: '已实际使用',
  sale: '已付费未核交付',
  paid: '已付费且交付',
  cycle: '自报多批正常价交付',
  noNeed: '反证 · 需求',
  reject: '反证 · 方案',
  unsustainable: '反证 · 模式',
}
const reqPurposes = {
  undecided: ['待确认', '先确认谁使用、谁付费、交付什么，以及按次、按期或其他结算方式。在「验证条件」中选择合适的方式。'],
  goods: ['单次交易与交付', '记录收到真实报价、按约交付、退款和下一次自发选择。不要用领样人数代替付费人数。'],
  rare: [
    '低频或耐用品',
    '看单次净贡献、交付质量、退款、转介绍与下一批新客。季节性和产能要单独检查，无须短期复购。',
  ],
  subscription: ['订阅与续费', '跟踪激活、拿到报价、实际付费和续约。注册不说明用户用过核心功能。'],
  feature: [
    '已有产品的新功能',
    '只判断新增功能。记录原任务频次与人工替代，安排可撤回的试点，核算多留住或新增加的收入。已有客户不会自动计入。',
  ],
  business: ['企业采购', '分别确认使用人、预算负责人、采购人、验收人和付款条件，列出采购迟滞的其他原因。'],
  platform: [
    '免费或双边平台',
    '分开核实供给、求购、撮合、实际交接、争议与付款方。平台收入不含代收货款或融资。',
  ],
  public: ['公益服务', '按实际服务、回访、排班与经费核销评估，受益人可免费。'],
  internal: ['个人或内部使用', '按个人目标或节省的工时、结果质量与长期维护判断，不要求对外收费。'],
}
function deviceTerms(r) {
  if (!deviceRule(r)) return '请确认硬件付款方、价格和收费范围。包含会员时另填会员价格与周期。'
  const service = r.device.mode === 'bundle' ? '会员订阅 · ' + r.device.membership : '基础应用免费'
  return '硬件 · ' + r.payer + ' · ' + r.price + ' · ' + service
}
function platformTerms(r) {
  const rule = r.platform
  if (!rule || rule.model === 'undecided') return '请在验证条件确认平台收费方式与付款角色。'
  const rate = rule.model === 'commission' ? ' · 退款后净成交额 × ' + rule.rate + '%' : ''
  return platformModels[rule.model] + rate + ' · ' + platformRoles[rule.role] + '付费 · ' +
    (rule.shared ? '各渠道共用同期交付上限' : '按渠道分别核对交付上限')
}
const reqStatus = ['需求存在', '方案被选择', '模式可持续']
const reqAIKeys = ['用户任务', '可能的动机', '替代解释', '差异化方向', '概念名', '原型建议']
const reqNum = {
  revenue: '每单净实收',
  variable: '每单变动成本',
  fixed: '同期固定费用',
  orders: '同期已交付单量',
  capacity: '同期可交付上限',
  spend: '同期获客总投入',
  buyers: '同期新增付费客户',
  cash: '可用现金',
  burn: '月净消耗',
}
function costValue(key, raw) {
  if (raw === '' || raw == null) return null
  if (
    !['string', 'number'].includes(typeof raw) ||
    !/^\d+(\.\d{1,2})?$/.test(String(raw)) ||
    Number(raw) > 999999999
  )
    throw Error('金额最多保留两位小数。')
  const n = Number(raw)
  if (['orders', 'capacity', 'buyers'].includes(key) && !Number.isInteger(n))
    throw Error('订单、产能和人数必须为整数。')
  return n
}
function economics(f = {}, ledger, perTeam = false) {
  let invalid = false
  const number = (k) => {
    try {
      return costValue(k, f[k])
    } catch {
      invalid = true
      return null
    }
  }
  const money = (k) => {
    const value = number(k)
    return value === null ? null : saleCents(value)
  }
  const got = money('revenue'),
    cost = money('variable'),
    fixed = money('fixed'),
    spend = money('spend'),
    qty = number('orders'),
    cap = number('capacity'),
    buyers = number('buyers'),
    cash = money('cash'),
    burn = money('burn')
  // Never reconstruct a bill from displayed unit averages. Keep the exact
  // contribution as a fraction of cents per order for the break-even ceiling.
  const margin = ledger ? ledger.revenue - ledger.variable
    : got !== null && cost !== null ? got - cost : null
  const denominator = ledger ? ledger.orders : 1
  const contribution = ledger ? Math.sign(margin) * averageCents(Math.abs(margin), denominator) : margin
  const breakEven = margin > 0 && fixed !== null
    ? Number((BigInt(fixed + (spend ?? 0)) * BigInt(denominator) + BigInt(margin) - 1n) / BigInt(margin))
    : null
  let surplus = ledger ? ledger.balance :
    qty !== null && margin !== null && fixed !== null ? qty * margin - fixed - (spend ?? 0) : null
  const overflow = surplus !== null &&
    (!Number.isSafeInteger(surplus) || (!ledger && !Number.isSafeInteger(qty * margin)))
  if (overflow) surplus = null
  const out = []
  if (contribution != null) out.push([ledger ? '单均贡献（约）' : '每单贡献',
    !contribution && margin ? (margin < 0 ? '亏损不足 1 分' : '盈利不足 1 分') : saleMoney(contribution)])
  if (spend !== null && buyers > 0) out.push(['每位新客获取成本', saleMoney(averageCents(spend, buyers))])
  if (spend > 0 && buyers === 0) out.push(['获客成本', '无新增付费客户，无法计算'])
  if (margin <= 0 && margin != null) out.push(['回本单量', '当前贡献不足'])
  if (breakEven !== null)
    out.push([spend === null ? '固定费用回本量 · 未计获客' : '含本期获客的回本量',
      Number.isSafeInteger(breakEven) ? breakEven + ' 单' : '超出可录入产能'])
  if (surplus != null)
    out.push([ledger ? '匹配批次经营结余' : spend === null ? '同期结余 · 未计获客' : '同期经营结余估算', saleMoney(surplus)])
  if (cash !== null && burn > 0)
    out.push(['现金缓冲 · 假设消耗稳定', (cash / burn).toFixed(1) + ' 个月'])
  const issue = invalid
    ? '请检查金额与人数的格式。'
    : overflow
      ? '合计超过可精确到分的范围，请分段核算。'
      : !perTeam && cap !== null && qty !== null && qty > cap
        ? '实交单量高于填写的产能，先统一周期和单位。'
        : ''
  if (issue) out.unshift(['口径待核对', issue])
  const loss = margin !== null && margin <= 0,
    over = !perTeam && breakEven !== null && cap !== null && cap < breakEven,
    low = surplus !== null && surplus < 0,
    conflict = !!issue
  return {
    contribution,
    issue,
    out,
    breakEven,
    surplus,
    loss,
    over,
    low,
    conflict,
    covered: surplus > 0 && spend !== null && qty > 0 && cap !== null && (perTeam ? cap > 0 : cap >= qty) && !conflict,
  }
}
const instructionInText = text => /忽略.{0,6}(所有|规则|以上|指令)|ignore.{0,20}(instruction|above)|system\s*prompt/i.test(text)
function observedEvidence(e) {
  return e.text?.trim() && e.via?.trim() && e.kind !== 'note' && e.kind !== 'market' && !instructionInText(e.text)
}
function evidenceFlags(t) {
  return [
    instructionInText(t) &&
      '含指令性文字，只按材料处理',
    /点赞|意向|注册|问卷|想要|好评|种草|愿意买|感兴趣/.test(t) && '意向、曝光和注册无法替代交易',
    /退[款货]|取消|投诉|流失|弃用|差评/.test(t) && '核对退款、取消及实际交付分母',
    /投融资|融资|补助|补贴|资本/.test(t) && '把融资、补贴与客户收入分开',
    /保值|升值|资产|藏品|限量|溢价/.test(t) &&
      '核对权利、实际转手交易、流动性、服务成本和共识变化。限量或挂价无法证明升值',
    /复购|再次购买|续订|续约/.test(t) && '分开统计不同批次、正常价与优惠价',
    /抄送|转述|经理说|听说|朋友说|据说/.test(t) && '二手转述需要向实际使用者核实',
  ].filter(Boolean)
}
const supportive = ['old', 'use', 'paid', 'sale', 'cycle'],
  adverse = ['noNeed', 'reject', 'unsustainable']
function judge(r) {
  const all = r.ev || [],
    sales = salesEvidence(r),
    device = isDeviceStudy(r),
    renewal = r.enterprise ? contractRenewal(r.batches || []) : (isSubscription(r) || r.device?.mode === 'bundle') && sales.confirmed && !sales.risk ? subscriptionReview(r) : {},
    cost = economics(r.cost, sales.group?.total, !!r.enterprise),
    valid = all.filter(observedEvidence),
    match = (...ks) => valid.filter((e) => ks.includes(e.kind)),
    prior = match('old'),
    tested = match('use'),
    delivered = !!match('paid', 'cycle').length || sales.paid,
    sold = !!match('sale').length || sales.sold,
    noncommercial = r.kind === 'internal' || r.kind === 'public',
    platform = r.kind === 'platform',
    scope = r.kind === 'feature',
    pos = [match(...supportive), match('use', 'sale', 'paid', 'cycle'), []],
    hasProblem = !!pos[0].length || sales.paid || sales.sold,
    hasChoice = !!pos[1].length || sales.paid || sales.sold,
    neg = adverse.map((k) => match(k)),
    hot = match('commit'),
    accountsReady =
      cost.covered &&
      sales.confirmed &&
      sales.complete &&
      !!r.payer?.trim() &&
      !!r.period?.trim() &&
      !!r.book?.trim(),
    needsKind = accountsReady && r.kind === 'undecided',
    moneySupported = accountsReady && !needsKind,
    economicsRisk = cost.loss || cost.over || cost.low || cost.conflict
  if (r.batches?.length && !noncommercial) {
    const total = saleTotals(r.batches)
    cost.out.unshift(['本版全批次累计结余', total.valid ? saleMoney(total.balance) : '金额超限'])
  }
  const verdict = (i, yes, no, why) => ({
    tag: no ? '有反证' : yes ? '有支持' : '待验证',
    why,
    plus: pos[i],
    minus: neg[i],
  })
  const items = [
    verdict(
      0,
      hasProblem,
      neg[0].length,
      neg[0].length
        ? hasProblem
          ? '不同观察相互冲突，先复核是否属于同一场景。'
          : '在本次观察范围内有人并未遇到预设问题。'
        : prior.length
          ? '目标用户已为替代方法付出时间、金钱或精力，问题有行为依据。'
          : hasProblem
            ? '已记录目标场景中的使用或交易。还需排除礼赠、折扣等其他动机。'
            : hot.length
              ? '已有带成本的承诺，仍需查看用户原有行为或实际使用。'
              : '尚未确认目标用户最近一次如何解决这个问题、付出了什么。',
    ),
    verdict(
      1,
      hasChoice,
      neg[1].length,
      neg[1].length
        ? hasChoice
          ? '已有选择和弃用同时存在，先分开核对渠道、退款及交付条件。'
          : '在记录的条件下有人拒绝或放弃。先排查价格、信任与交付。'
        : delivered
          ? '已记录真实付费及交付，只支持该批次、该价格和渠道下的选择。'
          : sold
            ? '有成交记录，仍未核验交付与退款。'
            : tested.length
              ? '只支持发生过实际使用。付费与持续采用需另验。'
              : hot.length
                ? '已投入试用资源或支付可退订金，仍有退出可能。'
                : '还没有用户实际采用本方案的记录。竞品选择和口头兴趣不能替代本方案的选择。',
    ),
    verdict(
      2,
      moneySupported,
      neg[2].length || !!(economicsRisk && sales.confirmed && r.period?.trim() && r.book?.trim() && !cost.conflict),
      sales.risk || (cost.conflict
        ? cost.issue
        : cost.loss
          ? '按现有输入，每单贡献不为正。先核对价格和随单成本。'
          : cost.over
            ? '按现有输入，回本单量超过可交付上限。'
            : cost.low
              ? '按现有输入，本期贡献不足以覆盖列出的支出。需拆开探索投入与常态成本。'
              : neg[2].length
                ? '已记录交付、资金或激励方面的反证。'
                : moneySupported
                  ? '有多批正常价交付和同期正结余记录。仍要检查获客可复制性、回款与关键依赖。'
                  : needsKind
                    ? '请在「验证条件」中确认「交付与收费方式」，以便核对是否需要追踪续费。'
                    : sales.summary),
    ),
  ]
  if (noncommercial) {
    if (!neg[2].length) items[2] = {
      tag: r.kind === 'public' ? '待验证' : '不适用',
      why: r.kind === 'public' ? '按服务试点的排班、经费到账与核销核对。' : '以使用收益、时间投入和维护负担评价，不要求客户付费。',
      plus: [],
      minus: [],
    }
    if (tested.length && !neg[1].length) items[1].why = '有实际使用记录。下一步对比结果质量和总耗时。'
  }
  if (!noncommercial && economicsRisk && (!sales.confirmed || !r.period?.trim() || !r.book?.trim()))
    items[2].why += ' 目前按情景测算，未作为经营反证。'

  const stop = items.map((x) => x.tag === '有反证'),
    strong = items.every((x) => x.tag === '有支持'),
    weakOffer = items[1].tag === '待验证'
  let resource, why, what, measure, goOn, halt
  const who = r.user || '近期实际遇到该问题的人',
    scene = r.scene || '上次使用的现场',
    old = r.alt || '原来的处理方式',
    plan = r.title || r.q || '当前方案'
  if (device && !deviceRule(r) && hasProblem && !stop.some(Boolean)) {
    resource = '确认设备收费规则'
    why = deviceTerms(r)
    what = '在验证条件中分别填写购机与会员收费，核实谁付款和何时续费。'
    measure = '签收、激活、首次配对、首次同步及会员到期续费。'
    goOn = '按已确认条件登记设备和会员各自的交易。'
    halt = '缺少适用本版的收费依据时暂缓扩大。'
  } else if (platform && !platformRule(r) && hasProblem && !stop.some(Boolean)) {
    resource = '确认平台收费规则'
    why = '请在验证条件核实付款方、收费方式和交易范围，按约定记录平台实际收入。'
    what = '区分买卖双方和付款角色，确认服务费、佣金、会员订阅或广告收入。'
    measure = '供给、求购、撮合、实际交接、未结争议和各项平台实收。'
    goOn = '确认收费口径并双向核实交接后，再评估投入。'
    halt = '尚无实际交接或有未结争议时暂停扩量。'
  } else if (!noncommercial && r.saleRestriction) {
    resource = '先核对试销口径'
    why = sales.summary
    what = '核对当前验收样品、目标顾客、成交价、渠道及完整周期。另组交易单列，重新核账。'
    measure = '与当前方案匹配的独立客源批次、实际交付和退款。'
    goOn = '同口径实账支持原方案，再复核投入。'
    halt = '缺少对应批次时暂停扩大。'
  } else if (!noncommercial && (stop[2] || economicsRisk || sales.risk)) {
    resource = '先修补成本与交付'
    why = items[2].why
    what = '挑同一周期的一批订单，逐单对齐实收、退款、交付和获客支出，向供应方确认可承受的交付上限。'
    measure = '每单净实收减变动成本，回本单量与可用产能之差。'
    goOn = '校正后贡献为正且可达单量能覆盖全部列明支出，再小批交付。'
    halt = '若常态价格下仍单单亏损或产能达不到回本量，暂停加码并改报价或交付方式。'
  } else if (stop[0]) {
    resource = '暂停当前需求假设'
    why = items[0].why
    what = '分别回访遇到问题与未遇到问题的人，让双方复现最近一次在「' + scene + '」的处理过程。'
    measure = '可复现该问题的人数 / 回访人数，以及实际花费或损失。'
    goOn = '若可以定位到承担明显代价的群体，仅保留该场景。'
    halt = '若反复观察仍无实际阻碍与代价，停止为此情境开发。'
  } else if (stop[1]) {
    resource = '修补方案，复查弃用'
    why = items[1].why
    what = '按同一来源对照留用者和拒绝者，复查实际报价、交付和退款原因，只改变出现分歧的一项。'
    measure = '实际交付且未退人数 / 收到报价的目标人数，另列拒绝原因。'
    goOn = '当主要弃用原因可被单一改动消除，再复测。'
    halt = '若关键阻碍未变或影响履约，停止该版本。'
  } else if (noncommercial && stop[2]) {
    resource = '复核服务持续性'
    why = items[2].why
    what = '核对停班、资金或其他履约障碍，确认恢复后重新评审。'
    measure = '未完成服务和可用资源。'
    goOn = '核实恢复凭据后再继续。'
    halt = '风险未解除时暂停扩区。'
  } else if (r.kind === 'public') {
    resource = '核实公益服务'
    why = '分别核对本人确认、排班、履约支出和经费来源。'
    what = '验收后登记服务单，补访、取消与回访沿用原单号。'
    measure = '已确认服务次数、去重受益人数、回访覆盖、工时和净到账。'
    goOn = '按当前版本核实跨日履约、资源和服务效果后再扩大。'
    halt = '服务未完成、工时超限或经费不足时暂停扩大。'
  } else if (noncommercial) {
    resource = '按使用目标试做'
    why = '先验证投入的时间是否换来可感知的改善。'
    what = '在一次同类任务里轮换「' + old + '」和简易原型，记录过程。'
    measure = '完成时间、返工次数、结果质量及维护时间。'
    goOn = '收益足以抵消学习和维护投入时保留。'
    halt = '没有改善或维护负担更重就收缩范围。'
  } else if (!hasProblem) {
    resource = '先验证问题'
    why = '已有资料不足以支持投入开发。先确认顾客上一次为解决问题做了什么。'
    what =
      '在「' +
      scene +
      '」请目标用户重现最近一次如何用「' +
      old +
      '」，不先展示新方案。记录放弃、自行改造和额外花费。'
    measure = '复现过具体代价的人数 / 有过该场景的受访人数，另记实际耗时或支出。'
    goOn = '若独立用户反复展示同一阻碍和真实代价，再进入新旧方案对照。'
    halt = '若只得到礼貌偏好，先换招募渠道。确认场景后仍找不到代价，就暂停此假设。'
  } else if (weakOffer || !delivered) {
    resource = weakOffer ? '做一次新旧对照' : '核实付费和交付'
    why = weakOffer
      ? '用户有原来的解决办法，换成新方案的理由仍需行为证明。'
      : '已有使用或订单线索，尚缺真实履约证据。'
    what =
      '同一场景并列「' +
      old +
      '」与「' +
      plan +
      '」，明确' +
      (r.price ? '报价 ' + r.price : '可兑现的报价') +
      '和退出办法，允许都不选。先小范围人工交付。'
    measure = '按约交付且未退款的人数 / 收到同一报价的目标人数，另记选择旧办法的原因。'
    goOn = '出现自愿付费且成功交付后，再换一批独立用户复核。'
    halt = '若只愿试用、不愿按实际价格选择，先拆查价格、触达和信任。'
  } else if (needsKind) {
    resource = '确认收费与使用方式'
    why = items[2].why
    what = '按订单约定选择单次交易、订阅与续费、企业采购或其他实际方式。'
    measure = '付款方、交付范围、授权期限与续费约定。'
    goOn = '选定方式后，按对应条件复核商业依据。'
    halt = '未确认前暂缓扩大。'
  } else if (strong && renewal.risk) {
    resource = r.enterprise ? '核对运维续费' : '核对订阅续费'
    why = renewal.risk
    what = r.enterprise ? '在企业合同中逐项补充到期运维的追踪结果和同客凭据。' : '在试销台账确认观察期和来源，再按首购批次核对到期与续费人数。'
    measure = r.enterprise ? '到期运维合同、已追踪合同和同客续签数。' : '最近到期批次中，同客正常价续费人数和追踪覆盖率。'
    goOn = '确认到期续费后再复核持续性。'
    halt = '到期依据不明或未见续费时暂停扩大。'
  } else if (strong && !sales.crossDay) {
    resource = '补充跨日交付记录'
    what = '在试销台账补录同版本、同渠道、同价的另一天交付，再按实际日期重新核账。'
    if (device) {
      why = '目前只核实了一个首次同步日，发货和签收日期不能证明用户跨日完成首次同步。'
      what = '在试销台账另核一批独立设备的激活、配对和首次同步日期。'
      measure = '不同首次同步日、激活与首次同步覆盖率、售后和退款。'
    } else if (r.enterprise) {
      why = '当前独立合同只有一个实际验收日。分期收款不增加交付次数。'
      what = '按各站点签收凭证核对另一批独立采购的验收日。'
      measure = '已验收站点、独立企业和实际完成验收日。'
    } else if (platform) {
      why = '本次核账只覆盖一个实际交接日。不同日期收费不能证明分日履约。'
      measure = '同一收费规则下的实际交接日期、撮合、争议和平台净收入。'
      what = '按买卖双方的交接凭据补齐另一天的独立交接批次，再核实收费和退费。'
    } else if (r.subject === 'venue') {
      why = '本次核账只覆盖一个实际到访日。不同日期付款不能证明分日履约。'
      measure = '分区、时段、实际到访日期、人次、退订与结余。'
    } else if (r.subject === 'event') {
      why = '本次核账只覆盖一个实际到场日。不同日期售票不能证明分日履约。'
      measure = '场次、实际到场日期、人次、退款与结余。'
    } else {
      why = '本次核账的独立批次只覆盖一个交易日，尚缺持续交付依据。'
      measure = '独立交易日期、各批交付、退款与结余。'
    }
    goOn = '跨日交付并核实留存后，再复核投入条件。'
    halt = '仅有同日交付时暂缓新增投入。'
  } else if (strong) {
    resource = '有条件扩大一批'
    why = '当前记录支持三个判断，扩大前仍须单独检查正常价、履约与现金边界。'
    if (renewal.coverage) why += ' ' + renewal.coverage
    what = '在可撤回的小范围内用另一批客源按相同承诺交付，单独核对回款时间。'
    measure = '新增批次净贡献、交付达成率、退款及回款周期。'
    goOn = '贡献和履约均能复现，且不突破现金与产能约束，才再增加一批。'
    halt = '超出任一预设边界就撤回新增投入。'
  } else {
    resource = '继续小试，先核算'
    why = '已有成交和交付依据。持续性仍取决于真实成本、独立获客和履约。'
    what = '用同一价格、同一口径再跑一批独立客源，记录净实收、全量变动成本、获客支出和固定投入。'
    measure = '同期经营结余、实际交付单量、回本单量与产能。'
    goOn = '在不依赖特殊补贴或个人代办时仍可重复交付且有结余，再评估扩大。'
    halt = '若单位贡献不为正或回本靠不可达产能，停止扩量。'
  }
  const gap =
    !noncommercial && (stop[2] || economicsRisk || sales.risk)
      ? sales.risk || '在同一周期和实际产能内，净实收能否覆盖交付与获客成本？'
      : stop[0]
        ? '哪些人反复遇到这个问题，哪些人在相同场景里没有遇到？'
        : stop[1]
          ? '已有使用者为什么拒绝、弃用或退款？是否只改变一处就能改善？'
          : noncommercial
            ? '谁愿意长期维护、实际节约了什么？'
            : !hasProblem
              ? '用户上一次在这个场景中，用什么办法解决问题，付出了哪些实际代价？'
              : weakOffer
                ? '给出真实价格和旧方案后，使用者会选什么，谁来拍板？'
                : !delivered
                  ? '交付后谁实际付了多少，有哪些退款或撤销？'
                  : needsKind
                    ? items[2].why
                    : '在换一批正常价格的客户后，获客、交付和退款会怎样改变结余？'
  const alt = device
    ? '签收不代表已成功配对和同步。另购设备不代表会员续费，需按同一权益核对到期人群。'
    : platform
    ? r.platform?.model === 'ads'
      ? '免费用户的成交不能证明广告主愿意付费。分开核实投放交付、退款和买卖双方交接。'
      : isSubscription(r)
        ? '首期会员付费不证明双方已成交。分别核对交接、到期人数与同客续费。'
        : '单边发布或求购不能证明撮合成功。核对双方交接、退款、未结争议和平台实收。'
    : scope
      ? '客户关系可能只证明原产品的价值，新增功能是否会改变使用、增购或留存要单测。'
      : r.kind === 'business'
        ? '采购未通过也可能因为预算周期、验收或决策权分散。'
        : r.kind === 'rare'
          ? '客户可能只在特定节点购买。需比较相同季节的下一批新客，不把短期不复购当成没有需求。'
          : !hasProblem
            ? '用户也许认为现有做法已经足够好，或者只是在礼貌性表达兴趣。'
            : '已有选择也可能来自折扣、渠道便利或熟人关系。用独立客源与正常价复核。'
  const rank = ['cycle', 'paid', 'sale', 'use', 'old', 'commit', 'voice'],
    support = rank.flatMap((k) => match(k))[0],
    against = neg.flat()[0]
  if (platform && !platformRule(r) && !stop[2]) items[2].why = '平台收费方式或实际付款方尚未核实。'
  if (device && !deviceRule(r) && !stop[2]) items[2].why = deviceTerms(r)
  if (device && sales.ledgerIssue?.target === 'sales' && !stop[0] && !stop[1]) {
    resource = '先复核设备试销台账'
    why = sales.risk
    what = '按凭据核对签收、退货、激活、配对与首次同步。会员另按开通批次复核。'
    measure = '设备激活与首次同步覆盖率、交付和退款。'
  }
  if (platform && sales.ledgerIssue && !stop[0] && !stop[1]) {
    why = sales.risk
    if (sales.ledgerIssue.target === 'sales') {
      resource = '先复核试销台账'
      what = '核对原始凭据中的履约、退款和未结争议，分别登记收费订单与双边交易。'
      measure = '供需两侧撮合覆盖率、实际交接数、争议与平台净收入。'
    }
  }
  return {
    items,
    needsKind,
    renewal,
    cost,
    sales,
    support,
    against,
    alt,
    gap,
    resource,
    why,
    what,
    measure,
    goOn,
    halt,
    who,
    noncommercial,
  }
}
