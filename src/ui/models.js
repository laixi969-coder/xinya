const taskTitles = { market: '市场分析', need: '真需求分析', idea: '产品创新推演', name: '品牌命名' }
const llmProviders = {
  openai: ['OpenAI', artProviders.openai[1]],
  deepseek: ['DeepSeek', 'https://api.deepseek.com/v1'],
  gemini: ['Google Gemini', artProviders.gemini[1] + '/openai'],
  ark: ['火山方舟', artProviders.ark[1]],
  atlas: ['Atlas Cloud', 'https://api.atlascloud.ai/v1'],
  router: ['OpenRouter', 'https://openrouter.ai/api/v1'],
  ...Object.fromEntries([1, 2, 3, 4].map((i) => ['custom' + i, ['自定义 ' + i, '']])),
}
const llmKey = 'category-room/llm-v1',
  textsAPI = {},
  customBase = (k) => k.startsWith('custom') || k === 'compat'
function baseOK(base) {
  return (
    typeof base === 'string' &&
    /^https:\/\/[a-z0-9.-]+\.[a-z]{2,24}(?:\/[a-z0-9_.\/-]*)?$/i.test(base) &&
    base.length <= 300 &&
    !base.includes('..') &&
    !/\/(chat\/completions|images\/generations|models)\/?$/.test(base)
  )
}
function cleanProfile(x) {
  const { ids, model, base, when, saved } = x
  return { base: baseOK(base) ? base : '', model, ids, when, saved: !!saved }
}
// Only persist a specific edit, never a whole page's stale preferences. The
// current page must not silently adopt another tab's API endpoint or model.
function modelPreferences(key, decode, warningId) {
  function read(raw) {
    const value = JSON.parse(raw ?? '{}')
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error()
    return decode(value)
  }
  let baseline,
    pending = 0
  try {
    if (!startupError) baseline = read(startupData.get(key))
  } catch {}
  const failed = new Set()
  function warning() {
    if (!baseline) return '无法读取模型偏好，设置仅在本页生效。'
    if (failed.size) return '部分设置未保存，仅在本页生效。请核对其他页面的修改和存储空间。'
    return pending ? '正在保存…' : ''
  }
  async function save(changes, valid = () => true) {
    const applied = []
    pending++
    if ($(warningId)) $(warningId).textContent = warning()
    try {
      if (!baseline) throw Error()
      await writeData([key], (raw) => {
        const latest = read(raw.get(key))
        for (const change of changes) {
          const [group, id, value] = change,
            from = group ? baseline[group] : baseline,
            to = group ? latest[group] : latest,
            current = JSON.stringify(to[id])
          if (current !== JSON.stringify(from[id]) && current !== JSON.stringify(value)) {
            // Keep both providers' profiles even when their preferred default differs.
            if (!group && id === 'provider') continue
            throw Error('模型设置冲突')
          }
          to[id] = value
          applied.push(change)
        }
        if (!valid(baseline, latest)) throw Error('接口地址已变化')
        return new Map([[key, JSON.stringify(latest)]])
      })
    } catch {
      applied.length = 0
    }
    for (const change of changes) {
      const [group, id, value] = change,
        slot = group + '/' + id
      if (applied.includes(change)) {
        const target = group ? baseline[group] : baseline
        target[id] = value
        failed.delete(slot)
      } else failed.add(slot)
    }
    pending--
    if ($(warningId)) $(warningId).textContent = warning() || '已保存在本机'
    if (applied.length < changes.length) toast(warning())
    return applied.length === changes.length
  }
  return { initial: structuredClone(baseline || decode({})), save, warning }
}
const modelPrefs = modelPreferences(llmKey, (data) => {
  const profiles = {},
    routes = {}
  for (const [k, [, base]] of Object.entries(llmProviders)) {
    const c = data.profiles?.[k] || {}
    profiles[k] = {
      base: base || (baseOK(c.base) ? c.base : ''),
      ids: Array.isArray(c.ids) ? c.ids.slice(0, 2000).map(String) : [],
      when: String(c.when || ''),
      saved: c.saved === true,
    }
  }
  for (const key of Object.keys(taskTitles)) {
    const r = data.routes?.[key]
    routes[key] =
      typeof r?.provider === 'string' && Object.hasOwn(llmProviders, r.provider)
        ? { provider: r.provider, model: String(r.model || '') }
        : { provider: 'local', model: '' }
  }
  return { profiles, routes }
}, 'textPrefWarning')
const taskRoutes = modelPrefs.initial.routes
for (const [k, profile] of Object.entries(modelPrefs.initial.profiles))
  textsAPI[k] = { ...profile, provider: k, key: '' }
function persistModels(tasks, provider) {
  document.querySelectorAll('.routeBtn').forEach((b) => (b.textContent = routeCaption(b.dataset.models)))
  const changes = tasks.map((t) => ['routes', t, { ...taskRoutes[t] }]),
    bases = tasks.map((t) => {
      const base = textsAPI[taskRoutes[t].provider]?.base
      return baseOK(base) ? base : ''
    })
  if (provider) changes.push(['profiles', provider, cleanProfile(textsAPI[provider])])
  return modelPrefs.save(changes, (before, next) => {
    // Never bind a model to an unseen address, including when another tab set
    // a model while this page was changing that provider's address.
    if (
      provider &&
      before.profiles[provider].base !== next.profiles[provider].base &&
      Object.values(next.routes).some((r) => r.provider === provider && r.model)
    ) return false
    return tasks.every((t, i) => (next.profiles[next.routes[t].provider]?.base || '') === bases[i])
  })
}
function serviceName(k) {
  if (k === 'local') return '本机'
  const c = textsAPI[k]
  return llmProviders[k][0] + (customBase(k) && baseOK(c.base) ? ' · ' + c.base.split('/')[2] : '')
}
function routeCaption(t) {
  const { provider: k, model } = taskRoutes[t]
  return (
    taskTitles[t] +
    ' · ' +
    (k === 'local' ? '本机模型' : serviceName(k) + ' / ' + (model || '待选模型')) +
    ' ▾'
  )
}
function routeChip(t) {
  return `<button type="button" class="routeBtn" data-models="${t}">${safe(routeCaption(t))}</button>`
}
function vaultBar(c) {
  return `<div class="vaultBar"><button type="button" data-keyop="save" class="outlined">${c.saved ? '更新密钥' : '保存密钥'}</button>${c.saved ? '<button type="button" class="linkbtn" data-keyop="delete">删除已存密钥</button>' : '<button type="button" class="linkbtn" data-keyop="status">查找已存密钥</button>'}<small>${c.saved ? '已存入 Mac 钥匙串' : '未保存的密钥只在本页生效'}</small></div>`
}
function keyHint(c) {
  return c.key ? '本页已输入，填写可替换' : c.saved ? '已保存 · 使用钥匙串密钥' : '粘贴 API Key'
}
function vaultAddress(scope, k, c) {
  return { provider: k, base: c.base, key: c.key, saved: c.saved, scope }
}
async function keyOperation(button, scope, c) {
  const action = button.dataset.keyop,
    k = c.provider,
    area = $(scope === 'art' ? 'testState' : 'llmNote')
  if (!baseOK(c.base)) {
    area.textContent = '请填写有效的 HTTPS 基础地址。'
    return
  }
  if (action === 'save' && !c.key) {
    area.textContent = '先输入需要保存的密钥。'
    return
  }
  if (
    (action === 'delete' || (c.saved && action === 'save')) &&
    !confirm((action === 'delete' ? '删除' : '覆盖') + '钥匙串里此接口的密钥？\n' + c.base)
  )
    return
  const els = [...$('mcontent').querySelectorAll('input,select,button')]
  els.forEach((el) => (el.disabled = true))
  area.textContent = '正在访问 Mac 钥匙串…'
  try {
    const address = vaultAddress(scope, k, c),
      original = scope === 'art' ? profilesArt[k] : c,
      res = await requestR('/vault', { ...address, action })
    if (c.base !== address.base || c.key !== address.key || (scope === 'art' && profilesArt[k] !== original)) {
      toast('接口设置已变化，请重新核对钥匙串状态。')
      return
    }
    if (action === 'status' && !res.saved) {
      area.textContent = '未找到此平台和地址对应的密钥。'
      return
    }
    c.key = ''
    c.saved = res.saved
    c.verified = false
    if (scope === 'art') {
      profilesArt[k] = { ...c }
      saveAPI(k)
      renderStatus()
      if (artDraft === c) {
        $('artKey').value = ''
        $('artKey').placeholder = keyHint(c)
        $('artVault').innerHTML = vaultBar(c)
      }
    } else {
      persistModels([], k)
      if ($('llmKey') && currentText === k) {
        $('llmKey').value = ''
        $('llmKey').placeholder = keyHint(c)
        $('llmVault').innerHTML = vaultBar(c)
      }
    }
    area.textContent =
      action === 'status'
        ? '已找到此接口的钥匙串密钥。'
        : c.saved
          ? '已保存到 Mac 钥匙串，可测试连接。'
          : '已删除此项密钥。'
  } catch (e) {
    area.textContent = tellError(e)
  } finally {
    els.forEach((el) => (el.disabled = false))
  }
}
let currentText = 'openai',
  currentTask = '',
  llmChecking = false
function providerChoices(selected, local = false) {
  return (
    (local ? `<option value="local" ${selected === 'local' ? 'selected' : ''}>本机模型</option>` : '') +
    Object.keys(llmProviders)
      .map(
        (k) => `<option value="${k}" ${k === selected ? 'selected' : ''}>${safe(serviceName(k))}</option>`,
      )
      .join('')
  )
}
function renderRoutes() {
  $('routeRows').innerHTML =
    Object.entries(taskTitles)
      .map(([t, title]) => {
        const { provider: k, model } = taskRoutes[t],
          c = textsAPI[k]
        return `<div class="routeRow ${t === currentTask ? 'focused' : ''}"><strong>${title}</strong><select data-engine="${t}" aria-label="${title}服务平台">${providerChoices(k, true)}</select>${!c ? `<small>${safe(sessionInfo.model || '请检查本机模型配置')}</small>` : `<div class="modelPick"><input aria-label="${title}模型 ID" data-modelid="${t}" value="${safe(model)}" placeholder="选择或输入模型 ID" maxlength="170" autocomplete="off" spellcheck="false" list="pool-${k}"><button type="button" data-configure="${k}" title="配置当前平台" aria-label="配置${title}接口">设置</button></div>`}</div>`
      })
      .join('') +
    [...new Set(Object.values(taskRoutes).map((x) => x.provider))]
      .filter((k) => textsAPI[k])
      .map(
        (k) =>
          `<datalist id="pool-${k}">${textsAPI[k].ids.map((m) => `<option value="${safe(m)}"></option>`).join('')}</datalist>`,
      )
      .join('')
}
function catalogPicker(c) {
  if (!c.ids.length) return ''
  const opts = Object.entries(taskTitles)
    .map(
      ([t, n]) =>
        '<option value="' + t + '" ' + (t === currentTask ? 'selected' : '') + '>' + n + '</option>',
    )
    .join('')
  return (
    '<div class="catalogRow"><select id="loadedModels" aria-label="已同步模型"><option value="">从 ' +
    c.ids.length +
    ' 个模型中选择</option>' +
    c.ids.map((m) => '<option value="' + safe(m) + '">' + safe(m) + '</option>').join('') +
    '</select><select id="assignTarget" aria-label="使用任务">' +
    opts +
    '<option value="all">全部四项</option></select><button type="button" class="outlined" id="applyCatalog">分配模型</button></div>'
  )
}
function renderService(k) {
  currentText = k
  const c = textsAPI[k]
  $('llmService').innerHTML =
    `<div class="llmHead"><b>语言模型接口</b><select id="llmProvider" aria-label="配置服务平台">${providerChoices(k)}</select></div>
 ${customBase(k) ? `<label>OpenAI 兼容基础地址<input id="llmBase" type="url" maxlength="300" value="${safe(c.base)}" placeholder="https://api.example.com/v1"></label>` : `<small class="apiBase">${safe(c.base)}</small>`}
 <label>API Key<input type="password" id="llmKey" maxlength="1024" spellcheck="false" autocomplete="off" placeholder="${keyHint(c)}"></label>
 <div id="llmVault">${vaultBar(c)}</div>
 <div class="apiActions"><button type="button" class="outlined" id="llmTest">测试连接</button><button type="button" class="outlined" id="llmSync">同步最新模型</button><button type="button" class="linkbtn" id="forgetTemp">清除本页密钥</button></div>
 <small id="llmNote" role="status">${c.when ? safe(c.when) + ' 已同步 ' + c.ids.length + ' 个候选模型。' : k === 'router' ? '无需密钥即可同步公开模型目录。测试连接将验证密钥。' : '测试与同步仅读取模型列表，不调用生成。'}</small><div id="catalogHolder">${catalogPicker(c)}</div>`
  $('llmProvider').onchange = (e) => renderService(e.target.value)
  $('catalogHolder').onclick = (e) => {
    if (e.target.id !== 'applyCatalog') return
    const model = $('loadedModels').value,
      t = $('assignTarget').value
    if (!model) {
      $('llmNote').textContent = '请先从已同步目录选择模型。'
      return
    }
    const tasks = t === 'all' ? Object.keys(taskRoutes) : [t]
    for (const key of tasks) taskRoutes[key] = { provider: k, model }
    currentTask = t
    renderRoutes()
    persistModels(tasks)
    $('llmNote').textContent = '已分配给' + (taskTitles[t] || '全部四项任务') + '。'
  }
  $('llmKey').oninput = (e) => {
    c.key = e.target.value.trim()
    $('llmNote').textContent = '将优先使用刚输入的密钥。'
  }
  $('forgetTemp').onclick = () => {
    c.key = ''
    renderService(k)
  }
  if ($('llmBase'))
    $('llmBase').oninput = (e) => {
      const base = e.target.value.trim().replace(/\/+$/, '')
      if (c.base === base) return
      Object.assign(c, { base, key: '', saved: false, ids: [], when: '' })
      const tasks = Object.keys(taskRoutes).filter((t) => taskRoutes[t].provider === k)
      for (const t of tasks) taskRoutes[t].model = ''
      $('catalogHolder').innerHTML = ''
      $('llmVault').innerHTML = vaultBar(c)
      $('llmKey').value = ''
      $('llmKey').placeholder = keyHint(c)
      $('llmNote').textContent = '地址变更后，请填写该地址的专用密钥。'
      renderRoutes()
      persistModels(tasks, k)
    }
  $('llmTest').onclick = () => inspectText(c, true)
  $('llmSync').onclick = () => inspectText(c, false)
}
async function inspectText(c, test) {
  const n = $('llmNote'),
    base = c.base,
    token = c.key
  if (!baseOK(c.base)) {
    n.textContent = '请输入 HTTPS 基础地址，保留版本路径。'
    return
  }
  const publicList = c.provider === 'router' && !test
  if (!publicList && !c.key && !c.saved) {
    n.textContent = '请先填写该平台的密钥。'
    return
  }
  if (llmChecking) return
  llmChecking = true
  const els = [...$('llmService').querySelectorAll('button,input,select')]
  els.forEach((x) => (x.disabled = true))
  n.textContent = '正在连接模型目录…'
  try {
    const d = await requestR('/llm', {
      ...vaultAddress('text', c.provider, c),
      key: publicList ? '' : c.key,
      action: test ? 'test' : 'sync',
    })
    if (c.base !== base || c.key !== token) return
    if (!test && d.models.length) {
      c.ids = d.models.slice(0, 2000).map(String)
      c.when = new Date().toLocaleString('zh-CN')
      persistModels([], c.provider)
      if ($('routeRows')) renderRoutes()
      if (currentText === c.provider && $('catalogHolder')) $('catalogHolder').innerHTML = catalogPicker(c)
    }
    n.textContent = d.auth
      ? '密钥验证成功。具体模型以账号权限为准。'
      : test
        ? '模型目录可访问。公开目录可能无需鉴权，生成权限以实际调用为准。'
        : d.models.length
          ? `已同步 ${d.models.length} 个候选模型。可在下方选择或输入 ID。`
          : '未返回可选模型，保留原列表。可手动填写。'
  } catch (e) {
    n.textContent = tellError(e) + (test ? '' : ' 原列表未变。')
  } finally {
    llmChecking = false
    els.forEach((x) => (x.disabled = false))
  }
}
function modelSettings(t) {
  if (!sessionNonce) return connectionInfo()
  currentTask = t
  const k = taskRoutes[t]?.provider
  modal(
    '模型设置',
    `<div class="modelBox rform"><div id="llmService"></div>
 <div class="llmHead"><b>分配任务模型</b><small id="textPrefWarning" role="status">${modelPrefs.warning() || '选择自动保存在本机'}</small></div>
 <div id="routeRows"></div>
 <small>同步后从候选列表选择支持对话的模型，也可直接填 ID。自定义接口须支持 HTTPS、Bearer 密钥和 /chat/completions，目录用 /models。外发前可核对材料。图片和文字密钥分别保存。</small>
 <div class="apiActions"><button class="primary" id="modelDone">完成</button>${artButton('config', '出图接口 ↗', 'linkbtn')}</div></div>`,
  )
  renderService(k && k !== 'local' ? k : currentText)
  renderRoutes()
  $('modelDone').onclick = () => $('modal').close()
  $('routeRows').onchange = (e) => {
    const t = e.target.dataset.engine
    if (!t) return
    const k = e.target.value
    taskRoutes[t] = { provider: k, model: '' }
    currentTask = t
    if (k !== 'local') renderService(k)
    renderRoutes()
    persistModels([t])
  }
  $('routeRows').oninput = (e) => {
    const t = e.target.dataset.modelid
    if (!t) return
    taskRoutes[t].model = e.target.value.trim()
    persistModels([t])
  }
  $('routeRows').onclick = (e) => {
    const k = e.target.dataset.configure
    if (k) {
      renderService(k)
      $('llmProvider').focus()
    }
  }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-models],[data-keyop]')
  if (!b) return
  if (b.hasAttribute('data-models')) return modelSettings(b.dataset.models)
  if (b.closest('.artConfig')) return keyOperation(b, 'art', artDraft)
  keyOperation(b, 'text', textsAPI[currentText])
})
$('modal').addEventListener('close', () => {
  if (!$('modal').open && $('llmKey')) $('llmKey').value = ''
})
function textRun(t, path, payload, timeout = 150000) {
  const { provider: k, model } = taskRoutes[t]
  if (k === 'local') return requestR(path, payload, timeout)
  const c = textsAPI[k]
  if (!baseOK(c.base) || !(c.key || c.saved) || !model) {
    modelSettings(t)
    throw Error('请先设置模型、地址和密钥，再发起请求。')
  }
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_.:/-]{0,169}$/.test(model)) throw Error('请检查模型 ID 格式。')
  const route = { ...vaultAddress('text', k, c), model, confirm: true }
  return new Promise((resolve, reject) => {
    modal(
      '确认发送 · ' + taskTitles[t],
      `<div class="artConfig rform"><b>${safe(serviceName(k))} / ${safe(model)}</b><small class="apiBase">${safe(c.base)}</small><p>将发送下面的材料及任务说明。可能按接口计费，请先核对敏感信息。</p><details open><summary>本次材料</summary><pre class="toCloud">${safe(JSON.stringify(payload, null, 2))}</pre></details><div class="apiActions"><button class="primary" id="runText">确认发送</button><button data-act="close" class="outlined">取消</button></div></div>`,
    )
    const dialog = $('modal'),
      send = $('runText'),
      cancel = () => {
        send.onclick = null
        reject(Error('已取消，未发送材料。'))
      }
    dialog.addEventListener('close', cancel, { once: true })
    send.onclick = () => {
      if (!dialog.open || !send.isConnected) return
      send.onclick = null
      dialog.removeEventListener('close', cancel)
      dialog.close()
      requestR(path, { ...payload, route }, 225000).then(resolve, (error) => {
        if (['TimeoutError', 'TypeError', 'SyntaxError'].includes(error.name))
          reject(Error(tellError(error) + ' 请求可能已提交，请先核对平台记录，避免重复计费。'))
        else reject(error)
      })
    }
  })
}
