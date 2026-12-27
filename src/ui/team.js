// A task belongs to one plan version. Names are self-reported roles, not credentials.
// Replay the original assignment and every reply so imported status labels cannot skip review.
const teamModules = {
  design: '方案推演',
  market: '市场分析',
  research: '真需求验证',
  landscape: '品类研究',
  technology: '技术与工艺',
  spec: '研发任务书',
  sample: '样品验收',
  supply: '供应链与资金',
  sales: '试销台账',
  cost: '成本测算',
  category: '品类开创',
  review: '研发评审',
  gates: '阶段决策',
  assets: '创新资产库',
}
const teamActions = {
  create: '新建',
  claim: '认领',
  deliver: '提交复核',
  approve: '通过',
  return: '退回修改',
  comment: '评论',
}
const teamSteps = {
  待认领: { claim: '进行中' },
  进行中: { deliver: '待复核' },
  待复核: { approve: '已通过', return: '需修改' },
  需修改: { deliver: '待复核' },
  已通过: {},
}
const teamKey = (v) =>
  v
    .normalize('NFKC')
    .replace(/[\s\p{Cf}]/gu, '')
    .toLowerCase()
const teamString = (v, n = 1200) =>
  typeof v === 'string' && v.length <= n && /[^\s\p{Cf}]/u.test(v) && v === v.trim()
const teamName = (v) => teamString(v, 100) && !/[\r\n\t]/.test(v)
const teamKeys = (v, keys) =>
  v &&
  typeof v === 'object' &&
  !Array.isArray(v) &&
  Object.keys(v).length === keys.length &&
  keys.every((k) => Object.hasOwn(v, k))

function teamReplyOptions(task) {
  if (!task || !Object.hasOwn(teamSteps, task.status) || task.status === '已通过') return []
  const actor = task.status === '待复核' ? task.reviewer : task.owner
  return [
    ...Object.keys(teamSteps[task.status]).map((action) => ({ actor, action, label: teamActions[action] })),
    ...[task.owner, task.reviewer].map((actor) => ({ actor, action: 'comment', label: teamActions.comment })),
  ]
}
function validTeamTask(task) {
  if (
    !teamKeys(task, [
      'id',
      'title',
      'stage',
      'target',
      'owner',
      'reviewer',
      'deadline',
      'requirement',
      'critical',
      'status',
      'log',
    ]) ||
    typeof task.id !== 'string' ||
    !/^[\w-]{5,64}$/.test(task.id) ||
    !teamString(task.title, 120) ||
    !teamString(task.requirement) ||
    !teamName(task.owner) ||
    !teamName(task.reviewer) ||
    teamKey(task.owner) === teamKey(task.reviewer) ||
    typeof task.critical !== 'boolean' ||
    !gateDate(task.deadline) ||
    !Number.isInteger(task.stage) ||
    task.stage < 0 ||
    task.stage > 7 ||
    typeof task.target !== 'string' ||
    !Object.hasOwn(teamModules, task.target) ||
    !Array.isArray(task.log) ||
    !task.log.length
  )
    return false
  let status = '待认领',
    previous = ''
  for (const row of task.log) {
    if (
      !teamKeys(row, ['date', 'actor', 'action', 'body']) ||
      !gateDate(row.date) ||
      row.date < previous ||
      !teamString(row.body)
    )
      return false
    if (!previous) {
      if (row.action !== 'create' || row.actor !== '项目记录' || row.body !== '已分配任务') return false
    } else {
      const allowed = teamReplyOptions({ owner: task.owner, reviewer: task.reviewer, status })
      if (!allowed.some((a) => a.actor === row.actor && a.action === row.action)) return false
      if (row.action !== 'comment') status = teamSteps[status][row.action]
    }
    previous = row.date
  }
  return task.status === status
}
function teamTaskReply(task, reply) {
  if (!validTeamTask(task)) throw Error('任务或历史记录无法核对，请重新获取当前版本。')
  const { actor, action, body, date } = reply || {}
  if (!teamReplyOptions(task).some((x) => x.actor === actor && x.action === action))
    throw Error('当前角色或任务状态不支持此操作。请核对最新交接记录。')
  if (!gateDate(date) || date < task.log.at(-1).date) throw Error('反馈日期不能早于最近一次记录。')
  const message = typeof body === 'string' && (body.trim() || (action === 'claim' ? '已认领任务' : ''))
  if (!teamString(message) || body.length > 1200) throw Error('请填写具体内容，最多 1200 字。')
  const row = { date, actor, action, body: message }
  const status = action === 'comment' ? task.status : teamSteps[task.status][action]
  return { ...task, status, log: [...task.log, row] }
}
function validTeam(team) {
  if (team === undefined) return true
  if (!teamKeys(team, ['members', 'tasks']) || !Array.isArray(team.members) || !Array.isArray(team.tasks))
    return false
  const names = new Set(),
    ids = new Set()
  for (const m of team.members) {
    if (
      !teamKeys(m, ['name', 'role']) ||
      !teamName(m.name) ||
      (m.role !== '' && !teamString(m.role, 80)) ||
      names.has(teamKey(m.name))
    )
      return false
    names.add(teamKey(m.name))
  }
  for (const task of team.tasks) {
    if (!validTeamTask(task) || ids.has(task.id)) return false
    ids.add(task.id)
  }
  return true
}
function teamCarry(t) {
  return t.team?.members.length ? { members: structuredClone(t.team.members), tasks: [] } : undefined
}
function teamOpenTasks(t) {
  return (t.team?.tasks || []).filter((task) => task.status !== '已通过')
}
function teamStatus(t, r) {
  const open = teamOpenTasks(t),
    count = t.team?.tasks.length || 0
  const urgent = open.filter((x) => x.critical).sort((a, b) => a.deadline.localeCompare(b.deadline))
  const first = urgent[0]
  const done = !!count && !open.length
  return {
    label: first
      ? urgent.length + ' 项关键任务未结'
      : done
        ? '全部已复核'
        : count
          ? open.length + ' 项待办'
          : '待分工',
    detail: first
      ? first.title +
        ' · ' +
        first.status +
        ' · ' +
        (first.status === '待复核' ? first.reviewer : first.owner) +
        ' · 截止 ' +
        first.deadline
      : done
        ? '本版 ' + count + ' 项任务均已复核通过，仍需独立核验原始证据。'
        : count
          ? '已通过 ' +
            (count - open.length) +
            ' / ' +
            count +
            ' 项，待复核 ' +
            open.filter((x) => x.status === '待复核').length +
            ' 项。'
          : '可从当前方案和实验生成待办，分别指定负责人和复核人。',
    done,
    blocked: !!first,
  }
}
function teamText(t, m, r) {
  const team = t.team
  if (!team || (!team.members.length && !team.tasks.length)) return ''
  const state = teamStatus(t, r)
  return [
    '## 团队协作 · ' + m.name,
    state.label + '　' + state.detail,
    '角色由团队自行填写，未核验身份。任务通过不等于产品验收或阶段放行。',
    ...team.members.map((x) => '成员　' + x.name + (x.role ? ' · ' + x.role : '')),
    ...team.tasks.map((x) =>
      [
        '### ' + x.title + ' · ' + x.status + (x.critical ? ' · 关键任务' : ''),
        '编号　' + x.id + ' · ' + gateStage(x.stage) + ' · ' + teamModules[x.target],
        '负责人　' + x.owner + '　复核人　' + x.reviewer + '　截止　' + x.deadline,
        '交付要求　' + x.requirement,
        ...x.log.map(
          (row) => row.date + '　' + row.actor + ' · ' + teamActions[row.action] + '　' + row.body,
        ),
      ].join('\n'),
    ),
  ].join('\n\n')
}

// Suggestions are drafts. Only an explicit assignment becomes a pending task.
function teamSuggestions(t, r) {
  const summary = gateSummary(t, r)
  const rows = []
  function suggest(
    stage,
    target,
    title,
    requirement,
    critical = false,
    owner = summary.owner,
    deadline = summary.deadline,
  ) {
    const draft = {
      stage,
      target,
      title: title.slice(0, 120).trim(),
      requirement: requirement.slice(0, 1200).trim(),
      critical,
      owner: owner.slice(0, 100),
      deadline: gateDate(deadline) ? deadline : '',
    }
    if (
      !t.team?.tasks.some(
        (x) =>
          x.stage === stage &&
          x.target === target &&
          x.title === draft.title &&
          x.requirement === draft.requirement,
      )
    )
      rows.push(draft)
  }
  const sample = latestSample(t)
  if (sample && sampleVerdict(sample) === 'fail')
    suggest(
      3,
      'sample',
      '整改并复测 · ' + sample.name,
      [
        sample.reason,
        sample.fix,
        '请按规格 V' + sample.spec.revision + ' 登记新样品，提交逐项实测与报告编号。',
      ].join('\n'),
      true,
    )
  if (t.technology?.selected) {
    const route = technologyDraft(t, r)
    const state = technologyStatus(t, r)
    if (route && !state.done)
      suggest(
        3,
        'technology',
        state.label + ' · ' + route.name,
        [state.detail, route.metric, route.target, route.method, '按当前规格登记实测结果和原始依据。']
          .filter(Boolean)
          .join('\n'),
        !!(state.blocked || state.stale),
      )
  }
  if (t.supply) {
    const supply = supplyStatus(t, r)
    if (!supply.done)
      suggest(
        5,
        'supply',
        '供应与资金 · ' + supply.label,
        supply.detail + ' 核实最新报价、良率与付款条款，提交修订依据。',
        !!(supply.blocked || supply.stale),
      )
  }
  if (summary.next)
    suggest(summary.stage, 'gates', gateStage(summary.stage) + ' · 落实评审安排', summary.next)
  if (t.spec && !sampleStatus(t).done && (!sample || sampleVerdict(sample) !== 'fail')) {
    const s = t.spec
    suggest(
      3,
      'sample',
      '按任务书 V' + s.revision + ' 打样验收',
      [s.delivery, ...s.items.map((x) => x.metric + ' · ' + x.target)].join('\n'),
      true,
      s.owner || summary.owner,
      gateDate(s.deadline) ? s.deadline : summary.deadline,
    )
  }
  t.gates?.cards.forEach((card, i) => {
    if (!card.result)
      suggest(
        card.stage,
        'gates',
        '执行实验 ' + (i + 1) + ' · ' + card.hypothesis,
        [card.method, card.metric, card.threshold, '将实测与来源写回实验卡。'].join('\n'),
        false,
        card.owner,
        card.deadline,
      )
  })
  if (!t.spec)
    suggest(
      2,
      'spec',
      '制定研发任务书',
      '明确交付范围、负责人和验证方法。把每项用户承诺写成可复测的验收标准。',
    )
  return rows
}

function teamButton(action, label, cls = 'outlined', id = '') {
  return `<button type="button" class="${cls}" data-team="${action}" data-task="${safe(id)}">${label}</button>`
}
function teamTaskRow(task) {
  const { id, title, owner, reviewer, stage, target, status, deadline, critical, log } = task
  const closed = status === '已通过'
  const late = !closed && deadline < dayR()
  const latest = log.at(-1)
  const actions = teamReplyOptions(task)
    .filter((x) => x.action !== 'comment')
    .map((x, i) => teamButton(x.action, x.label, i ? 'outlined' : 'primary', id))
    .join('')
  return `<div class="teamTask" data-owner="${safe(owner)}" data-reviewer="${safe(reviewer)}" data-status="${status}">
    <div class="rdRow"><div>
      <span class="teamState ${closed ? 'closed' : critical || late ? 'risk' : ''}">${status}${critical ? '　·　关键任务' : ''}</span>
      <h4>${safe(title)}</h4>
      <p class="rdNote">负责 ${safe(owner)}　/　复核 ${safe(reviewer)}　/　<time datetime="${deadline}" class="${late ? 'rdError' : ''}">${late ? '已逾期' : '截止'} ${deadline}</time></p>
    </div><div class="rdActions"><span class="rdNote">${gateStage(stage)}</span>${rdButton(target, teamModules[target] + ' →')}</div></div>
    <p class="teamBody">${safe(task.requirement)}</p>
    ${log.length > 1 ? `<p class="teamLatest"><b>${safe(latest.actor)} · ${teamActions[latest.action]}</b>　${safe(latest.body)}</p>` : ''}
    <div class="rdRow"><div class="rdActions">
      ${
        closed
          ? '<span class="rdNote">已归档</span>'
          : actions +
            teamButton('comment', '评论', 'linkbtn', id) +
            `<button type="button" class="linkbtn" data-handoff="${id}">交接</button>`
      }
    </div></div>
    <details class="teamLog"><summary>活动记录 · ${log.length}</summary>${log
      .map(
        (a) =>
          `<p><span class="rdNote">${a.date}　${safe(a.actor)} · ${teamActions[a.action]}</span><br>${safe(a.body)}</p>`,
      )
      .join('')}</details>
    </div>`
}
function teamPanel(t, m, r) {
  const { members = [], tasks = [] } = t.team || {}
  const state = teamStatus(t, r)
  const suggestions = teamSuggestions(t, r)
  const tasksByDate = [...tasks]
    .reverse()
    .sort(
      (a, b) =>
        Number(a.status === '已通过') - Number(b.status === '已通过') ||
        Number(b.critical) - Number(a.critical) ||
        a.deadline.localeCompare(b.deadline),
    )
  const names = [...new Set(tasks.flatMap((x) => [x.owner, x.reviewer]))]
  return `<div class="rdHead"><div><h3>团队分工与复核</h3><p>${safe(state.detail)}</p></div>
    <div class="rdActions">${teamButton('new', '＋ 新建任务', 'primary')}
      <button type="button" class="outlined" data-exchange="inbox">接收协作包</button>
      ${teamButton('members', '成员 · ' + members.length, 'linkbtn')}</div></div>
    <p class="rdNote">角色由参与者自报，未核验身份。协作包需手动传递。任务通过只记录分工进展，实测数据请在关联页面登记。</p>
    ${
      suggestions.length
        ? `<details class="teamDrafts" ${!tasks.length ? 'open' : ''}>
      <summary>从本版资料生成任务 · ${suggestions.length} 条建议</summary>
      ${suggestions
        .map(
          (
            s,
            i,
          ) => `<div class="rdRow"><div><span class="rdNote">${gateStage(s.stage)}</span>　${safe(s.title)}</div>
        ${teamButton('suggest', '分配任务', 'linkbtn', i)}</div>`,
        )
        .join('')}</details>`
        : ''
    }
    ${
      tasks.length
        ? `<div class="rdSection"><div class="teamFilters">
      <select id="teamPerson" aria-label="按负责人或复核人筛选"><option value="">全部参与者</option>
        ${names.map((n) => `<option value="${safe(n)}">${safe(n)}</option>`).join('')}</select>
      <select id="teamRole" aria-label="筛选参与角色">${option(
        [
          ['', '负责或复核'],
          ['owner', '负责人'],
          ['reviewer', '复核人'],
        ],
        '',
      )}</select>
      <select id="teamStatus" aria-label="按任务状态筛选">${option([['', '全部状态'], ...Object.keys(teamSteps).map((s) => [s, s])], '')}</select>
      <span id="teamCount" class="rdNote" role="status">${tasks.length} 项任务</span>
    </div>${tasksByDate.map(teamTaskRow).join('')}</div>`
        : ''
    }`
}
function filterTeam() {
  const person = $('teamPerson').value,
    role = $('teamRole').value,
    status = $('teamStatus').value
  let count = 0
  for (const row of document.querySelectorAll('#rdPanel .teamTask')) {
    const d = row.dataset
    const matched = !person || (role ? d[role] === person : d.owner === person || d.reviewer === person)
    row.hidden = !matched || !!(status && d.status !== status)
    if (!row.hidden) count++
  }
  $('teamCount').textContent = count ? count + ' 项任务' : '没有符合筛选条件的任务'
}
function teamForm(title, html, confirm, save, keepFilters = false) {
  const context = temp
  modal(
    title,
    `<form class="rdForm" id="teamForm">${html}
    <div class="rdError" role="alert"></div><div class="rdActions">
    <button type="submit" class="primary">${confirm}</button>${labButton('cancel', '取消', 'outlined')}</div></form>`,
  )
  const f = $('teamForm')
  f.onsubmit = async (e) => {
    e.preventDefault()
    try {
      if (context !== temp) throw Error('当前方案已变化，请重新打开表单。')
      const data = Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, v.trim()]))
      const team = save(data)
      if (!validTeam(team)) throw Error('请核对成员姓名、任务、截止日期和活动记录。')
      const filters = keepFilters
        ? [...document.querySelectorAll('.teamFilters select')].map((s) => [s.id, s.value])
        : []
      if ((await commitRD({ team }, '已保存 · ' + title)) && filters.length) {
        for (const [key, v] of filters) $(key).value = v
        filterTeam()
      }
    } catch (error) {
      f.querySelector('.rdError').textContent = error.message
    }
  }
  return f
}
function teamMemberRow(m = {}) {
  return `<div class="teamMember"><label>成员或代号<input name="name" maxlength="100" required value="${safe(m.name)}"></label>
    <label>分工 · 选填<input name="role" maxlength="80" value="${safe(m.role)}" placeholder="如研发或采购"></label>
    ${teamButton('removeMember', '移除', 'linkbtn')}</div>`
}
function editTeamMembers(team) {
  const rows = team.members.length ? team.members : [{}]
  const form = teamForm(
    '项目成员',
    `
    <p class="rdNote">成员将用于分配任务时的候选名单。修改名单不改变既有任务的分工或历史。</p>
    <div id="teamMembers">${rows.map(teamMemberRow).join('')}</div>
    <div class="rdActions">${teamButton('addMember', '＋ 添加成员')}</div>`,
    '保存名单',
    () => {
      const members = Array.from(form.querySelectorAll('.teamMember'), (row) => ({
        name: row.querySelector('[name=name]').value.trim(),
        role: row.querySelector('[name=role]').value.trim(),
      }))
      if (!validTeam({ members, tasks: [] })) throw Error('成员名不能为空或重复，请使用不同的姓名或代号。')
      return { ...team, members }
    },
    true,
  )
  form.onclick = (e) => {
    if (e.target.dataset.team === 'addMember') {
      $('teamMembers').insertAdjacentHTML('beforeend', teamMemberRow())
      $('teamMembers').lastElementChild.querySelector('input').focus()
    } else if (e.target.dataset.team === 'removeMember') e.target.closest('.teamMember').remove()
  }
}
function createTeamTask(team, context, draft = {}) {
  const { members, tasks } = team
  const names = [
    ...new Set(
      [...members.map((x) => x.name), ...tasks.flatMap((x) => [x.owner, x.reviewer]), context.owner].filter(
        Boolean,
      ),
    ),
  ]
  const owner = (draft.owner || context.owner || '').slice(0, 100)
  teamForm(
    '分配任务',
    `
    <label>任务名称<input required name="title" maxlength="120" value="${safe(draft.title)}" placeholder="例如核对第二次打样的密封测试"></label>
    <div class="fields"><label>目标阶段<select name="stage">${option(
      gateNames.map((_, i) => [i, gateStage(i)]),
      draft.stage ?? context.stage,
    )}</select></label>
      <label>关联模块<select name="target">${option(Object.entries(teamModules), draft.target || 'spec')}</select></label></div>
    <datalist id="teamNames">${names.map((n) => `<option value="${safe(n)}">${safe(members.find((x) => x.name === n)?.role)}</option>`).join('')}</datalist>
    <div class="fields"><label>负责人<input name="owner" maxlength="100" required list="teamNames" value="${safe(owner)}" placeholder="选择成员或填写岗位"></label>
      <label>复核人<input name="reviewer" maxlength="100" required list="teamNames" placeholder="由另一位成员复核"></label>
      <label>截止日期<input name="deadline" type="date" required value="${safe(draft.deadline || context.deadline)}"></label>
      <label class="teamCritical"><input type="checkbox" name="critical" ${draft.critical ? 'checked' : ''}> 关键任务，未结时提醒评审</label>
    </div>
    <label>交付要求<textarea required name="requirement" rows="4" maxlength="1200" placeholder="明确交付内容、验收标准与需要提交的依据">${safe(draft.requirement)}</textarea></label>
    <p class="rdNote">请确认两名参与者及分工。保存后保留原始要求与活动记录，跨设备时可手动交接。</p>`,
    '分配任务',
    (v) => {
      if (teamKey(v.owner) === teamKey(v.reviewer)) throw Error('请由不同的人负责和复核。')
      const task = {
        ...v,
        id: crypto.randomUUID(),
        stage: Number(v.stage),
        critical: v.critical === 'on',
        status: '待认领',
        log: [{ date: dayR(), actor: '项目记录', action: 'create', body: '已分配任务' }],
      }
      if (
        tasks.some(
          (t) =>
            t.status !== '已通过' &&
            t.target === task.target &&
            t.stage === task.stage &&
            teamKey(t.title) === teamKey(task.title),
        )
      )
        throw Error('此阶段已有同模块同名待办，请补充区分信息。')
      return { members, tasks: [...tasks, task] }
    },
  )
}
function replyTeamTask(team, task, action) {
  const options = teamReplyOptions(task).filter((x) => x.action === action)
  if (!options.length) return
  const hint = {
    claim: '确认分工，可补充计划与受阻事项。',
    deliver: '说明已完成的工作，注明结果、记录编号或原始材料位置。',
    approve: '写明核对过的依据和通过理由。',
    return: '说明未通过项、需要的改动和复核标准。',
    comment: '补充意见或提问，不改变任务状态。',
  }[action]
  const latest = task.log.findLast((x) => x.action === 'deliver' || x.action === 'return')
  teamForm(
    teamActions[action],
    `
    <div><b>${safe(task.title)}</b><p class="teamBody">${safe(task.requirement)}</p>
    ${latest ? `<p class="teamLatest">${teamActions[latest.action]}　${safe(latest.body)}</p>` : ''}</div>
    <label>记录人 · 自报角色<select name="actor">${options
      .map(
        (x) =>
          `<option value="${safe(x.actor)}">${safe(x.actor)} · ${x.actor === task.owner ? '负责人' : '复核人'}</option>`,
      )
      .join('')}</select></label>
    <label>${teamActions[action]}说明${action === 'claim' ? ' · 选填' : ''}
    <textarea name="body" rows="4" maxlength="1200" ${action === 'claim' ? '' : 'required'} placeholder="${hint}"></textarea></label>`,
    '确认' + teamActions[action],
    (v) => {
      const next = teamTaskReply(task, { ...v, action, date: dayR() })
      return { ...team, tasks: team.tasks.map((x) => (x.id === task.id ? next : x)) }
    },
    true,
  )
}
if (typeof document !== 'undefined') {
  document.addEventListener('change', (e) => {
    if (e.target.closest('.teamFilters')) filterTeam()
  })
  document.addEventListener('click', (e) => {
    const b = e.target.closest('#rdPanel button[data-team]')
    if (!b || b.disabled) return
    const { team: action, task: id } = b.dataset,
      team = temp.team || { members: [], tasks: [] }
    if (action === 'members') return editTeamMembers(team)
    if (action === 'new' || action === 'suggest') {
      const r = linkName(temp)
      return createTeamTask(
        team,
        gateSummary(temp, r),
        action === 'suggest' ? teamSuggestions(temp, r)[Number(id)] : undefined,
      )
    }
    const task = team.tasks.find((x) => x.id === id)
    if (task) replyTeamTask(team, task, action)
  })
}
