const artButton = (op, txt, cl = 'outlined', key = '') =>
  `<button type="button" class="${cl}" data-art="${op}" data-aval="${safe(key)}">${txt}</button>`
const nameSeeds = [
  [
    /咖啡|挂耳|拿铁/,
    '匀滴 漾刻 迟半拍 午间岛 小滴历 醒一隅 云下杯 日间隙 沿杯',
    '把水滴或冲泡动作变成可以识别的图形',
    '把冲泡的片刻当成工作中的小休息',
    '让人想到一杯咖啡留给自己的时间',
  ],
  [
    /香水|香氛|气味|精油|蜡烛/,
    '气笺 昨日屿 微驻 风来信 闻一页 留白岛 漫雾 捎香 轻闻',
    '借气味传递一条私人消息',
    '把记忆与特定地点联系起来',
    '强调留香带来的情绪变化',
  ],
  [
    /沐浴|洗发|护肤|护手|乳液|精华|面膜/,
    '云沫 肌刻 淡汐 小润集 抚日 柔隙 水畔 薄棉 日雾',
    '从质地和触感切入',
    '强调照料自己的固定时刻',
    '用细腻意象表达温和感',
  ],
  [
    /猫|狗|犬|宠物/,
    '绒里 爪伴 慢呼噜 跟脚 尾声集 窝一刻 扑扑 轻爪 小围屋',
    '用毛发和动作建立宠物识别',
    '指向与宠物共处的日常',
    '把陪伴感留在声音或空间里',
  ],
  [
    /茶|果汁|饮料|可乐|汽水/,
    '浮叶 午后调 轻汀 初沫 一盏间 沿溪 小津 沁时 拾露',
    '选择一处可辨认的饮品细节',
    '突出饮用的具体时段',
    '让入口感受有一幅可想象的画面',
  ],
  [
    /杯|水壶|水瓶/,
    '掌湾 随行刻 温屿 拾饮 路上集 指隙 一捧 水途 轻沿',
    '从握持的手感找名字',
    '让补水自然嵌入出行',
    '借一小处安稳的空间表达陪伴',
  ],
  [
    /账|效率|笔记|清单/,
    '分格 小日序 轻结 拾项 片刻簿 简合 每页 手边计 对半',
    '把信息分开再归拢',
    '借每天都会出现的小动作形成习惯',
    '表达理清负担后的轻松',
  ],
]
const familyWords = {
  food: '食 口 味',
  other: '物 用 造',
  device: '触 键 机',
  wear: '织 衣 形',
  house: '居 角 家',
  pet: '爪 伴 尾',
  service: '伴 步 助',
  venue: '聚 邻 里',
  app: '简 序 点',
  care: '柔 颜 润',
}
function brandNames(b, m, set = 0) {
  const exact = nameSeeds.find((x) => x[0].test(b.q))
  let pool = exact?.[1].split(' ')
  if (!pool) {
    const [a, c, d] = (familyWords[b.t] || familyWords.other).split(' '),
      n = Array.from(b.q.replace(/[^一-鿿]/g, '')).at(-1) || a
    pool = [
      a + '纹',
      n + '间',
      '自在' + c,
      '拾' + n,
      c + '一刻',
      '轻' + d,
      '初' + c,
      '日' + n,
      '好' + d + '里',
    ]
  }
  const endings = [
    '试着把这个字形和产品关键动作组合成标志。',
    '用「' + m.scene + '」作为名字的第一幅场景。',
    '测试它能否让人联想到「' + m.goal + '」的感受。',
  ]
  return pool.slice((set % 3) * 3, (set % 3) * 3 + 3).map((n, i) => [n, exact ? exact[i + 2] : endings[i]])
}
let packDraft,
  packBusy = null,
  artShots = [],
  artIndex = -1
// A draft keeps its image history when first saved. Only an exact match
// may appear automatically. Other packaging variants require an explicit click.
function artOwner() {
  return temp.artId || active
}
function artVersion(p, b = brief, method = choice) {
  return JSON.stringify([
    b.q, method, p.name, p.label, p.sub, p.series, p.form, p.ink,
    p.style, p.frame, p.photo, p.location, p.prompt,
  ])
}
function projectShots() {
  const owner = artOwner()
  return artShots.filter((s) => owner && s.owner === owner)
}
function planCover() {
  const p = temp.brandPack
  const version = p && artVersion(p)
  const pic = p && (projectShots().find((s) => s.version === version) || sampleFor(p))
  if (pic)
    return artButton('enter', `<img class="real" alt="${safe(pic.name)} AI 概念图" src="${pic.image}">`, 'pic') + '<small>AI 概念图</small>'
  return artButton('enter', `<svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m3 18 5-4 3 2 5-5 5 5"/></svg>产品图待生成`, 'pendingShot')
}
function studioContext() {
  return model(brief, choice, temp)
}
function suggestedForm(b) {
  const q = b.q
  if (/香水|洗发|沐浴|精华|调味汁|果汁|西柚汁|橙汁|洗手液|护发素/.test(q)) return 'bottle'
  if (/护手霜|洁面|牙膏|软膏/.test(q)) return 'tube'
  if (/汽水|可乐|气泡|啤酒|罐装/.test(q)) return 'can'
  if (/零食|猫砂|猫粮|狗粮|咖啡豆|麦片|薯片/.test(q)) return 'pouch'
  return (
    { venue: 'bag', wear: 'bag', app: 'app', service: 'card', pet: 'pouch', care: 'bottle' }[b.t] || 'box'
  )
}
function defaultPack() {
  const m = studioContext(),
    names = brandNames(brief, m),
    coffee = /咖啡|挂耳/.test(brief.q)
  return {
    name: names[0][0],
    names,
    label: m.name.slice(0, 28),
    sub: coffee ? '挂耳咖啡   /   DRIP COFFEE' : brief.q.slice(0, 32),
    series: 'S E R I E S   /   01',
    pref: '',
    ink: 0,
    style: 'rings',
    form: suggestedForm(brief),
    photo: 'auto',
    frame: 'portrait',
    location: '',
    round: 0,
    extra: '',
    ai: false,
  }
}
function packText(p) {
  return [
    '## 品牌与包装概念',
    p.name + '　/　' + p.label + '　/　' + p.sub,
    '形式　' + packForms[p.form] + ' · ' + packStyle[p.style] + ' · ' + inks[p.ink].join(' / '),
    '候选名，仅供讨论，未查商标',
    ...(p.names || []).map((pair) => pair.join('　')),
    '摄影方式　' + photoStyles[activeLook(p)] + ' · ' + frames[p.frame],
    '画面说明',
    p.prompt || '',
  ].join('\n\n')
}
function artDownload(url, name) {
  const link = document.createElement('a')
  link.href = url
  link.download = name.replace(/[<>:"/\\|?*]/g, '-')
  document.body.appendChild(link)
  link.click()
  link.remove()
}
function packField(k, label, max, hint = '') {
  return `<label>${label}<input type="text" data-pack="${k}" maxlength="${max}" value="${safe(packDraft[k] || '')}" placeholder="${safe(hint)}"></label>`
}
function packSelect(k, label, opts) {
  return `<label>${label}<select data-pack="${k}">${option(Object.entries(opts), packDraft[k])}</select></label>`
}
function namePanel() {
  const p = packDraft
  return `<div class="brandList">${p.names.map(([name, reason], i) => artButton('pickName', '<b>' + safe(name) + '</b><span>' + safe(reason) + '</span>', 'nameOpt' + (name === p.name ? ' selected' : ''), i)).join('')}</div>`
}
function showStudio() {
  if (!artOwner()) temp.artId = crypto.randomUUID()
  if (!artBusy && !atlasJob) artNote = ''
  const m = studioContext()
  packDraft = temp.brandPack ? { frame: 'square', ...structuredClone(temp.brandPack) } : defaultPack()
  const p = packDraft
  if (!p.customPrompt) p.prompt = packPrompt(p, m)
  $('studio').innerHTML =
    `<div class="rheading"><h1>品牌与包装</h1><div class="rbuttons">${artButton('config', '出图接口', 'outlined')}${artButton('save', '保存方案', 'primary')}</div></div>
 <div class="scontext"><div><small>当前方案</small><b>${safe(brief.q)}　/　${safe(m.name)}</b></div><div>${artButton('projects', '切换方案', 'linkbtn')}${artButton('return', '回到推演 ↗', 'linkbtn')}</div></div>
 <div class="packLayout">
 <div class="packInputs">
 <section class="spane"><div class="sline"><h2>品牌名建议</h2>${artButton('moreNames', '换一组', 'linkbtn')}</div>
 <div id="nameResults">${namePanel()}</div>
 <div class="packFields">${packField('name', '品牌名', 18)}${packField('label', '产品名称', 28)}</div>
 ${routeChip('name')}<div class="nameRefine">${packField('pref', '命名偏好', 80, '如 两个字、有水感、读起来轻快')}${artButton('aiNames', packBusy ? '起名中…' : 'AI 起名')}</div>
 <small id="nameMessage" role="status">${p.ai ? safe(p.namedBy || 'AI 候选') : '本地创意候选'} · 商标待查</small></section>
 <section class="spane"><div class="sline"><h2>包装设计</h2>${artButton('previewNow', '查看效果 ↑', 'linkbtn seePackage')}</div>
 <div class="packFields">${packSelect('form', '表现形式', packForms)}${packSelect('style', '图形语言', packStyle)}${packField('sub', '辅助文字', 40)}${packField('series', '系列标识', 30)}</div>
 <div class="colorHead">配色 <span id="inkLabel">${inks[p.ink][0]}</span></div><div class="swatches">${inks.map(([name, c1, c2, c3, c4], i) => `<button type="button" aria-pressed="${i === p.ink}" data-art="palette" data-aval="${i}" aria-label="${name}" title="${name}"><span style="background:linear-gradient(110deg,${c1} 53%,${c2} 53% 80%,${c4} 80%)"></span></button>`).join('')}</div></section>
 </div>
 <div class="packStage"><section class="spane">
 <div class="sline"><h2>效果预览</h2><div class="artSwitch">${artButton('sample', '场景样图', 'artTab')}${artButton('local', '本地设计', 'artTab')}${artButton('remote', '生成记录', 'artTab')}</div></div>
 <div id="packImage"></div><div id="shotFoot"></div></section>
 <section class="spane renderForm"><div class="sline"><h2>AI 产品摄影</h2>${artButton('config', '配置接口 ↗', 'linkbtn')}</div>
 <div id="renderLine"></div><div class="packFields">${packSelect('photo', '摄影方式', photoStyles)}${packSelect('frame', '画幅', frames)}</div>
 <small id="lookNote" style="margin-top:8px"></small><div id="locationField">${packField('location', '布景与动作 · 选填', 145, '')}</div><details id="artBrief"><summary>编辑提示词</summary><textarea rows="7" maxlength="3600" aria-label="完整提示词" id="packPrompt"></textarea><div class="sline">${artButton('resetPrompt', '按当前方案重写', 'linkbtn')}${artButton('copyPrompt', '复制提示词', 'linkbtn')}</div></details>
 <div class="renderTools"><small>${sessionNonce ? '确认内容后再出图' : '可离线复制提示词'}</small>${artButton('render', '预览并生成 →', 'primary')}</div>
 <small id="artMessage" role="status"></small><div id="jobActions"></div></section></div></div>
 <div class="sfoot">${artButton('downloadPlan', '导出品牌设计说明 ↓', 'outlined')}<small>打样前请核对文字与尺寸。</small></div>`
  $('packPrompt').value = p.prompt || packPrompt(p, m)
  const version = artVersion(p)
  artIndex = projectShots().findIndex((s) => s.version === version)
  if (artIndex < 0 && sampleFor(p)) artIndex = -2
  studioRefresh(false)
  renderStatus()
}
function studioRefresh(changed = true) {
  const p = packDraft
  if (changed) {
    artIndex = -1
    if (!artBusy && !atlasJob) {
      artNote = ''
      renderStatus()
    }
    if (!p.customPrompt) $('packPrompt').value = packPrompt(p)
    else $('artMessage').textContent = '已保留自定义提示词。若要带入新改动，请按当前方案重写。'
  }
  p.prompt = $('packPrompt').value
  temp.brandPack = structuredClone(p)
  $('inkLabel').textContent = inks[p.ink][0]
  document
    .querySelectorAll('.swatches button')
    .forEach((el, i) => el.setAttribute('aria-pressed', i === p.ink))
  document
    .querySelectorAll('.nameOpt')
    .forEach((el, i) => el.classList.toggle('selected', p.names[i][0] === p.name))
  paintShot()
}
function paintShot() {
  const shots = projectShots(),
    pic = shots[artIndex],
    p = packDraft,
    sample = sampleFor(p),
    show = artIndex === -2 && sample
  const key = activeLook(p)
  $('lookNote').textContent = p.customPrompt
    ? '当前使用手动提示词。要带入摄影设置，请按当前方案重写。'
    : (p.photo === 'auto' ? '自动匹配 · ' : '') +
      photoStyles[key] +
      (looks[key] ? '　' + looks[key].line : '')
  document.querySelector('[data-pack=location]').placeholder = directionScene(
    { ...p, location: '' },
    studioContext(),
    key,
  )
  document.querySelector('[data-art=sample]').hidden = !sample
  $('packImage').innerHTML = pic
    ? `<img alt="${safe(pic.name)} 云端生成效果图" src="${pic.image}">`
    : packSvg(p)
  $('shotFoot').innerHTML = pic
    ? `<div><b>${safe(pic.name)}</b><small>${safe(pic.model)} · ${artIndex + 1} / ${shots.length}</small></div><div>${shots.length > 1 ? artButton('cycle', '上一张', 'linkbtn') : ''}${artButton('imageFile', '下载原图 ↓', 'linkbtn')}</div>`
    : `<div><b>${safe(p.name || '品牌名')} · ${packForms[p.form]}</b><small>包装预览${sample || shots.some((s) => s.version === artVersion(p)) ? '' : ' · 产品图待生成'}</small></div>${artButton('png', '下载 PNG ↓', 'linkbtn')}`
  if (show) {
    $('packImage').innerHTML = `<img class="roomSample" alt="${safe(sample.name)} AI 概念图" src="${sample.image}">`
    $('shotFoot').innerHTML = `<b>${safe(sample.name)} · AI 概念图</b>` +
      artButton('sampleFile', '下载原图 ↓', 'linkbtn')
  }
  document
    .querySelectorAll('.artTab')
    .forEach((el) =>
      el.setAttribute('aria-pressed', el.dataset.art === (show ? 'sample' : pic ? 'remote' : 'local')),
    )
  const tab = document.querySelector('.artTab[data-art=remote]')
  tab.textContent = '生成记录 ' + shots.length
  tab.disabled = !shots.length
}
function updateNames(n, ai, modelName = '') {
  packDraft.namedBy = modelName
    ? (modelName === sessionInfo.model ? '本机 AI 候选 · ' : 'AI 候选 · ') + modelName
    : ''
  packDraft.names = n
  packDraft.ai = ai
  $('nameResults').innerHTML = namePanel()
  $('nameMessage').textContent = (ai ? packDraft.namedBy : '本地创意候选') + ' · 商标待查'
  temp.brandPack = structuredClone(packDraft)
}
async function suggestNames() {
  if (!sessionNonce) return connectionInfo()
  if (packBusy) return
  const p = packDraft,
    pref = p.pref,
    names = p.names,
    m = studioContext(),
    button = document.querySelector('[data-art=aiNames]')
  packBusy = p
  button.disabled = true
  button.textContent = '起名中…'
  try {
    const res = await textRun(
      'name',
      '/names',
      {
        品类: brief.q,
        方案: m.name,
        人群: m.user,
        场景: m.scene,
        任务: m.goal,
        设计: m.plan,
        品牌偏好: p.pref,
        已有候选: p.names.map((x) => x[0]).join('、'),
      },
      130000,
    )
    if (p === packDraft && view === 'studio') {
      if (p.pref === pref && p.names === names) updateNames(res.names, true, res.model)
      else $('nameMessage').textContent = '命名条件已改变，已保留当前候选。'
    }
  } catch (e) {
    if (p === packDraft) $('nameMessage').textContent = tellError(e)
  } finally {
    packBusy = null
    const el = document.querySelector('[data-art=aiNames]')
    if (el) {
      el.disabled = false
      el.textContent = 'AI 起名'
    }
  }
}
function packProjects() {
  modal(
    '切换产品方案',
    `<div class="rform"><p>切换前请保存修改。</p>
 <div class="tools2">${artButton('save', '保存当前方案', 'outlined')}${artButton('return', '去推演其他产品 ↗', 'linkbtn')}</div>
 ${projects.map((z) => `<div class="summary"><b>${safe(model(z.brief, z.choice, z.temp).name)}</b><small>${safe(z.brief.q)} · ${safe(z.temp?.brandPack?.name || '还未命名')}</small>${artButton('load', '打开方案 →', 'linkbtn', z.uid)}</div>`).join('')}</div>`,
  )
}
document.addEventListener('input', (e) => {
  const t = e.target,
    id = t.dataset.pack
  if (id && packDraft) {
    packDraft[id] = t.value
    studioRefresh()
  }
  if (t.id === 'packPrompt') {
    packDraft.customPrompt = true
    artIndex = -1
    packDraft.prompt = t.value
    paintShot()
    temp.brandPack = structuredClone(packDraft)
  }
})
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-art]')
  if (!el || el.disabled) return
  const { art, aval } = el.dataset,
    p = packDraft
  switch (art) {
    case 'enter':
      go('studio')
      break
    case 'return':
      $('modal').close()
      go('lab')
      $('labResult').scrollIntoView()
      break
    case 'projects':
      packProjects()
      break
    case 'load': {
      const z = projects.find((x) => x.uid === aval)
      if (!z) return
      ;({ brief, choice, temp, uid: active } = structuredClone(z))
      demo = false
      $('modal').close()
      showStudio()
      break
    }
    case 'save':
      if (!p.name.trim()) {
        toast('请先填品牌名')
        return
      }
      $('modal').close()
      savePlan()
      break
    case 'downloadPlan':
      downloadR('# ' + p.name + ' · ' + brief.q + '\n\n' + packText(p), '品牌设计说明-' + p.name + '.md')
      break
    case 'palette':
      p.ink = +aval
      studioRefresh()
      break
    case 'pickName':
      p.name = p.names[+aval][0]
      document.querySelector('[data-pack=name]').value = p.name
      studioRefresh()
      break
    case 'aiNames':
      suggestNames()
      break
    case 'moreNames':
      p.round++
      updateNames(brandNames(brief, studioContext(), p.round), false)
      break
    case 'png':
      try {
        await savePreview(structuredClone(p))
      } catch {
        toast('预览导出失败，请检查内容后重试')
      }
      break
    case 'previewNow':
      artIndex = -1
      paintShot()
      $('packImage').scrollIntoView({ block: 'center' })
      break
    case 'sample':
      artIndex = -2
      paintShot()
      break
    case 'sampleFile': {
      const sample = sampleFor(p)
      if (sample) artDownload(sample.image, sample.file)
      break
    }
    case 'local':
      artIndex = -1
      paintShot()
      break
    case 'remote':
      artIndex = 0
      paintShot()
      break
    case 'cycle':
      artIndex = (artIndex + 1) % projectShots().length
      paintShot()
      break
    case 'imageFile': {
      const s = projectShots()[artIndex]
      if (!s) return
      artDownload(s.image, s.name + '.' + s.image.split('/')[1].split(';')[0])
      break
    }
    case 'copyPrompt':
      try {
        await navigator.clipboard.writeText(p.prompt)
        toast('已复制画面描述')
      } catch {
        $('packPrompt').select()
        toast('已选中提示词，可手动复制')
      }
      break
    case 'resetPrompt':
      p.customPrompt = false
      studioRefresh()
      $('artMessage').textContent = '提示词已按当前方案重写。'
      break
    case 'config':
      artSettings()
      break
    case 'render':
      confirmArt()
      break
    case 'confirmArt':
      startArt()
      break
    case 'resume':
      resumeAtlas()
      break
    case 'close':
      $('modal').close()
      break
  }
})
