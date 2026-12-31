// The delivery unit and the industry of a case can differ. Resolve these
// defaults from the project's own brief, including when exporting an archive.
const deliveryProfiles = {
  venue: {
    stage: '空间试点',
    choice: '实际到访',
    standard: '位置、到达便利性与现场体验',
    unit: '一次到访',
    cost: '场地和人手按开放时段核算，分摊到可接待人次。耗材按实际到访另计。',
    tension: ['space', '通行需要连续，体验需要停留', '折返次数与高峰等待时长'],
  },
  app: {
    stage: '界面原型',
    pilot: '应用试运行',
    choice: '完成核心操作',
    standard: '核心功能、上手步骤与使用费用',
    unit: '一次任务或一个付费周期',
    cost: '统一任务或周期口径。预留算力和授权按容量计，按调用付费的接口只计入实际履约。',
    tension: ['condition', '常规操作要简短，关键变更需要确认', '误操作率与恢复时间'],
  },
  service: {
    stage: '服务试点',
    choice: '完成预约',
    standard: '服务范围、等待时长与履约费用',
    unit: '一次服务',
    cost: '排班与预留工位按可接单量计，按单结算的人工和差旅计入实际履约。',
    tension: ['time', '提前确认要求，交付时仍允许修正', '重复说明次数与按约完成率'],
  },
  content: {
    stage: '内容试读',
    pilot: '内容试发行',
    choice: '完成首段体验',
    standard: '主题、内容深度与获取方式',
    unit: '一次内容授权',
    cost: '策划制作按首期固定投入计，按次分成和分发费计入实际履约。',
    tension: ['split', '首段要简明，完整内容需要保留上下文', '独立复述准确率与续读率'],
  },
  event: {
    stage: '活动试办',
    choice: '实际到场',
    standard: '时间、地点、参与方式与入场费用',
    unit: '一个参与名额',
    cost: '场地和搭建按整场计，预订席位按容量计，按到场人数结算的支出计入实际履约。',
    tension: ['time', '入场要快，检录仍需逐一确认', '错过场次人数与排队时长'],
  },
  solution: {
    stage: '方案试行',
    choice: '完成试行',
    standard: '交付范围、验收条件与总投入',
    unit: '一次约定交付',
    cost: '区分前期准备、预留人员工时和逐次交付成本，同一笔支出只记一次。',
    tension: ['split', '共用步骤需要稳定，具体条件需要可调', '验收结果与返工次数'],
  },
}
function deliveryProfile(b) {
  const profile = deliveryProfiles[b.t]
  if (b.t === 'app' && isTradingPlatform(b.q, b.t))
    return {
      ...profile,
      trading: true,
      choice: '双方确认交接',
      standard: '可匹配的供需、交接条件与平台费用',
      unit: '一笔平台收费',
      cost: '按佣金、会员或广告分别核算平台收入。计入撮合、审核与争议处理成本，代收货款单列。',
      tension: ['condition', '快速撮合时仍需双方核验', '实际交接率与争议率'],
    }
  if (b.t === 'content' && contentMedia(b.q))
    return {
      ...profile,
      stage: '内容试播',
      tension: ['split', '开场要简短，关键线索仍需完整', '独立复述准确率与续播率'],
    }
  return profile
}
// Samples keep the exact task sheet used for acceptance, even after the next revision.
const physicalStages = ['功能样', '工程样', '小批试产', '量产确认']
function acceptanceStages(profile) {
  return profile ? [profile.stage, profile.pilot].filter(Boolean) : physicalStages
}
const initialStages = ['概念样', '外观样']
const sampleStages = [
    ...initialStages,
    ...physicalStages,
    ...Object.values(deliveryProfiles).flatMap(acceptanceStages),
    '内容试播',
  ],
  sampleResults = { pending: '待测试', pass: '通过', fail: '未通过' },
  specLabels = {
    title: '任务名称',
    user: '目标用户',
    scene: '使用场景',
    design: '设计与实现范围',
    constraints: '工程与成本约束',
    delivery: '交付物',
    owner: '负责人',
    deadline: '交付期限',
    reference: '需求依据与反证',
  }

function specDraft(m, r, t = {}) {
  const j = r && judge({ ...r, batches: [] })
  const d = autoDemand(t, r)
  const hypotheses = d.usable
  const test = nextExperiment(t, m, d)
  const reference = [j?.support, j?.against]
    .filter(Boolean)
    .map((e) => [e.id, reqTypes[e.kind], e.via, e.when].filter(Boolean).join(' · '))
    .join('\n')
  return {
    title: m.name,
    user: r?.user || m.user,
    scene: r?.scene || m.scene,
    design: m.plan,
    constraints: [r?.budget && '预算上限 ' + r.budget, r?.price && '报价 ' + r.price]
      .filter(Boolean)
      .join('，'),
    delivery: m.d.mock,
    owner: '',
    deadline: r?.deadline || '',
    reference: [
      reference,
      hypotheses.length && (d.fromPrior ? '前版参考 · 需重新验证' : '需求假设 · 保存时记录，验收前请复核'),
      ...hypotheses.map(s => [s.x.inferred && '从证据推测', s.title, s.status, s.refs, s.x.metric, s.x.guard].filter(Boolean).join(' · ')),
    ].filter(Boolean).join('\n').slice(0,4000),
    items: [{
      promise: r?.task || m.goal,
      metric: d.metric && !m.delivery?.trading ? [m.metric, d.metric].filter(Boolean).join('。另观察　').slice(0,4000) : m.metric,
      target: '',
      method: test ? [m.trial, '关联验证　' + test.method, test.threshold].filter(Boolean).join(' ').slice(0,4000) : m.trial,
    }],
    bom: [],
  }
}
function specCost(bom) {
  return bom.reduce((cents, row) => cents + row.qty * Math.round(row.price * 100), 0) / 100
}
function sampleVerdict(sample) {
  return sample.checks.some((v) => v.result === 'fail')
    ? 'fail'
    : sample.checks.every((v) => v.result === 'pass')
      ? 'pass'
      : 'pending'
}
function validSpecData(t) {
  if (t.spec === undefined && t.samples === undefined) return true
  const field = (x, required = true) =>
      typeof x === 'string' && x.length <= 4000 && (!required || !!x.trim()),
    id = (v) => typeof v === 'string' && /^[\w-]{5,64}$/.test(v),
    specs = new Map(),
    ids = new Set(),
    names = new Set()
  function validSheet(s) {
    if (
      !s ||
      !id(s.id) ||
      !Number.isSafeInteger(s.revision) ||
      s.revision < 1 ||
      !Object.keys(specLabels).every((k) =>
        field(s[k], ['title', 'user', 'scene', 'design', 'delivery'].includes(k)),
      ) ||
      !Array.isArray(s.items) ||
      !s.items.length ||
      s.items.length > 40 ||
      !s.items.every((v) => v && ['promise', 'metric', 'target', 'method'].every((k) => field(v[k]))) ||
      !Array.isArray(s.bom) ||
      s.bom.length > 100 ||
      !s.bom.every(
        (v) =>
          v &&
          field(v.part) &&
          Number.isInteger(v.qty) &&
          v.qty > 0 &&
          v.qty <= 10000 &&
          typeof v.price === 'string' &&
          /^\d{1,7}(\.\d{1,2})?$/.test(v.price),
      )
    )
      return false
    const serialized = JSON.stringify(s)
    if (specs.has(s.id)) return specs.get(s.id) === serialized
    specs.set(s.id, serialized)
    return true
  }
  if (!validSheet(t.spec)) return false
  if (t.samples === undefined) return true
  return (
    Array.isArray(t.samples) &&
    t.samples.every((s) => {
      if (
        !s ||
        !id(s.id) ||
        ids.has(s.id) ||
        !field(s.name) ||
        s.name.length > 240 ||
        names.has(s.name.trim()) ||
        !sampleStages.includes(s.stage) ||
        !field(s.change) ||
        (s.supplier !== undefined && !field(s.supplier, false)) ||
        !field(s.date) ||
        !/^\d{4}-\d\d-\d\d$/.test(s.date) ||
        !Number.isFinite(Date.parse(s.date)) ||
        new Date(s.date).toISOString().slice(0, 10) !== s.date ||
        s.date > new Date().toLocaleDateString('sv-SE') ||
        !validSheet(s.spec) ||
        s.spec.revision > t.spec.revision ||
        (s.spec.revision === t.spec.revision && s.spec.id !== t.spec.id) ||
        !Array.isArray(s.checks) ||
        s.checks.length !== s.spec.items.length ||
        !s.checks.every(
          (v) =>
            v &&
            typeof v.result === 'string' &&
            Object.hasOwn(sampleResults, v.result) &&
            field(v.actual, v.result !== 'pending'),
        ) ||
        !field(
          s.source,
          s.checks.some((v) => v.result !== 'pending'),
        ) ||
        !field(s.reason, sampleVerdict(s) === 'fail') ||
        !field(s.fix, sampleVerdict(s) === 'fail') ||
        (s.photo !== undefined &&
          (typeof s.photo !== 'string' ||
            s.photo.length > 100000 ||
            !/^data:image\/jpeg;base64,[\w+/]+=*$/.test(s.photo)))
      )
        return false
      ids.add(s.id)
      names.add(s.name.trim())
      return true
    })
  )
}
function specStatus(t) {
  const s = t.spec
  return s
    ? {
        label: '已定义',
        detail: '规格 V' + s.revision + ' · ' + s.items.length + ' 项验收标准',
        done: true,
        blocked: false,
      }
    : { label: '待定义', detail: '把用户承诺写成可测量的目标和验收方法。', done: false, blocked: false }
}
function latestSample(t) {
  return t?.samples?.findLast((x) => x.spec.id === t.spec?.id)
}
function sampleStatus(t, profile) {
  const s = latestSample(t)
  const initial = profile?.stage || '功能样'
  if (!s)
    return {
      nextStage: initial,
      label: t.samples?.length ? '待复测' : profile ? '待验证' : '待打样',
      done: false,
      blocked: false,
      detail: t.samples?.length
        ? '任务书有更新，请按规格 V' + t.spec.revision + ' 重新验收' + (profile?.stage || '样品') + '。'
        : profile
          ? '保存任务书后，登记' + profile.stage + '的实测结果。'
          : '保存任务书后，按样品版本记录测试结果。',
    }
  const result = sampleVerdict(s)
  const advance = profile?.pilot && s.stage === initial && result === 'pass'
  const nextStage = profile?.pilot && (advance || s.stage === profile.pilot) ? profile.pilot : initial
  return {
    nextStage,
    title: result === 'pending' && profile ? '补测' + s.stage + ' · ' + s.name : '',
    label: result === 'fail' ? '需整改' : sampleResults[result],
    detail:
      s.name +
      ' · ' +
      s.stage +
      ' · ' +
      (result === 'fail'
        ? s.fix
        : result === 'pass'
          ? advance
            ? '本版各项通过，请另登记' + profile.pilot + '并验收，再登记对应交易。'
            : '本版各项通过，试销与扩大交付仍需分别验证。'
          : '还有项目待验收，请在该版本的「记录测试」中补测。'),
    done: result === 'pass',
    blocked: result === 'fail',
  }
}
function specSheetLines(s, profile) {
  return [
    '### 研发任务书 · 规格 V' + s.revision,
    ...Object.entries(specLabels).map(([k, label]) => label + '　' + (s[k] || '待补充')),
    '#### 验收标准',
    ...s.items.map(
      (a, i) =>
        i +
        1 +
        '. ' +
        a.promise +
        '\n   指标　' +
        a.metric +
        '\n   达标条件　' +
        a.target +
        '\n   方法　' +
        a.method,
    ),
    ...s.bom.map(
      (v) => (profile ? '资源　' : '物料　') + v.part + ' × ' + v.qty + '　单价 ' + v.price + ' 元',
    ),
    s.bom.length
      ? (profile ? '每份预留资源小计　' : '每件物料小计　') +
        specCost(s.bom).toFixed(2) +
        ' 元，仅计所列项目。'
      : profile
        ? '未估算预留资源成本。'
        : '未估算物料成本。',
  ]
}
function specText(t, m) {
  if (!t.spec) return ''
  const seen = new Set([t.spec.id])
  return [
    '## 产品定义 · ' + m.name,
    ...specSheetLines(t.spec, m.delivery),
    m.delivery ? '### 试点版本与验收' : '### 样品版本与验收',
    sampleStatus(t, m.delivery).detail,
    ...(t.samples || []).flatMap((s) => {
      const prior = !seen.has(s.spec.id)
      seen.add(s.spec.id)
      return [
        ...(prior ? ['以下为历史规格，仅供核对。', ...specSheetLines(s.spec, m.delivery)] : []),
        '#### ' +
          s.name +
          ' · ' +
          s.stage +
          ' · ' +
          s.date +
          ' · 规格 V' +
          s.spec.revision +
          ' · ' +
          sampleResults[sampleVerdict(s)],
        '本版变化　' + s.change,
        s.supplier && '供应方反馈　' + s.supplier,
        ...s.checks.map(
          (v, i) =>
            i +
            1 +
            '. ' +
            s.spec.items[i].metric +
            ' · 实测 ' +
            (v.actual || '未测') +
            ' · ' +
            sampleResults[v.result],
        ),
        s.source && '记录来源　' + s.source,
        s.reason && '原因　' + s.reason,
        s.fix && '整改与复测　' + s.fix,
        s.photo && '![样品照片](' + s.photo + ')',
      ]
    }),
  ]
    .filter(Boolean)
    .join('\n\n')
}
function specButton(op, label, cls = 'outlined', id = '') {
  return `<button type="button" data-spec="${op}" data-sid="${safe(id)}" class="${cls}">${label}</button>`
}
function specPanel(t, m, r) {
  const s = t.spec || specDraft(m, r, t)
  return `<div class="rdHead"><div><h3>产品定义 · 研发任务书${t.spec ? ' V' + s.revision : '草稿'}</h3>
    <p>${safe(s.title)} · ${safe(s.user)}，${safe(s.scene)}</p></div>
    <div class="rdActions">${specButton('edit', t.spec ? '编辑任务书' : '制定验收标准', 'primary')}
    ${t.spec ? specButton('export', '导出任务书与验收 ↓') : ''}</div></div>
    <div class="rdSection specRead"><b>设计范围</b><p>${safe(s.design)}</p>
    <b>交付物</b><p>${safe(s.delivery)}</p>
    ${s.constraints ? '<b>约束</b><p>' + safe(s.constraints) + '</p>' : ''}
    ${s.reference ? '<b>需求依据与反证</b><p>' + safe(s.reference) + '</p>' : ''}
    ${t.spec ? '<p>负责人　' + safe(s.owner || '待分配') + '　交付期限　' + safe(s.deadline || '待定') + '</p>' : ''}</div>
    ${t.spec ? '<div class="rdActions">' + rdButton('supply', '按本版规格询价与试算 →') + '</div>' : ''}
    <div class="rdActions">${rdButton('technology', '查找技术与工艺 →')}${t.technology?.selected ? '<button type="button" class="linkbtn" data-tech-spec>带入已选技术路线</button>' : ''}</div>
    <div class="rdSection"><b>验收标准</b>
    ${s.items
      .map(
        (v, i) => `<div class="specCriterion"><b>${i + 1}. ${safe(v.promise)}</b>
      <p>${safe(v.metric)}　·　${safe(v.target || '请补充达标条件')}</p><div class="rdNote">${safe(v.method)}</div></div>`,
      )
      .join('')}
    </div>
    ${
      s.bom.length
        ? `<details class="rdSection"><summary>${m.delivery ? '每份预留资源小计' : '单件物料小计'} ¥${specCost(s.bom).toFixed(2)} · 仅含所列项目</summary>
      ${s.bom.map((v) => `<p>${safe(v.part)}　${v.qty} × ¥${safe(v.price)}</p>`).join('')}
      <p class="rdNote">核算成本时请另计未列出的支出。这里的估算不会替代实账。</p></details>`
        : ''
    }`
}
function samplePanel(t, m, r) {
  const title = m.delivery ? '试点版本与测试验收' : '样品版本与测试验收'
  if (!t.spec)
    return `<div class="rdHead"><div><h3>${title}</h3><p>先把「${safe(m.metric)}」写成可复测的验收标准，再登记测试版本。</p></div>
      <button type="button" class="primary" data-rd="spec">制定研发任务书</button></div>`
  const status = sampleStatus(t, m.delivery)
  return `<div class="rdHead"><div><h3>${title}</h3><p>${safe(status.detail)}</p></div>
    <div class="rdActions">${specButton('addSample', m.delivery ? '登记试点版本' : '登记新样品', 'primary')}${specButton('export', '导出验收记录 ↓')}</div></div>
    <p class="rdNote">按登记顺序，以当前规格的最新版本为准。验收由你根据实测结果判定，涉及安全与合规须另行核实。</p>
    ${[...(t.samples || [])]
      .reverse()
      .map((s) => {
        const current = s.spec.id === t.spec.id,
          linked = r?.batches?.some((b) => b.sampleId === s.id)
        return `<div class="rdSection specRead"><div class="rdRow"><b>${safe(s.name)} · ${sampleResults[sampleVerdict(s)]}</b>
        <div class="rdNote">${safe(s.stage)}　${s.date}　${current ? '' : '历史'}规格 V${s.spec.revision}</div></div>
        <p>${safe(s.change)}</p>
        ${s.supplier ? '<p>供应方反馈　' + safe(s.supplier) + '</p>' : ''}
        ${s.photo ? `<img class="specPhoto" src="${safe(s.photo)}" alt="样品照片">` : ''}
        ${s.checks.map((v, i) => `<p><b>${sampleResults[v.result]}</b>　${safe(s.spec.items[i].metric)} · 目标 ${safe(s.spec.items[i].target)} · 实测 ${safe(v.actual || '未测')}</p>`).join('')}
        ${s.reason || s.fix ? `<p>原因　${safe(s.reason || '待核实')}<br>整改与复测　${safe(s.fix || '待定')}</p>` : ''}
        <details><summary>测试来源与当时的任务书</summary><p>${safe(s.source || '尚未测试')}</p>
        <p>${safe(specSheetLines(s.spec, m.delivery).join('\n').replace(/^#+ /gm, ''))}</p></details>
        <div class="rdActions">${
          linked
            ? '<span class="rdNote">试销已引用，样品记录已锁定。</span>'
            : (current ? specButton('editSample', '记录测试', 'outlined', s.id) : '') +
              specButton('removeSample', '移除', 'linkbtn', s.id)
        }</div></div>`
      })
      .join('')}`
}

function specInput(name, label, value, hint = '', required = false, area = false) {
  const attrs = `name="${name}" maxlength="${name === 'name' ? 240 : 4000}" placeholder="${safe(hint)}"${required ? ' required' : ''}`
  return `<label>${label}${area ? `<textarea ${attrs} rows="2">${safe(value)}</textarea>` : `<input ${attrs} value="${safe(value)}">`}</label>`
}
function specItem(item = {}) {
  return `<fieldset class="specItem"><legend>验收项</legend>
    <div class="fields">${specInput('promise', '用户承诺', item.promise, '要给用户什么结果', true)}
      ${specInput('metric', '技术或体验指标', item.metric, '如操作时间（秒）', true)}</div>
    ${specInput('target', '达标条件', item.target, '写清阈值、单位和测试条件，如每次操作不超过 30 秒', true)}
    ${specInput('method', '测试方法', item.method, '对照、次数和操作步骤', true, true)}
    ${specButton('removeRow', '移除此项', 'linkbtn')}</fieldset>`
}
function specMaterial(row = {}) {
  return `<div class="specMaterial">
    ${specInput('part', deliveryProfile(brief) ? '资源 / 服务' : '物料 / 服务', row.part, '名称、用量口径或工序', true)}
    <label>用量（份）<input type="number" name="qty" min="1" max="10000" value="${row.qty ?? 1}" required></label>
    <label>单价（元）<input type="number" name="price" min="0" max="9999999.99" step="0.01" value="${safe(row.price)}" required></label>
    ${specButton('removeRow', '移除', 'linkbtn')}</div>`
}
function specFooter(label) {
  return `<div class="rdError" role="alert" id="specError"></div>
    <div class="rdActions"><button type="submit" class="primary">${label}</button>${labButton('cancel', '取消', 'outlined')}</div>`
}
async function saveSpecChanges(patch) {
  if (await savePlan({ draft: { ...temp, ...patch } })) return $('modal').close()
  $('specError').textContent = '没有写入。请检查浏览器存储空间或另一页面的更改，保留表单后重试。'
}
function technicalSheet(s, route, saved) {
  // A proposal is editable. It never updates the accepted sheet without confirmation.
  function append(text, value) {
    return !value || text.includes(value) ? text : [text, value].filter(Boolean).join('\n')
  }
  const line = '技术路线 · ' + route.name + '　' + route.design
  const design = append(s.design, line)
  const constraints = append(
    s.constraints,
    [route.resource && '研发资源 ' + route.resource, route.cost && '成本影响 ' + route.cost]
      .filter(Boolean)
      .join('　'),
  )
  const item = {
    promise: saved ? route.name : s.items[0].promise,
    metric: route.metric,
    target: route.target,
    method: route.method,
  }
  const same = s.items.some((x) => ['metric', 'target', 'method'].every((k) => x[k] === item[k]))
  const items = saved ? (same ? s.items : [...s.items, item]) : [item]
  if (items.length > 40 || design.length > 4000 || constraints.length > 4000) return null
  return { ...s, design, constraints, items }
}
function editSpecForm(route) {
  const profile = deliveryProfile(brief)
  const current = temp.spec || specDraft(model(brief, choice, temp), linkName(temp), temp)
  const s = route ? technicalSheet(current, route, !!temp.spec) : current
  if (!s) return toast('合并后会超出任务书容量。请先精简设计范围、约束或验收项。')
  modal(
    '产品定义 · 研发任务书',
    `<form class="rdForm rform" id="specForm">
    ${route ? '<p class="rdNote">已带入「' + safe(route.name) + '」的设计、资源和测试方法。请核对验收条件。保存前不修改原任务书。</p>' : ''}
    <small class="rdNote">${temp.spec ? '修改任务书会生成新规格，历史样品按原标准存档，需重新验收。' : '已带入当前方案与可用的需求依据。请核对草稿，为每项指标补充达标条件。'}</small>
    ${specInput('title', specLabels.title, s.title, '', true)}
    <div class="fields">${specInput('user', specLabels.user, s.user, '', true)}${specInput('scene', specLabels.scene, s.scene, '', true)}</div>
    ${specInput('reference', specLabels.reference, s.reference, '证据编号、用户行为和反例', false, true)}
    ${specInput('design', specLabels.design, s.design, '', true, true)}
    ${specInput('constraints', specLabels.constraints, s.constraints, profile ? '容量、人手、时间、预算或合规边界' : '材料、工艺、兼容性、预算或合规边界')}
    ${specInput('delivery', specLabels.delivery, s.delivery, '写明交付物及数量', true, true)}
    <div class="fields">${specInput('owner', specLabels.owner, s.owner)}${specInput('deadline', specLabels.deadline, s.deadline)}</div>
    <div id="specItems">${s.items.map(specItem).join('')}</div>
    <div class="rdActions">${specButton('addItem', '＋ 添加验收项')}</div>
    <div><b>${profile ? '每份预留资源' : '单件物料'}清单 · 选填</b><div class="rdNote">${profile ? '按' + profile.unit + '预留的资源填写。' + profile.cost : '仅估算列出的项目。零件、原料或服务按每份用量及对应报价填写。'}</div></div>
    <div id="specBom">${s.bom.map(specMaterial).join('')}</div>
    <div class="rdActions">${specButton('addMaterial', profile ? '＋ 添加资源' : '＋ 添加物料')}<output id="specSum"></output></div>
    ${specFooter('保存任务书')}</form>`,
  )
  const f = $('specForm')
  function materials() {
    return Array.from(f.querySelectorAll('.specMaterial'), (row) => ({
      part: row.querySelector('[name=part]').value.trim(),
      qty: row.querySelector('[name=qty]').valueAsNumber,
      price: row.querySelector('[name=price]').value,
    }))
  }
  function subtotal() {
    const rows = materials()
    $('specSum').textContent =
      rows.length && !f.querySelector('.specMaterial input:invalid')
        ? (profile ? '每份预留小计 ¥' : '单件小计 ¥') + specCost(rows).toFixed(2)
        : ''
  }
  subtotal()
  f.oninput = subtotal
  f.onclick = (e) => {
    const op = e.target.dataset.spec
    if (op === 'addItem' || op === 'addMaterial') {
      const item = op === 'addItem',
        node = $(item ? 'specItems' : 'specBom')
      if (node.children.length >= (item ? 40 : 100))
        return ($('specError').textContent = '已达到本表填写上限。')
      node.insertAdjacentHTML('beforeend', item ? specItem() : specMaterial())
      node.lastElementChild.querySelector('input').focus()
    }
    if (op === 'removeRow') e.target.parentElement.remove()
    subtotal()
  }
  f.onsubmit = (e) => {
    e.preventDefault()
    const data = new FormData(f)
    const next = {
      id: temp.spec?.id || crypto.randomUUID(),
      revision: temp.spec?.revision || 1,
      ...Object.fromEntries(Object.keys(specLabels).map((k) => [k, data.get(k).trim()])),
      items: Array.from(f.querySelectorAll('.specItem'), (row) =>
        Object.fromEntries(
          ['promise', 'metric', 'target', 'method'].map((k) => [
            k,
            row.querySelector('[name=' + k + ']').value.trim(),
          ]),
        ),
      ),
      bom: materials(),
    }
    if (temp.spec && JSON.stringify(next) !== JSON.stringify(temp.spec)) {
      next.id = crypto.randomUUID()
      next.revision++
    }
    if (!validSpecData({ ...temp, spec: next }))
      return ($('specError').textContent = '请补齐非空内容和验收项。数量用正整数，单价最多两位小数。')
    saveSpecChanges({ spec: next })
  }
}
// Keep one small offline preview per sample. Re-encoding strips embedded metadata.
async function samplePhoto(file) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024)
    throw Error()
  const image = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 480 / Math.max(image.width, image.height))
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  for (const quality of [0.76, 0.55, 0.35]) {
    const data = canvas.toDataURL('image/jpeg', quality)
    if (data.length <= 100000) return data
  }
  throw Error()
}
function editSampleForm(prev) {
  const spec = temp.spec,
    samples = temp.samples || []
  let number = samples.length + 1
  const profile = deliveryProfile(brief)
  const prefix = (profile ? '试点版本' : '样品') + ' '
  while (samples.some((s) => s.name === prefix + number)) number++
  const stage = prev?.stage || sampleStatus(temp, profile).nextStage
  const choices = [...new Set([...initialStages, ...acceptanceStages(profile), stage])]
  modal(
    (prev ? '记录测试' : profile ? '登记试点版本' : '登记新样品') + ' · 规格 V' + spec.revision,
    `<form id="sampleForm" class="rdForm rform">
    <div class="fields">${specInput('name', profile ? '测试名称或版本' : '样品名称或版本', prev?.name || prefix + number, '', true)}
      <label>阶段<select name="stage">${option(
        choices.map((v) => [v, v]),
        stage,
      )}</select></label>
      <label>登记日期<input type="date" required name="date" max="${dayR()}" value="${prev?.date || dayR()}"></label>
      ${specInput('source', '测试来源 / 报告编号', prev?.source, '登记结果时必填')}</div>
    ${specInput('change', '本版变化', prev?.change, '本次测试的内容及与前版的区别', true, true)}
    ${specInput('supplier', '供应方反馈 · 选填', prev?.supplier, '供应商、工艺限制、报价和交期')}
    ${profile?.pilot ? '<p class="rdNote">初步验收可用「' + profile.stage + '」。到实际交付阶段，请另登记「' + profile.pilot + '」及试行依据，用于 G5 评审。</p>' : ''}
    <label>${profile ? '试点照片或截图' : '样品照片'} · 选填<input type="file" name="photo" accept="image/jpeg,image/png,image/webp"></label>
    <small class="rdNote">保存时压缩为预览图，随任务书导出。原图请自行留存，文件不超过 10 MB。</small>
    ${prev?.photo ? '<label><input type="checkbox" name="removePhoto"> 移除旧照片</label>' : ''}
    <div class="rdNote">未测试的项目可以先留空。请按约定的达标条件逐项判定，新一轮复测请另登记版本。</div>
    ${spec.items
      .map(
        (item, i) => `<fieldset class="specCheck"><legend>${i + 1}. ${safe(item.promise)}</legend>
      <p>${safe(item.metric)} · ${safe(item.target)}</p><div class="rdNote">${safe(item.method)}</div>
      <div class="fields">
        ${specInput('actual', '实际结果', prev?.checks[i].actual, '记录实测值、单位与异常')}
        <label>验收结果<select name="result">${option(Object.entries(sampleResults), prev?.checks[i].result || 'pending')}</select></label>
      </div></fieldset>`,
      )
      .join('')}
    ${specInput('reason', '失败原因', prev?.reason, '未通过时请记录原因或待查问题')}
    ${specInput('fix', '整改与复测计划', prev?.fix, '未通过时请写明改动、责任人与复测安排', false, true)}
    ${specFooter(profile ? '保存版本与测试' : '保存样品与测试')}</form>`,
  )
  const f = $('sampleForm')
  f.onsubmit = async (e) => {
    e.preventDefault()
    const data = new FormData(f),
      v = (key) => data.get(key).trim(),
      error = $('specError')
    const actual = data.getAll('actual')
    const sample = {
      id: prev?.id || crypto.randomUUID(),
      spec,
      name: v('name'),
      stage: v('stage'),
      date: v('date'),
      change: v('change'),
      supplier: v('supplier'),
      source: v('source'),
      checks: data.getAll('result').map((result, i) => ({ result, actual: actual[i].trim() })),
      reason: v('reason'),
      fix: v('fix'),
    }
    if (samples.some((s) => s.id !== sample.id && s.name === sample.name))
      return (error.textContent = '该版本已存在，请换一个名称。')
    if (sample.checks.some((c) => c.result !== 'pending' && (!c.actual || !sample.source)))
      return (error.textContent = '已判定的项目需要填写实际结果和测试来源。')
    if (sampleVerdict(sample) === 'fail' && (!sample.reason || !sample.fix))
      return (error.textContent = '请补充失败原因和整改复测计划。')
    if (prev?.photo && !data.has('removePhoto')) sample.photo = prev.photo
    const file = data.get('photo')
    if (file?.name) {
      const submit = f.querySelector('[type=submit]')
      submit.disabled = true
      try {
        sample.photo = await samplePhoto(file)
      } catch {
        return (error.textContent = '照片无法读取，请选择 10 MB 以内的 JPG、PNG 或 WebP 图片。')
      } finally {
        submit.disabled = false
      }
      if (!f.isConnected || !$('modal').open || temp.spec !== spec) return
    }
    const next = prev ? samples.map((s) => (s.id === sample.id ? sample : s)) : [...samples, sample]
    if (!validSpecData({ ...temp, samples: next }))
      return (error.textContent = '请检查版本名称、日期和本版变化。')
    saveSpecChanges({ samples: next })
  }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-spec]')
  if (!b || b.disabled) return
  const op = b.dataset.spec
  if (op === 'edit') return editSpecForm()
  if (!temp.spec) return
  if (op === 'export')
    return downloadR(specText(temp, model(brief, choice, temp)), '研发任务书-V' + temp.spec.revision + '.md')
  if (op === 'addSample') return editSampleForm()
  const s = temp.samples?.find((v) => v.id === b.dataset.sid)
  if (!s || linkName(temp)?.batches?.some((batch) => batch.sampleId === s.id)) return
  if (op === 'editSample' && s.spec.id === temp.spec.id) editSampleForm(s)
  if (op === 'removeSample') {
    modal(
      '移除样品',
      `<p>确认移除「${safe(s.name)}」和对应测试记录？验收判断将按剩余样品重新计算。</p>
      <div class="rdError" role="alert" id="specError"></div><div class="rdActions">${specButton('confirmRemove', '确认移除', 'outlined', s.id)}${labButton('cancel', '取消', 'primary')}</div>`,
    )
  }
  if (op === 'confirmRemove') saveSpecChanges({ samples: temp.samples.filter((v) => v.id !== s.id) })
})
