// All tabs use the same object store. Read the latest documents, validate and
// stage the entire change in one readwrite transaction. Never await inside it.
const startupData = new Map()
let startupError = ''
let database

// Only user writes need a navigation warning. An interrupted migration can
// safely be retried from the original documents on the next load.
let pendingWrites = 0
function warnBeforeLeaving(event) {
  event.preventDefault()
  event.returnValue = true
}
async function writeData(keys, update) {
  if (++pendingWrites === 1) window.addEventListener('beforeunload', warnBeforeLeaving)
  try {
    await transact(keys, update)
  } finally {
    if (--pendingWrites === 0) window.removeEventListener('beforeunload', warnBeforeLeaving)
  }
}

function transact(keys, update) {
  return new Promise((resolve, reject) => {
    if (startupError) return reject(Error(startupError))
    const tx = database.transaction('documents', 'readwrite')
    const store = tx.objectStore('documents')
    const raw = new Map()
    let failure
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(failure || Error('无法写入浏览器存储，请先导出备份。'))
    for (const key of keys) {
      const request = store.get(key)
      request.onsuccess = () => {
        raw.set(key, request.result)
        if (raw.size !== keys.length) return
        try {
          for (const [id, value] of update(raw)) store.put(value, id)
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

try {
  database = await new Promise((resolve, reject) => {
    const open = indexedDB.open('xinya', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('documents')
    open.onerror = open.onblocked = () => reject(Error('无法打开浏览器存储'))
    open.onsuccess = () => {
      const connection = open.result
      connection.onversionchange = () => connection.close()
      if (startupError) connection.close()
      else resolve(connection)
    }
  })
  const keys = ['ideas-v1', 'req-1', 'v1', 'llm-v1', 'image-prefs-v1'].map((k) => 'category-room/' + k)
  await transact(keys, (current) => {
    const migrated = new Map()
    for (const [key, value] of current) {
      // Leave the old version's data untouched. An existing document (including
      // an empty array after a deletion) always wins over a legacy copy.
      const raw = value === undefined ? localStorage.getItem(key) : value
      startupData.set(key, raw)
      if (value === undefined && raw !== null) migrated.set(key, raw)
    }
    return migrated
  })
} catch {
  startupError = '无法打开浏览器存储或迁移旧数据。当前页面只读，记录可能不完整。请检查浏览器设置和可用空间后刷新。'
  const warning = document.createElement('p')
  warning.id = 'storageError'
  warning.setAttribute('role', 'alert')
  warning.textContent = startupError
  document.body.prepend(warning)
}
