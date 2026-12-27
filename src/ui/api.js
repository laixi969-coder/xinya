const artProviders = {
  atlas: [
    'Atlas Cloud',
    'https://api.atlascloud.ai',
    'https://www.atlascloud.ai/docs/models/image',
    ['google/nano-banana-2/text-to-image', 'bytedance/seedream-v4.5', 'openai/gpt-image-2/text-to-image'],
    '测试使用模型密钥查询账户状态，不显示余额。同步读取公开文生图目录，不代表账号权限。',
  ],
  openai: [
    'OpenAI · GPT Image',
    'https://api.openai.com/v1',
    'https://developers.openai.com/api/docs/guides/image-generation/',
    ['gpt-image-2', 'gpt-image-1.5', 'gpt-image-1-mini'],
    '读取项目的模型列表，筛选 GPT Image。请使用 OpenAI API 密钥。',
  ],
  gemini: [
    'Google · Nano Banana',
    'https://generativelanguage.googleapis.com/v1beta',
    'https://ai.google.dev/gemini-api/docs/image-generation',
    ['gemini-3.1-flash-image', 'gemini-3-pro-image', 'gemini-2.5-flash-image'],
    '读取支持 generateContent 的 Gemini 图片候选模型。请使用 Google AI Studio 密钥。',
  ],
  ark: [
    '火山方舟 · Seedream',
    'https://ark.cn-beijing.volces.com/api/v3',
    'https://console.volcengine.com/ark/region%3Acn-beijing/docs/image-generation-api',
    ['doubao-seedream-5-0-flash-260915', 'doubao-seedream-4-5-251128'],
    '使用北京区 API Key。选择已开通的文生图版本，也可直接填入支持文生图的推理接入点 ID。',
  ],
  compat: [
    '其他 · OpenAI 兼容',
    '',
    '',
    [],
    '请只填写你信任的 HTTPS 平台地址，含版本路径。测试读取 GET /models，出图用 POST /images/generations。同步结果可能含非图片模型。',
  ],
}
const artConfigKey = 'category-room/image-prefs-v1',
  jobKey = 'category-room/image-job-v1',
  profilesArt = {}
let artBusy = null,
  artNote = '',
  atlasJob = '',
  jobOwner = '',
  jobForm = '',
  jobVersion = '',
  artDraft = null,
  checkSeq = 0
const freshAPI = (k) => ({
  saved: false,
  key: '',
  base: artProviders[k][1],
  model: artProviders[k][3][0] || '',
  ids: [],
  when: '',
  verified: false,
})
const artPrefs = modelPreferences(artConfigKey, (data) => {
  const prefs = {}
  for (const k of Object.keys(artProviders)) {
    const m = freshAPI(k),
      v = data.prefs?.[k]
    if (Array.isArray(v?.ids)) {
      if (k === 'compat' && baseOK(v.base)) m.base = v.base
      m.saved = v.saved === true
      if (typeof v.model === 'string') m.model = v.model
      m.ids = v.ids.slice(0, 1500).map(String)
      m.when = String(v.when || '')
    }
    prefs[k] = cleanProfile(m)
  }
  const provider =
    typeof data.provider === 'string' && Object.hasOwn(artProviders, data.provider) ? data.provider : 'atlas'
  return { provider, prefs }
}, 'artPrefWarning')
let chosenArt = artPrefs.initial.provider
for (const [k, profile] of Object.entries(artPrefs.initial.prefs))
  profilesArt[k] = { ...freshAPI(k), ...profile }
try {
  const j = sessionStorage.getItem(jobKey)
  if (/^[\w-]{1,130}$/.test(j || '')) atlasJob = j
  else if (j) {
    const saved = JSON.parse(j)
    if (/^[\w-]{1,130}$/.test(saved?.job || '')) {
      atlasJob = saved.job
      if (typeof saved.owner === 'string') jobOwner = saved.owner
      if (typeof saved.form === 'string' && Object.hasOwn(packForms, saved.form)) jobForm = saved.form
    }
  }
} catch {}
function saveAPI(k, select = false) {
  const changes = [['prefs', k, cleanProfile(profilesArt[k])]]
  if (select) changes.push([null, 'provider', k])
  return artPrefs.save(changes)
}
const hasArtKey = (k, conf) => !!(conf.saved || conf.key || sessionInfo.providers?.includes(k))
const apiCall = (k, c, action, details = {}) =>
  requestR(
    '/art',
    {
      action,
      provider: k,
      base: c.base,
      saved: c.saved,
      key: k === 'atlas' && action === 'sync' ? '' : c.key,
      ...details,
    },
    action === 'generate' ? 245000 : 67000,
  )
function artSettings(k = chosenArt) {
  if (!sessionNonce) {
    modal(
      '启用出图接口',
      `<div class="rhelp"><p>在 Mac 上双击同目录的「启动新芽.command」，保持终端窗口打开，然后进入「${studioTitle(brief)} → 出图接口」。</p><p><a href="http://127.0.0.1:17361/#studio" class="primary" target="_blank" rel="noopener noreferrer">打开已启动的本机版 ↗</a></p><p>支持 Atlas Cloud、GPT Image、Nano Banana、Seedream 及 OpenAI 兼容接口。离线版可直接下载设计预览。两个版本分别存储，可复制当前提示词到本机版使用。</p></div>`,
    )
    return
  }
  if (artBusy) return toast('正在请求图片，请稍候')
  checkSeq++
  artDraft = { ...profilesArt[k], provider: k }
  const d = artDraft,
    info = artProviders[k],
    spec = info[4],
    custom = k === 'compat'
  modal(
    '出图接口',
    `<div class="artConfig rform"><div class="apiIntro"><span>更换平台时使用各自的密钥</span>${rlink(info[2], '官方接口说明')}</div>
 <label>服务平台<select id="artProvider">${option(
   Object.entries(artProviders).map(([key, v]) => [key, v[0]]),
   k,
 )}</select></label>
 ${custom ? `<label>基础地址<input id="artBase" type="url" placeholder="https://api.example.com/v1" value="${safe(d.base)}"></label>` : `<small class="apiBase">${safe(info[1])}</small>`}
 <p class="apiTip">${safe(spec)}</p>
 <label>API Key<input id="artKey" type="password" maxlength="1024" autocomplete="off" spellcheck="false" autocapitalize="off" placeholder="${d.saved ? '已保存 · 输入可覆盖' : d.key ? '本页已填写，输入可替换' : sessionInfo.providers?.includes(k) ? '启动环境已配置，输入可覆盖' : '粘贴此平台的 API Key'}"></label>
 <div id="artVault">${vaultBar(d)}</div><small>请只使用信任的地址。保存或删除密钥立即生效。模型选择请点「应用设置」。</small>
 <div class="apiActions">${artButton('testAPI', '测试连接') + artButton('syncAPI', '同步最新模型') + artButton('clearKey', '清除本页密钥', 'linkbtn')}</div>
 <small id="artPrefWarning" role="status">${artPrefs.warning()}</small>
 <div id="testState" role="status"></div><div id="syncState" role="status"></div>
 <div id="artModels"></div>
 <div class="apiActions">${artButton('applyAPI', '应用设置', 'primary')}${artButton('close', '取消')}<small>测试和同步不发起出图</small></div></div>`,
  )
  $('artProvider').onchange = (e) => artSettings(e.target.value)
  $('artKey').oninput = (e) => {
    d.key = e.target.value.trim()
    d.verified = false
    setTest()
  }
  if (custom)
    $('artBase').oninput = (e) => {
      d.base = e.target.value.trim().replace(/\/+$/, '')
      d.saved = false
      $('artVault').innerHTML = vaultBar(d)
      d.ids = []
      d.model = ''
      d.when = ''
      d.key = ''
      d.verified = false
      $('artKey').value = ''
      $('artKey').placeholder = '地址已改变，请重新填写专用密钥'
      setTest()
      drawOptions()
    }
  setTest()
  drawOptions()
}
function setTest() {
  const d = artDraft
  $('testState').textContent = d.verified
    ? '只读接口已连接。出图权限与可用额度以生成时为准。'
    : '连接尚未验证。'
}
function drawOptions() {
  const d = artDraft,
    k = d.provider,
    ids = d.when ? d.ids : artProviders[k][3]
  $('artModels').innerHTML =
    `<label>模型列表<select id="modelOptions"><option value="">选择列表中的模型，或在下方手填</option>${ids.map((n) => `<option value="${safe(n)}" ${n === d.model ? 'selected' : ''}>${safe(n)}</option>`).join('')}</select></label>
 <label>实际调用的模型 ID<input id="artModel" type="text" maxlength="170" autocomplete="off" spellcheck="false" value="${safe(d.model)}" placeholder="可粘贴平台提供的模型 ID"></label>`
  $('syncState').textContent = d.when
    ? `${k === 'atlas' ? '公开目录' : k === 'compat' ? '兼容平台目录' : '账号模型列表'} · ${ids.length} 条 · ${d.when} 同步${ids.length ? '' : '。可手动填写模型 ID。'}`
    : '当前为内置示例，建议同步后再选择。'
  $('modelOptions').onchange = (e) => {
    if (e.target.value) d.model = $('artModel').value = e.target.value
  }
  $('artModel').oninput = (e) => {
    d.model = e.target.value.trim()
    $('modelOptions').value = d.model
  }
}
function validBase(d) {
  return baseOK(d.base)
}
async function readAPI(test) {
  const d = artDraft,
    k = d.provider,
    area = $(test ? 'testState' : 'syncState')
  if (!validBase(d)) {
    area.textContent = '请填写平台的 HTTPS 基础地址，例如 https://api.example.com/v1'
    return
  }
  if (!hasArtKey(k, d) && (test || k !== 'atlas')) {
    area.textContent = '请先填写此平台的密钥。'
    $('artKey').focus()
    return
  }
  const seq = ++checkSeq
  const fields = document.querySelectorAll('.artConfig input,.artConfig button,.artConfig select')
  fields.forEach((el) => (el.disabled = true))
  area.textContent = test ? '正在验证只读接口…' : '正在获取模型目录…'
  try {
    const res = await apiCall(k, d, test ? 'test' : 'sync')
    if (seq !== checkSeq || d !== artDraft) return
    if (res.checked) {
      d.verified = true
      setTest()
    }
    if (!test) {
      if (!res.models?.length) {
        area.textContent = '未找到可用模型，保留已有列表。'
        return
      }
      d.ids = res.models.slice(0, 1500).map(String)
      d.when = new Date().toLocaleString('zh-CN', { hour12: false })
      if (!d.ids.includes(d.model) && d.ids.length) d.model = ''
      drawOptions()
    }
  } catch (e) {
    if (seq !== checkSeq || d !== artDraft) return
    if (test || k !== 'atlas') {
      d.verified = false
      setTest()
    }
    area.textContent = tellError(e) + (test ? '' : ' 未替换原列表。')
  } finally {
    fields.forEach((el) => (el.disabled = false))
  }
}
function renderStatus() {
  if (!$('renderLine')) return
  const cfg = profilesArt[chosenArt]
  $('renderLine').innerHTML =
    `<b>${artProviders[chosenArt][0]}</b><span>${safe(cfg.model || '待选择模型')}</span>`
  document.querySelector('[data-art=render]').disabled = !!artBusy || !!atlasJob
  const otherTask = artBusy && (artBusy.owner !== artOwner() || artBusy.form !== packDraft?.form)
  $('artMessage').textContent = otherTask
    ? '另一方案或表现形式正在出图，结果会归入原来的生成记录。'
    : artNote ||
      (sessionNonce
        ? hasArtKey(chosenArt, cfg)
          ? '默认只发送文字。请在确认出图时核对内容，平台可能收费。'
          : '配置 API Key 后可生成效果图。下载本地预览无需密钥。'
        : '双击「启动新芽.command」可连接出图服务。')
  $('jobActions').innerHTML = atlasJob
    ? '<small>Atlas Cloud 任务　' +
      safe(atlasJob) +
      (jobOwner && jobOwner !== artOwner() ? ' · 其他方案' : '') +
      (jobForm ? ' · ' + safe(packForms[jobForm]) : '') +
      '</small> ' +
      (artBusy
        ? ''
        : artButton('resume', '继续查询原任务', 'linkbtn') +
          '　' +
          artButton('forgetJob', '停止跟踪', 'linkbtn'))
    : ''
  // A legacy or abandoned job may have no reachable plan. Offer its file
  // separately, never as a preview or history item of the current product.
  const last = artShots[0]
  if (
    last &&
    (!last.form ||
      !last.owner ||
      (last.owner !== artOwner() && !projects.some((z) => (z.temp.artId || z.uid) === last.owner)))
  )
    $('jobActions').innerHTML += artButton('detachedFile', '下载上一任务原图 ↓', 'linkbtn')
}
// A reference belongs to one open confirmation, never to a plan or its history.
const artSubmissions = new WeakMap()
const artRefRules = {
  layout:
    '附图仅供参考构图、位置与比例。请按文字要求呈现视角、材质和光影。除非文字明确要求，否则不沿用示意图的扁平画风、标注或箭头。',
  texture:
    '只从附图提取材质与光影。观察光线方向、阴影边缘、不同表面的高光宽度、明暗层次与色彩对比，按当前主体的真实尺度重现。光影描述冲突时以附图为准。主体、造型、用途和构图遵循文字，不复制附图的商品、道具、人物、文字、标志、水印或背景。',
}
async function artReference(source, draft, file) {
  // Re-encode pixels locally. No original metadata or filename goes to /art.
  const image =
    source === 'layout' ? await previewCanvas(studioVisual(draft), 1100) : await createImageBitmap(file)
  try {
    // /art accepts 1 MiB in total. Reserve 64 KiB for the JSON fields.
    for (let edge = 1600; edge >= 400; edge = Math.floor(edge * 0.75)) {
      const ratio = Math.min(1, edge / Math.max(image.width, image.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(image.width * ratio))
      canvas.height = Math.max(1, Math.round(image.height * ratio))
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
      const url = canvas.toDataURL('image/jpeg', 0.92)
      if (url.startsWith('data:image/jpeg;base64,/9j/') && url.length <= 960 * 1024)
        return { url, width: canvas.width, height: canvas.height }
    }
    throw Error('无法压缩参考图。')
  } finally {
    image.close?.()
  }
}
function bindArtReview(draft, provider) {
  const root = $('artReview')
  const submit = root.querySelector('[data-art=confirmArt]')
  const owner = artOwner()
  const version = artVersion(draft)
  const image = $('artRefImage'),
    file = $('artRefFile')
  let source = 'none',
    revision = 0,
    ref
  const current = () =>
    root.isConnected &&
    $('modal').open &&
    view === 'studio' &&
    packDraft === draft &&
    artOwner() === owner &&
    chosenArt === provider
  function review() {
    const base = $('artFinal').value.trim()
    const rule = artRefRules[source] || ''
    const prompt = rule ? base + '\n\n' + rule : base
    const length = Array.from(prompt).length
    const problem =
      Array.from(base).length < 2
        ? '请填写至少两个字的画面描述。'
        : length > 3600
          ? '含附加说明最多 3600 字，请再精简 ' + (length - 3600) + ' 字。'
          : ''
    $('artPromptError').textContent = problem
    $('artRule').textContent = rule
    $('artRuleBlock').hidden = !rule
    submit.disabled = !!problem || (source !== 'none' && !ref)
    return submit.disabled ? null : { base, prompt, ref, source }
  }
  artSubmissions.set(root, () => {
    const checked = root.querySelector('[name=artSource]:checked')
    if (
      !current() ||
      version !== artVersion(draft) ||
      (file && (!checked || checked.disabled || checked.value !== source))
    ) {
      toast('当前方案已变化，请重新确认出图。')
      return null
    }
    return review()
  })
  $('artFinal').oninput = review
  review()
  if (!file) return
  const note = $('artRefNote')
  async function select(next, upload) {
    const seq = ++revision
    source = next
    ref = undefined
    file.value = ''
    image.hidden = true
    image.removeAttribute('src')
    note.classList.remove('rdError')
    $('artRefFileRow').hidden = source !== 'texture'
    $('artRefClear').hidden = source === 'none'
    review()
    if (source === 'none') {
      note.textContent = '仅按文字生成，不发送图片。'
      return
    }
    if (source === 'texture' && !upload) {
      note.textContent = '请选择一张本次使用的图片。确认前只在本机预览，关闭后清除。'
      return
    }
    if (upload && !['image/png', 'image/jpeg', 'image/webp'].includes(upload.type)) {
      note.classList.add('rdError')
      note.textContent = '请选择 JPG、PNG 或 WebP 图片。'
      return
    }
    note.textContent = '正在本机准备参考图…'
    const prepared = await artReference(next, draft, upload).catch(() => null)
    if (seq !== revision || !current()) return
    if (!prepared) {
      note.classList.add('rdError')
      note.textContent =
        next === 'layout'
          ? '布局预览生成失败，请重试或改用仅文字。'
          : '图片读取失败，请换一张可打开的图片或清空参考图。'
      return
    }
    image.src = prepared.url
    image.hidden = false
    ref = prepared.url.split(',')[1]
    note.textContent =
      '将发送这张 JPEG · ' + prepared.width + ' × ' + prepared.height + '。请核对隐私，并确认模型支持参考图。'
    review()
  }
  root.querySelectorAll('[name=artSource]').forEach((el) => (el.onchange = () => select(el.value)))
  file.onchange = () => {
    if (source === 'texture' && current()) select('texture', file.files[0])
    else file.value = ''
  }
  $('artRefClear').onclick = () => {
    $('artRefNone').checked = true
    select('none')
  }
}
function confirmArt() {
  if (artBusy || atlasJob) return
  const cfg = profilesArt[chosenArt],
    p = packDraft
  if (!sessionNonce || !hasArtKey(chosenArt, cfg) || !cfg.model) return artSettings()
  const allowLayout = p.form !== 'product' || !!productShape(brief.q)
  if (!p.prompt?.trim()) {
    toast('请先填写提示词')
    $('artBrief').open = true
    return
  }
  modal(
    '确认出图',
    `<div class="artConfig rform" id="artReview"><b>${artProviders[chosenArt][0]}　/　${safe(cfg.model)}</b><small class="apiBase">${safe(cfg.base)}</small>
 <p class="apiTip">确认后向所选平台提交下方提示词、所选参考图与画面参数，可能收费。请移除敏感信息。</p>
 ${
   ['openai', 'gemini', 'ark'].includes(chosenArt)
     ? `
 <fieldset class="artSources"><legend>参考图 · 选填一张</legend><div>
   <label><input type="radio" name="artSource" id="artRefNone" value="none" checked>仅文字</label>
   <label><input type="radio" name="artSource" id="artRef" value="layout" ${allowLayout ? '' : 'disabled'}>本地布局示意</label>
   <label><input type="radio" name="artSource" id="artRefTexture" value="texture">本次上传的质感参考图</label>
 </div></fieldset>
 ${allowLayout ? '' : '<small>当前物品没有对应的外形示意，已停用布局参考。可用文字描述或选择质感参考图。</small>'}
 <label id="artRefFileRow" hidden>选择本机图片 · JPG、PNG 或 WebP<input type="file" id="artRefFile" accept="image/jpeg,image/png,image/webp">
 <small>在本机转为 JPEG，去除原文件的定位等元数据。仅本次使用，原图不保存到方案。</small></label>
 <div class="artRefPreview"><img hidden id="artRefImage" alt="即将发送的参考图"><small id="artRefNote" role="status">仅按文字生成，不发送图片。</small>
 <button class="linkbtn" id="artRefClear" type="button" hidden>清空参考图</button></div>`
     : '<small>此接口仅支持纯文生图，不发送图片。</small>'
 }
 <small>${p.customPrompt ? '手动提示词，请核对当前表现形式' : photoStyles[activeLook(p)]} · ${frames[p.frame]}，实际尺寸以模型支持为准。</small>
 <label>实际发送的提示词<textarea rows="7" id="artFinal" maxlength="3600">${safe(p.prompt)}</textarea></label>
 <div hidden id="artRuleBlock"><b>本次追加至提示词末尾，不保存到方案</b><div id="artRule"></div></div>
 <div id="artPromptError" class="rdError" role="alert"></div>
 <small>只提交一次请求，不自动重试。本页共保留最近 6 张生成图，刷新后清空，请及时下载。</small>
 <div class="apiActions">${artButton('confirmArt', '确认生成 1 张', 'primary') + artButton('close', '取消')}</div></div>`,
  )
  bindArtReview(p, chosenArt)
}
function setJob(job, owner = '', version = '', form = '') {
  atlasJob = job
  jobOwner = owner
  jobForm = form
  jobVersion = version
  try {
    // Do not persist the prompt. After reload, require explicit history selection.
    if (job) sessionStorage.setItem(jobKey, JSON.stringify({ job, owner, form }))
    else sessionStorage.removeItem(jobKey)
  } catch {}
}
async function startArt(resume = false) {
  if (artBusy || resume !== !!atlasJob) return
  const submission = !resume && artSubmissions.get($('artReview'))?.()
  if (!resume && !submission) return
  const k = resume ? 'atlas' : chosenArt,
    conf = { ...profilesArt[k] },
    item = structuredClone(packDraft)
  if (!resume) {
    const { base } = submission
    if (base !== item.prompt.trim()) {
      item.prompt = base
      item.customPrompt = true
      packDraft = structuredClone(item)
      $('packPrompt').value = base
      temp.brandPack = structuredClone(item)
    }
    $('modal').close()
    // The previous result must not look like the output of a pending or failed
    // edit. Its source remains available in this form's explicit history.
    artIndex = -1
    paintShot()
  }
  const owner = resume ? jobOwner : artOwner(),
    form = resume ? jobForm : item.form,
    source = resume ? 'none' : submission.source,
    version = resume ? jobVersion : artVersion(item)
  artBusy = { owner, form }
  artNote = '正在请求效果图，可能需要几分钟。请保持页面打开。'
  renderStatus()
  try {
    let result = resume
      ? { job: atlasJob }
      : await apiCall(k, conf, 'generate', {
          model: conf.model,
          prompt: submission.prompt,
          ref: submission.ref,
          refSource: source,
          frame: item.frame,
          confirm: true,
        })
    if (result.job) {
      setJob(result.job, owner, version, form)
      artNote = '平台已接单，正在查询原任务。'
      renderStatus()
      for (let i = 0; i < 50 && result.job; i++) {
        if (!resume || i) await new Promise((r) => setTimeout(r, 3200))
        result = await apiCall(k, conf, 'poll', { job: atlasJob })
      }
      if (result.job) {
        artNote = '仍在处理，可继续查询，无需重新出图。'
        return
      }
      if (result.failed) {
        setJob('')
        artNote = '平台返回失败，请到任务记录核对。'
        return
      }
    }
    const image = new Image()
    image.src = result.image
    await image.decode()
    setJob('')
    const previous = projectShots()[artIndex]
    artShots.unshift({
      owner,
      form,
      source,
      version,
      image: result.image,
      name: resume ? 'Atlas Cloud 任务' : item.name,
      model: resume ? '恢复查询' : conf.model,
    })
    artShots = artShots.slice(0, 6)
    const same =
      owner &&
      owner === artOwner() &&
      form === temp.brandPack?.form &&
      version &&
      version === artVersion(temp.brandPack)
    artNote =
      (same
        ? '已生成。'
        : form && owner
          ? '之前的任务已完成，请回原方案的「' + packForms[form] + '」查看生成记录。'
          : '原任务已完成，无法核对方案或表现形式。') + '刷新前请下载原图。'
    if (view === 'studio') {
      if (same) artIndex = 0
      else if (artIndex >= 0) artIndex = projectShots().indexOf(previous)
      paintShot()
      if (same) $('packImage').scrollIntoView({ block: 'nearest' })
    } else {
      const cover = view === 'lab' && same && $('plan')?.querySelector('.cover')
      if (cover) cover.innerHTML = planCover()
      toast('效果图已生成，请回到设计页面下载')
    }
  } catch (e) {
    artNote =
      (e.name === 'EncodingError' ? '返回图片无法打开。' : tellError(e)) +
      (atlasJob ? ' 可继续查询原任务。' : ' 请求可能已提交，请先核对平台记录。')
  } finally {
    artBusy = null
    renderStatus()
  }
}
function resumeAtlas() {
  if (!hasArtKey('atlas', profilesArt.atlas)) return artSettings('atlas')
  startArt(true)
}
$('modal').addEventListener('close', () => {
  if (!$('modal').open) {
    $('artReview')?.remove()
    artDraft = null
    checkSeq++
    if ($('artKey')) $('artKey').value = ''
  }
})
document.addEventListener('click', (e) => {
  const op = e.target.closest('[data-art]')?.dataset.art
  if (op === 'detachedFile') {
    const s = artShots[0]
    if (s) artDownload(s.image, s.name + '.' + s.image.split('/')[1].split(';')[0])
    return
  }
  if (op === 'forgetJob') {
    const b = e.target.closest('button')
    b.dataset.art = 'confirmForget'
    b.textContent = '仍可能计费，确认停止跟踪？'
    return
  }
  if (op === 'confirmForget') {
    setJob('')
    artNote = '已停止查询。平台上的任务可能仍在执行，请先检查平台记录。'
    renderStatus()
    return
  }
  if (op === 'testAPI' || op === 'syncAPI') return readAPI(op === 'testAPI')
  if (op === 'clearKey') {
    const d = artDraft
    profilesArt[d.provider].verified = d.verified = false
    profilesArt[d.provider].key = d.key = ''
    $('artKey').value = ''
    $('artKey').placeholder = '粘贴此平台的 API Key'
    setTest()
    renderStatus()
  }
  if (op === 'applyAPI') {
    const d = artDraft
    if (!validBase(d)) {
      $('testState').textContent = '请核对 HTTPS 基础地址。'
      return
    }
    if (d.model && !/^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,169}$/.test(d.model)) {
      $('syncState').textContent = '模型 ID 格式不正确。'
      return
    }
    $('artKey').value = ''
    chosenArt = d.provider
    const applied = { ...d }
    profilesArt[chosenArt] = applied
    saveAPI(chosenArt, true).then((ok) => {
      if (ok && profilesArt[chosenArt] === applied) toast('已应用接口设置')
    })
    artNote = ''
    $('modal').close()
    renderStatus()
  }
})
