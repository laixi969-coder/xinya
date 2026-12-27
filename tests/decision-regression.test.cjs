const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')

const { readBatches, scopedSales, salesEvidence } = vm.runInNewContext(
  fs.readFileSync('src/ui/sales.js', 'utf8') + '\n;({readBatches, scopedSales, salesEvidence})',
  { latestSample: (t) => t.sample, sampleVerdict: () => 'pass', deliveryProfiles: {}, physicalStages: ['功能样'] },
)

const first = {
  id: 'sale1', sampleId: 'samp1', sampleName: 'A', bias: 'regular', independent: true, date: '2025-01-01',
  source: 'café', proof: '订单1', channel: '门店', reach: 5, paid: 5, delivered: 5, refunded: 0, repeat: null,
  price: 20, variable: 10, spend: 1, fixed: 1,
}
const second = { ...first, id: 'sale2', source: '社区', proof: '订单2' }
function assess(...rows) {
  const r = {
    batches: readBatches(rows), period: first.date,
    cost: { revenue: 20, variable: 2, spend: 2, fixed: 2, orders: 10, buyers: 10 },
  }
  const t = { spec: {}, sample: { id: first.sampleId, name: first.sampleName, stage: '功能样', date: first.date } }
  return salesEvidence(scopedSales(r, t))
}

test('同日客源去除不可见字符后仍需按组合字符去重', () => {
  assert.equal(assess(first, second).complete, true)
  assert.equal(assess(first, { ...second, source: 'cafe\u200b\u0301' }).complete, false)
})

test('历史记录中跨样品、价格和促销复用的凭据不能支持正常价扩量', () => {
  for (const extra of [{ sampleId: 'samp2' }, { price: 18 }, { bias: 'discount' }]) {
    const old = { ...first, ...extra, id: 'sale3', proof: '订\u200b单1' }
    const result = assess(first, second, old)
    assert.equal(result.complete, false)
    assert.match(result.summary, /凭据索引重复/)
    const unrelated = { ...old, proof: '订单3' }
    const duplicate = { ...unrelated, id: 'sale4', proof: '订\u200b单3' }
    assert.equal(assess(first, second, unrelated, duplicate).complete, true)
  }
})
