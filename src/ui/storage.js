// An edit followed by a revert can return to identical bytes. Advance the
// version for every changed uid in the same transaction as its contents.
function bumpGenerations(entry, ids) {
  const generations = new Map(entry.generations)
  for (const id of ids) {
    const version = generations.get(id) ?? 0
    if (!Number.isSafeInteger(version) || version < 0 || !Number.isSafeInteger(version + 1))
      throw Error('记录版本号无效，未覆盖原数据。')
    generations.set(id, version + 1)
  }
  entry.generations = [...generations]
}
function advanceRecords(entry, ids, deleted = []) {
  bumpGenerations(entry, ids)
  const removed = new Set(entry.removed)
  if (entry.kept) {
    const changed = new Set(ids)
    entry.kept = entry.kept.filter(([id]) => !changed.has(id))
    if (!entry.kept.length) delete entry.kept
  }
  for (const id of ids) removed.delete(id)
  for (const id of deleted) removed.add(id)
  if (removed.size) entry.removed = [...removed]
  else delete entry.removed
}

// Import only missing ids. Replacements require a second transaction
// against the exact records the user selected in the differences view.
function stageBackup(backup, entry, versions, stored, normalized) {
  if (!backup.selected()) throw Error('已取消导入。')
  const incoming = new Map()
  if (backup.replacements) {
    for (const { row, saved, generation } of backup.replacements) {
      if (versions.get(row.uid) !== generation ||
          JSON.stringify(stored.get(row.uid)) !== JSON.stringify(saved)) {
        backup.stale = true
        throw Error('核对后记录或保留决定已有变化，请重新核对。')
      }
      incoming.set(row.uid, row)
    }
    entry.replaced = [...new Set([...(entry.replaced || []), ...backup.displaced])]
  } else {
    for (const row of backup.records) {
      const generation = versions.get(row.uid)
      if (stored.has(row.uid)) {
        if (normalized.get(row.uid) !== JSON.stringify(row))
          backup.conflicts.push({ saved: stored.get(row.uid), row, generation })
        continue
      }
      // Rechecking an expired selection never authorizes an insertion.
      if (backup.mode === 'recheck' || (backup.mode === 'retry' && generation !== backup.seen.get(row.uid))) {
        backup.deleted++
        continue
      }
      if (generation !== backup.seen.get(row.uid))
        throw Error('读取备份期间另一页面已删除或核对记录。如需补回，请重新选择文件。')
      incoming.set(row.uid, row)
    }
    backup.added = incoming.size
  }
  return incoming
}

// Compare the records we edited with the last data actually read. A stale
// tab can add another record but must not undo a change or deletion elsewhere.
function recordStore(key, parse) {
  let snapshot = new Map()
  let generations
  let source = startupData.get(key) ?? undefined
  let damaged = false
  const byUid = (rows) => new Map(rows.map((row) => [row.uid, row]))
  function decode(input) {
    if (!Array.isArray(input)) throw Error('记录格式无效')
    const ids = new Set(),
      records = []
    for (const item of input) {
      try {
        const row = parse(item)
        if (!row?.uid || ids.has(row.uid)) throw Error('重复记录')
        ids.add(row.uid)
        records.push(row)
      } catch {
        damaged = true
      }
    }
    return records
  }
  function index(rows) {
    const state = new Map()
    for (const item of rows) {
      const row = parse(item)
      if (!row?.uid || state.has(row.uid)) throw Error('记录编号无效或重复')
      state.set(row.uid, JSON.stringify(row))
    }
    return state
  }
  let rows = []
  try {
    generations = new Map(startupMarker[key]?.generations)
    rows = decode(JSON.parse(source ?? '[]'))
    snapshot = index(rows)
  } catch {
    damaged = true
  }
  function edit(next, editing, { write = true, backup, changesOnly, dependency, merge } = {}) {
    // Capture the baseline before queuing. A delete followed by a restore
    // can bring back byte-identical JSON while invalidating an open form.
    const base = snapshot, original = source, seen = generations
    return {
      key,
      prepare(raw, entry) {
        if (damaged && !write && !editing && !dependency && !backup) return { rows: next }
        if (damaged) throw Error('原记录有损坏，已阻止覆盖。请先导出备份。')
        const currentVersions = new Map(entry.generations)
        const sameVersion = (id) => currentVersions.get(id) === seen.get(id)
        // An empty current study can still depend on a predecessor. Guard both
        // generations, including removal and restoration of identical content.
        if (dependency && !sameVersion(dependency))
          throw Error('另一页面已更改前版研究，请保留输入，刷新后复核。')
        const staleEditor = editing && !sameVersion(editing)
        if (raw === original && !write && !backup && !staleEditor) return { rows: next }
        const mine = index(next), changed = new Set(), removed = []
        for (const id of new Set([...base.keys(), ...mine.keys()])) {
          if (base.get(id) === mine.get(id)) continue
          if (!write) throw Error('本页有未保存的记录，请先导出备份。')
          changed.add(id)
          if (!mine.has(id)) removed.push(id)
        }

        const stored = JSON.parse(raw ?? '[]')
        // A restored row can have exactly the old bytes. Never reuse its old
        // object (including pending analyses and drafts) across versions.
        const current = raw !== original || staleEditor || next.some((row) => !sameVersion(row.uid))
          ? decode(stored) : null
        if (damaged) throw Error('检测到损坏的记录，未覆盖原数据。')
        const originals = byUid(stored)
        const prior = current ? index(current) : base
        const guarded = new Set(changed), alreadySaved = new Set()
        if (editing && !changesOnly) guarded.add(editing)
        if (dependency) guarded.add(dependency)
        const previous = current && byUid(JSON.parse(original ?? '[]'))
        const local = current && byUid(next)
        for (const id of guarded) {
          if (!sameVersion(id)) {
            if (backup) {
              backup.needsRefresh = true
              continue
            }
            // Reconcile identical or explicitly independent edits only in
            // the immediate successor. Delete and restore take two versions.
            if (!changesOnly && changed.has(id) && base.has(id) && mine.has(id) &&
                currentVersions.get(id) === (seen.get(id) ?? 0) + 1) {
              if (prior.get(id) === mine.get(id)) {
                changed.delete(id)
                alreadySaved.add(id)
                continue
              }
              if (merge && id === editing && prior.has(id)) {
                const row = merge(JSON.parse(base.get(id)), JSON.parse(mine.get(id)), JSON.parse(prior.get(id)))
                if (row) {
                  local.set(id, row)
                  continue
                }
              }
            }
            throw Error('另一页面已更改、删除或核对此记录，请先保留输入并刷新。')
          }
          // A legacy merge can change fields the editor does not display.
          if (!current) continue
          const saved = JSON.stringify(originals.get(id))
          if (saved === JSON.stringify(previous.get(id))) continue
          if (backup) backup.needsRefresh = true
          else if (saved !== JSON.stringify(local.get(id)))
            throw Error('另一页面已更改此记录。请先导出当前版本，刷新后再对照。')
        }
        let rows = next
        if (current) {
          rows = next.filter((row) => changed.has(row.uid)).map((row) => local.get(row.uid))
          for (const row of current) {
            if (changed.has(row.uid)) continue
            const reuse = alreadySaved.has(row.uid) ||
              (sameVersion(row.uid) && mine.get(row.uid) === prior.get(row.uid))
            rows.push(reuse ? local.get(row.uid) : row)
          }
        }

        if (backup) {
          const incoming = stageBackup(backup, entry, currentVersions, originals, prior)
          if (incoming.size) {
            rows = backup.replacements
              ? rows.map((row) => incoming.get(row.uid) || row)
              : [...rows, ...incoming.values()]
            for (const id of incoming.keys()) changed.add(id)
          }
        }
        if (changed.size) advanceRecords(entry, changed, removed)
        // Validate against the committed rows, but update a stale page only
        // for the changes it made. Its open form must keep its old baseline.
        const retainEditor = changesOnly && staleEditor && !changed.has(editing)
        if (retainEditor && !changed.size) return { rows, accept: () => next }
        const state = rows === next ? mine : index(rows)
        // Reader defaults must not change an untouched row's fingerprint.
        const payload = changed.size ? JSON.stringify(rows.map((row) =>
          changed.has(row.uid) ? row : originals.get(row.uid))) : undefined
        const committed = new Map(entry.generations)
        let viewed = payload ?? raw, versions = committed
        if (retainEditor) {
          versions = new Map(seen)
          for (const id of changed) versions.set(id, committed.get(id))
          viewed = JSON.stringify(next.map((row) => changed.has(row.uid) ? row : previous.get(row.uid)))
        }
        return {
          rows,
          payload,
          markerChanged: changed.size > 0,
          accept() {
            if (backup?.needsRefresh) return
            source = viewed
            snapshot = retainEditor ? mine : state
            generations = versions
            return retainEditor ? next : rows
          },
        }
      },
    }
  }
  function acceptKeep(before, after) {
    // This tab made the decision. Advance only versions it actually knew,
    // leaving any earlier deletion or restore invisible to a stale form.
    const prior = new Map(before.generations)
    const next = new Map(generations)
    for (const [id, version] of after.generations || []) {
      if (generations.get(id) === prior.get(id)) next.set(id, version)
    }
    generations = next
  }
  // A background save can advance the in-memory baseline while a removal
  // prompt is still open. Bind the action to what the list actually showed.
  const version = (id) => generations?.get(id) ?? 0
  return { rows, edit, damaged, acceptKeep, version }
}

async function saveRecords(edits, validate) {
  let staged
  try {
    await writeData(edits.map((edit) => edit.key), (raw, marker) => {
      const writes = new Map()
      staged = edits.map((edit) => {
        const result = edit.prepare(raw.get(edit.key), marker[edit.key])
        if (result.payload !== undefined) writes.set(edit.key, result.payload)
        return result
      })
      validate?.(...staged.map((result) => result.rows))
      return writes
    }, (marker) => staged.some((result) => result.markerChanged) ? marker : undefined)
  } catch (e) {
    return { error: e.name === 'Error' && e.message ? e.message : '无法写入浏览器存储，请先导出备份。' }
  }
  return { rows: staged.map((result) => result.accept?.() ?? result.rows) }
}
