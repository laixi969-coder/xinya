function ri(k, v, desc = '', rows = 0, alt = '') {
  const name = safe(alt || reqFields[k] || k)
  return (
    '<label>' +
    name +
    (rows
      ? '<textarea name="' +
        k +
        '" rows="' +
        rows +
        '" maxlength="1800" placeholder="' +
        safe(desc) +
        '">' +
        safe(v) +
        '</textarea>'
      : '<input name="' +
        k +
        '" maxlength="' +
        (k === 'q' ? 60 : 200) +
        '" placeholder="' +
        safe(desc) +
        '" value="' +
        safe(v) +
        '">') +
    '</label>'
  )
}
function setupR() {
  const s = study
  const marketplace = isTradingPlatform(s.q, s.subject)
  const device = isConnectedDevice(s.q, s.subject)
  const commission = marketplace && (selectedRoute(temp)?.billing === 'commission' || /收佣|佣金|抽佣/.test(s.q))
  const preset = s.platform || { model: commission ? 'commission' : 'undecided', role: 'seller' }
  const solution = s.subject === 'solution'
  const enterprise = solution && (s.enterprise || enterpriseDefaults(temp.commercial?.index))
  const integrated = solution && (s.enterprise || enterpriseDelivery(s.q, s.plan + s.trial))
  const kinds = Object.entries(reqPurposes).filter(([k]) => k === 'public' ? s.subject === 'service' : integrated ? ['business', 'internal'].includes(k) : device
    ? ['rare', 'goods', 'business', 'internal'].includes(k)
    : !marketplace || ['platform', 'internal'].includes(k))
  modal(
    '当前方案的验证条件',
    '<form id="setupR" class="rform"><small></small><div class="fields">' +
      ri('q', s.q, '必填，如便携牙膏') +
      ri('title', s.title, '例如出差三晚装') +
      '<label>交付与收费方式' +
      selectR(
        'rKind',
        Object.fromEntries(kinds.map(([k, a]) => [k, a[0]])),
        integrated && s.kind !== 'internal' ? 'business' : s.kind,
        '交付与收费方式',
      ) +
      '</label>' +
      (s.subject === 'service' ? aidTerms(s.aid || emptyAid()) +
        '<label id="serviceCapacity"><input type="checkbox" name="separateTeams" ' +
        (s.separateTeams ? 'checked' : '') + '>各渠道由独立队伍履约，单独核算容量</label>' : '') +
      ri('decision', s.decision) +
      ri('user', s.user, '谁遇到过这个问题') +
      ri('scene', s.scene, '具体时间和场所') +
      ri('task', s.task, '想获得什么结果') +
      ri('alt', s.alt, '已有做法，包括不做') +
      ri('pain', s.pain, '当前付出的时间、费用或承担的风险', 2) +
      ri('plan', s.plan, '先描述原型和购买方式', 2) +
      `<div id="platformTerms" style="grid-column:1/-1" hidden>
        <div class="fields">
          <label>平台收费方式<select name="platformModel">${option(Object.entries(platformModels), preset.model)}</select></label>
          <label>付款角色<select name="platformRole">${option(Object.entries(platformRoles), preset.role)}</select></label>
          <label>退款后净成交额的佣金比例（%）<input name="platformRate" type="number" min="0.01" max="100" step="0.01"
            value="${safe(preset.rate)}" placeholder="如 5 表示 5%"></label>
        </div>
        <label class="checkR"><input type="checkbox" name="platformShared" ${preset.shared ? 'checked' : ''}>各渠道共用同期交付上限（按收费订单计，含交付后退款）</label>
        <p class="rdNote">一个核账组只核对一种收费规则。切换付款方、收费方式或价格后须重新核账，原凭据和签字保留。免费侧另记供需、撮合和实际交接。</p>
      </div>` +
      (device ? `<div id="deviceTerms" style="grid-column:1/-1">
        <div class="fields"><label>设备收费范围<select name="deviceMode">${option([
          ['hardware', '硬件销售，基础应用免费'], ['bundle', '硬件销售＋应用会员订阅'],
        ], s.device?.mode || 'hardware')}</select></label>
        <label>会员付款方、价格与周期<input name="membership" maxlength="200" placeholder="如本人每月 19 元"
          value="${safe(s.device?.membership || '')}"></label></div>
        <p class="rdNote">购机与开通会员分批登记。核账用硬件交付，续费只看同客到期会员。更改付款方、价格或收费方式后，原账保留供复核。</p>
      </div>` : '') +
      (solution ? `<div id="enterpriseTerms" style="grid-column:1/-1"><div class="fields">
        <label>合同交付模式<select name="deliveryMode">${option(Object.entries(deliveryModes), enterprise.mode)}</select></label>
        <label>每站点报价（元）<input name="rate" type="number" min="0.01" max="999999999" step="0.01" value="${safe(enterprise.rate)}"></label>
        ${Object.entries(enterpriseFields).map(([k, label]) => ri(k, enterprise[k], '', 0, label)).join('')}</div>
        <small>确认使用者、采购与签收责任后再登记合同。变更角色、范围、价格或账期须重新核账，原凭证保留。</small></div>` : '') +
      ri('price', s.price, solution ? '报价说明、币种与包含的服务' : device ? '硬件每台价格与交付条件' : marketplace ? '如按净成交额收取 5% 佣金' : '如每盒 19 元，或无偿使用') +
      ri('payer', s.payer, '区分使用者、受益者和决策者') +
      ri('deadline', s.deadline, '如下一次出差前') +
      ri('budget', s.budget, '如不超过 300 元') +
      '</div>' +
      '<p class="rdError" role="alert"></p><div class="tools2"><button class="primary" type="submit">' +
      '保存条件' +
      '</button>' +
      rbutton('cancel', '取消') +
      '</div></form>',
  )
  const f = $('setupR')
  const { platformModel, platformRole, platformRate, platformShared } = f.elements
  function showTerms() {
    if (s.subject === 'service') {
      const on = $('rKind').value === 'public'
      $('aidTerms').hidden = !on
      $('serviceCapacity').hidden = $('rKind').value !== 'business'
      const {aidMode,aidRate} = f.elements
      aidRate.disabled = !on || !['purchase','mixed'].includes(aidMode.value)
      aidRate.parentElement.hidden = aidRate.disabled
      aidMode.onchange = showTerms
    }
    if (solution) $('enterpriseTerms').hidden = $('rKind').value !== 'business'
    if (device) {
      const { deviceMode, membership } = f.elements
      $('deviceTerms').hidden = $('rKind').value === 'internal'
      membership.disabled = $('deviceTerms').hidden || deviceMode.value !== 'bundle'
      membership.parentElement.hidden = membership.disabled
    }
    const on = $('rKind').value === 'platform'
    $('platformTerms').hidden = !on
    const commission = on && platformModel.value === 'commission'
    platformRate.parentElement.hidden = !commission
    platformRate.required = commission
    platformRate.disabled = !commission
    if (platformModel.value === 'ads') platformRole.value = 'advertiser'
    else if (platformRole.value === 'advertiser') platformRole.value = 'seller'
    for (const o of platformRole.options) o.disabled = (o.value === 'advertiser') !== (platformModel.value === 'ads')
  }
  $('rKind').onchange = platformModel.onchange = showTerms
  if (device) f.elements.deviceMode.onchange = showTerms
  showTerms()
  // Product identity and design belong to the plan. Changing them creates a new version.
  for (const key of ['q', 'title', 'plan', 'task']) f.elements[key].readOnly = true
  f.onsubmit = async (e) => {
    e.preventDefault()
    const changes = { kind: $('rKind').value }
    for (const k of ['decision', 'user', 'scene', 'alt', 'pain', 'price', 'payer', 'deadline', 'budget'])
      changes[k] = f.elements[k].value.trim()
    if (s.subject === 'service' && changes.kind === 'business')
      changes.separateTeams = f.elements.separateTeams.checked
    if (changes.kind === 'public') {
      const {aidMode,aidRate} = f.elements
      changes.aid = {...(s.aid || emptyAid()), mode:aidMode.value,rate:aidRate.disabled ? 0 : Number(aidRate.value)}
      if (!aidRule(changes)) return f.querySelector('.rdError').textContent='请填写受益人，非纯志愿模式还需付款方，按次采购应填写单价。'
    }
    if (solution && changes.kind === 'business') {
      changes.enterprise = readEnterprise({
        mode: f.elements.deliveryMode.value, rate: f.elements.rate.value ? f.elements.rate.valueAsNumber : '',
        ...Object.fromEntries(Object.keys(enterpriseFields).map(k => [k, f.elements[k].value.trim()])),
      })
    }
    if (device && changes.kind !== 'internal') {
      const mode = f.elements.deviceMode.value
      changes.device = { mode, membership: mode === 'bundle' ? f.elements.membership.value.trim() : '' }
    }
    if (changes.kind === 'platform') {
      const model = platformModel.value
      try {
        changes.platform = readPlatformConfig({
          model, role: platformRole.value, shared: platformShared.checked,
          ...(model === 'commission' && { rate: platformRate.valueAsNumber }),
        })
      } catch (error) {
        f.querySelector('.rdError').textContent = error.message
        return
      }
    }
    if (!(await storeR(changes))) return (f.querySelector('.rdError').textContent = studyWarning)
    $('modal').close()
    openStudy()
  }
}
function recordForm(id = '', source) {
  const existing = study.ev.find((x) => x.id === id),
    item = existing || source || { kind: 'note', when: '', via: '', text: '', bias: 'unknown' }
  modal(
    existing ? '核对证据 ' + id : '添加一条证据',
    '<form id="recordR" class="rform"><div class="fields"><label>记录性质' +
      selectR('eType', reqTypes, item.kind, '记录性质') +
      '</label><label>样本条件' +
      selectR('eBias', biases, item.bias || 'unknown', '样本条件') +
      '</label></div>' +
      '<p id="eHint" class="eHint"></p>' +
      ri('text', item.text, '描述发生过什么，保留反例，勿填写个人敏感信息。', 5, '实际观察或原话') +
      '<div class="fields">' +
      ri('via', item.via, '如售后记录、受访者编号或媒体名', 0, '来源') +
      ri('when', item.when, '标明发生或查阅时间', 0, '日期或观察窗口') +
      '</div>' +
      ri('limit', item.limit, '样本、分母、价格、所在市场及局限', 2, '样本与局限') +
      `<details class="choiceEvent" ${item.event ? 'open' : ''}>
        <summary>还原一次选择 · 角色、阶段和当时的备选（选填）</summary>
        <div class="fields"><label>谁做选择<input name="actor" maxlength="100" value="${safe(item.event?.actor)}" placeholder="如使用团队或采购"></label>
        <label>发生在哪一步<select name="step">${option([['','选择阶段'], ...Object.entries(decisionSteps)], item.event?.step)}</select></label></div>
        <label>当时看得见、买得到的选项及取舍<textarea name="options" maxlength="300" rows="2" placeholder="也可以延后、沿用旧办法或放弃。请注明价格、可得性和实际结果。">${safe(item.event?.options)}</textarea></label>
        <small>清空三项可取消标注。这些字段仅用于本地研究和导出。</small></details>` +
      ri('url', item.url, 'https://…', 0, '原文链接（选填）') +
      '<label class="checkR"><input type="checkbox" name="include" ' +
      ((existing ? item.include : study.ev.filter((a) => a.include).length < 15) ? 'checked' : '') +
      '> 供 AI 阅读摘要</label>' +
      '<div class="tools2"><button class="primary" type="submit">保存证据</button>' +
      rbutton('cancel', '取消') +
      (existing ? rbutton('remove', '移除', 'linkbtn', id) : '') +
      '</div></form>',
  )
  const f = $('recordR'),
    hint = () => {
      const k = $('eType').value
      const h = {
        note: '线索待核实，不改变任何一项证据结论。',
        market: '公开资料、竞品交易、其他产品的评价只作市场参照。',
        voice: '自述、喜爱、意愿、转述和注册数据只能帮助形成假设。',
        old: '目标用户已实际行动或付出代价，仅支持需求。',
        commit: '真实定金、试点资源等有成本的承诺，仍需验证履约。',
        use: '仅限目标用户主动使用本方案。免费试用未证明付费。',
        sale: '有本方案的实际成交记录，仍需核对交付、退款与折扣。',
        paid: '只记录按约交付并核对退款后的真实订单。',
        cycle: '这条自报记录只支持本次选择。要判断是否能扩大，请在试销台账逐批记录正常价交付。',
        noNeed: '目标场景里问题不成立的实际观察。没有资料不等于反证。',
        reject: '真实用户拒绝、弃用或退款。注明方案、价格与原因。',
        unsustainable: '当前交付能力、资金、利益或依赖确实构成障碍的记录。',
      }
      $('eHint').textContent = h[k]
      f.elements.limit.required = k === 'cycle'
      f.elements.when.required = k === 'cycle'
      f.elements.via.required = true
    }
  $('eType').onchange = hint
  hint()
  f.elements.text.required = true
  f.elements.url.maxLength = 2400
  f.onsubmit = async (e) => {
    e.preventDefault()
    const { actor, step, options, ...raw } = Object.fromEntries(new FormData(f))
    if (actor.trim() || step || options.trim()) {
      try {
        raw.event = readDecisionEvent({ actor, step, options })
      } catch {
        f.querySelector('.choiceEvent').open = true
        $('eHint').textContent = '请填齐角色、阶段和备选项，或将三项一起清空。'
        return
      }
    }
    for (const k of ['via', 'text', 'limit', 'when', 'url']) {
      raw[k] = raw[k].trim()
      if (f.elements[k].required && !raw[k]) {
        f.elements[k].focus()
        return
      }
    }
    if (raw.url && !rlink(raw.url, '链接')) {
      $('eHint').textContent = '请填写可打开的 http 或 https 链接。'
      return
    }
    const add = { ...raw, kind: $('eType').value, bias: $('eBias').value, include: !!raw.include }
    if (add.include && study.ev.filter((a) => a.include && a.id !== id).length >= 15) {
      $('eHint').textContent = '供 AI 阅读的材料上限为 15 条，请取消一条勾选。'
      return
    }
    if (add.kind === 'cycle' && add.bias !== 'regular') {
      $('eHint').textContent = '多批正常价复验需核实样本条件。如包含特殊样本，请归到单次付费交付。'
      return
    }
    if (!existing && duplicate(add)) {
      $('eHint').textContent = '这条材料已收录，可直接编辑。'
      return
    }
    const draft = evidenceDraft(study)
    if (existing) {
      const edited = { ...existing, ...add }
      if (!add.event) delete edited.event
      const changed = ['kind', 'text', 'via', 'when', 'limit', 'url', 'bias', 'event']
        .some(key => JSON.stringify(existing[key]) !== JSON.stringify(edited[key]))
      if (changed) {
        edited.edit = (existing.edit || 0) + 1
        delete edited.planNote
      }
      draft.ev[draft.ev.indexOf(existing)] = edited
    } else entry(draft, add)
    if (!(await storeR(draft))) return ($('eHint').textContent = studyWarning)
    $('modal').close()
    renderR()
  }
}
function duplicate(c) {
  return study.ev.some((a) => norm(a.text) === norm(c.text) && a.via === c.via)
}
const rSearchMap = { market: '新闻与公开网页', app: 'App Store 应用', review: 'App Store 评论' }
function rMarket() {
  const state = searchState
  return (
    '<div class="rrow">' +
    rbutton('addMarket', '＋ 录入竞品', 'outlined') +
    rdButton('landscape', '品类研究 →') +
    rbutton('import', '导入资料', 'linkbtn') +
    '</div>' +
    (sessionNonce ? '<button class="linkbtn" type="button" id="jumpMarket">查看市场分析 →</button>' : '') +
    '<form class="findR" id="searchR"><div>' +
    selectR('sMode', rSearchMap, state.mode || 'market', '检索来源') +
    selectR('sCountry', regions, state.country || 'cn', '市场') +
    '</div>' +
    '<div><input id="sTerm" required maxlength="100" aria-label="公开检索词" placeholder="关键词或 App ID" value="' +
    safe(state.q ?? study.q) +
    '"><button class="primary" type="submit" ' +
    (rWorking ? 'disabled' : '') +
    '>检索</button></div><small>仅发送检索词和区域。</small></form>' +
    '<div id="rHits">' +
    marketResults() +
    '</div>'
  )
}
function marketResults() {
  if (rWorking) return '<div role="status" class="rBlank">' + rWorking + '</div>'
  if (searchState.error)
    return (
      '<p class="eHint">' + safe(searchState.error) + '</p>' + rbutton('connection', '检索说明', 'linkbtn')
    )
  if (!searchState.ran) return ''
  const failed = searchState.warn,
    page = webPool.filter((x) => !searchState.bad || +x.rating <= 2),
    review = searchState.mode === 'review',
    count = webPool.filter((x) => x.rating && +x.rating <= 2).length
  const tips =
    review && webPool.length
      ? '<div class="eHint">' +
        safe(searchState.app || searchState.q) +
        ' · 收到 ' +
        webPool.length +
        ' 条评论，含 ' +
        count +
        ' 条一至二星。仅为本次抓取样本。' +
        rbutton('bad', searchState.bad ? '显示全部' : '只看低星', 'linkbtn') +
        '</div>'
      : ''
  return (
    tips +
    '<div class="msummary">' +
    safe(failed || '') +
    ' ' +
    page.length +
    ' 条 · ' +
    safe(searchState.date || '') +
    (review ? rbutton('backapps', '返回应用', 'linkbtn') : '') +
    '</div>' +
    (page.length
      ? '<div class="evList rHitsList">' +
        page
          .map(
            (it) =>
              '<section class="ecard"><b>' +
              safe(it.title) +
              '</b>' +
              (it.body ? '<p>' + safe(it.body.slice(0, 280)) + '</p>' : '') +
              '<small>' +
              safe([it.via, it.when].filter(Boolean).join(' · ')) +
              ' ' +
              rlink(it.link, '原文') +
              '</small><div class="rrow">' +
              (it.kind === 'app' ? rbutton('reviews', '看近期评论', 'linkbtn', webPool.indexOf(it)) : '') +
              rbutton(
                'take',
                duplicate(asLead(it)) ? '已收录' : '＋ 收为市场线索',
                'linkbtn',
                webPool.indexOf(it),
              ) +
              '</div></section>',
          )
          .join('') +
        '</div>'
      : '<div class="rBlank">暂无结果，请换个关键词。</div>')
  )
}
function asLead(it) {
  return {
    kind: 'market',
    bias: 'unknown',
    url: it.link,
    when: it.when || searchState.date,
    via: [it.via || '公开检索', searchState.app].filter(Boolean).join(' · ').slice(0, 200),
    limit:
      regions[searchState.country] +
      '检索 · ' +
      searchState.date +
      ' 查阅 · ' +
      (it.kind === 'review' ? '外部应用评论，非本方案交易。' : '仅据搜索摘要或公开介绍，原文与口径待核实。'),
    text: [it.title, it.body].filter(Boolean).join('。').slice(0, 1600),
  }
}
async function queryMarket(q, country, mode, app = '') {
  if (!sessionNonce) {
    connectionInfo()
    return
  }
  if (!q.trim()) return
  const now = ++requestKey,
    prev = mode === 'review' && searchState.mode === 'app' ? searchState.q : searchState.prev
  searchState = { q: q.trim(), country, mode, app, prev }
  webPool = []
  rWorking = '正在查找公开资料…'
  renderR()
  try {
    const res = await requestR('/search', { q, region: country, mode })
    if (now !== requestKey) return
    searchState.ran = true
    searchState.date = res.checked
    searchState.warn = res.offline?.length
      ? '未连接 ' +
        res.offline
          .map((k) => ({ news: 'Google 新闻', web: 'Bing', app: 'App Store', review: 'App Store 评论' })[k])
          .join('、') +
        '。'
      : ''
    webPool = res.items || []
  } catch (e) {
    if (now === requestKey) searchState.error = tellError(e)
  } finally {
    if (now === requestKey) {
      rWorking = ''
      if (rTab === 'market') renderR()
    }
  }
}
const rModelNote = 'AI 假设 · 待核实'
function aiPanel() {
  const draft = analysisDrafts.get(study)?.ai
  const a = draft || study.ai
  if (aiPending === study.uid) return '<div class="reading" role="status">正在分析…</div>'
  if (aiError) return '<p class="eHint">' + safe(aiError) + '</p>'
  if (!a) return ''
  const stale = a.rev !== study.rev
  return (
    '<details class="rAi" ' +
    (aiNew || stale ? 'open' : '') +
    '><summary>AI 研究建议　<small>' +
    (stale ? '资料已变，请重新分析' : '待验证') +
    '</small></summary>' +
    (stale
      ? '<p>原有建议已过期。请按当前证据重新生成。</p>'
      : '<small>' +
        safe(a.model) +
        ' · ' +
        rModelNote +
        '</small>' +
        (a.anchor && study.ev.some((e) => e.id === a.anchor)
          ? '<p><b>优先核对</b>　' +
            rCite(study.ev.filter((e) => e.id === a.anchor)) +
            safe(study.ev.find((e) => e.id === a.anchor).text.slice(0, 90)) +
            '</p>'
          : '') +
        (a.axis
          ? '<p><b>对照方法</b>　' +
            safe(a.axis + ' ' + byid.get(a.axis).tag + ' · ' + byid.get(a.axis).brand) +
            '</p>'
          : '') +
        a.texts.map((t, i) => '<p><b>' + reqAIKeys[i] + '</b>　' + safe(t) + '</p>').join('') +
        '<p><b>阅读范围</b>　' +
        (a.used.length ? rCite(study.ev.filter((e) => a.used.includes(e.id))) : '仅方案背景，无一手证据') +
        '</p>' +
        (draft ? '<p>分析未保存，请导出报告。</p>' : rbutton('adopt', '采用为新版 →', 'outlined'))) +
    '</details>'
  )
}
async function doAI() {
  if (!sessionNonce) {
    connectionInfo()
    return
  }
  if (aiPending) return
  const r = study,
    id = r.uid,
    rev = r.rev,
    material = r.ev.filter((e) => e.include).slice(0, 15),
    b = judge({ ...r, ev: material, batches: [] })
  const pivot = pivotFor(r),
    variable = pivotPlan(r, pivot)
  const inferred = researchBrief(r)
  const ctx = {
    产品: r.q,
    设计对象: designObject(inferred),
    人群假设: r.user || inferred.vals[0],
    场景假设: r.scene || inferred.vals[1],
    任务假设: r.task || inferred.vals[2],
    初始问题假设: r.pain,
    替代: r.alt,
    待对照的旧提案: r.title || r.plan?.slice(0, 45),
    价格: r.price,
    付费角色: r.payer,
    决策: r.decision,
    交付与收费方式: isDeviceStudy(r) ? deviceTerms(r) : r.kind === 'platform' ? platformTerms(r) : reqPurposes[r.kind][0],
    需要核实: b.gap,
    指定的创新方法: methodTag(inferred, pivot),
    优先采用的设计思路: variable.what,
    判断边界: b.items.map((x, i) => reqStatus[i] + x.tag).join('，'),
  }
  aiPending = id
  aiError = ''
  rReport()
  try {
    const res = await textRun(
      'need',
      '/analyze',
      {
        ctx,
        evidence: material.map((e) => ({
          id: e.id,
          type: reqTypes[e.kind],
          text: e.text.slice(0, 290),
          sample: [e.via, e.when, e.limit].join(' ').slice(0, 65),
        })),
      },
      150000,
    )
    await storeAnalysis(r, rev, 'ai', { ...res, axis: pivot.id })
    aiNew = true
  } catch (e) {
    if (study?.uid === id) aiError = tellError(e)
  } finally {
    aiPending = null
    rReport()
  }
}

function researchBrief(r) {
  const b = projects.find((x) => x.temp.review === r.uid)?.brief || emptyBrief(r.q, r.subject)
  return { ...b, vals: [...b.vals] }
}
function pivotFor(r) {
  const fallback = {
    food: '07D',
    care: '09E',
    house: '07D',
    app: '05C',
    wear: '02C',
    venue: '13D',
    pet: '07E',
    device: '10A',
    service: '16D',
    other: '02A',
  }
  const d = researchBrief(r),
    method = r.pivot || fallback[d.t] || routes[d.t].split(' ')[0]
  return byid.get(method === r.method && !r.pivot ? routes[d.t].split(' ').find((x) => x !== method) : method)
}
function pivotUI(r) {
  const cur = pivotFor(r)
  return (
    routeChip('need') +
    '<div class="rpivot"><div><label>AI 推演角度' +
    selectR(
      'rPivot',
      Object.fromEntries(full.map((x) => [x.id, x.id + '　' + x.tag + ' · ' + safe(x.brand)])),
      cur.id,
      '选择一个推演角度',
    ) +
    '</label>' +
    rbutton('ask', aiPending ? '分析中…' : r.ai ? '重新分析' : 'AI 分析', 'primary askAI') +
    '</div></div>'
  )
}
function pivotPlan(r, x) {
  const d = researchBrief(r)
  ;[r.user, r.scene, r.task, r.pain, r.alt].forEach((v, i) => {
    if (v) d.vals[i] = v
  })
  return design({ ...d, custom: true }, x.id)
}
function marketSignals(r) {
  const rows = r.ev.filter((e) => e.kind === 'market')
  if (!rows.length) return []
  const price = rows.filter((e) =>
    /[¥￥$₩€]\s*[\d,.]+|[\d,.]+\s*(?:元|日元|美元|韩元|欧元|港币|円|원|USD|JPY)/i.test(e.text),
  )
  const rejected = /(?:未|不|没有|拒绝|放弃|停止|取消|不再|不会|没再|不想|不愿)(?:再|有|考虑|继续|打算|想|愿意)?\s*(?:复购|续约|多次购买|再次购买|重复购买|回购|转介绍)|(?:no|not|never|won.t)\s+(?:repurchas|buy again)/i
  const friction = rows.filter(
    (e) =>
      /坏了|开裂|太贵|麻烦|不方便|卡住|异味|退货|退款|投诉|差评|放弃|一星|两星|broken|refund|expensive|doesn.t work|crack|불편|壊れ|面倒/i.test(
        e.text,
      ) || rejected.test(e.text) || /· [12] 星/.test(e.via),
  )
  const repeat = rows.filter((e) => !rejected.test(e.text) &&
    /复购|续约|多次购买|再次购买|重复购买|转介绍|买了第二|回购|repurchas|bought again|リピート|재구매/i.test(
      e.text,
    ),
  )
  return [
    [
      '金额线索',
      price,
      price.length
        ? '核对币种、时点、份量与到手价。金额可能是销售额或费用。'
        : '还缺可比规格的到手价，先核对同一市场的替代方案。',
    ],
    [
      '使用阻力',
      friction,
      friction.length
        ? '追查不满是否导致退货或更换，留意同一来源的重复摘录。'
        : '还缺失败记录，优先找退货原因、差评或放弃的场景。',
    ],
    [
      '持续选择',
      repeat,
      repeat.length
        ? '核对是否为同批用户的正常价选择，排除促销、赠送和转述。'
        : '单次热度无法说明持续选择，可回访下一次购买或转介绍。',
    ],
  ]
}
function marketReadout(r) {
  const rows = marketSignals(r)
  if (!rows.length) return ''
  return (
    '<details class="rLayers rmarketNotes"><summary>市场资料找到了什么</summary><small>按文字和星级筛出待核对片段，同一片段可能重复出现。未做销量、份额或需求规模估计。</small>' +
    rows.map(([n, a, t]) => '<p><b>' + n + '</b>　' + rCite(a) + safe(t) + '</p>').join('') +
    rbutton('tab', '补充市场线索 →', 'linkbtn', 'market') +
    '</details>'
  )
}
