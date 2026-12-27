// Share exactly one reviewable task or knowledge card. Packages contain no executable
// markup, application credentials, other tasks, project backups or automatic attachments.
const exchangeFormats = { task: '任务交接', reply: '任务反馈', asset: '知识卡' }
const exchangeLimit = 2 * 1024 * 1024
const exchangeFile = (kind) => 'xinya-' + kind + '-' + crypto.randomUUID() + '.json'
let exchangeFolder = null
function exchangeTask(z, task, actor, note = '') {
  return {
    format: 'xinya',
    version: 1,
    kind: 'task',
    uid: z.uid,
    spec: z.temp.spec?.id || '',
    project: (z.temp.gates?.name || z.temp.name || z.brief.q).slice(0, 160),
    actor,
    note,
    task: structuredClone(task),
  }
}
function exchangeActions(packet) {
  const { task, actor } = packet
  const list = teamReplyOptions(task).filter((x) => x.actor === actor)
  if (actor === task.owner && task.status === '待认领')
    list.unshift({ actor, action: 'finish', label: '认领并提交复核' })
  return list
}
function applyReply(task, reply) {
  const { action, actor, date, body } = reply
  if (action === 'finish') {
    const claimed = teamTaskReply(task, { actor, date, action: 'claim', body: '已认领任务' })
    return teamTaskReply(claimed, { actor, date, action: 'deliver', body })
  }
  return teamTaskReply(task, { actor, date, action, body })
}
function readExchange(packet) {
  const invalid = () => {
    throw Error('无法识别这个协作包。请选择新芽导出的任务交接、反馈或知识卡 JSON。')
  }
  const text = (v, max, empty = false) => typeof v === 'string' && v.length <= max && (empty || !!v.trim())
  if (
    packet?.format !== 'xinya' ||
    packet.version !== 1 ||
    typeof packet.kind !== 'string' ||
    !Object.hasOwn(exchangeFormats, packet.kind)
  )
    invalid()
  const base = ['format', 'version', 'kind']
  if (packet.kind === 'asset') {
    const a = packet.asset
    if (
      !teamKeys(packet, [...base, 'asset']) ||
      !teamKeys(a, ['title', 'body', 'source', 'tags', 'type', 'scope', 'lesson']) ||
      !['knowledge', 'failure'].includes(a.type) ||
      !text(a.lesson, 1000, true) ||
      !text(a.scope, 600, true) ||
      !text(a.title, 200) ||
      !text(a.body, 8000) ||
      !text(a.source, 500) ||
      !text(a.tags, 300, true) ||
      assetPayload(a).body.length > 8000
    )
      invalid()
    return packet
  }
  const request = packet.kind === 'task'
  if (
    !teamKeys(packet, [
      ...base,
      'uid',
      'spec',
      'project',
      'actor',
      'task',
      ...(request ? ['note'] : ['reply']),
    ]) ||
    !text(packet.uid, 128) ||
    !/^\w+$/.test(packet.uid) ||
    !text(packet.spec, 64, true) ||
    !/^[\w-]*$/.test(packet.spec) ||
    !text(packet.project, 160) ||
    !validTeamTask(packet.task) ||
    !exchangeActions(packet).length
  )
    invalid()
  if (request) {
    if (!text(packet.note, 4000, true)) invalid()
  } else {
    const r = packet.reply
    if (
      !teamKeys(r, ['actor', 'action', 'date', 'body']) ||
      r.actor !== packet.actor ||
      !exchangeActions(packet).some((x) => x.action === r.action) ||
      !text(r.body, 1200, r.action === 'claim')
    )
      invalid()
    applyReply(packet.task, r)
  }
  return packet
}
function replyPacket(packet, action, body, date) {
  const { note, ...request } = readExchange(packet)
  if (request.kind !== 'task') throw Error('请选择待回复的任务交接包。')
  return readExchange({ ...request, kind: 'reply', reply: { actor: request.actor, action, body, date } })
}
function mergeExchange(z, packet, today) {
  const p = readExchange(packet)
  if (p.kind !== 'reply' || !z || z.uid !== p.uid)
    throw Error('找不到相同编号的原方案。请在发起交接的浏览器和版本中打开。')
  if ((z.temp.spec?.id || '') !== p.spec) throw Error('原任务书规格已改变。请按当前规格重新交接。')
  if (p.reply.date > today) throw Error('反馈日期晚于今天，请核对日期。')
  const tasks = z.temp.team?.tasks || []
  const task = tasks.find((x) => x.id === p.task.id)
  if (!task) throw Error('此版本中已找不到原任务。')
  // Compare the entire assignment and event prefix, not just a title, timestamp or event count.
  if (JSON.stringify(task) !== JSON.stringify(p.task))
    throw Error('此反馈已接收，或任务已更新。为保留最新记录，本次没有写入。请核对反馈内容，必要时重新交接。')
  const updated = applyReply(task, p.reply)
  const team = { ...z.temp.team, tasks: tasks.map((x) => (x === task ? updated : x)) }
  if (!validTeam(team)) throw Error('更新后的团队记录无效，已取消合并。')
  return { updated, team }
}

function exchangeButton(action, label, style = 'outlined') {
  return `<button type="button" data-exchange="${action}" class="${style}">${label}</button>`
}
const exchangeCaution = '角色和姓名由填写者自报，未认证身份。请核对来源，只与授权成员共享。'
function taskPreview(p) {
  const t = p.task
  return `<div class="exchangePreview"><small>${safe(p.project)}　/　${gateStage(t.stage)}　/　${teamModules[t.target]}</small>
    <h4>${safe(t.title)} · ${safe(t.status)}</h4>
    <p>负责人　${safe(t.owner)}　复核人　${safe(t.reviewer)}　截止　${safe(t.deadline)}</p>
    <div class="exchangeBody">${safe(t.requirement)}</div>
    ${p.note ? '<div class="exchangeBody"><b>补充材料</b>\n' + safe(p.note) + '</div>' : ''}
    <details><summary>随包提供的任务记录 · ${t.log.length} 条</summary>${t.log
      .map(
        (x) =>
          '<div class="exchangeBody">' +
          safe([x.date, x.actor, teamActions[x.action], x.body].join(' · ')) +
          '</div>',
      )
      .join('')}</details></div>`
}
function exchangeAssetPreview(asset) {
  return `<div class="exchangePreview"><small>${safe(assetKinds[asset.type])}　${safe(asset.tags)}</small><h4>${safe(asset.title)}</h4>
    <div class="exchangeBody">${safe(assetPayload(asset).body)}</div><small>来源　${safe(asset.source)}</small></div>`
}
function exchangeOutput(label) {
  return `<p class="rdNote">${exchangeCaution}</p><div class="rdError" role="alert"></div>
    <div class="rdActions"><button type="submit" class="primary">${label}</button>
    ${typeof window.showDirectoryPicker === 'function' ? '<button type="submit" class="outlined" value="folder">保存到协作目录' + (exchangeFolder ? ' · ' + safe(exchangeFolder.name) : '') + '</button>' : ''}
    ${exchangeButton('cancel', '取消', 'linkbtn')}</div>`
}
async function pickExchangeFolder() {
  const handle = await window.showDirectoryPicker({ id: 'xinya-team', mode: 'readwrite' })
  exchangeFolder = handle
  return handle
}
function bindExchangeOutput(form, make) {
  form.onsubmit = async (e) => {
    e.preventDefault()
    if (form.dataset.busy) return
    form.dataset.busy = 'true'
    const alert = form.querySelector('.rdError')
    alert.textContent = ''
    try {
      const packet = readExchange(make(new FormData(form)))
      const file = exchangeFile(packet.kind)
      const data = JSON.stringify(packet, null, 2)
      if (new Blob([data]).size > exchangeLimit) throw Error('交接内容超出 2 MB，请拆成更小的任务。')
      if (e.submitter?.value === 'folder') {
        const folder = exchangeFolder || (await pickExchangeFolder())
        if (!form.isConnected || !$('modal').open) return
        const handle = await folder.getFileHandle(file, { create: true })
        const stream = await handle.createWritable()
        await stream.write(data)
        await stream.close()
      } else downloadR(data, file, 'application/json')
      if (form.isConnected) $('modal').close()
      toast(exchangeFormats[packet.kind] + '已导出。由收件人在「协作收件」打开。')
    } catch (err) {
      if (err.name !== 'AbortError') alert.textContent = err.message
    } finally {
      delete form.dataset.busy
    }
  }
}
function shareAsset({ title, body, source, tags, type = 'knowledge', scope = '', lesson = '' }) {
  const asset = { title, body, source, tags: tags || '', type, scope, lesson }
  try {
    readExchange({ format: 'xinya', version: 1, kind: 'asset', asset })
  } catch {
    return toast('请先补齐知识卡的标题、正文和来源，检查内容长度。')
  }
  modal(
    '分享知识卡',
    `<form class="rdForm" id="shareAssetForm">${exchangeAssetPreview(asset)}
    <p class="rdNote">只导出上面这张知识卡，导入后作为待核对的参考材料。</p>${exchangeOutput('下载知识卡')}</form>`,
  )
  bindExchangeOutput($('shareAssetForm'), () => ({ format: 'xinya', version: 1, kind: 'asset', asset }))
}
function beginHandoff(id) {
  const z = projects.find((x) => x.uid === active)
  const task = z?.temp.team?.tasks.find((x) => x.id === id)
  if (!task || !teamReplyOptions(task).length) return toast('请先保存待办任务。')
  const recipients = [...new Set(teamReplyOptions(task).map((x) => x.actor))]
  const p = exchangeTask(z, task, recipients[0])
  const items =
    temp.spec?.items
      .map((x, i) => i + 1 + '. ' + [x.promise, x.metric, x.target, x.method].join(' · '))
      .join('\n') || ''
  modal(
    '交接一项任务',
    `<form id="handoffForm" class="rdForm">${taskPreview(p)}
    <label>指定接收人<select name="actor">${recipients.map((x) => '<option value="' + safe(x) + '">' + safe(x) + '</option>').join('')}</select></label>
    <label>补充材料（选填）<textarea rows="3" maxlength="4000" name="note" placeholder="确认可以分享的操作要求、指标或资料位置"></textarea></label>
    ${items ? exchangeButton('criteria', '附上当前验收标准', 'linkbtn') : ''}
    <p class="rdNote">包内含此任务及其全部记录、所填材料和原方案版本标识。不会附上其他任务、完整方案、订单或照片。对方用新芽打开 JSON 并导出反馈，由你确认后合入。</p>
    ${exchangeOutput('下载交接包')}</form>`,
  )
  const form = $('handoffForm')
  const add = form.querySelector('[data-exchange=criteria]')
  if (add)
    add.onclick = () => {
      const next = [form.elements.note.value.trim(), items].filter(Boolean).join('\n')
      if (next.length > 4000)
        return (form.querySelector('.rdError').textContent = '合计超过 4000 字，请在补充材料内摘录必要标准。')
      form.elements.note.value = next
      add.disabled = true
    }
  bindExchangeOutput(form, (f) => ({ ...p, actor: f.get('actor'), note: f.get('note').trim() }))
}
function respondToTask(p) {
  const options = exchangeActions(p)
  modal(
    '回复任务交接',
    `<form id="replyForm" class="rdForm">${taskPreview(p)}
    <label>${safe(p.actor)} 的反馈<select name="action">${options.map((x) => '<option value="' + x.action + '">' + x.label + '</option>').join('')}</select></label>
    <label>实际交付、依据或意见<textarea name="body" rows="4" maxlength="1200" required></textarea></label>
    <p class="rdNote">反馈包交回发起方核对。任务不会写入你当前打开的研发方案。</p>
    ${exchangeOutput('下载反馈包')}</form>`,
  )
  const f = $('replyForm')
  f.elements.action.onchange = () => {
    f.elements.body.required = f.elements.action.value !== 'claim'
  }
  f.elements.action.onchange()
  bindExchangeOutput(f, (data) => replyPacket(p, data.get('action'), data.get('body').trim(), dayR()))
}
function reviewReply(p) {
  const find = () => projects.find((x) => x.uid === p.uid)
  let result,
    error = ''
  try {
    result = mergeExchange(find(), p, dayR())
  } catch (e) {
    error = e.message
  }
  const { actor, action, body, date } = p.reply
  const change = action === 'finish' ? '认领并提交复核' : teamActions[action]
  modal(
    '核对收到的反馈',
    `<form id="mergeForm" class="rdForm">${taskPreview(p)}
    <div class="exchangeResponse"><b>${safe(actor)} · ${change}　${date}</b><div class="exchangeBody">${safe(body)}</div></div>
    ${result ? '<p>将写入「' + safe(find().temp.gates?.name || find().temp.name || find().brief.q) + '」，任务变为「' + result.updated.status + '」。不会修改产品验收、交易或阶段决策。</p>' : ''}
    <p class="rdNote">${exchangeCaution}</p><div class="rdError" role="alert">${safe(error)}</div>
    <div class="rdActions">${result ? '<button class="primary" type="submit">确认合入</button>' : ''}${exchangeButton('cancel', '关闭', 'linkbtn')}</div></form>`,
  )
  const form = $('mergeForm')
  form.onsubmit = (e) => {
    e.preventDefault()
    if (!result) return
    try {
      const z = find()
      const { team } = mergeExchange(z, p, dayR())
      const before = projects
      const next = { ...z, temp: { ...z.temp, team }, date: new Date().toLocaleDateString('zh-CN') }
      projects = [next, ...projects.filter((x) => x.uid !== z.uid)]
      persist()
      if (!storageOK) {
        projects = before
        throw Error('无法合并，请刷新后再核对任务或检查本地存储。')
      }
      if (active === z.uid) {
        temp = { ...temp, team: structuredClone(team) }
        drawPlan()
        if (inResearch()) renderR()
      }
      modal(
        '反馈已合入',
        `<div class="rdForm"><p>${safe(p.task.title)} · ${result.updated.status}</p>
        <div class="rdActions">${labButton('collaborate', '打开原方案的团队协作', 'primary', z.uid)}${exchangeButton('cancel', '关闭', 'linkbtn')}</div></div>`,
      )
    } catch (err) {
      form.querySelector('.rdError').textContent = err.message
    }
  }
}

function receiveAsset(asset) {
  const current = model(brief, choice, temp)
  modal(
    '核对收到的知识卡',
    `<form class="rdForm" id="receiveAssetForm">
    ${exchangeAssetPreview(asset)}
    <label>存入哪个方案<select name="project">
      <option value="">当前方案 · ${safe(current.name)}</option>
      ${projects
        .filter((z) => z.uid !== active)
        .map(
          (z) =>
            '<option value="' +
            z.uid +
            '">' +
            safe(model(z.brief, z.choice, z.temp).name + ' · ' + z.date + ' · ' + z.uid.slice(-5)) +
            '</option>',
        )
        .join('')}
    </select></label>
    <p class="rdNote">核对来源和适用范围。下一步可编辑，只有保存后才会记入资产库。</p>
    <div class="rdActions"><button class="primary" type="submit">打开知识卡草稿</button>${exchangeButton('cancel', '取消', 'linkbtn')}</div></form>`,
  )
  $('receiveAssetForm').onsubmit = (e) => {
    e.preventDefault()
    const uid = e.currentTarget.elements.project.value
    if (uid) {
      const z = projects.find((x) => x.uid === uid)
      if (!z) return toast('未找到该方案。')
      ;({ brief, choice, temp, uid: active } = structuredClone(z))
      demo = false
      labStart()
    }
    switchDevelopment('assets')
    openAssetForm(asset, '', asset.type)
  }
}
async function readExchangeFile(file) {
  if (!file || file.size > exchangeLimit) throw Error('协作包应小于 2 MB。')
  let raw
  try {
    raw = JSON.parse((await file.text()).replace(/^\uFEFF/, ''))
  } catch {
    throw Error('文件无法读取，请重新选择新芽导出的 JSON。')
  }
  return readExchange(raw)
}
function openExchangeInbox() {
  modal(
    '协作收件',
    `<div id="exchangeInbox" class="rdForm">
    <p>选择新芽导出的交接包、反馈包或知识卡。先预览内容，再决定是否接收。</p>
    <label>打开协作包<input type="file" id="exchangeFile" accept=".json,application/json"></label>
    ${
      typeof window.showDirectoryPicker === 'function'
        ? `<div class="rdActions">
      ${exchangeButton('folder', '选择协作目录')}
      ${exchangeButton('refresh', '刷新目录', 'linkbtn')}
      ${exchangeButton('disconnect', '断开', 'linkbtn')}</div>
      <p id="exchangeDir" class="rdNote"></p>
      <div id="exchangeList"></div>`
        : ''
    }
    <div role="alert" class="rdError"></div>
    <p class="rdNote">${exchangeCaution} 文件由你自行传递，只有原方案能合入任务反馈。不会自动上传或修改项目。</p>
  </div>`,
  )
  const box = $('exchangeInbox')
  const err = box.querySelector('.rdError')
  const current = () => box.isConnected && $('modal').open
  let selectedFile
  async function preview(file) {
    selectedFile = file
    err.textContent = ''
    try {
      const p = await readExchangeFile(file)
      if (!current() || selectedFile !== file) return
      if (p.kind === 'asset') return receiveAsset(p.asset)
      if (p.kind === 'task') return respondToTask(p)
      reviewReply(p)
    } catch (e) {
      if (current() && selectedFile === file) err.textContent = e.message
    }
  }
  $('exchangeFile').onchange = (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (file) preview(file)
  }
  if (!$('exchangeList')) return
  const list = $('exchangeList')
  const folderHelp = () => {
    $('exchangeDir').textContent = exchangeFolder
      ? '当前目录 · ' + exchangeFolder.name + '。按修改时间显示最近 50 个新芽协作文件。'
      : '可选择团队已共享的文件夹，按需读写新芽协作包。授权仅在本页使用。请确认目录成员有权查看共享内容。'
    for (const action of ['disconnect', 'refresh'])
      box.querySelector('[data-exchange=' + action + ']').hidden = !exchangeFolder
  }
  let revision = 0
  async function refresh() {
    const at = ++revision
    selectedFile = null
    folderHelp()
    list.replaceChildren()
    if (!exchangeFolder) return
    const files = []
    for await (const handle of exchangeFolder.values()) {
      if (at !== revision || !current()) return
      if (handle.kind !== 'file' || !/^xinya-(task|asset|reply)-[\w-]+\.json$/i.test(handle.name)) continue
      files.push(await handle.getFile())
    }
    for (const file of files.sort((a, b) => b.lastModified - a.lastModified).slice(0, 50)) {
      if (at !== revision || !current()) return
      try {
        const p = await readExchangeFile(file)
        if (at !== revision || !current()) return
        const b = document.createElement('button')
        b.className = 'exchangeEntry'
        b.type = 'button'
        b.textContent =
          exchangeFormats[p.kind] +
          ' · ' +
          (p.kind === 'asset' ? p.asset.title : p.task.title + ' · ' + p.actor) +
          '　' +
          new Date(file.lastModified).toLocaleString()
        b.onclick = () => preview(file)
        list.append(b)
      } catch {
        /* Ignore incomplete files; a direct import will show its validation error. */
      }
    }
    if (at === revision && !list.childElementCount) list.textContent = '暂无可读取的新芽协作包。'
  }
  box.addEventListener('click', async (e) => {
    const op = e.target.closest('button[data-exchange]')?.dataset.exchange
    if (!op) return
    err.textContent = ''
    try {
      if (op === 'folder') await pickExchangeFolder()
      if (op === 'disconnect') exchangeFolder = null
      if (current()) await refresh()
    } catch (e) {
      if (e.name !== 'AbortError') err.textContent = '无法读取该目录。请重新选择目录，或直接打开单个协作包。'
    }
  })
  folderHelp()
}
function openAssetDraft(kind, asset) {
  if (kind === 'technology') return openTechnologyDraft(asset)
  if (kind === 'problem') return openStart('problem', asset.title.slice(0, 160), null, asset)
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (!b || b.disabled) return
  if (b.dataset.handoff) return beginHandoff(b.dataset.handoff)
  if (b.dataset.exchange === 'cancel') return $('modal').close()
  if (b.dataset.exchange === 'inbox') return openExchangeInbox()
  if (b.hasAttribute('data-tech-spec')) {
    const route = technologyDraft(temp, linkName(temp))
    if (!route) return toast('请先选定一条技术路线。')
    switchDevelopment('spec')
    return editSpecForm(route)
  }
  if (b.hasAttribute('data-tech-search')) {
    const term = b.dataset.techSearch
    jumpStudy('market')
    if ($('sTerm')) {
      $('sTerm').value = term.slice(0, 100)
      $('sTerm').focus()
      toast('已带入关键词。点击检索后才会联网。')
    }
  }
})
