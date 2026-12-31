const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')

const api = vm.runInNewContext(
  ['team', 'spec', 'sales', 'device-updates'].map(k => fs.readFileSync('src/ui/' + k + '.js', 'utf8')).join('\n;\n') +
    '\n;({validDeviceUpdates, deviceUpdateHold, deviceUpdateState})',
  { document: { addEventListener() {} } },
)
const from = { hardware: '腕带 A', firmware: '1', app: '1.1' }
const to = { ...from, firmware: '2' }
const spec = { id: 'spec1' }
const sample = { id: 'alpha', spec, date: '2025-02-01', deviceVersion: from, checks: [{ result: 'pass' }] }
const firmware = {
  sampleId: 'alpha', date: '2025-03-01', from, to, phoneOS: '安卓 14', devices: 20, updated: 19,
  synced: 19, restored: 1, compatible: true, rollback: true, proof: 'Firmware-1',
  usage: '一台回退，其余均同步', supply: '无物料变化，支持成本已核',
}
const review = { date: '2025-03-03', reviewer: '复核员', reason: '核对已回退设备后限本批放行' }
const reviewed = { ...firmware, review }
const app = { ...firmware, date: '2025-04-01', from: to, to: { ...to, app: '3' }, proof: 'app-2' }
const project = (...deviceUpdates) => ({ spec, samples: [sample], deviceUpdates })

test('存量升级 · 未恢复、未同步或未核实回退均需整改，不能在导入时附加通过意见', () => {
  for (const problem of [
    { compatible: false }, { rollback: false }, { restored: 0 }, { synced: 18 },
    { updated: 0, synced: 0, restored: 20 },
  ]) {
    const x = { ...firmware, ...problem }
    assert.ok(api.validDeviceUpdates(project(x)))
    assert.equal(api.deviceUpdateHold(project(x)).blocked, true)
    assert.equal(api.validDeviceUpdates(project({ ...x, review })), false)
  }
  assert.equal(api.deviceUpdateHold(project(firmware)).label, '升级待复核')
  assert.equal(api.deviceUpdateHold(project(reviewed)), null)
  assert.equal(api.validDeviceUpdates(project(reviewed, app)), true)
  assert.equal(api.deviceUpdateState(project(reviewed, app)).from.firmware, '2')
  assert.equal(api.deviceUpdateHold(project(reviewed, app)).label, '升级待复核')
})

test('存量升级 · 拒绝错版、重复凭据、日期倒挂、虚报数量与跨硬件复用', () => {
  for (const patch of [
    { sampleId: 'missing' }, { date: '2025-03-02' }, { date: '2025-04-31' }, { proof: 'Ｆirmware -1' },
    { from }, { to }, { to: { ...app.to, hardware: '腕带 B' } }, { phoneOS: '' }, { usage: '' },
    { devices: 0 }, { updated: -1 }, { synced: 20 }, { restored: 2 }, { synced: 1.5 }, { rollback: 'yes' },
    { review: { ...review, reviewer: '' } }, { review }, { passed: true },
  ]) assert.equal(api.validDeviceUpdates(project(reviewed, { ...app, ...patch })), false, JSON.stringify(patch))
  assert.equal(api.validDeviceUpdates(project(firmware, app)), false)
  const t = project(reviewed)
  t.samples = [{ ...sample, checks: [{ result: 'fail' }] }]
  assert.equal(api.validDeviceUpdates(t), false)
})
