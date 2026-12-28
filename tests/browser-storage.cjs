// Read committed documents through an independent IndexedDB connection.
// A replacement seeds a damaged document without using the app's own decoder.
module.exports = function browserStorage(page, replacement) {
  return page.evaluate((replacement) => new Promise((resolve, reject) => {
    const open = indexedDB.open('xinya')
    open.onerror = () => reject(open.error)
    open.onupgradeneeded = () => open.transaction.abort()
    open.onsuccess = () => {
      const db = open.result
      const stores = ['documents']
      if (db.objectStoreNames.contains('migration')) stores.push('migration')
      const tx = db.transaction(stores, replacement ? 'readwrite' : 'readonly')
      const marker = stores.length === 2 ? tx.objectStore('migration').get('legacy') : null
      db.close()
      const store = tx.objectStore('documents')
      if (replacement) store.put(replacement.value, replacement.key)
      const keys = store.getAllKeys()
      const values = store.getAll()
      tx.onabort = () => reject(tx.error)
      tx.oncomplete = () => resolve({
        documents: Object.fromEntries(keys.result.map((key, i) => [key, values.result[i]])),
        marker: marker?.result,
        local: { ...localStorage },
        session: { ...sessionStorage },
      })
    }
  }), replacement)
}

// Hold the head of the transaction queue until both UI actions have run.
// No sleeps or assumptions about relative storage event delivery.
module.exports.holdWrites = async function holdWrites(p) {
  return p.evaluateHandle(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('xinya')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const tx = request.result.transaction(['documents', 'migration'], 'readwrite')
      request.result.close()
      const store = tx.objectStore('documents')
      let hold = true
      function wait() {
        if (hold) store.get('fixture').onsuccess = wait
      }
      store.get('fixture').onsuccess = () => {
        wait()
        resolve(() => { hold = false })
      }
    }
  }))
}
