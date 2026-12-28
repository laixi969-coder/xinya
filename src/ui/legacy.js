// Old HTML files still write localStorage. Never mirror back into a live old
// editor. Reconcile only on request, against the exact snapshots reviewed.
const legacyLabels = ['方案', '研究', '选题与收藏', '文字模型', '图片模型']
const legacyPanel = $('legacyChanges')
let legacyScan = 0
class StaleReview extends Error {}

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

// Preserve array order (evidence, stages), ignoring only JSON object key order.
function historyFingerprint(row) {
  return fingerprint(JSON.stringify(row, (_, value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]]))
  }))
}

// A later old tab can write an entire earlier snapshot. Remember displaced
// fingerprints (which include the uid) and missing ids, never the old contents.
function retainHistory(before, after) {
  if (before.generations) after.generations = before.generations
  const next = new Map(after.rows)
  const removed = new Set(before.removed)
  const replaced = new Set(before.replaced)
  for (const [id, hash] of before.rows || []) {
    if (!next.has(id)) removed.add(id)
    else if (hash !== next.get(id)) replaced.add(hash)
  }
  if (removed.size) after.removed = [...removed]
  if (replaced.size) after.replaced = [...replaced]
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
    const kept = new Map(before[key].kept)
    const removed = new Set(before[key].removed)
    const replaced = new Set(after[key].replaced)
    for (const id of new Set([...base.keys(), ...next.keys()])) {
      if (base.get(id) === next.get(id)) continue
      const saved = rows.get(id)
      const currentHash = saved && await fingerprint(JSON.stringify(saved))
      if (currentHash === next.get(id)) continue
      if (!old.has(id) || (!saved && removed.has(id)))
        throw Error('同一记录在两边有修改或删除。为保留两个版本，本次不自动合并。')
      const row = old.get(id)
      const olderStudy = key === studiesKey && saved?.rev > 0 &&
        (!Number.isSafeInteger(row.rev) || row.rev < saved.rev)
      // A deliberate revert and a stale writer can produce identical bytes.
      // Only offer a separate, explicit restore for a still-current record.
      const historic = !!saved && (olderStudy || replaced.has(next.get(id)) ||
        (replaced.size > 0 && replaced.has(await historyFingerprint(row))))
      const retained = !!saved && base.has(id) && currentHash !== base.get(id) && currentHash === kept.get(id)
      if (currentHash !== base.get(id) && !retained)
        throw Error('同一记录在两边有修改或删除。为保留两个版本，本次不自动合并。')
      if (saved) replaced.add(await historyFingerprint(saved))
      rows.set(id, row)
      const title = key === plansKey ? '方案 · ' + (row.temp.name || row.brief.q) : '研究 · ' + (row.title || row.q)
      changes.push({ key, title, saved, row, historic, retained })
    }
    if (replaced.size) after[key].replaced = [...replaced]
    if (changes.length > start) writes.set(key, JSON.stringify([...rows.values()]))
  }
  const [plans, studies] = merged
  // A half-written old plan must not attach itself to an unrelated study
  // just because the same uid exists in the newer database.
  const oldStudies = new Map(after[studiesKey].rows)
  for (const { key, row, saved } of changes) {
    if (key !== plansKey) continue
    const id = row.temp.review
    if (!id || id === saved?.temp.review) continue
    if (!oldStudies.has(id) || oldStudies.get(id) !== await fingerprint(JSON.stringify(studies.get(id))))
      throw Error('无法确认旧方案关联的研究版本，本次不自动合并。')
  }
  const linked = new Set()
  for (const plan of plans.values()) {
    const id = plan.temp.review
    if (!id) continue
    if (!studies.has(id) || linked.has(id)) throw Error('方案与研究的关联不完整，无法安全合并。')
    linked.add(id)
  }
  return { writes, changes }
}

function changePreview({ key, title, saved, row, historic, retained }) {
  if (!saved) return '新增' + safe(title)
  const labels = key === plansKey ? new Map(edits) : new Map(Object.entries(reqFields))
  labels.set('ev', '研究材料')
  labels.set('relations', '需求关系')
  labels.set('pyramid', '需求金字塔')
  labels.set('cohorts', '跨期对照')
  labels.set('batches', '试销明细')
  labels.set('saleBinding', '核账依据')
  labels.set('comparison', '组合贡献验证')
  labels.set('commercial', '商业方案与经营假设')
  labels.set('review', '关联研究')
  const fields = []
  function compare(a, b) {
    for (const name of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (name === 'temp' && a === saved && key === plansKey) {
        compare(a.temp, b.temp)
        continue
      }
      const previous = JSON.stringify(a[name]), incoming = JSON.stringify(b[name])
      if (previous === incoming) continue
      fields.push(`<p><b>${safe(labels.get(name) || name)}</b><br>当前　${safe(previous ?? '无')}
        <br>将写入　${safe(incoming ?? '无')}</p>`)
    }
  }
  compare(saved, row)
  return `${historic ? '恢复历史版本 · ' : '替换'}${safe(title)}<details ${historic || retained ? 'open' : ''}><summary>查看变更内容</summary>
    ${fields.join('') || '仅字段顺序变化'}</details>`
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
  for (const key of [plansKey, studiesKey]) retainHistory(before[key], after[key])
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
  const restoring = result?.changes.some((change) => change.historic)
  const confirmReplacement = restoring || result?.changes.some((change) => change.retained)
  if (restoring) state.textContent = '检测到历史版本，可能覆盖后续修改。请对照内容，只有主动恢复时才确认替换。'
  else if (confirmReplacement) state.textContent = '旧页又有改动。合并会替换上次保留的新版记录，请先核对。'
  const list = (result?.changes || []).map((change) => '<li>' + changePreview(change) + '</li>').join('')
  state.insertAdjacentHTML('afterend', `
    ${list ? '<ul>' + list + '</ul>' : ''}
    <p>选题、收藏和模型设置请在新版手动核对。旧版副本含私人资料，仅供本地查阅，不能直接导入。</p>
    <p>「保留新版」只关闭这次差异提醒，旧版原件会保留。</p>
    ${confirmReplacement ? '<label><input type="checkbox" id="legacyRestoreAck"> 我已核对，确认替换当前记录并应用上面列出的全部变更</label>' : ''}
    <div class="tools2"><button id="legacyExport" class="outlined">下载旧版副本</button>
    ${confirmReplacement ? '<button id="legacyRestore" class="primary" disabled>' + (restoring ? '确认恢复历史版本' : '确认替换并合并') + '</button>'
      : list ? '<button id="legacyMerge" class="primary">合并方案和研究</button>' : ''}
    <button id="legacyKeep" class="outlined">保留新版</button></div>`)
  $('legacyExport').onclick = () => {
    const data = Object.fromEntries(legacy)
    downloadR(JSON.stringify(data, null, 2), '旧版副本-' + dayR() + '.json', 'application/json')
  }
  async function commit(merge) {
    const accepted = merge
      ? { ...before, [plansKey]: after[plansKey], [studiesKey]: after[studiesKey] }
      : { ...after }
    // Even a sequence of keep/merge decisions that returns to the same
    // hashes invalidates previews opened before those decisions.
    accepted.review = (before.review || 0) + 1
    const buttons = state.parentNode.querySelectorAll('#legacyMerge, #legacyKeep, #legacyRestore, #legacyRestoreAck')
    buttons.forEach((button) => (button.disabled = true))
    try {
      if (merge) {
        for (const key of [plansKey, studiesKey]) {
          const ids = result.changes.filter((change) => change.key === key).map(({ row }) => row.uid)
          accepted[key] = { ...after[key] }
          if (before[key].kept) accepted[key].kept = before[key].kept
          if (ids.length) advanceRecords(accepted[key], ids)
        }
      } else {
        // Acknowledging an old snapshot does not make it the installed one.
        // Record the divergent local versions the user explicitly retained.
        const local = await legacyIndex(new Map([plansKey, studiesKey].map((key) => [key, raw.get(key)])))
        for (const key of [plansKey, studiesKey]) {
          const old = new Map(after[key].rows)
          const kept = local[key].rows?.filter(([id, hash]) => old.has(id) && old.get(id) !== hash)
          accepted[key] = { ...after[key] }
          if (kept?.length) accepted[key].kept = kept
          // Expire earlier backup choices for the studies just reviewed, even
          // if the old tab later returns to an identical snapshot.
          if (key === studiesKey) {
            const prior = new Map(before[key].rows)
            const ids = [...new Set([...prior.keys(), ...old.keys()])].filter((id) => old.get(id) !== prior.get(id))
            if (ids.length) bumpGenerations(accepted[key], ids)
          }
        }
      }
      await writeData(dataKeys, (latest, marker) => {
        if (marker.review !== before.review)
          throw new StaleReview('其他页面已处理旧版数据，请关闭窗口后重新核对。')
        const previous = legacyData()
        if (JSON.stringify(marker) !== JSON.stringify(before) ||
            dataKeys.some((k) => previous.get(k) !== legacy.get(k) || latest.get(k) !== raw.get(k)))
          throw new StaleReview('核对期间数据又有变化，请关闭窗口后重新核对。')
        return merge ? result.writes : new Map()
      }, () => accepted)
      if (!merge) researchShelf.acceptKeep(before[studiesKey], accepted[studiesKey])
      checkLegacy()
      const message = merge ? (restoring ? '已恢复历史版本。' : '已合并。') + '请先保留本页未保存的内容，再刷新查看。'
        : '已保留新版，旧版原件未更改。'
      state.textContent = message
      toast(message)
    } catch (e) {
      if (e instanceof StaleReview) await checkLegacy()
      else buttons.forEach((button) => (button.disabled = button.id === 'legacyRestore' && !ack.checked))
      state.textContent = e.name === 'Error' ? e.message : '保存失败，未合并。请检查浏览器存储。'
    }
  }
  const ack = $('legacyRestoreAck')
  if (ack) {
    const restore = $('legacyRestore')
    ack.onchange = () => (restore.disabled = !ack.checked)
    restore.onclick = () => { if (ack.checked) commit(true) }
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
