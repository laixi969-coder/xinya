// Compare the records we edited with the last data actually read. A stale
// tab can add another record but must not undo a change or deletion elsewhere.
function recordStore(key, parse) {
  let snapshot = new Map(),
    rawAtLoad = null,
    damaged = false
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
    rawAtLoad = localStorage.getItem(key)
    rows = decode(rawAtLoad)
    snapshot = index(rows)
  } catch {
    damaged = true
  }
  function save(next, editing) {
    try {
      if (damaged) return { error: '原记录有损坏，已阻止覆盖。请先导出备份。' }
      const raw = localStorage.getItem(key)
      let merged = next
      if (raw !== rawAtLoad) {
        const current = decode(raw)
        if (damaged) return { error: '检测到损坏的记录，未覆盖原数据。' }
        const mine = index(next),
          theirs = index(current),
          changed = new Set()
        for (const id of new Set([...snapshot.keys(), ...mine.keys()])) {
          // An open editor holds its own copy. Merging another row must not
          // advance that editor's baseline past an unseen edit or deletion.
          const dirty = snapshot.get(id) !== mine.get(id)
          if (!dirty && id !== editing) continue
          if (theirs.get(id) !== snapshot.get(id) && theirs.get(id) !== mine.get(id))
            return { error: '另一页面已更改此记录。请先导出当前版本，刷新后再对照。' }
          if (dirty) changed.add(id)
        }
        // Keep references held by open forms and pending analyses when both
        // tabs agree on a row. For other rows preserve the latest saved order.
        const local = new Map(next.map((x) => [x.uid, x]))
        merged = next.filter((x) => changed.has(x.uid))
        for (const row of current) {
          if (changed.has(row.uid)) continue
          merged.push(mine.get(row.uid) === theirs.get(row.uid) ? local.get(row.uid) : row)
        }
      }
      const state = index(merged),
        payload = JSON.stringify(merged)
      localStorage.setItem(key, payload)
      rawAtLoad = payload
      snapshot = state
      return { rows: merged }
    } catch {
      return { error: '无法写入浏览器存储，请先导出备份。' }
    }
  }
  return { rows, save, damaged }
}
