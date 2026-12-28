const marketLabels = ['竞品与渠道对照', '需求假设', '其他解释', '下一步核实'],
  ideaLabels = ['方案名', '品类机会', '设计方案', '验证实验']
let marketWork = null,
  ideaWork = null,
  ideaResult = null
function marketInputs(r) {
  return r.ev.filter((e) => e.include && e.kind === 'market').slice(0, 15)
}
function aiParagraphs(a, labels) {
  return a.texts.map((x, i) => `<p><b>${labels[i]}</b>　${safe(x)}</p>`).join('')
}
function anchorExcerpt(r, id) {
  const e = r.ev.find((x) => x.id === id)
  return (
    '<div class="focusQuote"><strong>材料摘录</strong> ' +
    rCite([e]) +
    '<p>' +
    safe(e.text.slice(0, 290)) +
    '</p><small>' +
    safe([e.via, e.when, e.limit].filter(Boolean).join(' · ')) +
    '</small></div><b>模型推测与核实建议</b>'
  )
}
function marketUI(r) {
  const draft = analysisDrafts.get(r)?.marketAI,
    a = draft || r.marketAI,
    count = marketInputs(r).length,
    busy = marketWork?.uid === r.uid
  return `<section class="modelRead" id="marketRead"><div class="sline">${routeChip('market')}<button class="outlined" id="runMarket" type="button" ${busy ? 'disabled' : ''}>${busy ? '分析中…' : a ? '重新分析市场' : 'AI 市场分析'}</button></div>
 <small>${count ? '已选 ' + count + ' 条市场摘录' : '未选摘录，仅生成假设。'}</small>
 ${draft ? '<p>分析未保存，请导出报告。</p>' : ''}
 ${busy ? '<p>正在比较替代品与渠道…</p>' : marketWork?.error && marketWork.id === r.uid ? `<p>${safe(marketWork.error)}</p>` : ''}
 ${!a ? '' : a.rev !== r.rev ? '<p>资料已变，请重新分析市场。</p>' : `<details open><summary>${a.used.length ? '市场解读 · 待核查' : '调研假设 · 无市场依据'}</summary><small>${safe(a.model)}</small>${a.anchor ? anchorExcerpt(r, a.anchor) : ''}${aiParagraphs(a, marketLabels)}${a.used.length ? '<p>阅读材料 ' + rCite(r.ev.filter((e) => a.used.includes(e.id))) + '</p>' : ''}</details>`}</section>`
}
async function analyzeMarket() {
  const r = study,
    rev = r.rev
  if (marketWork?.uid) return toast('当前有市场分析正在进行')
  marketWork = { uid: r.uid }
  rReport()
  try {
    const result = await textRun('market', '/market', {
      ctx: {
        品类: r.q,
        设计对象: designObject(researchBrief(r)),
        方案: r.title,
        人群: r.user,
        场景: r.scene,
        任务: r.task,
        替代: r.alt,
        价格: r.price,
      },
      evidence: marketInputs(r).map((e) => ({
        id: e.id,
        text: e.text.slice(0, 290),
        sample: [e.via, e.when, e.limit].join(' ').slice(0, 130),
      })),
    })
    await storeAnalysis(r, rev, 'marketAI', result)
    marketWork = null
  } catch (e) {
    marketWork = study?.uid === r.uid ? { id: r.uid, error: tellError(e) } : null
  } finally {
    rReport()
  }
}
function ideaData() {
  const m = model(brief, choice, temp)
  return {
    品类: brief.q,
    设计对象: designObject(brief),
    用户: m.user,
    时刻: m.scene,
    目标: m.goal,
    障碍: m.pain,
    现有替代: m.old,
    已有设计: m.name + ' · ' + m.plan,
    参考案例: m.methods.map((x) => x.brand + ' · ' + x.product).join(' / '),
    创新方法: methodLine(m.methods, brief),
    案例做法: m.methods.map((x) => x.id + ' ' + x.way).join(' / '),
    用户观察: linkName(temp) ? '' : approvedSignal(brief),
    销售渠道: m.channel,
    ...innovationBasis(),
  }
}
function ideaKey() {
  return JSON.stringify([
    active,
    choice,
    temp.review,
    temp.originStudy,
    temp.comparison,
    linkName(temp)?.rev,
    priorStudy(temp)?.rev,
    ideaData(),
  ])
}
function innovationUI() {
  const id = ideaKey(),
    a = ideaResult?.id === id ? ideaResult : null
  return `<section class="modelRead" id="ideaRead"><div class="sline">${routeChip('idea')}<button type="button" id="runIdea" class="outlined" ${ideaWork ? 'disabled' : ''}>${ideaWork ? '推演中…' : a ? '换一个方向' : temp.layers ? 'AI 融合推演' : 'AI 推演新版'}</button></div>
 ${a?.error ? `<p>${safe(a.error)}</p>` : a ? `<small>待验证 · ${safe(a.model)}</small>${aiParagraphs(a, ideaLabels)}<button type="button" class="primary" id="useIdea">采用为新版</button>` : ''}</section>`
}
async function generateIdea() {
  if (ideaWork) return
  if (temp.layers && mixBlocked(currentNeed())) return toast('请先核对需求与组合对照')
  const ctx = ideaData(),
    id = ideaKey()
  ideaWork = id
  renderIdea()
  try {
    const layers = temp.layers?.map((id) => ({ id, action: layerAction(brief, id, temp.moves) }))
    const result = await textRun('idea', '/innovate', { ctx, layers })
    if (ideaKey() !== id) return
    if (temp.layers) {
      result.texts[3] = mixTrial(temp.base, brief, [choice, ...temp.layers])
      // The local bridge appends one labelled line per additional method.
      // Carry the actual model proposals into tests, not the generic suggestions.
      const lines = result.texts[2].split('\n').slice(-temp.layers.length)
      if (temp.layers.every((code, i) => lines[i]?.startsWith(code + ' · ') && lines[i].slice(6).trim()))
        result.moves = Object.fromEntries(temp.layers.map((code, i) => [code, lines[i].slice(6).trim()]))
    }
    ideaResult = { ...result, id }
  } catch (e) {
    ideaResult = { error: tellError(e), id }
  } finally {
    ideaWork = null
    renderIdea()
  }
}
function renderIdea() {
  if (view === 'lab' && $('ideaRead')) $('ideaRead').outerHTML = innovationUI()
}
document.addEventListener('click', async (e) => {
  if (e.target.id === 'runMarket') analyzeMarket()
  if (e.target.id === 'jumpMarket') $('marketRead')?.scrollIntoView({ block: 'center' })
  if (e.target.id === 'runIdea') generateIdea()
  if (e.target.id === 'useIdea' && ideaResult?.id === ideaKey()) {
    if (temp.layers && mixBlocked(currentNeed())) return toast('请先核对需求与组合对照')
    const [name, opp, plan, trial] = ideaResult.texts,
      goal = model(brief, choice, temp).goal
    if (!(await savePlan())) return
    temp = {
      ...(temp.layers
        ? {
            ...(temp.alternative && { alternative: true }),
            layers: temp.layers,
            moves: ideaResult.moves || temp.moves,
            gap: temp.gap,
            ...(temp.gapEdited && { gapEdited: true }),
            base: temp.base,
            screening: currentNeed().label,
          }
        : {}),
      name,
      opp,
      plan,
      trial,
      goal,
      aiDraft: true,
      ...priorReference(brief.q),
      ...projectBranch(temp, active),
      ideaModel: ideaResult.model,
    }
    active = ''
    demo = false
    ideaResult = null
    labStart()
    savePlan()
    $('plan').scrollIntoView({ block: 'start' })
  }
})
const sampleScene = '__SCENE__'
function sampleFor(p) {
  if (
    brief.t === 'venue' &&
    (brief.q === '零食超市' || brief.q === '生鲜超市') &&
    choice === '09D' &&
    !brief.custom &&
    !temp.layers &&
    !temp.plan &&
    !temp.name &&
    !temp.goal &&
    !temp.scene &&
    p.form === 'venue' &&
    !p.customPrompt &&
    p.style === defaultPack().style &&
    p.prompt === packPrompt(defaultPack())
  ) {
    if (brief.q === '生鲜超市')
      return p.prompt === '__FRESH_PROMPT__'
        ? { image: '__FRESH__', name: '巷口集', file: '巷口集-生鲜超市空间品牌主图.webp', featured: true }
        : null
    return { image: '__STORE__', name: '巷口集', file: '巷口集-零食超市双动线.webp' }
  }
  if (
    demo &&
    !temp.layers &&
    !temp.plan &&
    !temp.name &&
    choice === '10A' &&
    brief.q === '咖啡' &&
    p.name === '匀滴' &&
    p.form === 'box' &&
    p.style === 'rings' &&
    p.ink === 0 &&
    ['shelf', 'auto'].includes(p.photo) &&
    !p.customPrompt &&
    !p.location &&
    p.label === '挂耳分水桥' &&
    p.sub === '挂耳咖啡   /   DRIP COFFEE' &&
    p.series === 'S E R I E S   /   01'
  )
    return { image: sampleScene, name: '匀滴', file: '匀滴-茶水间场景图.webp' }
  return null
}
