// A saved combination is an ordered set: choice is the control, layers are additions.
// Draft selections and AI recommendations live only in the current editor.
const maxMethods = 6
function validSet(ids) {
  return (
    Array.isArray(ids) &&
    ids.length >= 2 &&
    ids.length <= maxMethods &&
    unique(ids).length === ids.length &&
    ids.every((id) => full.includes(byid.get(id)))
  )
}
function methodsOf(c, t) {
  return [c, ...(t.layers || [])].map((id) => byid.get(id))
}
function methodLine(methods) {
  return methods.map((a) => a.id + ' ' + a.tag).join(' ＋ ')
}
function compareResult(data, layerCount) {
  if (
    !data ||
    !Array.isArray(data.counts) ||
    data.counts.length !== 4 ||
    typeof data.source !== 'string' ||
    !data.source.trim() ||
    data.source.length > 200
  )
    return ''
  const [total, old, single, mix] = data.counts
  if (!total || !data.counts.every((n) => Number.isSafeInteger(n) && n >= 0 && n <= total)) return ''
  if (
    data.without !== undefined &&
    (!Array.isArray(data.without) ||
      (layerCount !== undefined && data.without.length !== layerCount) ||
      data.without.length < 2 ||
      !data.without.every((n) => n === null || (Number.isSafeInteger(n) && n >= 0 && n <= total)))
  )
    return ''
  return (
    '同组 ' +
    total +
    ' 人，达标人数分别为旧做法 ' +
    old +
    '、单一版 ' +
    single +
    '、组合版 ' +
    mix +
    '。' +
    (mix <= old
      ? '未超过旧做法，先复核问题。'
      : mix <= single
        ? '未超过单一版，优先删减。'
        : '本组有改善，换组复测并核算增量成本。')
  )
}
function needCheck(r, comparison) {
  const j = judge(r || { ev: [] })
  const [problem, adoption, business] = j.items
  const risk =
    !j.noncommercial &&
    (business.tag === '有反证' || j.cost.loss || j.cost.low || j.cost.over || j.cost.conflict)
  const weak = weakMix(comparison)
  const stage =
    problem.tag === '有反证'
      ? 'pause'
      : risk
        ? 'cost'
        : adoption.tag === '有反证' || weak
          ? 'repair'
          : problem.tag === '有支持'
            ? 'test'
            : 'probe'
  const label = {
    pause: '需求有反证，暂停叠加',
    cost: '先核对成本与交付',
    repair: '先排查弃用或多余步骤',
    test: '需求有行为依据',
    probe: '需求待验证',
  }[stage]
  const why = stage === 'pause' ? problem.why : risk ? business.why : weak ? compareResult(comparison) : j.gap
  return { stage, label, why, j }
}
function weakMix(data) {
  return !!data && data.counts[3] <= Math.max(data.counts[1], data.counts[2])
}
// A group win can't be attributed to every addition. For a single addition
// the original single version is already its leave-one-out control.
function layerReview(layers, data, stage) {
  const [, , single, mix] = data.counts
  return layers.map((id, i) => {
    const without = layers.length === 1 ? single : data.without?.[i]
    if (without == null) return { id, label: '待单测' }
    if (without >= mix) return { id, without, label: '建议剔除', drop: true }
    const label = stage === 'test' && !weakMix(data) ? '暂留复测' : '待复核'
    return { id, without, label }
  })
}
function currentNeed() {
  const own = linkName(temp)
  const prior = priorStudy(temp)
  const r = own || prior
  if (r && (norm(r.q) !== norm(brief.q) || (!own && temp.originRev != null && temp.originRev !== r.rev)))
    return { stage: 'pause', label: '依据已变化', why: '请核对当前品类与需求记录。' }
  const check = needCheck(r, temp.comparison)
  // Opening an empty study on a derived plan must not hide a negative finding.
  if (own && prior && check.j.items[0].tag === '待验证' && needCheck(prior).stage === 'pause')
    return { stage: 'pause', label: '前版有反证，暂停叠加', why: '请在本版补充同一场景的行为记录。' }
  if (!r && check.stage === 'probe') {
    const { scene, old } = model(brief, choice, temp)
    check.why = '在「' + scene + '」，用户上次用「' + old + '」付出了什么代价？'
  }
  if (!own && prior) check.label = '前版 · ' + check.label
  return check
}
// Two alternatives for each question. An optional model chooses one per pair.
const angles = [
  ['减少操作', '03C 10A 10D 05C 10C', '准备和返工时间'],
  ['场景切入', '02C 02D 02E 01A 02A', '原场景中主动改用的人数'],
  ['感受与表达', '04A 11D 04D 11E 12B', '跳过或主动重复体验的次数'],
  ['改变形态', '07D 09E 08D 07A 09A', '装错、浪费和维护次数'],
  ['触达与付费', '13C 14C 13D 13E 14B', '同价选择与实际付款'],
  ['交付与复用', '15D 07E 16B 15A 16D', '单次交付成本与再次使用'],
]
function candidatePairs(b, main, depth, check) {
  const clue = check.j?.against || check.j?.support
  // A second product profile can describe an unrelated occasion (e.g. gifting).
  // Use the current brief's actions, not that alternate scenario, as additions.
  const preferred = choose({ ...b, custom: true, signal: clue?.text || b.signal }).ids
  const priority =
    check.stage === 'cost'
      ? ['15C', '14D', '16C']
      : check.stage === 'repair'
        ? ['05C', '03C', '10C']
        : check.stage === 'probe'
          ? ['01A', '02C']
          : []
  const anchors = unique([...priority, ...preferred])
  const seen = new Set()
  const pairs = angles.map(([angle, pool, metric], i) => {
    const target = pool.split(' ')
    const options = []
    const control = byid.get(main)
    // Keep the chosen single design fixed, even for cross-industry suggestions.
    const fallback = full.filter((a) => target.some((id) => byid.get(id).r === a.r))
    for (const id of unique([...target, ...fallback.map((a) => a.id), ...full.map((a) => a.id)])) {
      const candidate = byid.get(id)
      if (control.r === candidate.r || (depth === 2 && control.sector === candidate.sector)) continue
      const ids = [main, id]
      const count = depth === 0 ? 2 : depth === 1 ? 3 + (i % 2) : 5
      const other = angles[(i + 3) % angles.length][1].split(' ')
      const extras = unique([...anchors, ...other, ...full.map((a) => a.id)])
      // Cross-industry transfer requires different real source industries and a delivery lever.
      for (const x of extras) {
        if (ids.length === count) break
        const a = byid.get(x)
        if (ids.some((y) => byid.get(y).r === a.r)) continue
        if (depth === 2) {
          if (ids.some((y) => byid.get(y).sector === a.sector)) continue
          if (!ids.some((y) => byid.get(y).r >= 12) && a.r < 12) continue
        }
        ids.push(x)
      }
      const key = ids.slice().sort().join()
      if (seen.has(key) || ids.length !== count) continue
      seen.add(key)
      options.push({ angle, metric, ids })
      if (options.length === 2) break
    }
    return options
  })
  const rank = (x) => anchors.reduce((s, id, i) => s + (x.ids.slice(1).includes(id) ? 10 - i : 0), 0)
  for (const pair of pairs) pair.sort((a, b) => rank(b) - rank(a))
  return pairs.sort((a, b) => rank(b[0]) - rank(a[0]))
}
// Each matrix cell contributes a change to the same prototype, not a second standalone brief.
const layerMoves = [
  '以曾在这一步放弃的人为首批试用者，按失败动作改入口|让从未用过的人按熟悉习惯完成第一次操作|首次使用免设置，直接进入默认方案|两人共用时分别保留自己的选择|把选择和实际使用分开，允许他人代选|送礼者只选预算，由收礼人确定规格',
  '只在{景}开放即用版|出发前选好，到场后凭短码接续|取消现场自备工具的要求，提供免准备入口|中途暂停后换地点仍可接着用|在{点}提供一次顺路体验|在{点}保留随取随还的备用版',
  '只优化最容易出错的一步，其余沿用旧版|用完直接进入收尾，复位后给出确认|把准备环节交给供应端预先完成|将第二项任务接到同一动作上，允许跳过|把操作交给服务方，用户只验收结果|在开始前检查最容易缺失的条件',
  '默认隐藏使用状态，只有本人能看到反馈|给外观增加可替换的个人标志|用标记确认偏好，免去当面说明|预留一个接收者可单独打开的留言位|仅在完成时向指定对象发送一次确认|将使用痕迹变成可自己保留的进度标记',
  '用一个动作标记当时的选择|结束时带走一份可复用记录|默认只露出主操作，其他选项收起|用同一入口切换常用和备用功能|增加三个可比较的选择示例|允许一键暂停并恢复上次进度',
  '把最常用的一项拆成独立规格|附上一次用后的维护工具和复位步骤|允许沿用已有配套，单独提供主体|按一次任务的先后顺序配齐用量|同一主体划分独立区域，避免相互干扰|让原本的辅助部分单独完成核心步骤',
  '仅替换直接接触或高频磨损的部分|共用基础模块，个人部分独立保管|把随身部分从固定主体上单独取下|围绕{选}做两个可替换单元，标明适配条件|耗尽时只补消耗单元，保留主体|固定端留在现场，个人模块随人转移',
  '按最不利条件单独试制一版|借用相邻行业的成型或交付方式做对照样|把容易遗失的零件并入主体|内部负责主要功能，外部只做保护与提示|用无源或人工方案替代复杂控制|使用结束后能还原初始状态再用',
  '把高频操作集中在同一侧|按现场空间分两段展开|收起时一步锁定，省去二次整理|常用配件和主体共用一个收纳位|另做一份用量的便携版，标出开启方向|将原本藏在内部的操作面移到外侧',
  '首次使用加可移除的方向引导|最后一步触发自动复位，允许手动纠正|把需另找工具的操作改成徒手完成|将开启和首次操作合成一步|用熟悉的单向滑动启动，停下即结束|把最后确认留到使用现场',
  '同一功能提供两种触感或反馈强度|让用户直接看见使用进度|取消声音提示，以可见标记代替|完成时同时给出触觉和视觉反馈|用刻度或颜色提示剩余状态|用熟悉的日常物件提示操作方式',
  '用具体使用时刻命名并设独立陈列|把偶发体验拆成日常可重复的一次用量|只保留一个可当场验证的承诺|沿用熟悉外形，正面标明新用途|与{旧}比较每次完成任务的代价|以省去的步骤命名并在现场演示',
  '仅在常规供应结束后试开补给窗口|在新渠道提供一次试用规格|把领取点移到{点}|先完整试用一次，再决定是否购买|先选后取，交接只核对取用码|下次到访即可换新或补充',
  '提供一次短期使用价，明确归还条件|按一个使用周期提供试用包|拆出低首付的最小规格并标明总价|按交付结果打包报价|按实际完成次数收费|让直接受益的一方承担费用',
  '先以小批量试单，按实际领取量补货|通用部分统一生产，最后一步现场完成|保留通用部分，下次只交付差异部分|接单确认后再完成规格分配|缺货时优先由最近库存点直送|收到可撤回的预订后再备货',
  '把选择建议单独定价|用后交回服务点集中维护|按公开规格交给第三方执行|由合作方接手最后一次交付|低频环节按单委托，记录返工成本|购买前明示失败后的换回条件',
].map((row) => row.split('|'))
function layerAction(b, id, moves) {
  if (moves?.[id]) return moves[id]
  const a = byid.get(id)
  const fields = { 景: b.vals[1], 选: b.vals[6], 点: b.vals[8], 旧: b.vals[4] }
  return layerMoves[a.r][a.c].replace(/\{(.)\}/g, (_, k) => fields[k])
}
function combineDesign(b, ids, base, moves) {
  const main = design(b, ids[0])
  const last = design({ ...b, custom: true }, ids.at(-1))
  const name = base.name + ' · ' + last.title.slice(b.q.length + 3)
  const additions = ids.slice(1).map((id) => layerAction(b, id, moves))
  const plan = base.plan + '\n' + additions.join('。') + '。'
  const opp =
    '在「' +
    base.scene +
    '」用「' +
    name +
    '」替代「' +
    base.old +
    '」。' +
    '从' +
    main.category +
    '延伸到' +
    last.category +
    '，' +
    last.opportunity +
    '。'
  const trial = mixTrial(base, b, ids)
  return { name, plan, opp, trial, goal: base.goal }
}

function mixTrial(base, b, ids) {
  const measures = unique(ids.slice(1).map((id) => needs[intent(byid.get(id))].metric))
  return (
    '请同一批人轮换旧做法、单一版「' +
    base.name +
    '」和组合版。按「' +
    base.goal +
    '」预设统一达标条件，记录' +
    measures.join('、') +
    '。若达标人数不超过两组中较好的一组，逐项撤去新增设计。若有改善，换组复测并核算增量成本。'
  )
}
