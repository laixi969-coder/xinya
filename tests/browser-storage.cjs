// Read committed documents through an independent IndexedDB connection.
// A replacement seeds a damaged document without using the app's own decoder.
module.exports = function browserStorage(page, replacement) {
  return page.evaluate((replacement) => new Promise((resolve, reject) => {
    const open = indexedDB.open('xinya', 1)
    open.onerror = () => reject(open.error)
    open.onupgradeneeded = () => open.transaction.abort()
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction('documents', replacement ? 'readwrite' : 'readonly')
      db.close()
      const store = tx.objectStore('documents')
      if (replacement) store.put(replacement.value, replacement.key)
      const keys = store.getAllKeys()
      const values = store.getAll()
      tx.onabort = () => reject(tx.error)
      tx.oncomplete = () => resolve({
        documents: Object.fromEntries(keys.result.map((key, i) => [key, values.result[i]])),
        local: { ...localStorage },
        session: { ...sessionStorage },
      })
    }
  }), replacement)
}
