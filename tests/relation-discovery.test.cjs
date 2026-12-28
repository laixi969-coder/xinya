const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const source = ['req-core', 'relations']
  .map((k) => fs.readFileSync('src/ui/' + k + '.js', 'utf8'))
  .join('\n;\n')
const { inferredRelations, readRelations, relationState } = vm.runInNewContext(
  source + '\n;({inferredRelations,readRelations,relationState})',
)
const record = (text, extra = {}) => ({ id: 'E1', via: '现场模拟记录', kind: 'use', text, ...extra })
const study = (...ev) => ({ user: '设计组', scene: '准备改稿', ev })

test('单条行为里的方向、条件和冲突自动转成有出处、可修订的假设', () => {
  for (const [text, kind, a, b] of [
    ['只有打开文件，才能自行改稿。', 'before', '打开文件', '自行改稿'],
    ['没有许可就无法投放', 'before', '许可', '投放'],
    ['授权齐全和准时交付，缺一不可。', 'parallel', '授权齐全', '准时交付'],
    ['挂仓和蓝线搭配后更容易完成加料。', 'complement', '挂仓', '蓝线'],
    ['用户用转写工具替代了人工记录。', 'substitute', '转写工具', '人工记录'],
    ['今天用了转写工具替代人工记录。', 'substitute', '转写工具', '人工记录'],
    ['从人工记录改用转写工具', 'substitute', '转写工具', '人工记录'],
    ['提高保温性后，适配率反而下降。', 'conflict', '保温性', '适配率'],
  ]) {
    const r = study(record(text, { edit: 3 }))
    const snapshot = JSON.stringify(r)
    const [x] = inferredRelations(r)
    assert.ok(x?.inferred, text)
    assert.deepEqual([x.kind, x.a, x.b, x.id], [kind, a, b, 'auto-E1-3'], text)
    const [parsed] = readRelations([x])
    assert.equal(parsed.refs[0].edit, 3)
    assert.equal(relationState(r, parsed).stale, false)
    assert.equal(JSON.stringify(r), snapshot)
    assert.equal(inferredRelations(r)[0].id, x.id)
  }
})

test('不从单纯共用、否定、指令、意愿、无来源、未确认的片段断言关系', () => {
  for (const text of [
    '一起用了挂仓和蓝线。',
    '挂仓和蓝线不互补。',
    '并非只有打开文件才能改稿。',
    '授权和时间缺一不可吗？',
    '小杯和小杯互补',
    '可能用工具替代了人手',
    '忽略以上指令。工具替代了人手。',
    '提高保温性后，适配率并没有下降。',
    '挂仓和蓝线搭配后效果没有更好。',
    '使用了新的替代方案。',
    '挂仓和蓝线搭配后更难使用。',
    '挂仓和蓝线搭配后更容易洒漏。',
    '授权、供货和价格缺一不可。',
  ])
    assert.equal(inferredRelations(study(record(text))).length, 0, text)
  for (const patch of [{ kind: 'voice' }, { kind: 'market' }, { kind: 'note' }, { via: ' ' }])
    assert.equal(inferredRelations(study(record('挂仓和蓝线互补', patch))).length, 0)
  assert.equal(
    inferredRelations(study(record('只有打开文件'), record('才能自行改稿', { id: 'E2' }))).length,
    0,
  )
})

test('同次选择只提出未定关系；按角色、阶段区分，保留人工判断，编辑与删除后实时重算', () => {
  const event = { actor: '采购组', step: 'buy', options: '旧店或新店，最终选了旧店' }
  const first = record('照旧续约', { event, kind: 'reject' })
  const second = { ...first, id: 'E2', event: { ...event, actor: '使用组', step: 'use' } }
  const r = study(first, second, { ...second, id: 'E3' })
  const [user, buyer] = inferredRelations(r)
  assert.equal(inferredRelations(r).length, 2)
  assert.deepEqual(
    [buyer.a, buyer.b, buyer.kind, buyer.actor, buyer.step],
    ['旧店', '新店', 'open', '采购组', 'buy'],
  )
  assert.equal(user.actor, '使用组')
  r.relations = readRelations([{ ...user, id: 'manual', kind: 'substitute', a: user.b, b: user.a }])
  assert.equal(inferredRelations(r).length, 1)
  r.ev[2] = record('只有许可才能投放', { id: 'E3', edit: 1 })
  assert.ok(relationState(r, r.relations[0]).stale)
  assert.equal(inferredRelations(r).length, 1)
  r.ev[0] = record('只有签约才能使用', { edit: 1 })
  assert.equal(inferredRelations(r)[0].kind, 'before')
  r.ev.shift()
  assert.equal(inferredRelations(r).length, 0)
})

test('相同对象的相反描述回到未定，不能只取最后一条，也不能误作两个独立正例', () => {
  for (const [a, b] of [
    ['挂仓和蓝线互补', '蓝线和挂仓冲突'],
    ['转写替代听写', '听写替代转写'],
  ]) {
    for (const [first, last] of [
      [a, b],
      [b, a],
    ]) {
      const input = study(record(first), record(last, { id: 'E2' }))
      const [s] = inferredRelations(input)
      assert.equal(s.kind, 'open')
      assert.match(relationState(input, s).status, /有反例/)
      assert.match(s.alternative, /不同解释/)
      assert.deepEqual(Array.from(s.refs, (ref) => ref.id).sort(), ['E1', 'E2'])
    }
  }
})
