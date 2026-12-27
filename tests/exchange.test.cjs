const test = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const fs = require('node:fs')
const api = vm.runInNewContext(
  ['spec', 'supply', 'gates', 'team', 'technology', 'assets', 'project', 'exchange']
    .map((file) => fs.readFileSync('src/ui/' + file + '.js', 'utf8'))
    .join('\n;\n') +
    '\n;({exchangeTask,readExchange,replyPacket,mergeExchange,projectBranch,investmentLimit,technicalSheet})',
  { structuredClone, document: { addEventListener() {} } },
)
const date = '2026-02-10'
const task = {
  id: 'test-task',
  title: '密封检测',
  stage: 3,
  target: 'technology',
  owner: '设计组',
  reviewer: '质量组',
  deadline: '2026-02-20',
  requirement: '留存样品编号',
  critical: true,
  status: '待认领',
  log: [{ actor: '项目记录', date, action: 'create', body: '已分配任务' }],
}
function fixture() {
  const z = {
    uid: 'version_1',
    brief: { q: '杯子' },
    temp: {
      name: '翻盖杯',
      spec: { id: 'spec-1' },
      team: { members: [{ name: '设计组', role: '产品' }], tasks: [structuredClone(task)] },
    },
  }
  const request = api.exchangeTask(z, z.temp.team.tasks[0], task.owner, '仅用于复核')
  const p = api.replyPacket(request, 'finish', '结果见表 2', date)
  return { z, request, p }
}
test('交接只包含选定任务，合入反馈只追加本版活动，版本变更或重复导入会拒绝', () => {
  const { z, request, p } = fixture()
  assert.equal(request.team, undefined)
  assert.equal(p.note, undefined)
  assert.equal(z.temp.team.tasks[0].log.length, 1)
  const result = api.mergeExchange(z, p, date)
  assert.equal(result.updated.status, '待复核')
  assert.equal(result.updated.log.length, 3)
  assert.equal(api.investmentLimit(z.temp)[0], 'team')
  const branch = api.projectBranch(z.temp, z.uid)
  assert.equal(branch.team.tasks.length, 0)
  assert.equal(branch.team.members[0].name, '设计组')
  assert.equal(api.investmentLimit(branch), null)
  assert.throws(() => api.mergeExchange({ ...z, uid: 'other' }, p, date), /原方案/)
  assert.throws(() => api.mergeExchange(z, p, '2026-02-09'), /日期/)
  assert.throws(
    () => api.mergeExchange({ ...z, temp: { ...z.temp, spec: { id: 'spec-2' } } }, p, date),
    /规格/,
  )
  z.temp.team.tasks[0].requirement = '新的交付要求'
  assert.throws(() => api.mergeExchange(z, p, date), /已更新/)
  z.temp.team = result.team
  assert.throws(() => api.mergeExchange(z, p, date), /已更新/)
})
test('拒绝伪造状态、错角色和夹带的其他项目字段', () => {
  const { p, request } = fixture()
  for (const invalid of [
    { ...request, kind: 'project' },
    { ...request, actor: '无关角色' },
    { ...request, version: 0 },
    { ...p, team: {} },
    { ...p, task: { ...task, status: '已通过' } },
    { ...p, task: { ...task, log: [] } },
    { ...p, reply: { ...p.reply, action: 'approve' } },
    { ...p, reply: { ...p.reply, actor: task.reviewer } },
    { ...p, reply: { ...p.reply, body: 'x'.repeat(1201) } },
    { ...p, reply: { ...p.reply, date: '2026-02-30' } },
    { ...p, uid: '../x' },
    { ...p, spec: {} },
    { ...p, task: null },
    null,
    [],
    {},
    'text',
  ])
    assert.throws(() => api.readExchange(invalid))
})
test('选中路线带入任务书，已有标准保留，不重复添加，不静默截短原设计', () => {
  const s = {
    design: '瓶盖',
    constraints: '兼容原瓶',
    items: [{ promise: '便携', metric: '重量', target: '目标值', method: '称重' }],
  }
  const route = {
    name: '嵌套密封',
    design: '双层',
    metric: '漏水次数',
    target: '零次',
    method: '倒置',
    resource: '样品',
    cost: '询价',
  }
  const next = api.technicalSheet(s, route, true)
  assert.equal(s.items.length, 1)
  assert.equal(next.items.length, 2)
  assert.equal(next.items[1].method, '倒置')
  assert.equal(api.technicalSheet(next, route, true).items.length, 2)
  assert.equal(api.technicalSheet({ ...s, design: 'A'.repeat(4000) }, route, true), null)
})
test('知识卡传输校验保留失败复盘的适用范围，拒绝未知类型和额外字段', () => {
  const asset = {
    title: '异常',
    body: '报废',
    source: '自报',
    tags: '工艺',
    type: 'failure',
    lesson: '改版',
    scope: '首批',
  }
  const packet = { format: 'xinya', version: 1, kind: 'asset', asset }
  assert.equal(api.readExchange(packet).asset.scope, '首批')
  for (const changes of [
    { body: ' ' },
    { type: 'file' },
    { file: 'path' },
    { source: 1 },
    { scope: 'A'.repeat(601) },
  ]) {
    assert.throws(() => api.readExchange({ ...packet, asset: { ...asset, ...changes } }))
  }
})
