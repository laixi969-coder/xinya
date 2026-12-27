// Only the selected hypothesis is persisted. A starting point never counts as a user observation.
const startKinds = {
  problem: ['问题', '用户上次碰到了什么困难？', '骑车通勤到公司后，没地方晾湿雨衣'],
  audience: ['人群', '你想为谁做产品？', '经常一个人出差的上班族'],
  tech: ['技术', '已有技术能改变什么？', '快速吸水材料'],
  resource: ['企业资源', '手里的产能、渠道或服务是什么？', '闲置的注塑工厂'],
}
function validStart(s) {
  return (
    s &&
    typeof s.kind === 'string' &&
    Object.hasOwn(startKinds, s.kind) &&
    typeof s.seed === 'string' &&
    s.seed.trim() &&
    s.seed.length <= 160 &&
    typeof s.context === 'string' &&
    s.context.length <= 160 &&
    typeof s.method === 'string' &&
    full.some((x) => x.id === s.method) &&
    [s.design, s.test].every((x) => typeof x === 'string' && x.trim() && x.length <= 900)
  )
}
function startText(b) {
  const s = b.start
  return s
    ? [startKinds[s.kind][0] + '起点　' + s.seed, s.context && '补充条件　' + s.context]
        .filter(Boolean)
        .join('　')
    : ''
}
// A problem names both the place or tool being used and the thing acted on.
// Only cut at an action when the words before it identify a plausible subject.
function problemSubject(seed, context) {
  const prefix = seed
    .normalize('NFKC')
    .split(
      /找不到|看不到|没有|很难|怎么办|无法|总是|经常|不方便|排队|太慢|太久|很慢|不能|打不开|失败|卡顿|崩溃|闪退|[，,。]/,
    )[0]
    .trim()
    .replace(/^(?:我在|在(?!线)|走进|进入|现有|闲置的|我?使用|我?打开|我?用(?!户|品))/, '')
    .replace(/(?:里面|里|中|内|时|后|经常|一直|的顾客)+$/, '')
  const focus = prefix.split(/(?:使用|打开|进入)(?=.+)/).at(-1)
  const direct = identify(focus)
  // Preserve the transaction when it establishes the task, e.g. a hotel's
  // ordering app and its booking app should not suggest the same prototype.
  if (direct.t === 'app' && appTask(focus)) return direct
  const action =
    /里面|里|内|中|上|在|时|后|签到|入场|检录|借书|购物|选购|结账|学习|听课|上课|播放|阅读|续读|使用|想要|写|搜索|购买|买|订/g
  const cuts = Array.from(prefix.matchAll(action)).reverse()
  for (const m of cuts) {
    if (!m.index) continue
    const carrier = identify(prefix.slice(0, m.index).trim())
    if (carrier.uncertain) continue
    if (carrier.t === 'app' && !/的.+$/.test(prefix.slice(m.index))) return carrier
    if (carrier.t === 'content' && /学习|听课|上课|播放|阅读|续读/.test(m[0])) return carrier
    if (carrier.t === 'event' && /签到|入场|检录/.test(m[0])) return carrier
    if (carrier.t === 'venue' && /排队|结账|借书|找不到|问路|进店|到店/.test(seed) && direct.t !== 'app')
      return carrier
    if (m[0] === '在' && /使用|操作|开机/.test(seed)) return carrier
  }
  if (/^上门(?:维修|保养|安装|清洗)/.test(prefix)) return identify(prefix, 'service')
  if (!direct.uncertain) return direct
  // The action may be domain-specific. If no new object was named, keep
  // the explicit software carrier even when we don't know the action.
  for (const m of Array.from(focus.toLowerCase().matchAll(digitalCarrier)).reverse()) {
    if (/[a-z]/i.test(focus[m.index + m[0].length] || '')) continue
    const app = identify(focus.slice(0, m.index + m[0].length))
    if (app.t === 'app') return app
  }
  if (context) {
    const contextual = identify(context)
    if (!contextual.uncertain) return contextual
  }
  return identify(seed)
}
// Specific mechanisms for a constraint, plus an open route for arbitrary problems.
function opportunityRoutes(kind, seed, context = '', origin) {
  const prompt = [seed, context].filter(Boolean).join('，')
  const audience = kind === 'audience'
  const supply = kind === 'tech' || kind === 'resource'
  const short = seed.slice(0, 20)
  const scope =
    origin || (kind === 'problem' || kind === 'resource' ? problemSubject(seed, context) : identify(prompt))
  const make = (q, type, method, user, scene, goal, pain, old, core, channel, metric, design, test) => {
    const b = identify(q, type)
    b.vals = [
      audience ? seed : user,
      scene,
      goal,
      kind === 'problem' ? seed : pain,
      old,
      core,
      b.vals[6],
      b.vals[7],
      channel,
      metric,
    ].map((x) => x.slice(0, 160))
    if (context && !design.includes(context)) design = '试制条件　' + context + '。' + design
    const start = { kind, seed, context, method, design, test }
    return { ...b, focus: -1, manual: type, custom: true, start, from: '', hot: '', signal: '', source: '' }
  }
  if (
    ((scope.uncertain || physicalTypes.includes(scope.t)) &&
      /湿雨衣|湿伞|湿衣|晾晒|晾雨|晾.{0,4}雨具|雨衣.{0,10}(晾|滴水)/.test(prompt)) ||
    (!context && /吸水材料|吸水面料/.test(seed))
  ) {
    const wet = /湿伞|雨伞/.test(prompt) ? '雨伞' : /雨衣|雨具/.test(prompt) ? '雨衣' : '湿衣物'
    const liner = !supply
      ? ''
      : /吸水|面料|织物/.test(seed)
        ? `用「${seed}」试制一片可替换的吸水衬垫，与普通衬垫比较。`
        : `先核实「${seed}」可支持的工序与交付范围。`
    const route = (title, t, id, core, where, metric, design, test) =>
      make(
        title,
        t,
        id,
        '雨天骑车的通勤者',
        '到公司收起' + wet + '时',
        '安置' + wet + '，不弄湿桌面和随身物品',
        '室内没有固定晾挂点，积水容易滴到地上。',
        '把' + wet + '套进塑料袋',
        core,
        where,
        metric,
        liner + design,
        test,
      )
    return [
      route(
        '折叠接水挂架',
        'house',
        '09B',
        '可调挂杆和接水槽',
        '办公楼入口',
        '地面积水次数',
        '将挂杆夹在隔板边，展开两侧支臂撑开' + wet + '。下方浅槽接水，用完折回挂杆背面。',
        '用相同淋水量对比塑料袋和挂架，记录滴水、安装用时及收起后的占地。若现场无法固定就换挂点。',
      ),
      route(
        '干湿分离随行袋',
        'house',
        '07D',
        '可拆内胆',
        '骑行用品店',
        '包内其他物品沾湿次数',
        '把防水外袋和可翻开的内层分开。收起时包住' + wet + '，有空间时展开内层晾挂。',
        '对比相同通勤时长下纸巾受潮面积、清理和晾干用时。若更费事就去掉内层。',
      ),
      route(
        '共享晾挂位',
        'service',
        '13C',
        '带编号的接水挂位',
        '办公楼物业前台',
        '高峰时段成功存取的比例',
        '在门厅设置临时接水架，按编号存取' + wet + '，满位时显示下一处空位。物业负责清理。',
        '先用移动架做一次雨天试点，对照使用和放弃人数，核对谁愿意支付场地与清理费。',
      ),
    ]
  }
  if (supply && !context && /注塑|塑料模具/.test(seed)) {
    const route = (name, id, who, when, goal, old, core, metric, design) =>
      make(
        name,
        'house',
        id,
        who,
        when,
        goal,
        '小批规格多，现有成品需要二次改装。',
        old,
        core,
        context || '样件试用点',
        metric,
        `先核对「${seed}」的尺寸、材料和换模条件。${design}`,
        '用现成件和试制件做同一任务，比较' +
          metric +
          '。让客户确认起订量与含模具费用的报价，再决定是否开模。',
      )
    return [
      route(
        '可拼抽屉隔板',
        '07D',
        '租房用户',
        '整理不同宽度抽屉时',
        '快速调整分区',
        '剪切泡沫板',
        '插扣与通用隔板',
        '调整分区耗时',
        '固定插扣接口，只更换隔板长度，允许单独补买。',
      ),
      route(
        '周转箱定位内衬',
        '15D',
        '小批装配工厂',
        '切换零件批次时',
        '防止零件混放',
        '切割整块内衬',
        '通用底板和定位柱',
        '换型时间',
        '底板保留网格，按零件外形组合定位柱，确认后再开专用模。',
      ),
      route(
        '线缆快拆夹',
        '10A',
        '共享工位的使用者',
        '临时换工位时',
        '一次固定多根线',
        '使用一次性扎带',
        '单手按压夹',
        '固定和拆除用时',
        '同一底座试做两种开口间隙，比较单手装夹与反复拆装。',
      ),
    ]
  }
  // Keep the place or service named in the problem, even if the sentence
  // ends with the item someone couldn't find there.
  if (kind === 'problem' || kind === 'resource') {
    const subject = scope
    if ((!subject.uncertain || kind === 'problem') && experienceTerms(subject)) {
      const ids =
        subject.t === 'venue'
          ? /排队|等候|结账/.test(seed)
            ? ['10D', '09D', '02A']
            : ['11E', '09D', '06D']
          : subject.t === 'service'
            ? ['10D', '03F', '16F']
            : subject.t === 'app'
              ? !subject.match && appTask(subject.q)
                ? ['05A', '03C', '04C']
                : ['05C', '10A', '05F']
              : routes[subject.t].split(' ').slice(0, 3)
      return ids.map((id) => {
        const x = experienceDesign(subject, id)
        const [user, scene, goal, pain, old, part, , , place] = subject.vals
        return make(
          subject.q.slice(0, 42) + ' · ' + x.label,
          subject.t,
          id,
          user,
          scene,
          goal,
          pain,
          old,
          part,
          place,
          x.metric,
          (kind === 'resource' ? '利用「' + seed + '」。' : '') + x.what,
          x.trial,
        )
      })
    }
  }
  // Reuse existing category research as possible applications, never as evidence.
  const domains = [
    [/出差|差旅|旅行|酒店/, ['行李箱', '牙膏', '酒店']],
    [/老人|老年|银发|长辈|单手/, ['手机', '电饭煲', '保温杯']],
    [/宠物|养猫|铲屎|猫咪/, ['猫砂', '猫粮', '宠物用品']],
    [/独居|做饭|厨房|烹饪/, ['电饭煲', '预制菜', '冰箱']],
    [/上班|职场|工位|办公/, ['护手霜', '咖啡', 'AI笔记']],
    [/跑步|运动|健身/, ['运动鞋', '健身房', '水杯']],
    [/门店|经销|便利店|零售/, ['便利店', '瓶装水', '零食']],
    [/纺织|面料|织造|布料/, ['袜子', '运动鞋', '包']],
    [/人工智能|识别|软件|大模型|(?:^|[^a-z])ai(?![a-z])/i, ['AI笔记', '企业软件', '视频剪辑']],
  ].find(([re]) => re.test(prompt))
  if (!context && audience && domains && !/难|无法|找不到|怕|总是|不想/.test(seed)) {
    return domains[1].map((name) => {
      const p = profiles.find((row) => row[0].split('|')[0] === name)
      const [, t, u, s, g, h, o, k, , , c, metric, title, plan, method, test] = p
      return make(title, t, method, u, s, g, h, o, k, c, metric, plan, test)
    })
  }
  // For a narrow brief preserve its constraints. A product name alone is not a match for a job.
  const who = audience ? seed : supply ? '正在试用替代方案的客户' : '最近遇到同一困难的人'
  const point = context || '首次试用现场'
  const noun = scope.match || short
  const scene = context || (supply ? '对照现有方案验收时' : '上次遇到困难时')
  const old = '请当事人复现现有做法或放弃的经过'
  const issue = context || seed
  const target = issue.slice(0, 130)
  const goal = supply
    ? context || '验证「' + short + '」是否改善现有做法'
    : audience && !context
      ? '找出最近一次反复付出时间或金钱的任务'
      : '改善「' + target + '」'
  const intro = supply ? `用「${seed}」试制。` : ''
  const propose = (label, t, id, core, metric, design, test) =>
    make(
      noun + ' · ' + label,
      t,
      id,
      who,
      scene,
      goal,
      issue,
      old,
      core,
      point,
      metric,
      intro + `围绕「${target}」，${design}`,
      test,
    )
  if (kind === 'tech' || /材料|表面处理|涂层|工艺|传感/.test(seed)) {
    const metric = /温|保冷|隔热/.test(prompt)
      ? '达到指定温度区间的时长、超限次数'
      : /识别|检测|监测/.test(prompt)
        ? '漏检与误报次数'
        : /织物|面料|洗涤/.test(prompt)
          ? '使用前后性能变化与损耗'
          : '关键性能变化和单件成本增量'
    return [
      propose(
        '同规格替换样',
        'other',
        '08E',
        '可互换的试件',
        metric,
        '保留客户原来的尺寸和操作步骤，仅替换一个部件或工序，备一件同规格原样作盲测。',
        '先与客户写明基准、单位和允许误差，同条件轮换两种样件。若优势无法重复就停止替换。',
      ),
      propose(
        '可拆验证模块',
        'device',
        '07D',
        '可拆接口与独立测试模块',
        metric,
        '把新能力做成外接件，保留原设备。标出接口和拆卸位置，允许用户在同一任务里随时切回。',
        '分别记录装拆时长、失效条件和恢复代价，确认客户是否愿意单独购买模块。',
      ),
      propose(
        '小批验证服务',
        'service',
        '15A',
        '小批试制与验收报告',
        '按约达标的批次和继续采购数量',
        '由客户带原样并指定一个最难满足的条件。提供小批试制、原样对比报告和按批报价。',
        '先收集真实询价，完成验收再核对复订、良率、交期与返工成本。',
      ),
    ]
  }
  if (kind === 'resource')
    return [
      propose(
        '闲时试单',
        'service',
        '15A',
        '可预约的余量与样单',
        '准时交付率与每单贡献',
        '先开放一个闲置时段，列明可用数量、最低起订和交付边界，按一次小订单确认成本。',
        '询问真实客户，分开记录询价、下单、交付和退订。扣除切换成本后再决定是否扩量。',
      ),
      propose(
        '按需定制',
        'service',
        '15D',
        '标准底版和选配项',
        '定制交期与库存损耗',
        '把共用部分提前备好。只允许客户改一项规格，确认样件和付款条件后再完成定制。',
        '与全定制报价比较交期和库存，记录因规格受限放弃的客户。',
      ),
      propose(
        '联合交付',
        'service',
        '16D',
        '伙伴交接单与验收表',
        '双方净贡献与退货率',
        '与已有客源的伙伴分工，先试一个网点或一个订单。写清获客、交付、售后责任和分成。',
        '让渠道方独立接单。记录讲解时间、交接失败与结算周期，核对双方继续合作意愿。',
      ),
    ]
  const paths = [
    [
      /找不到|查找|寻找|找.{1,6}(谱|钥匙)|丢三落四|忘带/,
      '取用索引',
      '05A',
      '位置标签与索引',
      '从查找到取用的时间',
      '给常用对象配一个固定位置和可视标签。取走时只标记去向，归还时复位，临时换位置也能追溯。',
    ],
    [
      /重复|错发|漏发|误操作|发货|漏单|对账|忘记/,
      '交接核对',
      '11E',
      '完成标记和可撤销清单',
      '重复操作与漏项次数',
      '每个任务只保留一个可核对的编号。执行后立即显示完成时间，再次操作先核对上次结果，允许撤回。',
    ],
    [
      /噪声|噪音|吵|打扰|惊醒|夜班|睡眠/,
      '静音反馈',
      '11C',
      '低噪接触面与无声提示',
      '同伴被打扰次数与本人误判次数',
      '把最响的一次碰撞改成软接触，提示音换成触觉反馈并保留可选原版，观察同伴是否仍被打扰。',
    ],
    [
      /清洗|清洁|难洗|残留|沾手|洗完/,
      '可拆接触层',
      '07E',
      '独立拆洗的接触面',
      '清理时长与残留量',
      '将最易沾污的一面做成可独立拆洗的内层。加一个可见的装回标志，保留一体式作为对照。',
    ],
    [
      /单手|带娃|腾不出|握不住|费力|打不开/,
      '单手操作',
      '10D',
      '单手定位与释放结构',
      '独立完成率与误触次数',
      '把扶稳和启动合为一次按压，在同一侧保留释放位置。用惯用手和非惯用手分别试。',
    ],
  ]
  const [, label, id, core, metric, plan] = paths.find(([re]) => re.test(prompt)) || [
    null,
    '少一步试用版',
    '03C',
    '预先准备的单步原型',
    '任务总耗时和返工次数',
    '请用户复现上一次经历，将重复最频繁的准备动作提前完成，让用户直接核对结果。保留原流程避免误判。',
  ]
  return [
    propose(
      label,
      scope.t,
      id,
      core,
      metric,
      plan,
      '让同一组人在相同场景轮换原办法与样品，记录' + metric + '。若结果没改善或新增负担更大，回访放弃者。',
    ),
    propose(
      '现场服务',
      'service',
      '16D',
      '现场服务和交接单',
      '交付总耗时与实际付款人数',
      '由服务人员代办最费时的一步。现场约定交付物、验收方式与退款条件。',
      '先人工接单并记录拒绝原因，比较代办前后总耗时、每单成本及顾客实际支付。',
    ),
    propose(
      '按次试用',
      'service',
      '14A',
      '单次试用包',
      '按次付费后再次主动选择人数',
      '提供一次用量或一个时段，列明归还和续用方式。让顾客同时看到整套价格和按次价格。',
      '同时提供原办法、单次和整套方案，允许都不选。若只在免费时有人用，先复核付费理由。',
    ),
  ]
}
function entryChoices() {
  return `<div class="startOptions" role="group" aria-label="选择创新起点">
    <button type="button" data-start="product"><span class="startPrefix">从</span>品类<span class="startSuffix">出发</span></button>${Object.entries(
      startKinds,
    )
      .map(
        ([k, [label]]) =>
          `<button type="button" data-start="${k}"><span class="startPrefix">从</span>${label}<span class="startSuffix">出发</span></button>`,
      )
      .join('')}</div>`
}
function openStart(kind, initial, insight, asset) {
  const [label, question, example] = startKinds[kind]
  const origin = !initial && brief.start?.kind === kind ? brief.start : null
  modal(
    '从' + label + '出发',
    `<form id="opForm" class="rdForm">
    ${asset ? '<p class="rdNote">来自创新资产库 · ' + safe(asset.source) + '。标题和正文各带入前 160 字，作为待验证问题和补充条件，可编辑。</p>' : ''}
    <label>${question}<input name="seed" required maxlength="160" placeholder="${safe(example)}" value="${safe(initial || origin?.seed)}"></label>
    <label>补充使用场景或交付条件（选填）<input name="context" maxlength="160" value="${safe(insight?.context || asset?.body.slice(0, 160) || origin?.context)}" placeholder="例如，只能在办公楼入口试用"></label>
    <div class="rdActions"><button class="primary">探索三个方向</button><button id="opExample" type="button" class="linkbtn">试试　${safe(example)}</button></div>
    <div id="opRoutes" aria-live="polite"></div>
  </form>`,
  )
  const f = $('opForm')
  f.oninput = () => $('opRoutes').replaceChildren()
  $('opExample').onclick = () => {
    f.elements.seed.value = example
    f.elements.context.value = ''
    f.requestSubmit()
  }
  f.onsubmit = (e) => {
    e.preventDefault()
    const seed = f.elements.seed.value.trim()
    if (!seed) return f.elements.seed.focus()
    const context = f.elements.context.value.trim()
    const fromResearch = insight && seed === insight.problem && context === insight.context
    const routes = opportunityRoutes(kind, seed, context, fromResearch ? brief : null)
    if (fromResearch) {
      for (const b of routes) {
        // Preserve the original channel, alternative and success criterion across design options.
        b.vals[1] = insight.scene.slice(0, 160)
        b.vals[2] = insight.benefit.slice(0, 160)
        b.vals[4] = insight.alternative.slice(0, 160)
        b.vals[8] = insight.channel.slice(0, 160)
        b.vals[9] = insight.standard.slice(0, 160)
        b.start.test = (insight.test + ' ' + b.start.test).slice(0, 900)
      }
    }
    $('opRoutes').innerHTML =
      `<p class="rdNote">三个待验证假设，选一个进入推演。可以继续修改场景、任务和设计细节。</p>` +
      routes
        .map(
          (b, i) => `<button class="opPick" type="button" data-route="${i}">
      <b>${safe(b.q)} <span>${safe(methodTag(b, byid.get(b.start.method)))}　→</span></b>
      <span>${safe(b.vals[0])} · ${safe(b.vals[1])} · ${safe(b.vals[2])}</span>
      <span>${safe(b.start.design)}</span>
      <small>观察　${safe(b.vals[9])}</small></button>`,
        )
        .join('')
    $('opRoutes').onclick = (event) => {
      const btn = event.target.closest('[data-route]')
      if (!btn) return
      brief = routes[Number(btn.dataset.route)]
      choice = brief.start.method
      temp = fromResearch
        ? { ...projectBranch(temp, active), iteration: '来自品类研究 · ' + insight.problem }
        : asset
          ? {
              ...projectBranch(temp, active),
              iteration:
                '来自创新资产库 · ' + asset.title + '　' + asset.source + '。仅为参考，需在本版重新验证。',
            }
          : {}
      active = ''
      demo = false
      $('modal').close()
      labStart()
      if (fromResearch || asset) savePlan({ message: '已另存为同项目的新方案' })
      $('labResult').scrollIntoView({ block: 'start' })
    }
  }
  if (origin || initial) f.requestSubmit()
  else f.elements.seed.focus()
}
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-insight=start]')) {
    const draft = landscapeDraft(temp, linkName(temp))
    if (!draft.problem) return toast('请先复核机会假设。')
    return openStart('problem', draft.problem, { ...draft, test: temp.landscape.idea.test })
  }
  const b = e.target.closest('button[data-start]')
  if (b?.dataset.start === 'product') {
    $('idea').focus()
    $('idea').select()
  } else if (b) openStart(b.dataset.start, b.dataset.seed)
})
