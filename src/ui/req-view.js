const RKEY = 'category-room/req-1',
  sessionNonce = document.querySelector('meta[name="room-session"]')?.content,
  reqFields = {
    q: '产品或品类',
    title: '待验证方案',
    user: '目标用户',
    scene: '触发场景',
    task: '想完成的事',
    alt: '现有替代',
    pain: '遇到的问题与代价',
    plan: '首版设计',
    payer: '谁付钱、谁拍板',
    price: '价格与交换条件',
    decision: '要做的决定',
    deadline: '验证期限',
    budget: '成本上限',
    period: '统计周期',
    book: '数据出处与限制',
  },
  biases = {
    unknown: '未说明',
    regular: '正常条件',
    discount: '促销或补贴',
    friend: '熟人样本',
    founder: '创始人代操作',
    other: '其他限制',
  },
  regions = {
    cn: '中国内地',
    jp: '日本',
    kr: '韩国',
    us: '美国',
    gb: '英国',
    fr: '法国',
    de: '德国',
    hk: '中国香港',
    sg: '新加坡',
  }
const rbutton = (act, text, cls = 'outlined', key = '') =>
  '<button type="button" class="' +
  cls +
  '" data-r="' +
  act +
  '" data-rkey="' +
  safe(key) +
  (act === 'drop' ? '" data-version="' + safe(removalVersion(key)) : '') +
  '">' +
  text +
  '</button>'
function removalVersion(id) {
  // Removing a study also detaches every plan currently using it.
  const links = projects.filter((p) => p.temp.review === id)
    .map((p) => p.uid + ':' + projectShelf.version(p.uid)).sort()
  return [researchShelf.version(id), ...links].join(',')
}
const selectR = (id, opts, val, label) =>
  '<select id="' +
  id +
  '" aria-label="' +
  safe(label) +
  '">' +
  option(Object.entries(opts), val) +
  '</select>'
const dayR = () => new Date().toLocaleDateString('sv-SE')
const rlink = (url, text) =>
  /^https?:\/\/[^\s]+$/i.test(url || '')
    ? '<a href="' + safe(url) + '" target="_blank" rel="noopener noreferrer">' + safe(text) + ' ↗</a>'
    : ''
const sessionInfo = { ready: !!sessionNonce, model: '', reader: false }
async function requestR(path, data, timeout = 55000) {
  if (!sessionNonce) throw new Error('请从启动器打开本机版。')
  const response = await fetch(path, {
    method: 'POST',
    headers: {
      'X-Room': sessionNonce,
      'Content-Type': data instanceof Blob ? 'application/octet-stream' : 'application/json',
    },
    body: data instanceof Blob ? data : JSON.stringify(data),
    signal: AbortSignal.timeout(timeout),
  })
  const obj = await response.json()
  if (!response.ok) throw new Error(obj.error || '操作失败，未更改原记录。')
  return obj
}
function tellError(e) {
  if (e.name === 'TimeoutError') return '处理时间较长，稍后再试。'
  if (e.name === 'TypeError') return '本机连接已断开。请重新打开启动器并刷新页面。'
  return e.message
}
if (sessionNonce)
  fetch('/health')
    .then((res) => res.json())
    .then((x) => {
      Object.assign(sessionInfo, x)
      rconnect()
      if ($('routeRows')) renderRoutes()
    })
    .catch(() => {
      sessionInfo.ready = false
      rconnect()
    })
function rconnect() {
  const el = $('rState')
  if (!el) return
  el.textContent = !sessionInfo.ready
    ? '启用本机服务 ↗'
    : sessionInfo.model
      ? '本机模型可用'
      : '本机服务已连接'
  el.classList.toggle('connected', !!sessionInfo.model)
}
function connectionInfo() {
  modal(
    '本机 AI 与市场检索',
    '<div class="rhelp"><h3>' +
      safe(sessionInfo.model || '启动本机版') +
      '</h3>' +
      (!sessionInfo.model
        ? '<p>在 Mac 上双击与网页放在一起的「启动新芽.command」，浏览器会打开本机版。运行时保留终端窗口。</p><p><a class="primary" href="http://127.0.0.1:17361/#lab" target="_blank" rel="noopener noreferrer">打开已启动的本机版 ↗</a></p>'
        : '<p>分析时加载本地模型。空闲约 7 分钟后释放内存，下次会自动加载。</p>') +
      '<h3>数据怎样使用</h3><p>文件和访谈在本机读取。默认使用本机模型。若在「模型设置」中指定外部模型，确认后发送对应的研究背景、创新方法或勾选材料摘要，可能收费。模型可能误读，输出只供提出假设，不能改变证据分类和三项判断。</p><p>主动检索时，搜索词与市场会发给 Google 新闻、Bing 或 Apple。请勿在检索词中填写客户姓名或未发布方案。引用前应打开原文核对。</p><p>离线文件和本机网页的浏览器存储分开，可在「历史依据」下载与导入备份。备份含录入资料，请妥善保管。</p>' +
      '<h3>方法来源</h3><p>' +
      rlink('https://github.com/laixi969-coder/REQ', 'REQ 真需求决策闸门') +
      ' 依据梁宁《真需求》提炼。证据标记和实验规则由工具实现，不是书中原文。资料中的命令只当作待审查文本。</p></div>',
  )
}
const blankStudy = () => ({
  uid: Date.now().toString(36) + Math.random().toString(36).slice(3, 9),
  q: '',
  title: '',
  decision: '是否值得做下一版样品',
  stage: 'blind',
  kind: 'goods',
  cost: {},
  ev: [],
  cursor: 1,
  rev: 0,
})
function evidenceDraft(r) {
  return { ev: [...r.ev], cursor: r.cursor }
}
function entry(r, a) {
  const e = {
    id: 'E' + r.cursor++,
    kind: 'note',
    text: '',
    via: '',
    when: '',
    limit: '',
    url: '',
    bias: 'unknown',
    include: r.ev.filter((x) => x.include).length < 15,
    ...a,
  }
  r.ev.push(e)
  return e
}
function proofChanges(r, previous, text) {
  if (text === previous) return
  const draft = evidenceDraft(r)
  // Older studies lack the link. Only adopt a pristine copy of the previous note.
  let note = r.ev.find((e) => e.planNote)
  if (!note && previous) {
    const copies = r.ev.filter((e) => e.kind === 'note' && e.via === proofSource && e.text === previous &&
      !e.edit && !e.event && !e.when && !e.limit && !e.url && e.bias === 'unknown')
    if (copies.length === 1) note = copies[0]
  }
  if (!note && !text) return
  if (!note) entry(draft, { text, via: proofSource, planNote: true, include: false })
  else if (!text) draft.ev = draft.ev.filter((e) => e !== note)
  else draft.ev[draft.ev.indexOf(note)] = {
    ...note, text, planNote: true, edit: (note.edit || 0) + 1, include: false,
  }
  return draft
}

// The only independent simultaneous writes to a linked study are a stage
// selection and a plan note. Replay both against the original study to reject
// any additional change (including a correction to a cited observation).
function mergeStageAndNote(base, mine, saved, writingNote, previous) {
  const stage = writingNote ? saved : mine
  const note = writingNote ? mine : saved
  if (stage.stage === base.stage) return
  const changes = proofChanges(base, previous, note.ev.find((e) => e.planNote)?.text || '')
  const matches = (row, patch) => JSON.stringify(row) ===
    JSON.stringify(readStudy({ ...base, ...patch, rev: base.rev + 1, date: row.date }))
  if (!changes || !matches(stage, { stage: stage.stage }) || !matches(note, changes)) return
  return { ...note, stage: stage.stage, rev: base.rev + 2, date: mine.date }
}
function exampleMarket(r) {
  entry(r, {
    kind: 'market',
    text: '小久保在日本发布了架在手冲滤杯上的辅助杯，利用底部六孔分散水流。这个结构已有替代品。',
    via: 'KOKUBO · 产品发布稿',
    when: '2025-02-18',
    url: 'https://kokubopress.com/wp/wp-content/uploads/2025/02/20250218_KOKUBO_shower-drip.pdf',
    limit: '厂商的设计说明，无法证明挂耳袋适配性和办公室购买意愿。',
  })
  entry(r, {
    kind: 'market',
    text: '日本 Watts 页面列出同类辅助杯，采集时含税标价 110 日元。',
    via: 'Watts · 商品 366159',
    when: '2026-12-26',
    url: 'https://watts-online.jp/collections/kitchen-consumables/products/41844',
    limit: '查阅日期。单店标价，非销量或本方案目标售价。',
  })
  entry(r, {
    kind: 'market',
    text: '三条公开评论里，两条同时提到不用持续看守和杯体开裂。可分开验证减少看守与改善注水，并检查结构稳定性。',
    via: 'Watts · 滤杯辅助器买家评价',
    when: '2026-12-26',
    url: 'https://watts-online.jp/collections/kitchen-consumables/products/41844',
    limit: '查阅日期。小样本、自选评论、同一商品，不代表开裂率或本方案质量。',
  })
}
function approvedSignal(b) {
  const link = b.evidenceOrigin
  if ((linkName(temp) || priorStudy(temp)) && !link) return ''
  if (link && !rBank.some((r) => r.uid === link.uid && r.rev === link.rev)) return ''
  return b.signal || ''
}
function fromPlan(withExample = false) {
  const m = model(brief, choice, temp),
    r = {
      ...blankStudy(),
      q: brief.q,
      subject: brief.uncertain ? undefined : brief.t,
      title: m.name,
      scene: m.scene,
      task: m.goal,
      user: m.user,
      pain: m.pain,
      alt: m.old,
      plan: m.plan,
      method: choice,
      kind: brief.t === 'service' && publicService(brief.q,[m.plan,m.trial,brief.signal].join(' ')) ? 'public'
        : brief.t === 'solution' && enterpriseDelivery(brief.q, [m.plan, m.trial, temp.base?.plan, temp.base?.acceptance].join(' ')) ? 'business'
        : isConnectedDevice(brief.q, brief.t) ? 'rare'
        : isTradingPlatform(brief.q, brief.t) ? 'platform'
        : /订阅|包月|包年|按月付费|按年付费/.test(brief.q) ? 'subscription'
        : /按次|买断/.test(brief.q) || physicalTypes.includes(brief.t) ? 'goods' : 'undecided',
      trial: m.trial,
      original: true,
    }
  if (r.kind === 'public') r.aid = emptyAid(/购买服务|采购/.test(brief.q) ? 'purchase' : /捐赠|拨款/.test(brief.q) ? 'donation' : 'volunteer')
  if (r.kind === 'business') r.enterprise = enterpriseDefaults(temp.commercial?.index)
  if (isDeviceStudy(r)) {
    const mode = selectedRoute(temp)?.deviceMode || (/会员|订阅|包月|包年/.test(brief.q) ? 'bundle' : 'hardware')
    r.device = { mode, membership: '' }
  }
  if (r.kind === 'platform') {
    const q = brief.q.normalize('NFKC')
    const percent = q.match(/(?:^|[^\d.])(\d+(?:\.\d{1,2})?)\s*%/)
    const selected = selectedRoute(temp)?.billing
    const model = selected || (/订阅|包月|包年|会员|按[年月]付费/.test(q) ? 'subscription' :
      /广告/.test(q) ? 'ads' : /抽佣|收佣|佣金/.test(q) ? 'commission' : 'undecided')
    const role = model === 'ads' ? 'advertiser' : /买家付费/.test(q) ? 'buyer' : 'seller'
    const rate = Number(percent?.[1])
    // A forecast price is not an agreed commission rate.
    if (model !== 'commission' || (rate > 0 && rate <= 100))
      r.platform = readPlatformConfig({ model, role, shared: false, ...(model === 'commission' && { rate }) })
  }
  if (withExample && !temp.layers && choice === '10A' && brief.q === '咖啡' && !temp.name) {
    r.example = true
    exampleMarket(r)
  }

  if (!brief.evidenceOrigin && approvedSignal(brief))
    entry(r, { text: brief.signal, via: brief.source || '来自创新推演的输入' })
  if (m.proof) entry(r, { text: m.proof, via: proofSource, planNote: true, include: false })
  const v = temp.experiment
  if (v?.some((n) => n !== '')) {
    entry(r, {
      text: experimentStats(v, temp.experimentUnit).text,
      via: '方案 · 小试记录',
      limit: '请确认选择标准、交付条件、样本来源与时间。',
    })
    if (r.kind !== 'public' && temp.experimentUnit !== 'service') [r.cost.revenue, r.cost.variable, r.cost.fixed] = v.slice(4)
    r.stage = 'check'
  }
  return r
}
let rBank = [],
  study = null,
  rTab = 'records',
  rStored = true,
  webPool = [],
  searchState = {},
  rWorking = '',
  requestKey = 0,
  aiPending = null,
  aiError = '',
  aiNew = false
const researchShelf = recordStore(RKEY, readStudy)
rBank = researchShelf.rows
rStored = !researchShelf.damaged
let studyWarning = ''
// The dialog can export the committed snapshot while an out-of-date editor
// keeps its original baseline and unsaved drafts.
let historySnapshot
// Keep a plan and its linked study in one transaction. Reading the unchanged
// side also checks that the open editor still refers to the same revision.
let workspacePending
async function saveWorkspace({ plans, research, backup, linked = temp.review, priorId, removing, auto = false, proofOnly, publish }) {
  // Guard both sides of joint edits, reconciling only independent changes
  // to the stage and the linked note. A read-only side still checks the link.
  const planId = active
  const checkLink = !!((auto || proofOnly) && planId && linked && linked === temp.review)
  const previous = checkLink && research && projects.find((p) => p.uid === planId)?.temp.proof
  const merge = checkLink && research
    ? (base, mine, saved) => mergeStageAndNote(base, mine, saved, proofOnly, previous || '')
    : undefined
  // A research backup carries no plan links. Importing it must neither
  // resurrect an old link nor advance the baseline of an open plan editor.
  const edits = backup
    ? [researchShelf.edit(rBank, linked, { write: false, backup })]
    : [projectShelf.edit(plans || projects, planId, { write: !!plans, changesOnly: !!removing || (checkLink && !plans) }),
       researchShelf.edit(research || rBank, linked, { merge, dependency: priorId, write: !!research, changesOnly: !!removing || (checkLink && !research) })]
  document.documentElement?.setAttribute('data-saving', auto ? 'auto' : 'action')
  const operation = saveRecords(edits, (saved, studies) => {
    if (backup) return
    if (removing) {
      if (removing.study && saved.some((p) => p.temp.review === removing.study))
        throw Error('另一页面已关联此研究，请刷新后再移除。')
      return
    }
    if (linked && (
      !studies.some((r) => r.uid === linked) ||
      (checkLink && !saved.some((p) => p.uid === planId && p.temp.review === linked)) ||
      saved.filter((p) => p.temp.review === linked).length > 1
    )) throw Error('另一页面已更改研究关联，请刷新后再核对。')
  })
  workspacePending = operation
  const result = await operation
  if (workspacePending === operation) {
    workspacePending = null
    document.documentElement?.removeAttribute('data-saving')
  }
  if (plans) storageOK = !result.error
  if (research || backup) rStored = !result.error
  studyWarning = result.error || ''
  if (result.error) {
    publish?.(false)
    toast(result.error)
    return false
  }
  historySnapshot = backup?.needsRefresh ? result.rows[0] : null
  if (backup) {
    if (!backup.needsRefresh) rBank = result.rows[0]
    return true
  }
  ;[projects, rBank] = result.rows
  const counter = document.querySelector('.labtitle [data-lab=archive]')
  if (counter) counter.textContent = '我的方案　' + projects.length
  publish?.(true)
  return true
}
function revisedStudy(r, changes) {
  const next = { ...r, ...changes, rev: r.rev + 1, date: dayR() }
  // All ledger writes, including imports, revoke only the confirmation. Keep
  // the user's cost inputs so the difference can be reviewed before replacing.
  if (next.kind !== 'platform') delete next.platform
  if (next.kind === 'internal') delete next.device
  if (next.kind !== 'business') delete next.enterprise
  // Confirming a previously unspecified subscription does not alter its receipts.
  const serviceChanged = r.subject === 'service' && (
    (r.kind === 'public') !== (next.kind === 'public') ||
    serviceRule(r) !== serviceRule(next) ||
    (r.kind === 'business' && !!r.separateTeams !== !!next.separateTeams)
  )
  const policyChanged = serviceChanged ||
    ((r.enterprise || next.enterprise) && enterpriseRule(r) !== enterpriseRule(next)) ||
    deviceRule(r) !== deviceRule(next) ||
    ((r.kind === 'platform' || next.kind === 'platform') &&
      (r.kind !== next.kind || platformRule(r) !== platformRule(next) || r.platform?.shared !== next.platform?.shared))
  if (policyChanged || (changes.batches && saleBinding(r.batches || []) !== saleBinding(changes.batches))) {
    next.actual = false
    delete next.saleBinding
  }
  // A removed or edited excerpt may have been quoted in either summary.
  if (changes.ev && r.ev.some((e, i) => e !== next.ev[i])) {
    delete next.ai
    delete next.marketAI
  }
  if (next.ev.length > maxEvidence || next.cursor > maxEvidenceId + 1) {
    studyWarning = next.ev.length > maxEvidence
      ? '每份研究最多收录 ' + maxEvidence + ' 条材料，请减少选取或先整理旧记录。'
      : '本份研究的证据编号不足，请减少选取或另建研究。'
    toast(studyWarning)
    return null
  }
  return next
}
function withStudy(next) {
  return [next, ...rBank.filter((r) => r.uid !== next.uid)]
}
async function storeR(changes, auto = false) {
  const next = revisedStudy(study, changes)
  if (!next) return false
  const saved = await saveWorkspace({
    research: withStudy(next),
    auto,
    publish(ok) {
      if (ok) study = rBank.find((r) => r.uid === next.uid)
    },
  })
  if (!saved) return false
  aiError = ''
  if ($('rSaved')) $('rSaved').textContent = '已存本机'
  return true
}
// A failed analysis belongs only to its original evidence snapshot. It remains
// available for preview and explicit export, never for another transaction.
const analysisDrafts = new WeakMap()
function withDraftAnalyses(r) {
  const draft = analysisDrafts.get(r)
  return draft ? { ...r, ...draft } : r
}
function researchSaveLabel(r) {
  if (analysisDrafts.has(r)) return '分析未保存，请备份'
  return !rStored ? '请备份' : rBank.includes(r) ? '已存本机' : r.example ? '样例' : '未保存'
}
async function storeAnalysis(r, rev, key, result) {
  // Two analyses can finish together. Serialize their publication without
  // keeping a transaction open while waiting for either network request.
  while (workspacePending) await workspacePending
  if (study !== r || r.rev !== rev || !rBank.includes(r))
    throw Error('资料已更新，请重新分析。')
  const next = { ...r, [key]: { ...result, rev } }
  await saveWorkspace({
    research: withStudy(next),
    linked: r.uid,
    auto: true,
    publish(ok) {
      const draft = analysisDrafts.get(r) || {}
      if (ok) {
        // A second in-flight analysis still refers to the same evidence object.
        r[key] = next[key]
        rBank[rBank.indexOf(next)] = r
        delete draft[key]
      } else draft[key] = next[key]
      if (Object.keys(draft).length) analysisDrafts.set(r, draft)
      else analysisDrafts.delete(r)
      if (study === r && $('rSaved')) $('rSaved').textContent = researchSaveLabel(r)
    },
  })
}
function selectStudy(r) {
  study = r
  rTab = 'records'
  webPool = []
  searchState = {}
  requestKey++
  rWorking = ''
  aiNew = false
  aiError = ''
}
function openStudy() {
  $('req').hidden = false
  const r = study
  $('req').innerHTML =
    '<div class="rheading"><h2 id="rname">' +
    safe(r.title || r.q || '未命名') +
    '</h2><div class="rbuttons"><button type="button" class="rState" id="rState" data-r="connection">连接状态</button>' +
    rbutton('setup', '验证条件', 'linkbtn') +
    selectR('rStage', { blind: '想法盲测', check: '经营体检', quick: '快速判断' }, r.stage, '研究方式') +
    rbutton('tolab', '返回方案 ↓', 'outlined') +
    '</div></div>' +
    '<div class="rdesk"><aside class="rleft"><div class="rnav" id="rNav"></div><div id="rContent"></div></aside><article id="rDoc"></article></div>'
  let shownStage = r.stage
  $('rStage').onchange = async (e) => {
    while (workspacePending) await workspacePending
    if (!e.target.isConnected) return
    if (shownStage !== study.stage) toast('另一页面已修改研究方式，请核对后重新选择。')
    else await storeR({ stage: e.target.value }, true)
    shownStage = e.target.value = study.stage
    renderR()
  }
  rconnect()
  renderR()
}
function renderR() {
  if (!inResearch()) return
  $('rname').textContent = study.title || study.q || '未命名'
  $('rNav').innerHTML = Object.entries({
    records: '证据 ' + study.ev.length,
    relations: '需求关系',
    market: '市场检索',
    cost: '成本测算',
  })
    .map(([id, n]) => rbutton('tab', n, id === rTab ? 'on' : '', id))
    .join('')
  $('rContent').innerHTML = rTab === 'records' ? rRecords() : rTab === 'relations' ? relationPanel(study) : rTab === 'market' ? rMarket() : rCosts()
  rReport()
}
function rRecords() {
  const r = study,
    ev = r.ev
  return (
    '<div class="rrow">' +
    rbutton('add', '＋ 添加证据', 'primary') +
    rbutton('import', '导入资料', 'outlined') +
    '<small id="rSaved">' +
    researchSaveLabel(r) +
    '</small></div>' +
    '<div class="guideR">' +
    (ev.length ? 'AI 仅读取勾选摘录，最多 15 条，每条前 290 字。' : '') +
    '</div>' +
    (ev.length
      ? '<div class="evList">' +
        ev
          .map(
            (e) =>
              '<section id="rec-' +
              e.id +
              '" class="ecard" tabindex="-1"><div class="ehead"><label><input type="checkbox" data-use="' +
              e.id +
              '" ' +
              (e.include ? 'checked' : '') +
              '> ' +
              e.id +
              '　' +
              safe(reqTypes[e.kind]) +
              '</label>' +
              rbutton('evEdit', e.kind === 'note' ? '归类' : '编辑', 'linkbtn', e.id) +
              '</div>' +
              (e.url?.includes('20250218_KOKUBO_shower-drip.pdf')
                ? '<a class="coffee-photo" href="' +
                  kit.external.X1.url +
                  '" target="_blank" rel="noopener noreferrer">' +
                  refImage('X1') +
                  '<small>小久保 · 品牌实拍与图源 ↗</small></a>'
                : '') +
              '<p>' +
              safe(e.text.slice(0, 188)) +
              (e.text.length > 188 ? '…' : '') +
              '</p><small>' +
              safe([e.via, e.when, e.bias !== 'unknown' ? biases[e.bias] : ''].filter(Boolean).join(' · ')) +
              ' ' +
              rlink(e.url, '原文') +
              '</small>' +
              (e.event ? '<small>' + safe(decisionLine(e)) + '</small>' +
                rbutton('fromEvent', '从这次选择判断关系 →', 'linkbtn', e.id) : '') +
              (e.limit ? '<small>' + safe(e.limit) + '</small>' : '') +
              '</section>',
          )
          .join('') +
        '</div>'
      : '<div class="rBlank"><p>暂无记录</p>' + rbutton('tab', '查找竞品 →', 'linkbtn', 'market') + '</div>')
  )
}
function rCite(list, limit = 8) {
  return unique(list.map((e) => e.id))
    .slice(0, limit)
    .map((id) => rbutton('cite', id, 'cite', id))
    .join(' ')
}
function valueLook(r) {
  const s = [r.q, r.title, r.task, r.pain, r.plan, ...r.ev.map((e) => e.text.slice(0, 240))].join(' '),
    which = []
  if (/安心|安全感|不确定|担心|忘|害怕|出错/.test(s)) which.push('保障感可观察重复确认或回避行为是否改变。')
  if (/愉快|仪式|快乐|解压|治愈|情绪|陪伴|愉悦|放松|手办|兴趣|喜欢/.test(s))
    which.push('愉悦感可看无人提醒时是否仍自愿体验或保留。')
  if (/社交|身份|彰显|礼品|公开|展示|手办|礼物|送礼/.test(s))
    which.push('表达价值要问希望被谁看见，并区分购买人和使用人。')
  if (!which.length) which.push('对照旧办法的时间、返工与结果。若主张情绪价值，请让用户复现当时的行为。')
  return which.join('')
}
function rReport() {
  if (!inResearch()) return
  drawPlan()
  const r = study,
    j = projectJudgement(r, temp),
    demand = autoDemand(temp,r),
    v = r.stage === 'check',
    quick = r.stage === 'quick',
    cost = j.cost,
    proof = r.ev.filter((e) => e.kind === 'market'),
    base = r.ev.filter((e) => e.kind === 'note'),
    caveats = unique(r.ev.flatMap((e) => evidenceFlags(e.text))).slice(0, 5)
  const fullDetail =
    '<details class="rLayers"><summary>判断详情</summary>' +
    j.items.map((x, i) => '<p><b>' + reqStatus[i] + '</b>　' + safe(x.why) + '</p>').join('') +
    [
      ['价值', valueLook(r)],
      [
        '共识',
        (r.payer ? '填写的付款和决策方为「' + r.payer + '」。' : '付费、使用与决策角色尚未核对。') + j.alt,
      ],
      ['模式', reqPurposes[r.kind][1] + ' 核对谁负责获客、履约和售后，谁承担失败成本。'],
      ['求真', j.gap + ' 记录与预期相反的选择和退出原因。'],
    ]
      .map(([k, t]) => '<p><b>' + k + '</b>　' + safe(t) + '</p>')
      .join('') +
    '</details>'
  const st = (x, i) =>
    '<section class="' +
    (x.tag === '有反证' ? 'bad' : x.tag === '有支持' ? 'yes' : 'pending') +
    '"><b>' +
    reqStatus[i] +
    '</b><strong>' +
    x.tag +
    '</strong>' +
    rCite([...x.minus, ...x.plus]) +
    '</section>'
  const budget = '期限　' + (r.deadline || '待商定') + '　　 成本上限　' + (r.budget || '待商定')
  const support = j.support,
    counter = j.against
  const section = (title, txt) => '<div class="rsub"><h3>' + title + '</h3>' + txt + '</div>'
  $('rDoc').innerHTML =
    '<div class="rtop"><div><small>投入建议' +
    (r.example ? ' · 咖啡示例' : '') +
    '</small><h2>' +
    safe(j.resource) +
    '</h2></div>' +
    '</div><p class="rwhy">' +
    safe(j.why) +
    '</p><div class="judges">' +
    j.items.map(st).join('') +
    '</div>' +
    '<div class="rdActions">' +
    (r.kind === 'public'
      ? rdButton('sales', '公益服务台账 →') + rdButton('supply', '排班与经费 →')
      : '<button type="button" class="linkbtn" data-rd="sales">试销台账 · ' + (r.batches?.length || 0) + ' 批 →</button>') +
    '<button type="button" class="linkbtn" data-rd="spec">研发任务书 →</button></div>' +
    (r.kind === 'public' ? section('公益服务', '<p>'+aidModes[r.aid.mode]+' · 记录服务与经费，受益人可免费。</p>'+rbutton('setup','核实公益条件 →','linkbtn')) : '') +
    (r.kind === 'platform' ? section('平台交易', '<p>' + safe(platformTerms(r)) + '</p><p>' +
      safe(platformCoverage(scopedSales(r, temp).batches)) + '</p>' + rbutton('setup', '核对平台收费规则 →', 'linkbtn')) : '') +
    (r.enterprise ? section('企业交付', '<p>' + safe(enterpriseTerms(r)) + '</p>' +
      rbutton('setup', '核对合同条件 →', 'linkbtn')) : '') +
    (isDeviceStudy(r) ? section('设备与应用', '<p>' + safe(deviceTerms(r)) + '</p><p>' +
      safe(deviceCoverage(scopedSales(r, temp).batches || [])) + '</p>' + rbutton('setup', '核对设备收费规则 →', 'linkbtn')) : '') +
    (demand.states.length || demand.warning || demand.old ? section('需求关系 · 自动关联', '<p>' + safe(demandReading(demand)) + '</p>' +
      (demand.state ? '<p>' + safe(demand.state.method) + '</p>' : '') +
      (demand.old ? rCite([demand.old]) : demand.fromPrior ? rbutton('open', '查看前版依据 →', 'linkbtn', demand.source.uid) :
        rbutton('tab', '查看关系与反例 →', 'linkbtn', 'relations'))) : '') +
    (r.pyramid ? section('需求金字塔','<p>'+safe(pyramidSummary(r))+'</p>') : '') +
    (demand.revision?.text ? section('本版试销修订','<p>'+safe(demand.revision.text)+'</p>') : '') +
    (temp.comparison ? '<details class="rLayers"><summary>查看组合贡献与对照</summary>' +
      contributionPanel(temp, false) + '</details>' : '') +
    fullDetail +
    (sessionNonce ? pivotUI(r) : '') +
    '<div id="rai" aria-live="polite">' +
    aiPanel() +
    '</div>' +
    (sessionNonce ? marketUI(r) : '') +
    (r.kind !== 'public' && (cost.out.length || v)
      ? section(
          '经营边界',
          rMetrics(cost) +
            '<p class="smallr">' +
            safe(j.sales.confirmed && r.period && r.book ? '实账 · ' + r.book : '情景测算') +
            ' ' +
            rbutton('tab', '编辑测算 →', 'linkbtn', 'cost') +
            '</p>',
        )
      : '') +
    (quick
      ? ''
      : section(
          '支持与反证',
          '<p><b>支持</b>　' +
            (support
              ? safe(support.text.slice(0, 150)) + rCite([support])
              : j.sales.paid || j.sales.sold
                ? '见本版试销台账的付款与交付记录。'
                : '暂无行为记录') +
            '</p>' +
            '<p><b>反证</b>　' +
            (counter
              ? safe(counter.text.slice(0, 150)) + rCite([counter])
              : r.kind !== 'public' && cost.loss
                ? '按输入成本，继续按当前条件交付无法覆盖变动成本。'
                : '暂无记录') +
            '</p>' +
            '<p><b>替代解释</b>　' +
            safe(j.alt) +
            '</p>' +
            (proof.length
              ? '<p><b>外部市场</b>　' +
                proof.length +
                ' 条摘录，仅作参照。' +
                rCite(proof) +
                '</p>' +
                marketReadout(r)
              : '') +
            (base.length
              ? '<p class="unconfirmed">有 ' + base.length + ' 条待核实。' + rCite(base) + '</p>'
              : '') +
            caveats.map((t) => '<small class="rWarn">' + t + '</small>').join(''),
        )) +
    '<div class="rNext"><small>下一步</small><h3>' +
    safe(j.gap) +
    '</h3><p><b>对象</b>　' +
    safe(j.who) +
    '</p><p><b>动作</b>　' +
    safe(j.what) +
    '</p><p><b>指标</b>　' +
    safe(j.measure) +
    '</p><details><summary>继续与停止条件</summary><p><b>继续</b>　' +
    safe(j.goOn) +
    '</p><p><b>停止或修正</b>　' +
    safe(j.halt) +
    '</p></details><div class="exboundary">' +
    safe(budget) +
    ' ' +
    rbutton('setup', '补充约束', 'linkbtn') +
    '</div></div>' +
    '<div class="rfoot">' +
    rbutton('iterate', '推演下一版', 'primary') +
    rbutton('tolab', '返回方案 ↓') +
    rbutton('export', '导出报告 ↓', 'outlined') +
    '</div>'
  const ask = $('rDoc').querySelector('.askAI')
  if (ask) ask.disabled = !!aiPending
  if ($('rPivot')) $('rPivot').disabled = !!aiPending
}
function rMetrics(cost) {
  return cost.out.length
    ? '<div class="rMetrics">' +
        cost.out.map(([n, v]) => '<span><small>' + n + '</small><b>' + safe(v) + '</b></span>').join('') +
        '</div>'
    : ''
}
function rCosts() {
  const r = study
  if (r.kind === 'public') return aidReview(temp, r).notes.map(text => '<p>' + safe(text) + '</p>').join('') +
    rdButton('supply', '排班与经费 →') + rdButton('sales', '公益服务台账 →')
  const sales = salesEvidence(scopedSales(r, temp))
  return (
    '<div class="rdHead"><p class="guideR">单位为元，未知请留空。</p>' +
    rdButton('supply', deliveryProfile(brief) ? '容量与资金 →' : '供应链与资金 →') +
    '</div>' +
    (temp.spec?.bom.length
      ? '<p class="rdNote">任务书' +
        (deliveryProfile(brief) ? '每份预留资源' : '单件物料') +
        '小计 ¥' +
        specCost(temp.spec.bom).toFixed(2) +
        '。请分开核算预留支出和逐单履约费，实账按实际支出填写。</p>'
      : '') +
    (sales.risk ? '<p class="rdNote">' + safe(sales.risk) + '</p>' : '') +
    '<form id="rNumbers">' +
    '<label>统计周期<input maxlength="50" name="period" placeholder="如 2026 年 11 月" value="' +
    safe(r.period) +
    '"></label>' +
    '<div class="nGrid">' +
    Object.entries(reqNum)
      .map(
        ([k, n]) =>
          '<label>' +
          (r.enterprise && k === 'capacity' ? '每实施组每月站点上限' : n) +
          '<input type="number" step="' +
          (['orders', 'capacity', 'buyers'].includes(k) ? '1' : '0.01') +
          '" min="0" max="999999999" name="' +
          k +
          '" value="' +
          safe(r.cost[k]) +
          '"></label>',
      )
      .join('') +
    '</div>' +
    '<label>数据出处与限制<input name="book" maxlength="240" placeholder="例如对账单，剔除退款与内部单" value="' +
    safe(r.book) +
    '"></label><label class="checkR"><input type="checkbox" name="actual" ' +
    (sales.confirmed ? 'checked' : '') +
    '> 来自同一周期的实际经营记录</label><button type="submit" class="primary">更新判断</button></form>' +
    '<details class="rLayers"><summary>计算口径</summary><p>匹配试销时，使用净实收与变动成本的批次总额，单均金额仅展示。手工情景用单量乘每单贡献，再扣固定费用和获客费用。回本单量为两项费用之和除以正的单均贡献，向上取整。未填获客费用时另行标记。该结果未考虑其他未列项目。</p><p>获取一个新付费客户的成本为同渠道同期获客支出除以新增付费人数。现金缓冲为可用现金除以稳定的月净消耗，不适用于明显季节性业务。</p></details>'
  )
}
