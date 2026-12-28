// Unit tests share committed documents across simulated page snapshots.
// Browser tests separately exercise real IndexedDB scheduling and aborts.
const vm = require('node:vm')
const fs = require('node:fs')
const source = fs.readFileSync('src/ui/storage.js', 'utf8')
function memoryStorage() {
  const data = new Map()
  let baseline = {}
  const api = {
    startupData: data,
    get startupMarker() { return baseline },
    async transact() { return { baseline } },
    async writeData(keys, update, updateMarker) {
      const marker = structuredClone(baseline)
      for (const key of keys) marker[key] ??= {}
      const writes = update(new Map(keys.map((key) => [key, data.get(key)])), marker)
      const next = updateMarker?.(marker)
      if (data.full) throw Error('容量不足')
      if (next) baseline = next
      for (const [key, value] of writes) data.set(key, value)
    },
  }
  const { recordStore, saveRecords } = vm.runInNewContext(source + '\n;({recordStore,saveRecords})', api)
  function open(key, parse = (x) => x) {
    const shelf = recordStore(key, parse)
    return {
      rows: shelf.rows,
      async save(next, editing) {
        const result = await saveRecords([shelf.edit(next, editing)])
        return result.error ? result : { rows: result.rows[0] }
      },
    }
  }
  return { data, api, open }
}
module.exports = memoryStorage
