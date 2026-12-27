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
let chosenArt = 'atlas',
  artBusy = false,
  artNote = '',
  atlasJob = '',
  jobOwner = '',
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
for (let k in artProviders) profilesArt[k] = freshAPI(k)
try {
  const a = JSON.parse(localStorage.getItem(artConfigKey) || '{}')
  if (a.provider && Object.hasOwn(artProviders, a.provider)) chosenArt = a.provider
  for (const [k, v] of Object.entries(a.prefs || {})) {
    if (!Object.hasOwn(artProviders, k) || !Array.isArray(v.ids)) continue
    const m = profilesArt[k]
    if (k === 'compat' && baseOK(v.base)) m.base = v.base
    m.saved = v.saved === true
    m.model = String(v.model || m.model)
    m.ids = v.ids.map(String).slice(0, 1500)
    m.when = String(v.when || '')
  }
  const j = sessionStorage.getItem(jobKey)
  if (/^[\w-]{1,130}$/.test(j || '')) atlasJob = j
  else if (j) {
    const saved = JSON.parse(j)
    if (/^[\w-]{1,130}$/.test(saved?.job || '')) {
      atlasJob = saved.job
      if (typeof saved.owner === 'string') jobOwner = saved.owner
    }
  }
} catch {}
function saveAPI() {
  const prefs = {}
  for (const [k, c] of Object.entries(profilesArt)) prefs[k] = cleanProfile(c)
  try {
    localStorage.setItem(artConfigKey, JSON.stringify({ provider: chosenArt, prefs }))
  } catch {
    toast('模型偏好仅保留在当前页面')
  }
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
      `<div class="rhelp"><p>在 Mac 上双击同目录的「启动新芽.command」，保持终端窗口打开，然后进入「品牌包装 → 出图接口」。</p><p><a href="http://127.0.0.1:17361/#studio" class="primary" target="_blank" rel="noopener noreferrer">打开已启动的本机版 ↗</a></p><p>支持 Atlas Cloud、GPT Image、Nano Banana、Seedream 及 OpenAI 兼容接口。离线版可直接下载包装预览。两个版本分别存储，可复制当前提示词到本机版使用。</p></div>`,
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
      d.ids = res.models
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
  document.querySelector('[data-art=render]').disabled = artBusy || !!atlasJob
  $('artMessage').textContent =
    artNote ||
    (sessionNonce
      ? hasArtKey(chosenArt, cfg)
        ? '确认后提交画面描述和选中的包装参考图，平台可能收费。'
        : '配置 API Key 后可生成效果图。下载本地预览无需密钥。'
      : '双击「启动新芽.command」可连接出图服务。')
  $('jobActions').innerHTML = atlasJob
    ? '<small>Atlas Cloud 任务　' +
      safe(atlasJob) +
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
  if (last && last.owner !== artOwner() && !projects.some((z) => (z.temp.artId || z.uid) === last.owner))
    $('jobActions').innerHTML += artButton('detachedFile', '下载上一任务原图 ↓', 'linkbtn')
}
function confirmArt() {
  if (artBusy || atlasJob) return
  const cfg = profilesArt[chosenArt],
    p = packDraft
  if (!sessionNonce || !hasArtKey(chosenArt, cfg) || !cfg.model) return artSettings()
  if (!p.prompt?.trim()) {
    toast('请先填写提示词')
    $('artBrief').open = true
    return
  }
  modal(
    '确认出图',
    `<div class="artConfig rform"><b>${artProviders[chosenArt][0]}　/　${safe(cfg.model)}</b><small class="apiBase">${safe(cfg.base)}</small><p class="apiTip">将下方文字、勾选的参考图和图片参数提交到所选平台，可能按接口计费。请删除敏感信息。不会发送讲义、证据原件或案例图片。</p>
 ${['openai', 'gemini', 'ark'].includes(chosenArt) ? `<label class="refCheck"><input type="checkbox" id="artRef" ${hardware(brief) ? '' : 'checked'}>附上本地包装设计图，保留图案与配色</label><small>需要模型支持参考图。仅发送当前包装排版，若只支持文生图请取消勾选。</small>` : '<small>此接口按文字生成，细节可能与本地排版不同。</small>'}
 <small>${p.customPrompt ? '手动提示词' : photoStyles[activeLook(p)]} · ${frames[p.frame]}，实际尺寸以模型支持为准。</small><label>实际发送的提示词<textarea rows="10" id="artFinal" maxlength="3600">${safe(p.prompt)}</textarea></label><small>只提交一次请求，不自动重试。生成记录保留在当前页面，刷新前请下载。</small>
 <div class="apiActions">${artButton('confirmArt', '确认生成 1 张', 'primary') + artButton('close', '取消')}</div></div>`,
  )
}
function setJob(job, owner = '', version = '') {
  atlasJob = job
  jobOwner = owner
  jobVersion = version
  try {
    // Do not persist the prompt. After reload, require explicit history selection.
    if (job) sessionStorage.setItem(jobKey, JSON.stringify({ job, owner }))
    else sessionStorage.removeItem(jobKey)
  } catch {}
}
async function startArt(resume = false) {
  if (artBusy || (!resume && !$('artFinal'))) return
  const k = resume ? 'atlas' : chosenArt,
    conf = { ...profilesArt[k] },
    item = structuredClone(packDraft)
  let prompt = ''
  const withRef = !resume && $('artRef')?.checked
  if (!resume) {
    prompt = $('artFinal').value.trim()
    if (!prompt) return toast('请填写画面描述')
    if (prompt !== item.prompt) {
      item.prompt = prompt
      item.customPrompt = true
      packDraft = structuredClone(item)
      $('packPrompt').value = prompt
      temp.brandPack = structuredClone(item)
    }
    $('modal').close()
  }
  const owner = resume ? jobOwner : artOwner(),
    version = resume ? jobVersion : artVersion(item)
  artBusy = true
  artNote = '正在请求效果图，可能需要几分钟。请保持页面打开。'
  renderStatus()
  try {
    const ref = withRef
      ? (await previewCanvas(item, 1100)).toDataURL('image/jpeg', 0.94).split(',')[1]
      : undefined
    let result = resume
      ? { job: atlasJob }
      : await apiCall(k, conf, 'generate', {
          model: conf.model,
          prompt,
          ref,
          frame: item.frame,
          confirm: true,
        })
    if (result.job) {
      setJob(result.job, owner, version)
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
      version,
      image: result.image,
      name: resume ? 'Atlas Cloud 任务' : item.name,
      model: resume ? '恢复查询' : conf.model,
    })
    artShots = artShots.slice(0, 6)
    const same = owner && owner === artOwner() && temp.brandPack && version === artVersion(temp.brandPack)
    artNote = (same ? '已生成。' : '之前的任务已完成。') + '刷新前请下载原图。'
    if (view === 'studio') {
      if (same) artIndex = 0
      else if (artIndex >= 0) artIndex = projectShots().indexOf(previous)
      paintShot()
      if (same) $('packImage').scrollIntoView({ block: 'nearest' })
    } else {
      if (view === 'lab' && same) $('plan').querySelector('.cover').innerHTML = planCover()
      toast('包装图已生成，请在品牌包装中下载')
    }
  } catch (e) {
    artNote =
      (e.name === 'EncodingError' ? '返回图片无法打开。' : tellError(e)) +
      (atlasJob ? ' 可继续查询原任务。' : ' 请求可能已提交，请先核对平台记录。')
  } finally {
    artBusy = false
    renderStatus()
  }
}
function resumeAtlas() {
  if (!hasArtKey('atlas', profilesArt.atlas)) return artSettings('atlas')
  startArt(true)
}
$('modal').addEventListener('close', () => {
  if (!$('modal').open) {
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
    profilesArt[chosenArt] = { ...d }
    saveAPI()
    artNote = ''
    $('modal').close()
    renderStatus()
    toast('已应用接口设置')
  }
})
