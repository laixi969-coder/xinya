const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')

const api = vm.runInNewContext(
  ['team', 'sales', 'venue-pass', 'cohorts'].map((name) => fs.readFileSync('src/ui/' + name + '.js', 'utf8')).join('\n;\n') +
    '\n;({readBatches, saleBinding, saleTotals, venuePassNotice, venuePassSummary, deliverySessions, venuePeaks, subscriptionReview, salesGroups})',
  { document: { addEventListener() {} } },
)
const order = {
  id: 'paid1', sampleId: 'pilot1', sampleName: '安静区', source: '东区', channel: '前台',
  proof: '四次卡001-010', bias: 'regular', independent: true, date: '2025-03-01',
  reach: 15, paid: 10, delivered: 10, refunded: 0, repeat: null, units: 10,
  price: 120, variable: 150, fixed: 300, spend: 50,
  resource: '安静区', scheduledOn: '2025-03-05', attendedOn: '2025-03-05',
  startTime: '18:00', endTime: '21:00', seats: 10, passUses: 4,
}
const read = (changes) => api.readBatches([{ ...order, ...changes }])[0]
const slot = '2025-03-06|18:00|21:00|10'

test('次卡按首访、后续核销、退款和失效清算，重开不重复计费，已使用席位保留', () => {
  assert.match(api.venuePassNotice([read()]), /待核销 30 次/)
  const row = read({ redemptions: slot + ';2025-03-07|19:00|21:00|6', expiredUses: 2 })
  const [restored] = api.readBatches(JSON.parse(JSON.stringify([row])))
  assert.equal(api.saleBinding([row]), api.saleBinding([restored]))
  assert.match(api.venuePassSummary(restored), /已核销 26 \/ 40 次，剩余 12 次.*已失效 2 次/)
  assert.deepEqual(api.saleTotals([restored]), api.saleTotals([read()]))
  const group = read({ refunded: 2, units: 8, expiredUses: 1 })
  assert.match(api.venuePassSummary(group), /剩余 23 次.*退款释放 6 次/)
  const returned = read({ refunded: 10, units: 0, redemptions: slot })
  assert.match(api.venuePassSummary(returned), /剩余 0 次.*退款释放 20 次/)
  assert.equal(api.venuePassNotice([returned]), '')
  const groupRefund = read({ delivered: 1, paid: 1, refunded: 1, units: null, redemptions: slot })
  assert.match(api.venuePassSummary(groupRefund), /剩余 0 次.*退款释放 20 次/)
  const cancelled = read({ delivered: 0, cancelled: 10, units: 0, seats: 0, attendedOn: '' })
  assert.equal(api.venuePassNotice([cancelled]), '')
  const sameTime = read({ attendedOn: '2025-03-06', startTime: '19:00', endTime: '22:00' })
  const { sessions } = api.deliverySessions('venue', [returned, sameTime])
  assert.equal(Math.max(...api.venuePeaks(sessions).map((p) => p.seats)), 20)
  assert.equal(api.venuePassNotice([read({ delivered: 0, units: 0, seats: 0, attendedOn: '' })]), '')
})

test('次卡核销在边界拒绝重复、超额、重叠超出卡数及伪造日期，连续时段可用', () => {
  const another = '2025-03-06|21:00|22:00|10'
  assert.match(api.venuePassSummary(read({ redemptions: slot + '\n' + another })), /剩余 10 次/)
  for (const changes of [
    { passUses: 0 }, { passUses: 1.5 }, { passUses: undefined, redemptions: slot },
    { passUses: '4' }, { passUses: 999999999 }, { expiredUses: -1 }, { expiredUses: 31 },
    { expiredUses: 21, redemptions: slot }, { redemptions: slot + ';' + slot },
    { redemptions: slot + ';2025-03-06|20:00|22:00|1' },
    { redemptions: '2025-03-05|19:00|20:00|2' }, { redemptions: '2025-03-04|21:00|22:00|1' },
    { redemptions: '2025-03-07|21:00|19:00|1' }, { redemptions: '2025-03-07|19:00|20:00|11' },
    { redemptions: '9999-12-31|10:00|11:00|1' }, { redemptions: '2025-03-07|19:00|20:00|1.5' },
    { redemptions: [{ attendedOn: '2025-03-09', startTime: '19:00', endTime: '20:00', seats: 1, extra: 1 }] },
    { activatedOn: '2025-02-28' }, { activatedOn: '2025-03-06' }, { activatedOn: '2025-02-29' },
  ]) assert.throws(() => read(changes), /卡|次|核销|激活日/)
})

test('月卡按激活先后判断最近到期组，保留付款日；未明确激活日时按首访，未到期不进覆盖率', () => {
  const ago = (n) => {
    const now = new Date()
    now.setDate(now.getDate() - n)
    return now.toLocaleDateString('sv-SE')
  }
  const latest = read({
    price: 299, passUses: null, date: ago(90), scheduledOn: ago(1), attendedOn: ago(1),
    activatedOn: ago(30), mature: 10, repeat: 0,
  })
  const other = read({
    price: 299, passUses: null, date: ago(70), scheduledOn: ago(60), attendedOn: ago(60),
    source: '西区', proof: '月卡011-020', id: 'paid2', mature: 10, repeat: 5,
  })
  function review(change) {
    const batches = [{ ...latest, ...change }, other]
    const [{ cost, period, rows }] = api.salesGroups({ batches, subject: 'venue' })
    return api.subscriptionReview({
      kind: 'subscription', subject: 'venue', actual: true, saleBinding: api.saleBinding(rows),
      cohorts: [{ ...latest, days: 30 }], batches, cost, period,
    })
  }
  assert.match(review({}).risk, new RegExp(ago(30) + ' 激活批次到期后尚无同客正常价续费'))
  assert.match(review({ activatedOn: ago(29) }).risk, /观察期冲突/)
  const waiting = review({ activatedOn: undefined, mature: 0, repeat: null })
  assert.equal(waiting.risk, '')
  assert.equal(waiting.coverage, '')
  assert.match(review({ mature: 1, repeat: 1 }).coverage, /覆盖率 1 \/ 10 人/)
})
