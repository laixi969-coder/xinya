const maxEvidence = 4000, maxEvidenceId = 9999999
const proofSource = '方案 · 验证笔记'
let excerpts = [],
  fileLabel = '',
  importTitle = ''
function rImport() {
  excerpts = []
  fileLabel = ''
  modal(
    '从资料里找证据',
    '<div class="rform"><p>支持 UTF-8 文本、Markdown、CSV 和 JSON。本机版另可识别 PDF 与图片。文件原件不会进入研究记录，只保留你选中的摘录。</p>' +
      '<input id="eFile" type="file" accept=".txt,.json,.md,.csv,.tsv,.pdf,.jpg,.jpeg,.png,.webp,.heic"><small>文本限 5 MB，PDF 和图片限 60 MB。PDF 最多读取前 120 页、其中 45 张扫描页，超过约 30 万字会停止。请按页核实 OCR 结果。</small>' +
      '<p id="importState" class="eHint" role="status">按行、段落或页码拆分，最多预览 3000 段。每段勾选后先记为待核实线索。</p><div id="previewR"></div></div>',
  )
  const fileInput = $('eFile')
  fileInput.onchange = async () => {
    const file = fileInput.files[0]
    if (!file) return
    const kind = file.name.split('.').pop().toLowerCase(),
      m = $('importState'),
      panel = $('previewR')
    excerpts = []
    fileLabel = file.name.slice(0, 140)
    panel.innerHTML = ''
    m.textContent = '正在本机读取文件，请稍候…'
    let rows = [],
      prefix = ''
    try {
      if (['pdf', 'jpg', 'jpeg', 'png', 'heic', 'webp'].includes(kind)) {
        if (!sessionNonce) throw new Error('请用「启动新芽.command」打开本机版，再导入 PDF 或图片。')
        if (file.size > 60 * 1024 * 1024) throw new Error('请使用 60 MB 以内的文件。')
        const x = await requestR('/read/' + kind, file, 320000)
        if (!m.isConnected || fileInput.files[0] !== file) return
        rows = x.pages.map((a) => ({
          pos: '第 ' + a.page + ' 页' + (a.ocr ? ' · OCR' : ''),
          text: a.text.replace(/[ﬀ-ﬆ]/g, (c) => c.normalize('NFKC')),
        }))
        prefix = '提取到 ' + x.pages.length + ' / ' + x.total + ' 页文字。'
      } else {
        if (file.size > 5242880 || !['txt', 'md', 'csv', 'tsv', 'json'].includes(kind))
          throw new Error('请使用 5 MB 以内的 UTF-8 文本、CSV 或 JSON。')
        let body = await file.text()
        if (!m.isConnected || fileInput.files[0] !== file) return
        let content
        if (kind === 'json') {
          const v = JSON.parse(body)
          content = (Array.isArray(v) ? v : [v]).map((x) => (typeof x === 'string' ? x : JSON.stringify(x)))
        } else if (kind === 'csv' || kind === 'tsv') {
          const lines = []
          let start = 0,
            inside = false
          for (let i = 0; i < body.length; i++) {
            if (body[i] === '"') inside = !inside
            if (body[i] === '\n' && !inside) {
              lines.push(body.slice(start, i))
              start = i + 1
            }
          }
          lines.push(body.slice(start))
          content = lines
        } else content = body.split(kind === 'md' ? /\n\s*\n/ : /\n/)
        rows = content
          .slice(0, 3000)
          .map((text, i) => ({ pos: '第 ' + (i + 1) + (kind === 'txt' ? ' 行' : ' 段'), text }))
        if (content.length > 3000) prefix = '仅取前 3000 段。'
      }
      for (const a of rows) {
        const t = a.text.trim()
        for (let i = 0; i < t.length && excerpts.length < 3000; i += 680)
          excerpts.push({
            pos: a.pos + (t.length > 680 ? ' · ' + (i / 680 + 1) : ''),
            text: t.slice(i, i + 680),
          })
      }
      if (!excerpts.length) throw new Error('未发现可用文字。')
      const themes = needs
        .map((n) => [n.label, excerpts.filter((t) => n.re.test(t.text)).length])
        .filter((x) => x[1])
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
      m.textContent =
        prefix +
        '共 ' +
        excerpts.length +
        ' 段。' +
        (themes.length
          ? '关键词命中 ' +
            themes.map(([k, v]) => k + ' ' + v + ' 段').join('、') +
            '。一段可多次归类，不代表人数或需求规模。'
          : '')
      panel.innerHTML =
        '<div class="rrow"><input id="fExcerpt" placeholder="搜索原文或页码" aria-label="筛选片段">' +
        selectR(
          'fTheme',
          { all: '全部主题', ...Object.fromEntries(needs.map((n, i) => [i, n.label])) },
          'all',
          '筛选主题',
        ) +
        '</div><div id="reviewList"></div><div class="tools2">' +
        rbutton('addFiles', '收录所选', 'primary') +
        rbutton('cancel', '取消') +
        '</div>'
      $('fExcerpt').oninput = $('fTheme').onchange = () => previewRows(0)
      previewRows(0)
    } catch (e) {
      if (m.isConnected)
        m.textContent = e.name === 'SyntaxError' ? 'JSON 无法解析，请检查格式。' : tellError(e)
    }
  }
}
function previewRows(page) {
  const term = norm($('fExcerpt').value),
    n = needs[+$('fTheme').value]
  const list = excerpts
    .map((e, i) => ({ ...e, i }))
    .filter((e) => norm(e.pos + e.text).includes(term) && (!n || n.re.test(e.text)))
  $('reviewList').innerHTML =
    '<div class="rrow"><small>匹配 ' +
    list.length +
    ' 段</small>' +
    (page ? rbutton('impage', '上一页', 'linkbtn', page - 1) : '') +
    (list.length > (page + 1) * 12 ? rbutton('impage', '下一页', 'linkbtn', page + 1) : '') +
    '</div>' +
    list
      .slice(page * 12, page * 12 + 12)
      .map(
        (a) =>
          '<label class="exrow"><input type="checkbox" data-excerpt="' +
          a.i +
          '" ' +
          (a.on ? 'checked' : '') +
          '><span><small>' +
          safe(a.pos) +
          '</small>' +
          safe(a.text) +
          '</span></label>',
      )
      .join('')
  updateFileCount()
}
function updateFileCount() {
  const b = document.querySelector('[data-r=addFiles]'),
    n = excerpts.filter((e) => e.on).length
  b.textContent = '收录所选 · ' + n
  b.disabled = !n
}
async function applyFile() {
  const picked = excerpts.filter((e) => e.on)
  if (picked.length > 50) {
    $('importState').textContent = '一次请先选取最多 50 段相关材料。'
    return
  }
  const draft = evidenceDraft(study)
  for (let it of picked) {
    const obj = {
      via: fileLabel + ' · ' + it.pos,
      text: it.text,
      limit: '文档摘录 · ' + dayR() + ' 导入，原文与观察范围待复核。',
    }
    if (!duplicate(obj)) entry(draft, obj)
  }
  const count = draft.ev.length - study.ev.length
  if (count && !(await storeR(draft))) {
    $('importState').textContent = studyWarning
    return
  }
  excerpts = []
  $('modal').close()
  renderR()
  toast('新增 ' + count + ' 条线索，重复片段已跳过')
}
function reportText(r, t = salesPlan(r), includeMix = true) {
  if (!r) return ''
  const j = projectJudgement(r, t),
    c = j.cost,
    a = r.ai
  return [
    '# 真需求研究 · ' + (r.title || r.q),
    '研究对象　' +
      r.q +
      (r.subject && Object.hasOwn(types, r.subject) ? ' / ' + types[r.subject][0] : '') +
      ' / ' +
      reqPurposes[r.kind][0] +
      ' / ' +
      (r.date || dayR()),
    ...(r.kind === 'platform' ? ['平台交易　' + platformTerms(r)] : []),
    ...(r.enterprise ? ['企业交付　' + enterpriseTerms(r)] : []),
    ...(isDeviceStudy(r) ? ['设备与应用　' + deviceTerms(r)] : []),
    ...Object.keys(reqFields)
      .slice(2)
      .filter((k) => r[k])
      .map((k) => reqFields[k] + '　' + r[k]),
    '## 投入建议 · ' + j.resource,
    j.why,
    ...j.items.map(
      (x, i) =>
        '**' +
        reqStatus[i] +
        '　' +
        x.tag +
        '**　' +
        x.why +
        ' ' +
        unique([...x.plus, ...x.minus].map((e) => e.id)).join(' '),
    ),
    ...(includeMix && t?.comparison ? ['## 组合贡献验证', ...contribution(t).rows, '对照来源　' + t.comparison.source] : []),
    '## 依据与缺口',
    '最强线索　' +
      (j.support
        ? j.support.id + ' ' + j.support.text
        : j.sales.paid
          ? '见试销台账的交付记录'
          : j.sales.sold
            ? '见试销台账的订单记录'
            : '待核实'),
    '最强反证　' +
      (j.against ? j.against.id + ' ' + j.against.text : '尚未确认直接反证，另看经济与交付边界。'),
    '替代解释　' + j.alt,
    '价值　' + valueLook(r),
    '验证缺口　' + j.gap,
    '运营　' + reqPurposes[r.kind][1],
    ...(r.kind !== 'public' && c.out.length
      ? [
          '## 同期经济估算 · ' + (j.sales.confirmed && r.period && r.book ? '用户实账' : '情景，未核对实账'),
          ...Object.keys(reqNum)
            .filter((k) => r.cost[k] !== '' && r.cost[k] != null)
            .map((k) => reqNum[k] + '　' + r.cost[k]),
          ...c.out.map((x) => x.join('　')),
          '金额按元计。假设获客支出单列、未计其他未列费用，现金缓冲按稳定消耗估算。',
        ]
      : []),
    r.aid && aidReport(t,r),
    salesReport(r, t),
    r.pyramid && pyramidReport(r),
    t && cohortsSummary(scopedSales(r, t), t),
    includeMix && r.kind !== 'public' && t?.commercial && trialReviewLines(t, scopedSales(r,t)).join('\n'),
    ...marketSignals(r).map(
      ([k, ev, t]) => '市场核对 · ' + k + ' ' + ev.map((e) => e.id).join(' ') + '　' + t,
    ),
    ...inferredRelations(r).map(x => ['## 需求关系 · 从证据推测，待验证', ...relationLines(relationState(r,x))].join('\n')),
    ...(r.relations?.length ? ['## 需求关系 · 团队假设',
      ...relationStates(r).map(s => relationLines(s).join('\n'))] : []),
    '## 最小实验',
    j.who + '　' + j.what,
    '指标　' + j.measure,
    '继续　' + j.goOn,
    '停止或修正　' + j.halt,
    '验证期限　' + (r.deadline || '待商定') + '　成本上限　' + (r.budget || '待商定'),
    ...(r.marketAI?.rev === r.rev
      ? [
          '## 市场解读 · 待核查 · ' + r.marketAI.model,
          '阅读材料　' + (r.marketAI.used.join('、') || '无市场依据，仅供调研'),
          ...r.marketAI.texts.map((t, i) => marketLabels[i] + '　' + t),
        ]
      : []),
    ...(a?.rev === r.rev && a
      ? [
          '## AI 假设 · ' + a.model,
          a.axis ? '参考方法　' + a.axis + ' ' + byid.get(a.axis).tag + ' · ' + byid.get(a.axis).brand : '',
          rModelNote + ' 阅读材料 ' + (a.used.join('、') || '仅背景'),
          ...a.texts.map((t, i) => reqAIKeys[i] + '　' + t),
        ]
      : []),
    '## 证据原文及范围',
    ...r.ev.map((e) =>
      [e.id + ' · ' + reqTypes[e.kind] + ' · ' + biases[e.bias], e.text, e.event && decisionLine(e), e.via, e.when, e.limit, e.url]
        .filter(Boolean)
        .join('　'),
    ),
    '方法依据　[REQ 真需求决策闸门](https://github.com/laixi969-coder/REQ)　用户提供的记录未经审计，外部资料只作市场参照。',
  ]
    .filter(Boolean)
    .join('\n\n')
}
function downloadR(text, name, type = 'text/markdown') {
  const brand = document.querySelector('.logo span').textContent.trim()
  if (type === 'text/markdown') text = '\ufeff' + text + '\n\n---\n\n' + brand + ' · 产品创新与真需求研究\n'
  const a = document.createElement('a'),
    uri = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' }))
  a.href = uri
  a.download = brand + '-' + name
  a.click()
  setTimeout(() => URL.revokeObjectURL(uri), 3000)
}
function readStudies(input) {
  if (!Array.isArray(input)) throw Error()
  const rows = input.map(readStudy)
  if (new Set(rows.map((r) => r.uid)).size !== rows.length) throw Error()
  return rows
}
function downloadStudies(records, label) {
  downloadR(JSON.stringify({ format: 'pinlei-req-1', records }), label + '-' + dayR() + '.json', 'application/json')
}
async function exportStudies(button) {
  // A download must never advance the editor's baseline or a pending choice.
  button.disabled = true
  const message = $('downloadMsg')
  message.textContent = '正在读取已保存的研究…'
  $('backupLocal')?.remove()
  try {
    const { raw, baseline } = await transact([RKEY])
    if (!button.isConnected || !$('modal').open) return
    const rows = readStudies(JSON.parse(raw.get(RKEY) ?? '[]'))
    if (!rows.length) {
      message.textContent = '当前已没有保存的研究，未下载。'
      return
    }
    const versions = new Map(baseline[RKEY].generations)
    const local = new Map(rBank.map((r) => [r.uid, r]))
    for (const row of rows) {
      if ((versions.get(row.uid) ?? 0) === researchShelf.version(row.uid))
        Object.assign(row, analysisDrafts.get(local.get(row.uid)))
    }
    downloadStudies(rows, '真需求研究')
    message.textContent = ''
  } catch {
    if (!button.isConnected || !$('modal').open) return
    message.textContent = '无法读取最新研究，未下载。请重试。'
    if ((historySnapshot || rBank).length) button.insertAdjacentHTML('afterend',
      '<button type="button" class="outlined" id="backupLocal" data-r="backupLocal">下载本页副本（可能已过期）</button>')
  } finally {
    button.disabled = false
  }
}
function historyR(fileRows) {
  const records = historySnapshot || rBank
  modal(
    '历史依据 · 打开对应方案',
    '<div class="rform"><small>研究备份（JSON）含验证材料、需求关系、成本及试销记录，不含组合对照、品类研究、技术路线、任务书、样品、报价、品类实验、项目评审、团队协作和创新资产。单独导入后，绑定样品的交易仅供参照。完整内容可在「我的方案」导出为文档。导入文件会直接补回缺失的研究，包括已删除的研究。</small><div class="tools2">' +
      rbutton('backup', '下载研究备份', 'outlined') +
      rbutton('restore', '导入备份', 'outlined') +
      '<button type="button" class="outlined" id="backupRetry" hidden>重试导入，跳过期间删除的研究</button>' +
      (fileRows ? '<button type="button" class="outlined" id="backupRecheck">重新核对，不补回已删除的研究</button>' : '') +
      '<input type="file" id="restoreFile" accept=".json" hidden>' +
      rbutton('coffee', '看咖啡示例', 'linkbtn') +
      '</div><div id="downloadMsg" role="status"></div><p id="historyMsg" role="status"></p>' +
      (historySnapshot ? '<p>本页打开的研究已有变化。下方为已保存的记录，请保留本页草稿并刷新后再编辑。</p>' : '') +
      (records.length
        ? records
            .map(
              (r) =>
                '<div class="summary"><b>' +
                safe(r.title || r.q) +
                '</b><small>' +
                safe(r.date) +
                ' · ' +
                r.ev.length +
                ' 条材料 · ' +
                safe(projectJudgement(r, salesPlan(r)).resource) +
                '</small><div>' +
                (!historySnapshot
                  ? rbutton('open', '打开方案', 'linkbtn', r.uid) + rbutton('drop', '移除', 'subtle', r.uid)
                  : '') +
                '</div></div>',
            )
            .join('')
        : '<p>保存的研究会在这里显示。</p>') +
      '</div>',
  )
  const input = $('restoreFile')
  const retry = $('backupRetry')
  const recheck = $('backupRecheck')
  if (recheck) recheck.onclick = () => {
    recheck.disabled = true
    $('backupChoices')?.remove()
    $('historyMsg').textContent = '正在重新核对…'
    return compareBackup(fileRows, () => recheck.isConnected && $('modal').open && !input.files.length)
  }
  input.onchange = async () => {
    const f = input.files[0]
    if (!f) return
    recheck?.remove()
    retry.hidden = true
    retry.onclick = null
    $('backupChoices')?.remove()
    const selected = () => input.isConnected && $('modal').open && input.files[0] === f
    // Pin versions at file selection, even while waiting for a large-file warning.
    const snapshot = transact([]).catch(() => ({}))
    if (f.size > 8 * 1024 * 1024) {
      $('historyMsg').innerHTML = '备份超过 8 MB，读取可能占用较多内存。请确认文件来源可信。' +
        '<button type="button" id="readLargeBackup" class="outlined">继续读取</button>'
      $('readLargeBackup').onclick = readFile
      return
    }
    return readFile()

    async function readFile() {
      if (!selected()) return
      $('historyMsg').textContent = '正在读取备份…'
      try {
        const [{ baseline }, text] = await Promise.all([snapshot, f.text()])
        if (!selected()) return
        if (!baseline) {
          input.value = ''
          $('historyMsg').textContent = '没有导入。无法读取最新记录，请检查浏览器存储并刷新。'
          return
        }
        const raw = JSON.parse(text.replace(/^\uFEFF/, ''))
        if (raw.format !== 'pinlei-req-1' || !raw.records?.length) throw Error()
        const list = readStudies(raw.records)
        // Only a new file selection can authorize restoring a later deletion.
        const seen = new Map(baseline[RKEY]?.generations)
        retry.onclick = () => {
          retry.disabled = true
          $('historyMsg').textContent = '正在重试…'
          return compareBackup(list, () => retry.isConnected && !retry.hidden && $('modal').open, seen, 'retry')
        }
        await compareBackup(list, selected, seen, 'import')
      } catch {
        if (!selected()) return
        input.value = ''
        $('historyMsg').textContent = '没有导入。请使用本工具导出的研究备份。'
      }
    }
  }
}
async function compareBackup(records, selected, seen, mode = 'recheck') {
  const backup = { records, selected, seen, mode, deleted: 0, conflicts: [] }
  const saved = await saveWorkspace({ backup })
  if (!selected()) return
  if (!saved) {
    $('historyMsg').textContent = (mode === 'recheck' ? '未重新核对。' : '没有导入。') + studyWarning
    if (mode === 'recheck') $('backupRecheck').disabled = false
    else {
      $('restoreFile').value = ''
      $('backupRetry').hidden = $('backupRetry').disabled = false
    }
    return
  }
  drawPlan()
  historyR(records)
  $('historyMsg').textContent = mode === 'recheck'
    ? '已重新核对。跳过 ' + backup.deleted + ' 份已删除的研究，另有 ' + backup.conflicts.length + ' 份差异。'
    : '导入 ' + backup.added + ' 份，跳过 ' + (records.length - backup.added - backup.deleted) + ' 份已有记录。' +
      (backup.deleted ? '另跳过 ' + backup.deleted + ' 份期间已删除或核对的研究。' : '')
  if (backup.conflicts.length) reviewBackup(records, backup.conflicts)
}
function reviewBackup(records, conflicts) {
  const list = conflicts.map(({ saved, row }, index) => {
    const title = '研究 · ' + (row.title || row.q || '未命名') + '（' + row.uid + '）'
    const item = changePreview({ key: RKEY, saved, row, title })
    return `<li><label><input type="checkbox" value="${index}"> 选择恢复</label>　${item}</li>`
  })
  $('historyMsg').insertAdjacentHTML('afterend', `<div id="backupChoices">
    <p>以下研究编号相同、内容不同，已保留当前记录。恢复会替换所选研究的全部内容，请先核对差异。可先下载当前研究备份。</p>
    <ul>${list.join('')}</ul>
    <button class="primary" id="backupRestore" disabled>确认恢复选中的研究</button></div>`)
  const panel = $('backupChoices'), button = $('backupRestore')
  const inputs = [...panel.querySelectorAll('input')]
  const selected = () => panel.isConnected && $('modal').open && !$('restoreFile').files.length
  const recheck = $('backupRecheck')
  function allowRetry(message) {
    $('historyMsg').textContent = '未恢复。' + message
    inputs.forEach((input) => (input.disabled = false))
    button.disabled = recheck.disabled = false
  }
  panel.onchange = () => (button.disabled = !inputs.some((input) => input.checked))
  button.onclick = async () => {
    const replacements = inputs.filter((input) => input.checked).map((input) => conflicts[input.value])
    if (!replacements.length || !selected()) return
    button.disabled = recheck.disabled = true
    inputs.forEach((input) => (input.disabled = true))
    $('historyMsg').textContent = '正在核对并恢复…'
    const backup = { selected, replacements }
    try {
      backup.displaced = await Promise.all(replacements.map(({ saved }) => historyFingerprint(saved)))
    } catch {
      if (selected()) allowRetry('无法核对当前版本，请重试。')
      return
    }
    if (!selected()) return
    const saved = await saveWorkspace({ backup })
    if (!selected()) return
    if (!saved) {
      if (!backup.stale) return allowRetry(studyWarning)
      $('historyMsg').textContent = '未恢复。' + studyWarning
      recheck.disabled = false
      return
    }
    if (!backup.needsRefresh && replacements.some(({ row }) => row.uid === study?.uid)) {
      selectStudy(rBank.find((r) => r.uid === study.uid))
      renderR()
    }
    drawPlan()
    historyR(records)
    $('historyMsg').textContent = '已恢复 ' + replacements.length + ' 份研究。'
  }
}

function readStudy(raw) {
  if (
    !raw ||
    typeof raw.uid !== 'string' ||
    typeof raw.kind !== 'string' ||
    !/^[a-z0-9]{5,32}$/.test(raw.uid) ||
    !Object.hasOwn(reqPurposes, raw.kind) ||
    !['quick', 'check', 'blind'].includes(raw.stage) ||
    !Array.isArray(raw.ev) ||
    raw.ev.length > maxEvidence ||
    (raw.cost !== undefined && (!raw.cost || typeof raw.cost !== 'object' || Array.isArray(raw.cost)))
  )
    throw Error()
  const clean = (x, n = 200) => (typeof x === 'string' ? x.slice(0, n) : ''),
    r = blankStudy()
  r.uid = raw.uid
  r.batches = readBatches(raw.batches)
  for (let k of Object.keys(reqFields)) r[k] = clean(raw[k], 1800)
  r.pivot = full.some((x) => x.id === raw.pivot) ? raw.pivot : ''
  r.trial = clean(raw.trial, 1800)
  r.date = clean(raw.date)
  r.stage = raw.stage
  r.kind = raw.kind
  if (raw.subject !== undefined) {
    if (typeof raw.subject !== 'string' || !Object.hasOwn(types, raw.subject)) throw Error()
    r.subject = raw.subject
  }
  if (raw.platform !== undefined) {
    if (r.kind !== 'platform') throw Error('平台收费规则与验证方式不符。')
    r.platform = readPlatformConfig(raw.platform)
  } else if (r.subject === 'app' && r.kind !== 'internal' && isTradingPlatform(r.q, r.subject)) {
    // Older marketplace plans could be filed under the billing model alone.
    // Preserve the receipts for review without inferring their revenue basis.
    r.kind = 'platform'
  }
  if (raw.device !== undefined) {
    if (!isDeviceStudy(r) || !['rare', 'goods', 'business'].includes(r.kind))
      throw Error('设备收费规则与交付对象不符。')
    r.device = readDeviceConfig(raw.device)
  } else if (isDeviceStudy(r) && !['rare', 'business', 'goods'].includes(r.kind)) {
    // Legacy subscription records did not distinguish purchases from renewals.
    r.device = { mode: r.kind === 'subscription' ? 'bundle' : 'hardware', membership: '' }
    r.kind = 'rare'
    delete r.platform
  }
  if (raw.separateTeams !== undefined) {
    if (r.subject !== 'service' || typeof raw.separateTeams !== 'boolean') throw Error()
    r.separateTeams = raw.separateTeams
  }
  if (raw.aid !== undefined || r.kind === 'public') {
    if (r.subject !== 'service') throw Error('公益台账应关联服务项目。')
    r.aid = readAid(raw.aid)
  }
  if (raw.enterprise !== undefined) {
    if (r.subject !== 'solution' || r.kind !== 'business') throw Error('企业合同与验证类型不符。')
    r.enterprise = readEnterprise(raw.enterprise)
  } else if (r.subject === 'solution' && r.kind !== 'internal' &&
      (r.kind === 'business' || enterpriseDelivery(r.q, r.plan + r.trial))) {
    r.kind = 'business'
    delete r.platform
    r.enterprise = enterpriseDefaults()
  }
  r.actual = raw.actual === true
  if (r.enterprise && (!enterpriseRule(r) || !raw.saleBinding)) r.actual = false
  r.example = raw.example === true
  r.original = raw.original === true
  r.method = byid.has(raw.method) ? raw.method : ''
  for (const k of Object.keys(reqNum)) {
    const n = costValue(k, raw.cost?.[k])
    if (n !== null) r.cost[k] = String(n)
  }
  if (r.kind === 'platform' && (!platformRule(r) || !raw.saleBinding)) r.actual = false
  if (isDeviceStudy(r) && (!deviceRule(r) || !raw.saleBinding)) r.actual = false
  if (raw.saleBinding !== undefined) {
    if (typeof raw.saleBinding !== 'string') throw Error('试销核账依据无效。')
    if (salesGroups(r).some(g => saleBinding(g.rows) === raw.saleBinding)) r.saleBinding = raw.saleBinding
    else r.actual = false
  }
  if (r.actual && r.batches.length) {
    const match = salesGroups(r).find(g => g.aligned)
    if (match) r.saleBinding = saleBinding(match.rows)
    else r.actual = false
  }
  const ids = new Set()
  let used = 0
  let hasPlanNote = false
  r.ev = raw.ev.map((e) => {
    if (
      !e ||
      typeof e.id !== 'string' ||
      typeof e.kind !== 'string' ||
      !/^E[1-9]\d{0,6}$/.test(e.id) ||
      ids.has(e.id) ||
      !Object.hasOwn(reqTypes, e.kind)
    )
      throw Error()
    ids.add(e.id)
    r.cursor = Math.max(r.cursor, Number(e.id.slice(1)) + 1)
    if (e.edit !== undefined && (!Number.isSafeInteger(e.edit) || e.edit < 1)) throw Error()
    if (e.planNote !== undefined) {
      if (e.planNote !== true || hasPlanNote || e.kind !== 'note' || e.via !== proofSource ||
          typeof e.text !== 'string' || !e.text.trim() || e.text.length > 1800 ||
          e.event || e.when || e.limit || e.url || e.bias !== 'unknown') throw Error()
      hasPlanNote = true
    }
    return {
      id: e.id,
      ...(e.planNote && { planNote: true }),
      ...(e.edit && { edit: e.edit }),
      ...(e.event !== undefined && { event: readDecisionEvent(e.event) }),
      text: clean(e.text, 1800),
      via: clean(e.via, 1800),
      limit: clean(e.limit, 1800),
      bias: typeof e.bias === 'string' && Object.hasOwn(biases, e.bias) ? e.bias : 'unknown',
      when: clean(e.when),
      url: clean(e.url, 2400),
      include: e.include === true && ++used <= 15,
      kind: e.kind,
    }
  })
  if (Number.isSafeInteger(raw.cursor) && raw.cursor <= maxEvidenceId + 1)
    r.cursor = Math.max(r.cursor, raw.cursor)
  if (raw.cohorts !== undefined) r.cohorts = readCohorts(raw.cohorts)
  if (raw.pyramid !== undefined) r.pyramid = readPyramid(raw.pyramid)
  if (raw.relations !== undefined || r.pyramid) {
    if (raw.relations !== undefined) r.relations = readRelations(raw.relations)
    // Neither a future id nor a future edit may resurrect an invalid citation.
    const edits = new Map(r.ev.map(e => [e.id, e.edit || 0]))
    for (const x of [...(r.relations || []), ...(r.pyramid ? [r.pyramid] : [])])
      for (const ref of x.refs)
        if (Number(ref.id.slice(1)) >= r.cursor || (edits.has(ref.id) && ref.edit > edits.get(ref.id))) throw Error()
  }
  r.rev = Number.isSafeInteger(raw.rev) && raw.rev >= 0 ? raw.rev : 0
  // Only restore an analysis over exactly the same evidence set and revision.
  for (const key of ['marketAI', 'ai']) {
    const a = raw[key],
      market = key === 'marketAI'
    if (
      !a ||
      a.rev !== r.rev ||
      !Array.isArray(a.texts) ||
      a.texts.length !== (market ? 4 : 6) ||
      !a.texts.every((t) => typeof t === 'string' && t.trim())
    )
      continue
    const used = r.ev.filter((e) => e.include && (!market || e.kind === 'market')).map((e) => e.id)
    if (
      !Array.isArray(a.used) ||
      JSON.stringify(a.used) !== JSON.stringify(used) ||
      (a.anchor && !used.includes(a.anchor))
    )
      continue
    r[key] = {
      rev: r.rev,
      axis: full.some((x) => x.id === a.axis) ? a.axis : '',
      texts: a.texts.map((t) => clean(t, market ? 300 : 280)),
      used,
      model: clean(a.model),
      anchor: a.anchor || '',
    }
  }
  return r
}
