const test = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const fs = require('node:fs')

const lib = vm.runInNewContext(
  ['spec', 'supply', 'gates', 'technology', 'team']
    .map((file) => fs.readFileSync('src/ui/' + file + '.js', 'utf8'))
    .join('\n;\n') +
    '\n;({validTeamTask,validTeam,teamOpenTasks,teamCarry,teamReplyOptions,teamTaskReply,teamStatus,teamText,teamSuggestions})',
  { structuredClone, document: { addEventListener() {} } },
)
const date = '2026-02-19'
const owner = '设计',
  reviewer = '品管'
const task = {
  id: 'task-123',
  stage: 3,
  target: 'sample',
  deadline: '2026-02-28',
  owner,
  reviewer,
  title: '检查封口',
  requirement: '提交密封试验记录',
  critical: true,
  status: '待认领',
  log: [{ date, action: 'create', actor: '项目记录', body: '已分配任务' }],
}
const members = [
  { name: owner, role: '产品设计' },
  { name: reviewer, role: '' },
]
const project = (...tasks) => ({ team: { members, tasks } })
const act = (item, actor, action, body = '', day = date) =>
  lib.teamTaskReply(item, { date: day, actor, action, body })

test('认领、退回、重交和复核只能按分工与当前状态追加，原任务不变', () => {
  const claim = act(task, owner, 'claim')
  assert.equal(task.status, '待认领')
  assert.equal(task.log.length, 1)
  assert.equal(claim.status, '进行中')
  const commented = act(claim, reviewer, 'comment', '请补充试验编号')
  assert.equal(commented.status, '进行中')
  assert.throws(() => act(claim, reviewer, 'deliver', '他人代交'))
  assert.throws(() => act(claim, owner, 'deliver', '  '))
  assert.throws(() => act(claim, owner, 'deliver', '\u200b'))
  assert.throws(() => act(claim, owner, 'comment', 'a'.repeat(1201)))
  assert.throws(() => act(claim, owner, 'approve', '跳过验收'))
  const first = act(commented, owner, 'deliver', '报告 001')
  assert.equal(first.status, '待复核')
  assert.throws(() => act(first, owner, 'approve', '自己验收'))
  const more = act(first, reviewer, 'return', '补充附件')
  assert.equal(more.status, '需修改')
  const second = act(more, owner, 'deliver', '报告 002')
  assert.equal(lib.teamStatus(project(second)).blocked, true)
  assert.ok(lib.teamReplyOptions(second).find((a) => a.action === 'approve' && a.actor === reviewer))
  const done = act(second, reviewer, 'approve', '复核无误')
  assert.equal(done.status, '已通过')
  assert.equal(lib.teamReplyOptions(done).length, 0)
  assert.throws(() => act(done, owner, 'comment', '再次修改'))
  assert.equal(lib.teamOpenTasks(project(done)).length, 0)
  assert.equal(lib.teamStatus(project(done)).done, true)
  assert.ok(lib.validTeam(project(done).team))
  assert.equal(lib.teamOpenTasks(project(task, done)).length, 1)
  const report = lib.teamText(project(done), { name: '密封袋' })
  for (const text of [
    '密封袋',
    'G3 技术验证',
    '样品验收',
    '产品设计',
    '请补充试验编号',
    '报告 001',
    '补充附件',
    '报告 002',
    '复核无误',
    '已通过',
  ])
    assert.ok(report.includes(text), text)
})

test('拒绝导入伪造的状态、历史、角色、额外字段和非法日期，拒绝回复失效任务', () => {
  const pending = act(act(task, owner, 'claim'), owner, 'deliver', '记录甲')
  for (const changes of [
    { owner: reviewer + ' ' },
    { owner: reviewer },
    { owner: reviewer + '\u200b' },
    { status: '已通过' },
    { stage: 8 },
    { id: '"><' },
    { target: 'toString' },
    { target: 'missing' },
    { critical: 1 },
    { title: '' },
    { requirement: [] },
    { deadline: '2026-02-29' },
    { extra: 1 },
    { log: [] },
    { log: [null] },
    { log: pending.log.slice(1) },
    { log: [pending.log[0], pending.log[2]] },
    ...[
      { actor: reviewer },
      { action: 'approve' },
      { date: '2026-02-16' },
      { body: ' ' },
      { metadata: {} },
    ].map((x) => ({ log: [...pending.log.slice(0, -1), { ...pending.log.at(-1), ...x }] })),
  ]) {
    const bad = { ...pending, ...changes }
    assert.equal(lib.validTeamTask(bad), false, JSON.stringify(changes))
    assert.throws(() => act(bad, reviewer, 'approve', '通过'))
  }
  assert.throws(() => act(pending, reviewer, 'approve', '通过', '2026-01-02'))
  assert.equal(lib.validTeam(project(task, task).team), false)
  assert.equal(
    lib.validTeam({
      members: [
        { name: 'Ａ', role: '' },
        { name: 'a', role: '' },
      ],
      tasks: [],
    }),
    false,
  )
  assert.equal(lib.validTeam(undefined), true)
  assert.equal(lib.validTeam(null), false)
})
test('版本继承成员名单，任务、历史和审批结论只属于原方案', () => {
  const p = project(task)
  const branch = lib.teamCarry(p)
  assert.ok(lib.validTeam(branch))
  assert.deepEqual(branch.members, p.team.members)
  assert.notEqual(branch.members[0], p.team.members[0])
  assert.equal(branch.tasks.length, 0)
  assert.equal(lib.teamCarry({}), undefined)
  assert.equal(lib.teamStatus({}).blocked, false)
  assert.equal(lib.teamStatus({}).done, false)
  assert.equal(lib.teamStatus(project({ ...task, critical: false })).blocked, false)
})
test('按当前规格、实验卡、整改和报价生成待办草稿，排除旧样、已记录实验和已有任务', () => {
  const spec = {
    id: 'spec-2',
    owner,
    deadline: task.deadline,
    revision: 2,
    delivery: '交付首样',
    items: [{ metric: '次数', target: '≥ 50' }],
  }
  const card = {
    owner,
    deadline: task.deadline,
    stage: 3,
    hypothesis: '封口可靠',
    metric: '次数',
    method: '反复折叠',
    threshold: '50',
  }
  const sample = { name: 'A样', spec, checks: [{ result: 'fail' }], reason: '只通过 40 次', fix: '加强封边' }
  const plan = {
    spec,
    samples: [{ ...sample, spec: { ...spec, id: 'old' } }],
    supply: { quotes: [{}], scenarios: [] },
    gates: {
      owner,
      deadline: task.deadline,
      next: '确定试产范围',
      history: [],
      cards: [card, { ...card, result: {} }],
    },
  }
  const drafts = lib.teamSuggestions(plan)
  assert.equal(drafts.length, 4)
  assert.ok(drafts.find((x) => x.target === 'supply'))
  assert.ok(drafts.find((x) => x.requirement.includes('反复折叠')))
  assert.ok(drafts.find((x) => x.requirement.includes('确定试产范围')))
  assert.ok(drafts.find((x) => x.target === 'sample').requirement.includes('≥ 50'))
  plan.samples.push(sample)
  const fix = lib.teamSuggestions(plan).find((x) => x.target === 'sample')
  assert.ok(fix.critical && fix.requirement.includes(sample.fix))
  plan.team = project({ ...task, ...fix }).team
  assert.equal(lib.teamSuggestions(plan).length, 3)
  assert.equal(lib.teamSuggestions({})[0].target, 'spec')
})
test('技术任务只按已选路线生成，过期结果提示复测', () => {
  const route = { id: 'a', revision: 2, name: '密封圈', metric: '漏液量', method: '倒置杯子' }
  const technology = { routes: [route], selected: '', checks: [{ routeId: 'a', revision: 1 }] }
  const draft = () => lib.teamSuggestions({ technology }).find((x) => x.target === 'technology')
  assert.equal(draft(), undefined)
  technology.selected = route.id
  assert.match(draft().title, /复测/)
  assert.match(draft().requirement, /倒置杯子/)
  assert.equal(draft().critical, true)
})
