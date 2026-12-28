// Old HTML files still write localStorage. Never mirror back into a live old
// editor. Reconcile only on request, against the exact snapshots reviewed.
const legacyLabels = ['方案', '研究', '选题与收藏', '文字模型', '图片模型']
const legacyPanel = $('legacyChanges')
let legacyScan = 0

async function checkLegacy() {
  if (startupError) return
  const scan = ++legacyScan
  try {
    const data = legacyData()
    const hashes = await Promise.all(dataKeys.map((key) => fingerprint(data.get(key))))
    const { baseline } = await transact([])
    if (scan !== legacyScan) return
    const labels = legacyLabels.filter((_, i) => {
      const base = baseline[dataKeys[i]]
      return base.unknown || hashes[i] !== base.hash
    })
    legacyPanel.hidden = !labels.length
    if (labels.length) $('legacyMessage').textContent = '检测到旧版数据差异（' + labels.join('、') + '）。请关闭旧版页面后核对。'
  } catch {
    if (startupError || scan !== legacyScan) return
    legacyPanel.hidden = false
    $('legacyMessage').textContent = '无法核对旧版存储。新版数据仍可使用。'
  }
}

function legacyRows(raw, parse) {
  const rows = JSON.parse(raw ?? '[]')
  if (!Array.isArray(rows)) throw Error('记录格式无效')
  const byId = new Map()
  for (const row of rows) {
    parse(row)
    if (byId.has(row.uid)) throw Error('重复编号')
    byId.set(row.uid, row)
  }
  return byId
}

// Never infer deletion from absence in an older, non-transactional writer.
// Check the pair together so a conflict cannot leave an orphaned study.
async function planRecovery(before, after, current, legacy) {
  const writes = new Map(), changes = [], merged = []
  for (const key of [plansKey, studiesKey]) {
    const parse = key === plansKey ? readPlan : readStudy
    const rows = legacyRows(current.get(key), parse)
    merged.push(rows)
    if (before[key].unknown) throw Error('无法确认旧版修改前的版本。')
    if (before[key].hash === after[key].hash) continue
    if (before[key].invalid || after[key].invalid) throw Error('旧版记录格式无效，无法安全合并。')
    const start = changes.length
    const old = legacyRows(legacy.get(key), parse)
    const base = new Map(before[key].rows)
    const next = new Map(after[key].rows)
    for (const id of new Set([...base.keys(), ...next.keys()])) {
      if (base.get(id) === next.get(id)) continue
      const saved = rows.get(id)
      const currentHash = saved && await fingerprint(JSON.stringify(saved))
      if (currentHash === next.get(id)) continue
      if (!old.has(id) || currentHash !== base.get(id))
        throw Error('同一记录在两边有修改或删除。为保留两个版本，本次不自动合并。')
      const row = old.get(id)
      rows.set(id, row)
      changes.push(key === plansKey ? '方案 · ' + (row.temp.name || row.brief.q) : '研究 · ' + (row.title || row.q))
    }
    if (changes.length > start) writes.set(key, JSON.stringify([...rows.values()]))
  }
  const [plans, studies] = merged
  const linked = new Set()
  for (const plan of plans.values()) {
    const id = plan.temp.review
    if (!id) continue
    if (!studies.has(id) || linked.has(id)) throw Error('方案与研究的关联不完整，无法安全合并。')
    linked.add(id)
  }
  return { writes, changes }
}

async function reviewLegacy() {
  modal('核对旧版数据', '<p id="legacyState" role="status">正在核对两个版本…</p>')
  const state = $('legacyState')
  let legacy, snapshot, after
  try {
    legacy = legacyData()
    snapshot = await transact(dataKeys)
    after = await legacyIndex(legacy)
  } catch {
    state.textContent = '无法读取数据。请检查浏览器存储后再试。'
    return
  }
  const { raw, baseline: before } = snapshot
  let result
  try {
    result = await planRecovery(before, after, raw, legacy)
  } catch (e) {
    state.textContent = e.message || '记录格式无效，无法安全合并。'
  }
  if (!state.isConnected || !$('modal').open) return
  if (result) state.textContent = result.changes.length
    ? '可一起合并以下记录。'
    : '没有需要合并的方案或研究。'
  const list = (result?.changes || []).map((title) => '<li>' + safe(title) + '</li>').join('')
  state.insertAdjacentHTML('afterend', `
    ${list ? '<ul>' + list + '</ul>' : ''}
    <p>选题、收藏和模型设置请在新版手动核对。旧版副本含私人资料，仅供本地查阅，不能直接导入。</p>
    <p>「保留新版」只关闭这次差异提醒，旧版原件会保留。</p>
    <div class="tools2"><button id="legacyExport" class="outlined">下载旧版副本</button>
    ${list ? '<button id="legacyMerge" class="primary">合并方案和研究</button>' : ''}
    <button id="legacyKeep" class="outlined">保留新版</button></div>`)
  $('legacyExport').onclick = () => {
    const data = Object.fromEntries(legacy)
    downloadR(JSON.stringify(data, null, 2), '旧版副本-' + dayR() + '.json', 'application/json')
  }
  async function commit(merge) {
    const accepted = merge
      ? { ...before, [plansKey]: after[plansKey], [studiesKey]: after[studiesKey] }
      : after
    const buttons = state.parentNode.querySelectorAll('button')
    buttons.forEach((button) => (button.disabled = true))
    try {
      await writeData(dataKeys, (latest) => {
        const previous = legacyData()
        if (dataKeys.some((k) => previous.get(k) !== legacy.get(k) || latest.get(k) !== raw.get(k)))
          throw Error('核对期间数据又有变化，请关闭窗口后重新核对。')
        return merge ? result.writes : new Map()
      }, { before, after: accepted })
      checkLegacy()
      const message = merge ? '已合并。请先保留本页未保存的内容，再刷新查看。' : '已保留新版，旧版原件未更改。'
      state.textContent = message
      toast(message)
    } catch (e) {
      state.textContent = e.name === 'Error' ? e.message : '保存失败，未合并。请检查浏览器存储。'
      buttons.forEach((button) => (button.disabled = false))
    }
  }
  if ($('legacyMerge')) $('legacyMerge').onclick = () => commit(true)
  $('legacyKeep').onclick = () => commit(false)
}

$('legacyReview').onclick = reviewLegacy
window.addEventListener('storage', (event) => {
  if (!event.key || dataKeys.includes(event.key)) checkLegacy()
})
window.addEventListener('pageshow', checkLegacy)
window.addEventListener('focus', checkLegacy)
checkLegacy()
