const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const { validEconomics, compareEconomics } = vm.runInNewContext(
  fs.readFileSync('src/ui/economics.js', 'utf8') + '\n;({validEconomics,compareEconomics})',
)
const retail = Object.freeze({
  price: 10, cost: 5, fee: 20, fixed: 0, volume: 85, stock: 100, capacity: 100, available: true,
})
const premium = Object.freeze({ ...retail, price: 12, cost: 6.5 })
const group = Object.freeze({ ...retail, price: 9, fee: 0, fixed: 90, volume: 60, stock: 0 })
const compare = (...rows) => structuredClone(compareEconomics(Object.freeze(rows)))

test('同周期试算按实际备货计成本，严格超过基准，配送成本和可用条件改变排序', () => {
  assert.deepEqual(compare(retail, premium, group), {
    results: [
      { net: 18000, reason: '', breakEven: 63, beat: 86 },
      { net: 16600, reason: '', breakEven: 68, beat: 87 },
      { net: 15000, reason: '', breakEven: 23, beat: 68 },
    ],
    leaders: [0],
  })
  const more = { ...group, volume: 68 }
  const win = compare(retail, premium, more)
  assert.equal(win.results[2].net, 18200)
  assert.deepEqual(win.leaders, [2])
  const costly = compare(retail, premium, { ...more, fixed: 180 })
  assert.equal(costly.results[2].net, 9200)
  assert.deepEqual(costly.leaders, [0])
  const missing = compare(retail, premium, { ...more, available: false })
  assert.deepEqual(missing.leaders, [0])
  assert.match(missing.results[2].reason, /履约/)
  assert.equal(missing.results[2].beat, null)
  assert.equal(missing.results[2].breakEven, null)
})

test('超出产能的高结余不参与比较，基准不可行时不输出超越门槛', () => {
  const over = { ...retail, volume: 110 }
  const noStock = { ...group, stock: 105 }
  const result = compare(over, premium, noStock)
  assert.deepEqual(result.leaders, [1])
  assert.match(result.results[0].reason, /销量/)
  assert.equal(result.results[0].breakEven, 63)
  assert.match(result.results[2].reason, /备量/)
  assert.equal(result.results[2].breakEven, null)
  for (const x of result.results) assert.equal(x.beat, null)
  assert.deepEqual(compare(over, noStock, { ...group, capacity: 0 }).leaders, [])
})

test('亏损、并列、超越但仍亏损，以及单位贡献为负的情况', () => {
  const tie = { ...group, volume: 68, fixed: 92 }
  assert.deepEqual(compare(retail, premium, tie).leaders, [0, 2])
  const loss = { ...retail, volume: 0 }
  const falling = { ...retail, stock: 15, cost: 9, volume: 90 }
  const { results, leaders } = compare(loss, { ...premium, price: 0 }, falling)
  assert.deepEqual(leaders, [])
  assert.equal(results[1].breakEven, null)
  assert.equal(results[2].breakEven, null)
  assert.equal(results[2].beat, 0)
  const zero = { ...retail, price: 0, cost: 0, fee: 100 }
  const flat = compare(zero, zero, zero)
  assert.deepEqual(flat.leaders, [0, 1, 2])
  assert.deepEqual(flat.results[0], { net: 0, reason: '', breakEven: 0, beat: null })
})

test('只在周期总额扣渠道费时四舍五入到分，最大金额保留分位精度', () => {
  const small = { ...retail, price: 0.01, cost: 0, volume: 1, fee: 50 }
  const large = {
    ...retail, price: 999999.99, cost: 0.01, fee: 99.99, fixed: 100000000,
    volume: 995001, stock: 1000000, capacity: 1000000,
  }
  const { results } = compare(small, { ...small, volume: 2 }, large)
  assert.equal(results[0].net, 0)
  assert.equal(results[0].beat, 2)
  assert.equal(results[1].net, 1)
  assert.equal(results[2].net, -50990100)
  assert.ok(Number.isSafeInteger(results[2].net))
})

test('拒绝稀疏数组、缺失或越界字段、非数值、伪布尔及小数精度溢出', () => {
  for (const patch of [
    { volume: 0.5 }, { stock: -1 }, { price: 1.001 }, { fixed: 100000001 },
    { capacity: 1000001 }, { price: 1000001 }, { cost: Infinity }, { fee: 100.01 },
    { fee: -1 }, { fee: NaN }, { available: 'false' }, { volume: null },
    { cost: '1.00' }, { extra: 'x' }, { price: 1e-10 },
  ]) {
    const invalid = { ...retail, ...patch }
    assert.equal(validEconomics(invalid), false)
    assert.throws(() => compare(invalid, group, premium))
  }
  assert.ok(validEconomics({ ...retail, price: 0.29, fee: 2.01, cost: 0.07 }))
  for (const row of [undefined, null, {}, [], Object.create(retail)]) assert.equal(validEconomics(row), false)
  for (const rows of [null, [], [retail], [retail, , group], [retail, group, group, group]])
    assert.throws(() => compareEconomics(rows))
})

test('用小规模穷举对照随机输入，逐项复核最低可行销量及推荐', () => {
  let seed = 12345
  const draw = n => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed % n
  }
  for (let cycle = 0; cycle < 1000; cycle++) {
    const rows = Array.from({ length: 3 }, () => ({
      price: draw(1000) / 100, cost: draw(400) / 100, fee: draw(10001) / 100,
      fixed: draw(1000) / 100, volume: draw(31), stock: draw(20), capacity: draw(30) + 10,
      available: draw(13) !== 0,
    }))
    const { leaders, results } = compare(...rows)
    const net = (r, v) => {
      const gross = Math.round(r.price * 100) * v
      return gross - Math.round(gross * Math.round(r.fee * 100) / 10000) -
        Math.max(r.stock, v) * Math.round(r.cost * 100) - Math.round(r.fixed * 100)
    }
    const ready = r => r.available && Math.max(r.volume, r.stock) <= r.capacity
    const baseline = net(rows[0], rows[0].volume)
    const best = Math.max(0, ...rows.filter(ready).map(r => net(r, r.volume)))
    const winners = []
    rows.forEach((r, i) => {
      const x = results[i]
      assert.equal(x.net, net(r, r.volume))
      assert.equal(!x.reason, ready(r))
      if (ready(r) && x.net === best) winners.push(i)
      let breakEven = null, beat = null
      if (r.available && r.stock <= r.capacity) {
        for (let v = 0; v <= r.capacity; v++) {
          if (net(r, v) >= 0) breakEven ??= v
          if (ready(rows[0]) && net(r, v) > baseline) beat ??= v
        }
      }
      assert.equal(x.breakEven, breakEven)
      assert.equal(x.beat, beat)
    })
    assert.deepEqual(leaders, winners)
  }
})
