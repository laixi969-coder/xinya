// Compare the records we edited with the last data actually read. A stale
// tab can add another record but must not undo a change or deletion elsewhere.
function recordStore(key, parse) {
  let snapshot = new Map()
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
    rows = decode(JSON.parse(source ?? '[]'))
    snapshot = index(rows)
  } catch {
    damaged = true
  }
  function stage(rows, raw, prior, originals) {
    const state = index(rows)
    let payload
    if (originals) {
      // Readers supply defaults. Re-encoding an untouched row would change its
      // legacy fingerprint and could discard fields unknown to this reader.
      payload = JSON.stringify(rows.map((row) =>
        state.get(row.uid) === prior.get(row.uid) ? originals.get(row.uid) : row))
    }
    return {
      rows,
      payload,
      accept() {
        source = payload ?? raw
        snapshot = state
      },
    }
  }
  function edit(next, editing, write = true) {
    // Capture the baseline before queuing. An earlier save in this tab may
    // finish while this command is waiting for its transaction.
    const base = snapshot, original = source
    const ids = write && new Set(next.map((row) => row.uid))
    return {
      key,
      removed: write ? [...base.keys()].filter((id) => !ids.has(id)) : [],
      prepare(raw) {
        if (damaged && !write && !editing) return { rows: next }
        if (damaged) throw Error('原记录有损坏，已阻止覆盖。请先导出备份。')
        // An unchanged companion document needs no parsing or serialization.
        if (raw === original) {
          if (!write) return { rows: next }
          return stage(next, raw, base, byUid(JSON.parse(raw ?? '[]')))
        }
        const stored = JSON.parse(raw ?? '[]')
        const current = decode(stored)
        if (damaged) throw Error('检测到损坏的记录，未覆盖原数据。')
        const previous = byUid(JSON.parse(original ?? '[]')), latest = byUid(stored), local = byUid(next)
        const mine = index(next),
          theirs = index(current),
          changed = new Set()
        for (const id of new Set([...base.keys(), ...mine.keys()])) {
          const dirty = base.get(id) !== mine.get(id)
          if (dirty && !write) throw Error('本页有未保存的记录，请先导出备份。')
          if (!dirty && id !== editing) continue
          // A legacy merge can change fields the editor does not display.
          const saved = JSON.stringify(latest.get(id))
          if (saved !== JSON.stringify(previous.get(id)) && saved !== JSON.stringify(local.get(id)))
            throw Error('另一页面已更改此记录。请先导出当前版本，刷新后再对照。')
          if (dirty) changed.add(id)
        }
        // Preserve references held by open forms and pending analyses only
        // when the stored record still matches what the editor has seen.
        const merged = next.filter((x) => changed.has(x.uid))
        for (const row of current) {
          if (changed.has(row.uid)) continue
          merged.push(mine.get(row.uid) === theirs.get(row.uid) ? local.get(row.uid) : row)
        }
        return stage(merged, raw, theirs, changed.size ? latest : null)
      },
    }
  }
  return { rows, edit, damaged }
}

async function saveRecords(edits, validate) {
  let staged
  const deletions = edits.filter((edit) => edit.removed.length)
  function rememberDeletions(marker) {
    for (const { key, removed } of deletions) {
      const entry = marker[key]
      entry.removed = [...new Set([...(entry.removed || []), ...removed])]
    }
    return marker
  }
  try {
    await writeData(edits.map((edit) => edit.key), (raw) => {
      const writes = new Map()
      staged = edits.map((edit) => {
        const result = edit.prepare(raw.get(edit.key))
        if (result.payload !== undefined) writes.set(edit.key, result.payload)
        return result
      })
      validate?.(...staged.map((result) => result.rows))
      return writes
    }, deletions.length ? rememberDeletions : undefined)
  } catch (e) {
    return { error: e.name === 'Error' && e.message ? e.message : '无法写入浏览器存储，请先导出备份。' }
  }
  for (const result of staged) result.accept?.()
  return { rows: staged.map((result) => result.rows) }
}
