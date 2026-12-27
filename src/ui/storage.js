// Compare the records we edited with the last data actually read. A stale
// tab can add another record but must not undo a change or deletion elsewhere.
function recordStore(key, parse) {
  let snapshot = new Map()
  let source = startupData.get(key) ?? undefined
  let damaged = false
  function decode(raw) {
    const input = JSON.parse(raw ?? '[]')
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
    rows = decode(source)
    snapshot = index(rows)
  } catch {
    damaged = true
  }
  function stage(rows, state, raw, changed) {
    const payload = changed ? JSON.stringify(rows) : undefined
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
    return {
      key,
      prepare(raw) {
        if (damaged && !write && !editing) return { rows: next }
        if (damaged) throw Error('原记录有损坏，已阻止覆盖。请先导出备份。')
        // An unchanged companion document needs no parsing or serialization.
        if (raw === original) {
          if (!write) return { rows: next }
          return stage(next, index(next), raw, true)
        }
        const current = decode(raw)
        if (damaged) throw Error('检测到损坏的记录，未覆盖原数据。')
        const mine = index(next),
          theirs = index(current),
          changed = new Set()
        for (const id of new Set([...base.keys(), ...mine.keys()])) {
          const dirty = base.get(id) !== mine.get(id)
          if (dirty && !write) throw Error('本页有未保存的记录，请先导出备份。')
          if (!dirty && id !== editing) continue
          if (theirs.get(id) !== base.get(id) && theirs.get(id) !== mine.get(id))
            throw Error('另一页面已更改此记录。请先导出当前版本，刷新后再对照。')
          if (dirty) changed.add(id)
        }
        // Preserve references held by open forms and pending analyses only
        // when the stored record still matches what the editor has seen.
        const local = new Map(next.map((x) => [x.uid, x]))
        const merged = next.filter((x) => changed.has(x.uid))
        for (const row of current) {
          if (changed.has(row.uid)) continue
          merged.push(mine.get(row.uid) === theirs.get(row.uid) ? local.get(row.uid) : row)
        }
        return stage(merged, index(merged), raw, changed.size > 0)
      },
    }
  }
  return { rows, edit, damaged }
}

async function saveRecords(edits, validate) {
  let staged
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
    })
  } catch (e) {
    return { error: e.name === 'Error' && e.message ? e.message : '无法写入浏览器存储，请先导出备份。' }
  }
  for (const result of staged) result.accept?.()
  return { rows: staged.map((result) => result.rows) }
}
