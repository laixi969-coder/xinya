'use strict'
__DATABASE__
const $ = (id) => document.getElementById(id),
  { rows, cols, method, verbs, items } = db,
  byid = new Map(items.map((x) => [x.id, x])),
  small = matchMedia('(max-width:900px)')
const safe = (x) =>
  String(x ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const key = 'category-room/v1',
  full = items.slice(0, 96),
  hot = items.slice(96).sort((a, b) => b.date.localeCompare(a.date)),
  isHot = (a) => a?.date != null,
  eu = ['瑞士', '瑞典', '德国', '法国', '英国'],
  region = (x) => (eu.includes(x.market) ? '欧洲' : x.market === '美国' ? '美洲' : '亚洲')
const unique = (a) => Array.from(new Set(a)),
  hotAsOf = '2026 年 12 月 26 日',
  hotYears = unique(hot.map((x) => x.date.slice(0, 4))),
  hotMarkets = unique(hot.map((x) => x.market)),
  hotTagged = (tag) => hot.filter((x) => x.tag === tag).length,
  btn = (act, label, cls = 'outlined', id = '') =>
    `<button class="${cls}" data-act="${act}" data-id="${id}">${label}</button>`
$('hotCount').textContent = hot.length
let saved = {},
  pins = [],
  paired = [],
  view = 'matrix',
  filter = {},
  cur = byid.get('06A'),
  list = false,
  results = [],
  timer,
  anchor = null,
  chosen = { matrix: '06A', hot: 'H05' },
  edit = false
function loadNotes(raw) {
  const data = JSON.parse(raw ?? '{}')
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error()
  const drafts = data.saved ?? {},
    ids = data.pins ?? []
  if (
    !Array.isArray(ids) ||
    Array.isArray(drafts) ||
    typeof drafts !== 'object' ||
    Object.values(drafts).some(
      (x) =>
        !x ||
        Array.isArray(x) ||
        typeof x !== 'object' ||
        Object.values(x).some((v) => typeof v !== 'string'),
    )
  )
    throw Error()
  return { saved: drafts, pins: ids.filter((id) => byid.has(id)) }
}
const noteFailures = new Map()
let noteBaseline,
  pendingNotes = 0
try {
  if (!startupError) {
    noteBaseline = loadNotes(startupData.get(key))
    ;({ saved, pins } = structuredClone(noteBaseline))
  }
} catch {}
function noteWarning() {
  if (!noteBaseline) return '本地存储不可用，请在离开前导出。'
  return noteFailures.values().next().value || ''
}
function noteStatus() {
  const message = noteWarning()
  if ($('saveState'))
    $('saveState').textContent =
      message || (pendingNotes ? '正在保存…' : hasnote(cur?.id) ? '草稿已在本机保存' : '未填写草稿')
  if (view === 'shelf') {
    $('tagline').textContent = message
    $('tagline').hidden = !message
  }
}
async function store(id, field) {
  if (!noteBaseline) return false
  const slot = id + '/' + (field || 'pin'),
    read = (drafts) => drafts[id]?.[field]?.trim() ? drafts[id][field] : undefined,
    value = field ? read(saved) : starred(id)
  function apply(notes) {
    if (field) {
      if (value) (notes.saved[id] ??= {})[field] = value
      else if (notes.saved[id]) delete notes.saved[id][field]
      if (!Object.values(notes.saved[id] || {}).some((t) => t.trim())) delete notes.saved[id]
    } else {
      notes.pins = notes.pins.filter((k) => k !== id)
      if (value) notes.pins.unshift(id)
    }
  }
  pendingNotes++
  noteStatus()
  let conflict = false
  try {
    await writeData([key], (raw) => {
      const latest = loadNotes(raw.get(key))
      if (field) {
        const current = read(latest.saved)
        conflict = current !== read(noteBaseline.saved) && current !== value
        if (conflict) throw Error('草稿冲突')
      }
      apply(latest)
      return new Map([[key, JSON.stringify(latest)]])
    })
    // Advance only what this editor has actually seen. Keep pending input intact.
    apply(noteBaseline)
    noteFailures.delete(slot)
    return true
  } catch {
    const message = conflict
      ? '另一页面已修改 ' + id + ' 的草稿，本页编辑未保存。请先导出，再刷新对照。'
      : '选题未保存，请在离开前导出。'
    noteFailures.set(slot, message)
    toast(message)
    return false
  } finally {
    pendingNotes--
    noteStatus()
  }
}
function toast(s) {
  $('toast').textContent = s
  $('toast').classList.add('show')
  clearTimeout(timer)
  timer = setTimeout(() => $('toast').classList.remove('show'), 2600)
}
function hasnote(id) {
  return Object.values(saved[id] || {}).some((t) => t.trim())
}
function starred(id) {
  return pins.includes(id)
}
function library() {
  return unique([...pins, ...Object.keys(saved).filter(hasnote)])
    .map((t) => byid.get(t))
    .filter(Boolean)
}
const base = () => (view === 'hot' ? hot : view === 'matrix' ? full : library())
function top() {
  document.querySelector('[data-page=studio]').textContent = studioTitle(brief)
  document
    .querySelectorAll('[data-page]')
    .forEach((el) => el.setAttribute('aria-pressed', el.dataset.page === view))
  $('ns').textContent = library().length
  $('nc').textContent = paired.length + '/2'
  $('comp').classList.toggle('active', paired.length > 0)
}
function init(v, chosenId) {
  const legacy = v === 'req'
  if (legacy) {
    v = 'lab'
    history.replaceState(null, '', '#lab')
  }
  closeDetail()
  view = v
  filter = {}
  $('q').value = ''
  edit = false
  top()
  document.querySelector('.workspace').hidden = ['lab', 'studio'].includes(view)
  $('lab').hidden = view !== 'lab'
  $('studio').hidden = view !== 'studio'
  if (view === 'studio') {
    showStudio()
    window.scrollTo(0, 0)
    return
  }
  if (view === 'lab') {
    labStart()
    window.scrollTo(0, 0)
    if (legacy) {
      if (rBank.length) resumeStudy(rBank[0])
      else jumpStudy()
    }
    return
  }
  let [title, tagline] = {
    matrix: ['96 种创新组合', ''],
    hot: ['近五年热门新品', `${hotYears.at(-1)}—${hotYears[0]} · ${hotMarkets.length} 个市场`],
    shelf: ['我的选题', noteWarning()],
  }[view]
  $('title').textContent = title
  $('tagline').textContent = tagline
  $('tagline').hidden = !tagline
  $('dump').hidden = view !== 'shelf'
  const options = (vals, k, n) =>
    `<select id="f-${k}" data-filter="${k}" aria-label="${n}"><option value="">${n}</option>${vals.map((x) => `<option value="${safe(x)}">${x}</option>`).join('')}</select>`
  const group = view === 'shelf' ? items : full
  const countries = view === 'hot' ? [...hotMarkets] : unique(group.map((x) => x.market))
  const priority = (x) => ({ 中国内地: 0, 日本: 1, 韩国: 2, 美国: 3 })[x] ?? 4
  countries.sort((a, b) => priority(a) - priority(b))
  $('selects').className = view === 'hot' ? 'four' : ''
  $('selects').innerHTML =
    options([...(view === 'matrix' ? [] : ['亚洲', '欧洲', '美洲']), ...countries], 'market', '全部市场') +
    (view === 'hot'
      ? options(['新产品', '新品牌', '新品类'], 'tag', '全部类型') +
        options(
          ['线上', '线下', '线上服务', '线上商品', '线下门店', '线上线下', '实体商品'],
          'channel',
          '全部场景',
        ) +
        options(hotYears, 'year', '全部年份')
      : options(unique(group.map((x) => x.sector)), 'sector', '全部行业') +
        (view === 'matrix'
          ? options(['品牌自述', '媒体报道', '案例推断'], 'src', '机会来源')
          : options(['已收藏', '有笔记'], 'state', '所有记录')))
  cur = byid.get(chosenId || chosen[view])
  paint()
  window.scrollTo(0, 0)
}
function matches(x) {
  for (let [k, v] of Object.entries(filter)) {
    if (!v) continue
    if (k === 'q') {
      const content = [
        ...Object.values(x).filter((z) => typeof z === 'string'),
        region(x),
        ...(view === 'shelf' ? Object.values(saved[x.id] || {}) : []),
      ]
        .join(' ')
        .toLowerCase()
      if (
        !v
          .toLowerCase()
          .trim()
          .split(/\s+/)
          .every((w) => content.includes(w))
      )
        return false
    } else if (k === 'market') {
      if (x.market !== v && region(x) !== v) return false
    } else if (k === 'year') {
      if (!x.date.startsWith(v)) return false
    } else if (k === 'channel') {
      if (
        v === '线上'
          ? !['线上商品', '线上服务', '线上线下'].includes(x.channel)
          : v === '线下'
            ? !['线下门店', '线上线下'].includes(x.channel)
            : v !== x.channel
      )
        return false
    } else if (k === 'state') {
      if (v === '有笔记' ? !hasnote(x.id) : !starred(x.id)) return false
    } else if (x[k] !== v) return false
  }
  return true
}
function slot(x) {
  let fav = starred(x.id) || hasnote(x.id)
  return `<button class="listrow ${fav ? 'saved' : ''}" data-open="${x.id}" aria-pressed="${x === cur}"><small><span>${x.id}　${x.market}${x.date ? ' · ' + x.date : ''}</span><span>${x.tag}</span></small>${visual(x, 'thumb')}<strong>${x.brand}</strong><span class="name">${x.title}</span>${isHot(x) ? '<span class="val">' + x.metric + '</span><small>' + x.channel + '　/　' + x.sector + '</small>' : '<span class="brief">' + x.way + '</span>'}${
    view === 'shelf' && hasnote(x.id)
      ? '<span class="brief key">草稿 · ' +
        safe(
          Object.values(saved[x.id])
            .filter((z) => z.trim())
            .join('　')
            .slice(0, 50),
        ) +
        '</span>'
      : ''
  }</button>`
}
function grid() {
  if (matchMedia('(max-width:620px)').matches)
    return (
      '<div class="mobilegrid">' +
      rows
        .map((r, i) => {
          const set = full.slice(i * 6, i * 6 + 6)
          if (!set.some((x) => results.includes(x))) return ''
          return (
            '<section><h3><span>' +
            String(i + 1).padStart(2, '0') +
            '</span>' +
            r +
            '</h3><div>' +
            set
              .map(
                (x) =>
                  '<button class="cell" data-open="' +
                  x.id +
                  '" ' +
                  (results.includes(x) ? '' : 'disabled') +
                  '><small>' +
                  cols[x.c] +
                  '</small><b>' +
                  x.short.replace('·', ' ') +
                  '</b></button>',
              )
              .join('') +
            '</div></section>'
          )
        })
        .join('') +
      '</div>'
    )

  let h =
    '<div class="gridwrap" id="scrollgrid"><table aria-label="16 个角度与 6 种动作"><thead><tr><th>角度 ／ 动作</th>' +
    cols.map((x, i) => `<th scope="col" title="${verbs[i]}"><span>${'ABCDEF'[i]}</span>${x}</th>`).join('') +
    '</tr></thead><tbody>'
  rows.forEach((r, i) => {
    h += '<tr><th scope="row"><span>' + String(i + 1).padStart(2, '0') + '</span>' + r + '</th>'
    full.slice(i * 6, i * 6 + 6).forEach((x) => {
      let ok = results.includes(x),
        long = x.short.length > 7,
        text = x.short.replace('·', '<wbr> ')
      h += `<td class="${ok ? '' : 'dim'}"><button data-open="${x.id}" class="cell ${long ? 'wide' : ''} ${starred(x.id) || hasnote(x.id) ? 'saved' : ''}" ${ok ? '' : 'disabled'} aria-label="${x.id} ${x.tag} ${x.brand} ${x.title}" title="${x.id} · ${x.title}"><span class="${long ? 'long' : ''}">${text}</span></button></td>`
    })
    h += '</tr>'
  })
  return h + '</tbody></table></div>'
}
function paint() {
  let active = Object.values(filter).some((x) => x?.trim())
  results = base().filter(matches)
  if (!results.includes(cur)) cur = results[0]
  $('dump').disabled = !library().length
  $('num').innerHTML =
    `<strong>${results.length}</strong> / ${base().length} 例` +
    (active
      ? '　' + btn('reset', '清空筛选', 'linkbtn')
      : view === 'matrix'
        ? '　·　16 个角度 × 6 种动作'
        : view === 'hot'
          ? `　·　${hotTagged('新品牌')} 个新品牌，${hotTagged('新品类')} 个新品类观察`
          : '')
  $('statusActions').innerHTML =
    view === 'matrix'
      ? btn('guide', '找方向 ↗', 'linkbtn') +
        btn('grid', '矩阵', !list ? 'on' : '') +
        btn('list', '列表', list ? 'on' : '')
      : view === 'hot'
        ? btn('patterns', '跨市场对照 ↗', 'linkbtn') + btn('about', '统计口径', 'subtle')
        : btn('matrix', '继续选案例 →', 'linkbtn')
  $('results').innerHTML = !results.length
    ? `<div class="empty"><h2>${active ? '没有符合条件的案例' : '暂无选题'}</h2><p>${active ? '请调整筛选条件。' : '在案例里收藏或写选题。'}</p>${btn(active ? 'reset' : 'matrix', active ? '清空筛选' : '浏览创新矩阵', 'primary')}</div>`
    : view === 'matrix' && !list
      ? grid()
      : '<div class="cards">' + results.map(slot).join('') + '</div>'
  $('footnote').innerHTML =
    view === 'matrix' ? '红点 · 已收藏或有草稿' : view === 'hot' ? '更新至 ' + hotAsOf : '仅保存在当前浏览器'
  if (cur) chosen[view] = cur.id
  edit = false
  showDetail()
  highlight()
  top()
  if ($('scrollgrid') && cur) {
    let el = $('scrollgrid').querySelector('[aria-pressed=true]')
    if (el && active && el.getBoundingClientRect().bottom > $('scrollgrid').getBoundingClientRect().bottom)
      $('scrollgrid').scrollTop =
        el.getBoundingClientRect().top - $('scrollgrid').getBoundingClientRect().top - 90
  }
}
function highlight() {
  document.querySelectorAll('[data-open]').forEach((n) => {
    let x = byid.get(n.dataset.open)
    n.setAttribute('aria-pressed', x === cur)
    n.classList.toggle('saved', starred(x.id) || hasnote(x.id))
  })
  const t = $('scrollgrid')?.querySelector('table')
  if (t && cur) {
    Array.from(t.rows).forEach((row, r) =>
      Array.from(row.cells).forEach((c, j) => {
        c.classList.toggle('sel', !r ? j === cur.c + 1 : !j && r === cur.r + 1)
        if (j && r) c.classList.toggle('axis', r === cur.r + 1 || j === cur.c + 1)
      }),
    )
  }
}
function refs(x) {
  return (
    '<div class="sources"><b class="label">查阅来源</b>' +
    x.refs
      .map(([n, u]) => `<a href="${safe(u)}" target="_blank" rel="noopener noreferrer">${safe(n)} ↗</a>`)
      .join('') +
    '</div>'
  )
}
function block(title, txt, sub = '') {
  return `<div class="bodyblock"><h3>${title}<small>${sub}</small></h3><p>${txt}</p></div>`
}
function form(x) {
  const vals = saved[x.id] || {},
    q = isHot(x) ? '你的顾客现在用什么替代方案？' : method[x.r][0]
  return `<div class="form" id="form"><div class="section-title"><h3>把这个方法用到我的产品</h3><button class="subtle" data-act="edit">收起 ↑</button></div><p>${q}</p>${[
    ['target', '产品或品类', '例如，便携洗护'],
    ['signal', '我观察到的行为', '谁在什么情况下遇到麻烦？目前怎么应付？'],
    ['change', '我会改哪一步', isHot(x) ? '保留哪项价值，改掉哪个条件？' : verbs[x.c]],
    ['test', '怎样验证', '对照什么旧做法？看哪个指标？什么结果会让我放弃？'],
  ]
    .map(
      ([k, n, s], i) =>
        `<label>${n}${i ? '<textarea data-field="' + k + '" rows="3" placeholder="' + s + '">' + safe(vals[k]) + '</textarea>' : '<input data-field="target" placeholder="' + s + '" value="' + safe(vals[k]) + '">'}</label>`,
    )
    .join(
      '',
    )}<footer><span id="saveState">${noteWarning() || (pendingNotes ? '正在保存…' : '输入后自动保存到「我的选题」')}</span>${btn('download', '导出笔记 ↓', 'linkbtn')}</footer></div>`
}
function showDetail() {
  const d = $('detail'),
    x = cur
  if (!x) {
    d.innerHTML =
      '<div class="empty"><h2>从问题开始</h2><p>挑一个最像你的场景，或换个行业看看相同难题还有哪些解法。</p></div>'
    return
  }
  let a = starred(x.id),
    b = paired.includes(x.id)
  let near = isHot(x) ? x.near.map((id) => byid.get(id)) : hot.filter((y) => y.near.includes(x.id))
  if (!near.length)
    near = full
      .filter((y) => x.c === y.c && y !== x && x.market !== y.market)
      .sort((a, b) => Math.abs(x.r - a.r) - Math.abs(x.r - b.r))
      .slice(0, 2)
  if (!isHot(x) && !isHot(near[0]) && near.length)
    near = [near[0], full.find((y) => x.r === y.r && y.c !== x.c && y.market !== x.market) || near[1]]
  d.innerHTML = `<div class="dtop"><div><button class="back" aria-label="返回案例库" data-act="back">‹</button><small>${x.id}</small>${x.tag}</div><div><button data-act="prev" title="上一个案例" aria-label="上一个案例">←</button><button data-act="next" title="下一个案例" aria-label="下一个案例">→</button></div></div>
 <div class="ds"><span class="brand">${x.brand}</span><span>${x.market} · ${x.sector}${types[x.subject][0] === x.sector ? '' : ' · ' + types[x.subject][0]}</span></div>
 <h2>${x.title}</h2><p class="product">${isHot(x) ? x.date + '　/　' + x.channel : x.product}</p>
 <div class="dactions">${btn('star', a ? '★ 已收藏' : '☆ 收藏', 'outlined' + (a ? ' on' : ''))}${btn('pair', b ? '✓ 已选对照' : '+ 加入对照', 'outlined' + (b ? ' on' : ''))}${btn('edit', edit ? '收起草稿' : hasnote(x.id) ? '继续写选题' : '写个选题', 'primary')}</div>
 ${edit ? form(x) : ''}
 ${visual(x)}${btn('apply', '应用到推演 →', 'usecase', x.id)}
 ${isHot(x) ? '<div class="metric">' + x.metric + '</div>' + block('热度口径', x.proof) + block('机会与产品变化', x.design, '案例分析') : block('机会从哪来', x.origin, x.src) + block('具体改了什么', x.design) + block('品类发生了什么变化', x.change, '案例分析')}
 <div class="method"><h3>可复用的方法</h3><p>${x.way}</p>${x.trial ? '<p class="trial"><b>先试一次　</b>' + x.trial + '</p>' : ''}</div>
 <div class="label">${isHot(x) ? '回到创新矩阵' : isHot(near[0]) ? '近五年相关新品' : '关联案例'}</div>
 <div class="related">${near.map((y) => btn('near', '<span>' + y.id + ' · ' + (y.date ? y.date + ' · ' : '') + y.tag + '</span>' + y.brand + ' ↗', '', y.id)).join('')}</div>
 ${refs(x)}`
  d.scrollTop = 0
}
function openId(id, origin) {
  if (!byid.has(id)) return
  if (origin) anchor = origin
  cur = byid.get(id)
  chosen[view] = id
  edit = false
  showDetail()
  highlight()
  if (small.matches) {
    document.body.classList.add('peek')
    $('detail').focus({ preventScroll: true })
  }
}
function closeDetail() {
  document.body.classList.remove('peek')
  if (anchor?.isConnected) anchor.focus({ preventScroll: true })
  anchor = null
}
function modal(t, h) {
  $('mtitle').textContent = t
  $('mcontent').innerHTML = h
  if (!$('modal').open) $('modal').showModal()
  $('modal').scrollTop = 0
}
function guide() {
  const picks = [
    [
      '有人在用和你无关的东西凑合',
      '记录哪群人、在哪一步、用什么临时办法。先试一个只为这一刻做的版本。',
      '12A',
      '02A',
    ],
    [
      '用户喜欢结果，却嫌准备太麻烦',
      '写出开始之前的全部动作，试着把最耗时的一步交给产品，或移到使用前。',
      '01C',
      '10F',
    ],
    [
      '用户总把两样东西一起买',
      '看看两样东西是不是每次都按同一用量、同一路径使用。先卖一套，再决定是否合成一件。',
      '06D',
      '10D',
    ],
    [
      '有人反复问能不能单买其中一件',
      '暂时去掉原主品，给配件单独报价。看它离开原来的场景后还能被用在哪里。',
      '06A',
      '06F',
    ],
    [
      '用户喜欢这个产品，却不愿长期买单',
      '区分第一次买太贵、偶尔用不划算和付费人不对。把同一结果换两种报价。',
      '14A',
      '14F',
    ],
    [
      '有订单仍不赚钱，或总有货卖不掉',
      '逐笔算清谁承担库存、配送与返工，改变确认生产的时间或各方分工。',
      '15F',
      '16D',
    ],
  ]
  modal(
    '从用户行为找方向',
    '<p class="compPrompt">先选一个你见过的真实行为。点下面的品牌查看案例，或把两例加入对照。</p>' +
      picks
        .map(
          ([n, p, a, b], i) =>
            '<div class="guide"><h3>0' +
            (i + 1) +
            '　' +
            n +
            '</h3><p>' +
            p +
            '</p><div class="related">' +
            [a, b]
              .map((id) =>
                btn(
                  'near',
                  '<span>' + id + ' · ' + byid.get(id).tag + '</span>' + byid.get(id).brand + ' ↗',
                  '',
                  id,
                ),
              )
              .join('') +
            '</div></div>',
        )
        .join(''),
  )
}
function about() {
  modal(
    '新芽 xinya · 使用说明与证据口径',
    `
<h3>技术路线与样品验证</h3>
<p>在「技术与工艺」搜索材料、结构和工艺，比较不同路线。将选定路线带入任务书，核对指标和测试方法，再登记样品实测。回到路线记录验证结果。路线或规格变更后，按新版复测。</p>
<h3>团队协作和创新资产</h3>
<p>在「团队协作」安排负责人、复核人和期限。关键任务的交付和复核会影响阶段评审。跨设备可导出单项任务，另一方在「协作收件」中打开并回传反馈。合并前请核对原方案、任务和来源。文件为明文，姓名和角色由团队自报。</p>
<p>在「创新资产库」跨项目查找研发记录，整理经验卡和失败复盘，或分享单张知识卡。引用保留原文快照，来源变更时需要复核。用于新方案的经验仍需重新验证。</p>
<h3>研发项目与阶段决策</h3>
<p>「项目总览」可查找负责人、项目、待办实验与逾期事项。打开「阶段决策」设置负责人和行动期限。用实验卡先约定指标和通过条件，再录入实测与出处。G0 至 G7 分别核对机会、需求、定义、技术、商业、试产或试点、上市和扩张依据。团队可以继续投入、修改复测、暂时搁置或终止项目，历史决定与当前依据分别保留。</p>
<h3>品类研究与首批资金</h3>
<p>在「品类研究」补充带日期和出处的观察，或引用「市场分析」中的资料。对照竞品价格、消费变化与长期矛盾，提炼机会并另存新方案，或带入新品类定义。价格空档只表示样本未覆盖。</p>
<p>在资金页比较报价，用试销与成本数据试算。实物在「供应链与资金」核对投产数量和良率，其他项目在「容量与资金」核对预留容量和实际交付量。结余为正时仍可能出现回款前的资金缺口。试算不会改写实账。更新规格或报价后请重新核对情境。</p>
<h3>产品研发与品类开创</h3>
<p>输入实物、空间、服务、数字应用、内容与课程、活动与赛事或综合方案，或从问题、人群、技术、企业资源中选一个起点。三个候选方向来自离线规则和品类档案，都是待验证假设。先记录需求行为与反例，再从方案制定研发任务书。把每项承诺写成可测的目标，按版本登记样品或试点并逐项验收。界面原型和内容试读、试播通过后，还需要验证应用试运行或内容试发行。更新规格后要另做验收。</p>
<p>试销台账按首单记录。标记真实客源和凭据，核对报价、交付与全额退款，按同一样品、同一正常价带入成本测算。需要两批独立的正结余交付和同期实账等条件，才能建议有条件扩大。自报多批交付只作线索。</p>
<p>品类开创可沿用旧品类，也可以同品同价测试新旧类名，再独立研究复述、归类和再选。研发评审分别列出投入建议与品类证据。「我的方案」可重新打开、比较和导出，完整导出包含样品预览和试销凭据，请注意保密。</p>
<h3>商业方案推演</h3><p>围绕同一任务比较渐进改善、产品突破和商业模式。先在「调整方案」核对付款人、动作、渠道和交付，再用「调整经营假设」输入同一周期的价格、销量与费用。缺少资源或超过产能时不能选用。选择一路会保存三套试算和原单一版，并另建验证方案。数字仅为演示假设，不进入试销台账。验证时原单一版是独立对照。测两项交互要另测同时撤去两项的结果。</p><h3>方案的视觉设计</h3><p>输入名称后，类型菜单会显示自动识别结果，也可手动指定。App 属于数字应用。服务流程、活动现场、课程内容等可以单独推演。收费方式在真需求判断中另选。推演后点击方案预览，可调整品牌名与配色。下载的本地 PNG 是布局示意图。AI 出图默认仅用文字，支持参考图的接口可单次附加布局或质感参考。用启动器打开后，可在「模型设置」单独指定市场、需求、推演和命名模型，或在「出图接口」设置图片模型。外部生成确认后提交所列内容，可能收费。密钥可存到 Mac 钥匙串，文字和图片接口分别管理。外部效果图请及时下载，方案里只保存设计参数和提示词。</p><h3>真需求研究</h3><p>在「真需求判断」记录用户的旧做法和代价，用「还原一次选择」记录当事人、阶段和备选项。在「需求关系」比较两个对象，引用线索和反例，写下改判条件。可据此制定实验，或在组合创新时带入待解决的问题。「再次验证」比较达标人数，内容、活动和首次到访实验默认让不同组分别体验，其余类型默认同组轮换，逐项撤去改动后，可展开四组比较并试算新增成本。「组合贡献验证」比较最佳已测对照，持平时核对其他收益，落后时先复测简化版。在「精简设计」勾选要剔除的改动，另存新版。「推演下一版」保留原稿，新版单独验证。通过启动器使用本机模型、联网检索和识图。默认只使用本地资料，主动检索时才发送检索词。工具采用 <a href="https://github.com/laixi969-coder/REQ" rel="noopener noreferrer" target="_blank">REQ 框架 ↗</a>，不设置统一分数。</p><h3>从需求到产品方案</h3><p>输入一个品类，选择优先需求或补充原话。系统用内置场景、关键词和 96 种组合做离线推演。切换方案可对照品牌案例，修改提案并记录实测。方案保存在「创新推演 → 我的方案」。没有找到对应档案时，可自己指定类型、目标人群和任务。</p>
<h3>资料与方法</h3><p>「方法图鉴」引用《产品创新之新消费品牌》的方法和文字页码。产品与场景配图独立取自品牌或报道，并可点击查阅来源。12 个角度由本工具根据讲义整理，与矩阵坐标的对应和应用建议是研究推断。可从「功能细分」等按钮进入，切换需求优先级会退出指定方法。两个探索方案可能采用不同情境，请先检查是否符合你的顾客。</p>
<h3>怎样使用小试记录</h3><p>选择人数除以同组参与人数，得到该组选择率。两组之差用百分点表示。估算回本单量时，以固定投入除以每单贡献，再向上取整。价格、单位成本和样本构成变化时，要重新测算。记录和来源可随方案一起导出。</p>
<h3>案例图片</h3><p>${items.length} 个案例都有研究者整理的三步图解，其中 ${Object.keys(pics).length} 例另附公开产品图、界面截图、品牌示意或现场照片。点图可放大，打开图源可查看原文。图片版权归原权利人，方案仅供研究和原型讨论。方法图鉴另外引用 5 张品牌来源的产品或场景图。</p>
<h3>从一个问题到一条选题</h3><p>按行找“想改什么”，再按列选动作。点击案例可以读出处、收藏或加入对照。点「写个选题」记下自己的改动和验证条件。可在「我的选题」导出笔记。</p>
<h3>96 组创新组合</h3><p>每格选一个有公开产品或服务记录的案例，包括仍在售和历史案例。品牌自述代表公司或创始人讲过的目标、使用困难或设计缘由。媒体报道代表相关观察来自采访或报道。案例推断则是从现有产品推回的可能需求，未经品牌确认。每个案例的品类判断和验证实验都是供立项讨论的建议。</p>
<h3>近五年热门新品</h3><p>取样期为 ${hotYears.at(-1)} 年 1 月 1 日至 ${hotAsOf}，按具体版本在相应市场的上市或对公众开放时间取样。公开研究预览、复刻系列等单列口径，详见案例说明。市场指案例关联的经营市场或品牌所在地，销量范围以逐条说明为准。</p>
<p>新品牌包括成熟企业另起的消费品牌。新品类指购买用途、比较标准或交付方式有明显变化的观察样本，不能据此认定行业首创。其余为新产品，含服务与体验项目。案例为目的性抽样，未做全市场排行。</p>
<h3>怎样读“热门”</h3><p>销量、营收、实际日活较接近成交或使用。出货、门店覆盖、下载、登记、限量售罄分别受渠道、供给和尝鲜影响。数据含品牌自报与第三方估计，不能把不同口径相加或仅凭热度推断长期盈利。</p>
<h3>离线与隐私</h3><p>推演和判断可离线运行。市场检索和外部来源需要联网。来源页面可能变动、限地区或要求登录。收藏、对照和草稿不会上传，收藏与笔记依赖当前浏览器对本地文件存储的支持。移动文件、清理缓存或换设备前请导出。</p>`,
  )
}
const studies = [
  [
    'H33',
    'H24',
    '让顾客带走一顿饭，先解决哪一步？',
    '日本丸龟制面把拌面留到用餐前，由顾客摇匀。美国 Sweetgreen 把餐食卷起来，让顾客单手就能吃。分别记录从取餐到开吃的步骤、洒漏和收拾时间，看哪一步才影响下一次购买。',
  ],
  [
    'H38',
    'H14',
    '同样是散步，哪种路线值得停留？',
    '上海蟠龙天地用步道串起沿街商铺和市集，新加坡万态给不同体力的同行者安排可选路线。比较来访者选择哪条路、在哪停下、是否进店，再区分自然客流和额外消费。',
  ],
  [
    'H49',
    'H31',
    '线上关注能带来几次真实购买？',
    '美国 PRIME 借创作者试饮接触粉丝，中国瑞幸用跨界联名吸引第一次点单。将认识合作方和不认识合作方的人分开记录。等到宣传结束，再比较相同价格下的购买和复购。',
  ],
  [
    'H09',
    'H21',
    '成熟的流行口味怎样走进当地货架？',
    '韩国 CU 用糯米皮包住流行的开心果酥脆内馅，英国 M&S 把本地夏季草莓奶油放进日式水果三明治。一个换外皮，一个换馅料。先选定必须保留的那一口，再各试一种本地载体，记录无促销的第二次购买。',
  ],
  [
    'H11',
    'H28',
    '把新手的第一步缩到多小？',
    '韩国 twoedit 把妆容拆到眼下一个小区域，多邻国把一整局棋拆到一步棋。让新手先独立完成一个有结果的动作，再看下一次是否主动尝试更难的一步。',
  ],
  [
    'H01',
    'H15',
    '品种少一些，能不能反而多卖？',
    '几多全让每类少量代表款支撑短保日配，印度 Swiggy Bolt 先筛选适合快速制作的菜。试着去掉低频又拖慢交付的商品，对照交付速度、缺货损失、每单贡献和复购。',
  ],
  [
    'H14',
    'H25',
    '一起出游的人，怎样各得其所？',
    '新加坡万态用不同路线服务体力不同的同行者，奥兰多环球公园从中心区通往五个主题世界。先标出能自由分头行动的环节和必须重聚的地点，比较等待与整组停留时间。',
  ],
  [
    'H17',
    'H30',
    '用户怎样更快交出第一件成品？',
    'Lovable 让人从描述走到可试用的应用，Edits 让拍摄、编辑与发布相连。跟拍一次从想到做到的过程，先减少工具间的往返，再核实成品有没有被真正分享或继续使用。',
  ],
  [
    'H22',
    'H27',
    '抢空和到货登记，各能证明什么？',
    'Lidl 的限量手袋很快售罄，但首批数量不明。Nike 的登记人数也不等于付款人数。下一次补货时应追踪排队、付费、退货和继续使用四个阶段。',
  ],
  [
    'H05',
    'H24',
    '一顿工作餐的关键约束是什么？',
    '日本全家先锁定一枚硬币的预算再安排便当内容，Sweetgreen 则让用户一只手就能吃一餐。在同一办公区分别测试固定预算和单手便携，分开看首次购买、同款复购和回店买别的商品。',
  ],
  [
    'H12',
    'H16',
    '上线时的订单，哪些能留下？',
    '韩国 DEINET 带着创始人的受众开设网店，越南 VinFast 可以在线收取订金。把粉丝与陌生用户分组，追踪最终交付和退货，才知道一个新渠道能否延续到第二批。',
  ],
]
function patterns() {
  modal(
    '跨市场对照',
    '<p class="compPrompt">以下是基于案例的研究判断。选一组查看品牌原始数据和具体做法，当前对照会切换为这两例。</p>' +
      studies
        .map(
          ([i, j, n, t], k) =>
            '<div class="study"><h3>' +
            String(k + 1).padStart(2, '0') +
            '　' +
            n +
            '</h3><p>' +
            t +
            '</p>' +
            btn('study', byid.get(i).brand + ' × ' + byid.get(j).brand + '　对照 ↗', 'linkbtn', String(k)) +
            '</div>',
        )
        .join(''),
  )
}

function compare() {
  let a = paired.map((x) => byid.get(x))
  let h =
    '<div class="two">' +
    a
      .map(
        (x) =>
          `<div><div class="comparebar"><h3>${x.brand}</h3>${btn('unpair', '移除', 'linkbtn', x.id)}</div><small>${x.id}　${x.tag} · ${x.market}</small><p>${x.product}</p>${visual(x, 'pair')}</div>`,
      )
      .join('') +
    '</div>'
  if (a.length < 2)
    h += `<div class="empty"><p>请在任意案例中点击「加入对照」，可同时比较两例，支持跨分区选择。</p>${btn('close', '继续挑选', 'primary')}</div>`
  else {
    const [x, y] = a
    let focus =
      !isHot(x) && !isHot(y) && x.r === y.r
        ? '同一个角度，比较两种动作的代价。'
        : !isHot(x) && !isHot(y) && x.c === y.c
          ? '同一个动作，在哪种条件下能移到另一个行业？'
          : '把两种方法用在同一位用户身上，哪一种更可能改变他的下一次选择？'
    h += '<div class="compPrompt"><p><b>对照问题　</b>' + focus + '</p></div>'
    let study = studies.find(([i, j]) => paired.includes(i) && paired.includes(j))
    if (study) h += '<div class="bodyblock"><h3>' + study[2] + '</h3><p>' + study[3] + '</p></div>'
    for (let [n, fn] of [
      ['机会或热度证据', (x) => x.origin || x.proof],
      ['产品改动', (x) => x.design],
      ['可复用的动作', (x) => x.way],
      ['验证建议或指标说明', (x) => x.trial || x.metric + '。不同口径不能直接排名。'],
    ]) {
      h +=
        '<div class="comrow"><div class="label">' +
        n +
        '</div><div class="two">' +
        a.map((x) => '<p>' + fn(x) + '</p>').join('') +
        '</div></div>'
    }
    h +=
      '<div class="two">' +
      a.map((x) => '<div>' + refs(x) + '</div>').join('') +
      '</div><br>' +
      btn('exportpair', '导出这组对照 ↓', 'primary')
  }
  modal('案例对照　' + a.length + ' / 2', h)
}
function download(pair = false) {
  const a = pair ? paired.map((x) => byid.get(x)) : library()
  if (!a.length) return toast('请先收藏案例或写下想法')
  let t = '# ' + (pair ? '案例对照' : '我的选题') + '\n\n'
  if (pair) {
    const z = studies.find(([i, j]) => paired.includes(i) && paired.includes(j))
    if (z) t += '## ' + z[2] + '\n\n' + z[3] + '\n\n'
  }
  for (let x of a) {
    let n = saved[x.id] || {}
    t +=
      '## ' +
      x.id +
      ' ' +
      x.brand +
      ' · ' +
      x.product +
      '\n\n' +
      x.market +
      ' / ' +
      x.tag +
      ' / ' +
      (x.date || x.src) +
      '\n\n'
    for (let [label, val] of [
      ['热度', x.metric],
      ['机会', x.origin],
      ['口径', x.proof],
      ['改动', x.design],
      ['品类判断', x.change],
      ['方法', x.way],
      ['实验建议', x.trial],
      ['我的产品', n.target],
      ['行为', n.signal],
      ['改动草稿', n.change],
      ['验证条件', n.test],
    ])
      if (val?.trim()) t += '**' + label + '**　' + val + '\n\n'
    for (let [name, url] of x.refs) t += '- [' + name + '](' + url + ')\n'
    t += '\n'
  }
  downloadR(t, pair ? '案例对照.md' : '我的选题.md')
}
$('q').addEventListener('input', (e) => {
  filter.q = e.target.value
  paint()
})
$('selects').addEventListener('change', (e) => {
  filter[e.target.dataset.filter] = e.target.value
  e.target.classList.toggle('on', !!e.target.value)
  paint()
})
$('detail').addEventListener('input', (e) => {
  const k = e.target.dataset.field
  if (!k || !cur) return
  const id = cur.id
  ;(saved[id] ??= {})[k] = e.target.value
  if (!hasnote(id)) delete saved[id]
  store(id, k)
  top()
  highlight()
})
function go(v, id) {
  if (v === 'studio' && view === 'lab') {
    const q = $('idea').value.trim()
    if (q && norm(q) !== norm(brief.q)) runLab(false)
  }
  if (location.hash !== '#' + v) history.replaceState(null, '', '#' + v)
  init(v, id)
}
function adjacent(step) {
  let n = results.length
  if (!n) return
  let id = results[(results.indexOf(cur) + step + n) % n].id
  let el = document.querySelector('[data-open="' + id + '"]')
  openId(id, el)
  if (!small.matches) el?.scrollIntoView({ block: 'nearest' })
}
document.addEventListener('click', (e) => {
  let b = e.target.closest('button')
  if (!b || b.disabled) return
  let { act, id, page, open } = b.dataset
  if (page) return go(page)
  if (open) return openId(open, b)
  switch (act) {
    case 'prev':
      adjacent(-1)
      break
    case 'next':
      adjacent(1)
      break
    case 'patterns':
      patterns()
      break
    case 'study':
      paired = studies[Number(id)].slice(0, 2)
      top()
      if (cur) {
        let pb = $('detail').querySelector('[data-act="pair"]')
        if (pb) {
          const marked = paired.includes(cur.id)
          pb.textContent = marked ? '✓ 已选对照' : '+ 加入对照'
          pb.classList.toggle('on', marked)
        }
      }
      compare()
      break
    case 'guide':
      guide()
      break
    case 'about':
      about()
      break
    case 'compare':
      compare()
      break
    case 'back':
      closeDetail()
      if (view === 'shelf') paint()
      break
    case 'matrix':
      go('matrix')
      break
    case 'close':
      $('modal').close()
      break
    case 'reset':
      init(view)
      break
    case 'list':
    case 'grid':
      list = act === 'list'
      paint()
      break
    case 'star': {
      let q = cur.id,
        rem = starred(q)
      if (rem) pins = pins.filter((x) => x !== q)
      else pins.unshift(q)
      store(q).then((ok) => {
        if (starred(q) === rem) return
        if (!ok) return toast('仅保留在本页，请在离开前导出。')
        toast(rem ? (hasnote(q) ? '已取消收藏，保留现有草稿' : '已取消收藏') : '已收藏到「我的选题」')
      })
      top()
      if (view === 'shelf' && !hasnote(q) && rem) {
        closeDetail()
        paint()
      } else {
        b.textContent = rem ? '☆ 收藏' : '★ 已收藏'
        b.classList.toggle('on', !rem)
        highlight()
      }
      break
    }
    case 'pair': {
      let q = cur.id,
        rem = paired.includes(q)
      if (!rem && paired.length === 2) {
        compare()
        return
      }
      if (rem) paired = paired.filter((v) => v !== q)
      else paired.push(q)
      b.textContent = rem ? '+ 加入对照' : '✓ 已选对照'
      b.classList.toggle('on', !rem)
      top()
      if (paired.length === 2) compare()
      else if (!rem) toast('再选一例即可对照')
      break
    }
    case 'unpair':
      paired = paired.filter((v) => v !== id)
      if (cur?.id === id) {
        let pb = $('detail').querySelector('[data-act="pair"]')
        if (pb) {
          pb.textContent = '+ 加入对照'
          pb.classList.remove('on')
        }
      }
      top()
      compare()
      break
    case 'near': {
      if ($('modal').open) $('modal').close()
      let y = byid.get(id)
      go(isHot(y) ? 'hot' : 'matrix', id)
      openId(id)
      if (!small.matches)
        document.querySelector('[data-open="' + id + '"]')?.scrollIntoView({ block: 'nearest' })
      break
    }
    case 'edit':
      edit = !edit
      if (!edit && view === 'shelf') {
        let q = cur.id
        paint()
        if (!results.some((x) => x.id === q)) closeDetail()
      } else showDetail()
      if (edit) {
        let input = $('form').querySelector('input')
        input.focus({ preventScroll: true })
        $('detail').scrollTop = $('form').offsetTop - 67
      }
      break
    case 'download':
      download()
      break
    case 'exportpair':
      download(true)
      break
  }
})
$('modal').addEventListener('click', (e) => {
  if (e.target === $('modal')) {
    const r = e.target.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      e.target.close()
  }
})
document.addEventListener('keydown', (e) => {
  if ($('modal').open) return
  if (e.key === 'Escape' && small.matches) {
    closeDetail()
    if (view === 'shelf') paint()
    return
  }
  const cell = e.target.closest('.cell')
  if (!cell || small.matches) return
  let k = { ArrowUp: -6, ArrowDown: 6, ArrowLeft: -1, ArrowRight: 1 }[e.key]
  if (!k) return
  e.preventDefault()
  let a = full.indexOf(byid.get(cell.dataset.open))
  for (let i = a + k; full[i]; i += k) {
    if (results.includes(full[i])) {
      let el = document.querySelector('[data-open="' + full[i].id + '"]')
      el.focus()
      openId(full[i].id, el)
      break
    }
  }
})
small.addEventListener('change', () => {
  if (!small.matches) closeDetail()
})
matchMedia('(max-width:620px)').addEventListener('change', () => {
  if (view === 'matrix' && !list) {
    let was = edit
    paint()
    if (was && cur) {
      edit = true
      showDetail()
    }
  }
})
document.querySelector('.logo').addEventListener('click', (e) => {
  e.preventDefault()
  go('lab')
})
__LAB__
init(
  ['lab', 'req', 'studio', 'matrix', 'hot', 'shelf'].includes(location.hash.slice(1))
    ? location.hash.slice(1)
    : 'lab',
)

if (location.search === '?models') {
  history.replaceState(null, '', location.pathname + location.hash)
  modelSettings('')
}

document.body.inert = false
