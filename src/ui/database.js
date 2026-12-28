// The upgrade transaction owns both the documents and the migration marker.
// Once committed, missing documents are empty, never an invitation to backfill.
const dataKeys = ['ideas-v1', 'req-1', 'v1', 'llm-v1', 'image-prefs-v1'].map((k) => 'category-room/' + k)
const [plansKey, studiesKey] = dataKeys
let startupData = new Map()
let startupMarker = {}
let startupError = ''
let database

function storageFailure(message) {
  startupError = message + ' 当前页面只读，记录可能不完整。请保留未保存的内容后刷新。'
  const warning = document.getElementById('storageError') || document.createElement('p')
  warning.id = 'storageError'
  warning.setAttribute('role', 'alert')
  warning.textContent = startupError
  document.body.prepend(warning)
}

function legacyData() {
  return new Map(dataKeys.map((key) => [key, localStorage.getItem(key)]))
}

// Compare exact old snapshots without keeping a second copy of deleted material.
async function fingerprint(text) {
  if (text == null) return null
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
}

async function legacyIndex(data) {
  const index = {}
  for (const [key, raw] of data) {
    const entry = { hash: await fingerprint(raw) }
    if (raw && (key === plansKey || key === studiesKey)) {
      try {
        const records = JSON.parse(raw)
        const ids = new Set()
        for (const row of records) {
          if (typeof row?.uid !== 'string' || !/^\w+$/.test(row.uid) || ids.has(row.uid)) throw Error()
          ids.add(row.uid)
        }
        entry.rows = await Promise.all(records.map(async (r) => [r.uid, await fingerprint(JSON.stringify(r))]))
      } catch {
        // The normal decoder reports malformed records. Never guess their origin.
        entry.invalid = true
      }
    }
    index[key] = entry
  }
  return index
}

function openDatabase(legacy, baseline) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('xinya', 4)
    let blocked = false
    open.onblocked = () => {
      blocked = true
      reject(Error('其他页面正在使用旧数据库。请关闭旧页面。'))
    }
    open.onupgradeneeded = (event) => {
      const tx = open.transaction
      // A blocked request can still resume after we have entered read-only mode.
      if (blocked) return tx.abort()
      // Older writers do not check restore generations or review sequence numbers.
      // Preserve their exact baseline, including any still unreviewed changes.
      if (event.oldVersion >= 2) return
      if (!legacy) return tx.abort()
      const docs = event.oldVersion ? tx.objectStore('documents') : open.result.createObjectStore('documents')
      const meta = open.result.createObjectStore('migration')
      const count = docs.count()
      count.onsuccess = () => {
        if (!count.result) {
          for (const [key, raw] of legacy) if (raw !== null) docs.put(raw, key)
          meta.put(baseline, 'legacy')
          return
        }
        // v1 had no baseline. A difference could be a deliberate deletion in
        // IndexedDB or a later legacy write. Preserve both until reviewed.
        let left = dataKeys.length
        for (const [key, raw] of legacy) {
          const read = docs.get(key)
          read.onsuccess = () => {
            if (raw !== null && read.result !== raw) baseline[key].unknown = true
            if (!--left) meta.put(baseline, 'legacy')
          }
        }
      }
    }
    open.onerror = () => reject(Error('无法打开浏览器存储或迁移旧数据。请检查浏览器设置和可用空间。'))
    open.onsuccess = () => {
      const connection = open.result
      if (blocked) return connection.close()
      connection.onversionchange = () => {
        connection.close()
        storageFailure('其他页面正在升级或删除数据库。')
      }
      connection.onclose = () => storageFailure('浏览器存储连接已中断。')
      resolve(connection)
    }
  })
}

// Only user writes need a navigation warning. Interrupted upgrades roll back.
let pendingWrites = 0
function warnBeforeLeaving(event) {
  event.preventDefault()
  event.returnValue = true
}
async function writeData(keys, update, updateMarker) {
  if (++pendingWrites === 1) window.addEventListener('beforeunload', warnBeforeLeaving)
  try {
    await transact(keys, update, updateMarker)
  } finally {
    if (--pendingWrites === 0) window.removeEventListener('beforeunload', warnBeforeLeaving)
  }
}

// Never await in a live transaction. Read, validate and stage all documents
// synchronously in its last read callback, then publish only on completion.
function transact(keys, update, updateMarker) {
  return new Promise((resolve, reject) => {
    if (startupError) return reject(Error(startupError))
    const stores = !update || updateMarker ? ['documents', 'migration'] : ['documents']
    let tx
    try {
      tx = update
        ? database.transaction(stores, 'readwrite', { durability: 'strict' })
        : database.transaction(stores, 'readonly')
    } catch {
      storageFailure('无法连接浏览器存储。')
      return reject(Error(startupError))
    }
    const store = tx.objectStore('documents')
    const marker = stores.length === 2 && tx.objectStore('migration').get('legacy')
    const raw = new Map()
    let failure
    tx.oncomplete = () => resolve({ raw, baseline: marker && marker.result })
    tx.onabort = () => reject(failure || Error('无法写入浏览器存储，请先导出备份。'))
    for (const key of keys) {
      const request = store.get(key)
      request.onsuccess = () => {
        raw.set(key, request.result)
        if (!update || raw.size !== keys.length) return
        try {
          const writes = update(raw, marker && marker.result)
          const nextMarker = updateMarker?.(marker.result)
          if (nextMarker) tx.objectStore('migration').put(nextMarker, 'legacy')
          for (const [id, value] of writes) store.put(value, id)
        } catch (err) {
          failure = err
          try {
            tx.abort()
          } catch {
            // A store error may already have aborted the transaction.
          }
        }
      }
    }
  })
}

// Only the first upgrade in the browser's queue receives a blocked event.
// Keep later pages informative without imposing a deadline on a valid upgrade.
const waitingForStorage = setTimeout(() => {
  const status = document.createElement('p')
  status.id = 'storageWaiting'
  status.setAttribute('role', 'status')
  status.textContent = '正在等待浏览器存储，请关闭旧版页面。数据较多时请稍候。'
  document.body.prepend(status)
}, 1500)
try {
  let legacy
  try {
    legacy = legacyData()
  } catch {
    // An existing migration marker lets us open without localStorage.
  }
  database = await openDatabase(legacy, legacy && await legacyIndex(legacy))
  const snapshot = await transact(dataKeys)
  if (!dataKeys.every((key) => snapshot.baseline?.[key] && 'hash' in snapshot.baseline[key]))
    throw Error('无法确认迁移状态。')
  startupData = snapshot.raw
  startupMarker = snapshot.baseline
} catch (error) {
  storageFailure(error.name === 'Error' ? error.message : '无法打开浏览器存储或迁移旧数据。')
} finally {
  clearTimeout(waitingForStorage)
  document.getElementById('storageWaiting')?.remove()
}
