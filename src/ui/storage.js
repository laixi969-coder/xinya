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
  const index = (rows) => new Map(rows.map((x) => [x.uid, JSON.stringify(parse(x))]))
  let rows = []
  try {
    rawAtLoad = localStorage.getItem(key)
    rows = decode(rawAtLoad)
    snapshot = index(rows)
  } catch {
    damaged = true
  }
  function save(next) {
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
          if (snapshot.get(id) === mine.get(id)) continue
          if (theirs.get(id) !== snapshot.get(id) && theirs.get(id) !== mine.get(id))
            return { error: '另一页面已更改此记录。请先导出当前版本，刷新后再对照。' }
          changed.add(id)
        }
        merged = [...next.filter((x) => changed.has(x.uid)), ...current.filter((x) => !changed.has(x.uid))]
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
