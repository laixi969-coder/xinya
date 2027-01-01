const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { community, conditions } = require('./community-setup.cjs')

for (const width of [1360, 390])
  for (const mode of ['volunteer', 'donation', 'purchase', 'mixed']) {
    test('社区助老服务 · ' + mode + ' · 选题至 G7、回访与核销 ' + width, async (t) => {
      const { p, nav, click, panel, gate, sign, record, shift, visit, fund, configure, follow, reopenCompleted } =
        await community(t, width, mode)
      if (mode === 'volunteer') await follow('supply', /待排班/)
      await shift(1)
      await shift(2)
      if (mode === 'donation') await fund('donation', 40, 0)
      if (mode === 'purchase') await fund('purchase', 60, 0)
      if (mode === 'mixed') {
        await fund('grant', 30, 0)
        await fund('copay', 10, 0)
      }
      await visit(1)
      await nav('gates')
      assert.doesNotMatch(await gate(6), /已记录/)
      await visit(2, { followProof: '' }, { follow: 'pending' })
      if (mode !== 'volunteer') {
        await nav('gates')
        assert.match(await gate(7), /风险/)
        await record('funds', { spent: mode === 'mixed' ? 30 : 40 }, {}, 0)
        if (mode === 'mixed') await record('funds', { spent: 10 }, {}, 1)
      }
      await nav('gates')
      assert.match(await gate(6), /待核/)
      assert.match(await panel(), /回访已追踪 1\/2/)
      if (mode === 'volunteer') await follow('sales', /待补回访/)
      await record('visits', { followProof: '拒绝回访记录' }, { follow: 'declined' }, 1)
      await nav('review')
      assert.match(await panel(), /本版 1 人，已完成 2\/2 次/)
      assert.match(await panel(), /回访已追踪 2\/2 次，其中拒绝回访 1 次/)
      if (mode === 'volunteer') await follow('gates', /阶段决策/)
      for (let i = 4; i <= 7; i++) await sign(i)
      await reopenCompleted()
      const [download] = await Promise.all([p.waitForEvent('download'), click('#rdPanel [data-lab=export]')])
      const doc = fs.readFileSync(await download.path(), 'utf8')
      for (const v of [
        conditions.user,
        conditions.alt,
        conditions.pain,
        '双人组',
        '回执1',
        '拒绝回访记录',
        '已用 4 人时',
      ])
        assert.ok(doc.includes(v), v)
      assert.doesNotMatch(doc, /首次使用社区助老服务的客户/)
      if (mode === 'purchase') {
        assert.match(doc, /采购应收 ¥60.00，净回款 ¥60.00/)
        await configure({ aidRate: 12 })
        await nav('gates')
        assert.match(await panel(), /原评审待复核/)
      }
    })
  }
