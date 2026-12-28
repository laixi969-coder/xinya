async function saveCosts(form) {
  while (workspacePending) await workspacePending
  if (!form.isConnected) return
  const { period, book, actual, ...values } = Object.fromEntries(new FormData(form))
  for (const name of Object.keys(values)) {
    const field = form.elements[name]
    if (!field.validity.valid) return
    if (values[name] !== '') values[name] = String(field.valueAsNumber)
  }
  const confirmed = salesEvidence(scopedSales(study, temp)).confirmed
  const changed =
    Object.keys(values).some((k) => (study.cost[k] ?? '') !== values[k]) ||
    (study.period || '') !== period.trim() ||
    (study.book || '') !== book.trim() ||
    confirmed !== !!actual
  if (!changed) return
  const changes = { cost: values, period: period.trim(), book: book.trim(), actual: !!actual }
  if (confirmed && changes.actual && study.batches?.length) {
    form.elements.actual.checked = false
    changes.actual = false
  }
  if (changes.actual && study.batches?.length) {
    const current = scopedSales({ ...study, ...changes, actual: false }, temp)
    const matched = salesGroups(current).find((g) => g.aligned)
    if (!matched) {
      form.elements.actual.checked = false
      toast('未唯一匹配当前试销组，请从试销台账带入并核实对应批次。')
      return
    }
    changes.saleBinding = saleBinding(matched.rows)
  }
  const saved = await storeR(changes, true)
  if (saved && !queuedClick) rReport()
}

document.addEventListener('submit', async (e) => {
  const f = e.target
  if (f.id === 'rNumbers') {
    e.preventDefault()
    await saveCosts(f)
    toast(rStored ? '测算已更新' : studyWarning)
    if (small.matches) $('rDoc').scrollIntoView()
  }
  if (f.id === 'searchR') {
    e.preventDefault()
    queryMarket($('sTerm').value, $('sCountry').value, $('sMode').value)
  }
})
document.addEventListener('change', async (e) => {
  const target = e.target,
    { use, excerpt } = target.dataset
  if (target.form?.id === 'rNumbers') return saveCosts(target.form)
  if (use || target.id === 'rPivot') {
    while (workspacePending) await workspacePending
    if (!target.isConnected) return
  }
  if (target.id === 'rPivot') {
    if (!(await storeR({ pivot: target.value }, true))) return renderR()
    rReport()
    $('rPivot').focus({ preventScroll: true })
  }
  if (use) {
    if (target.checked && study.ev.filter((e) => e.include).length >= 15) {
      target.checked = false
      toast('最多勾选 15 条，请先取消一条')
      return
    }
    const ev = study.ev.map((a) => a.id === use ? { ...a, include: target.checked } : a)
    if (!(await storeR({ ev }, true))) {
      target.checked = !target.checked
      return
    }
    rReport()
  }
  if (excerpt !== undefined) {
    excerpts[+excerpt].on = target.checked
    updateFileCount()
  }
  if (target.id === 'sMode') {
    $('sTerm').value = target.value === 'review' ? '' : study.q
    $('sTerm').placeholder = target.value === 'review' ? '输入 App ID' : '输入关键词'
  }
})
$('modal').addEventListener('close', () => {
  if (!$('modal').open && $('eFile')) {
    excerpts = []
    $('mcontent').innerHTML = ''
  }
})
document.addEventListener('click', async (e) => {
  const button = e.target.closest('[data-r]')
  if (!button || button.disabled) return
  const { r: op, rkey: key } = button.dataset
  switch (op) {
    case 'connection':
      connectionInfo()
      break
    case 'addMarket':
      recordForm('', { kind: 'market', text: '', via: '', bias: 'unknown' })
      break
    case 'basis':
      jumpStudy(key)
      break
    case 'iterate':
      iterate()
      break
    case 'setup':
      setupR()
      break
    case 'ask':
      doAI()
      break
    case 'fromPlan':
      jumpStudy()
      break
    case 'cancel':
      $('modal').close()
      break
    case 'add':
      recordForm()
      break
    case 'fromEvent': {
      const seed = study.ev.find(e => e.id === key && e.event)
      if (seed) relationForm('', seed, inferredRelations(study).find(x => x.refs[0].id === key))
      break
    }
    case 'reviewInference': {
      const suggestion = inferredRelations(study).find(x => x.id === key)
      if (suggestion) relationForm('', null, suggestion)
      break
    }
    case 'relation':
      relationForm(key)
      break
    case 'evEdit':
      recordForm(key)
      break
    case 'remove':
      button.textContent = '确认移除？'
      button.dataset.r = 'del'
      break
    case 'del':
      if (!(await storeR({ ev: study.ev.filter((a) => a.id !== key) }))) {
        $('eHint').textContent = studyWarning
        return
      }
      $('modal').close()
      renderR()
      break
    case 'import':
      rImport()
      break
    case 'impage':
      previewRows(+key)
      break
    case 'addFiles':
      applyFile()
      break
    case 'showEvidence':
      await jumpStudy()
      $('rec-' + key)?.scrollIntoView({ block: 'center' })
      break
    case 'cite':
      rTab = 'records'
      renderR()
      $('rec-' + key)?.focus()
      $('rec-' + key)?.scrollIntoView({ block: 'center' })
      break
    case 'tab':
      rTab = key
      renderR()
      if (small.matches) $('rNav').scrollIntoView({ block: 'nearest' })
      break
    case 'take': {
      const lead = asLead(webPool[+key])
      if (duplicate(lead)) return
      const draft = evidenceDraft(study)
      entry(draft, lead)
      if (!(await storeR(draft))) return
      button.textContent = '已收录'
      document.querySelector('[data-r=tab][data-rkey=records]').textContent = '证据 ' + study.ev.length
      rReport()
      toast('已记录为市场参照，可在证据中核实')
      break
    }
    case 'reviews': {
      const app = webPool[+key]
      queryMarket(app.id, searchState.country, 'review', app.title)
      break
    }
    case 'backapps':
      queryMarket(searchState.prev || study.q, searchState.country, 'app')
      break
    case 'bad':
      searchState.bad = !searchState.bad
      renderR()
      break
    case 'export':
      downloadR(reportText(withDraftAnalyses(study)), '真需求研究-' + study.q.replace(/[^\u4e00-\u9fffa-z0-9]/gi, '') + '.md')
      break
    case 'backup':
      await exportStudies(button)
      break
    case 'backupLocal':
      downloadStudies((historySnapshot || rBank).map(withDraftAnalyses), '本页研究副本-可能过期')
      break
    case 'restore':
      $('restoreFile').click()
      break
    case 'history':
      historyR()
      break
    case 'drop':
      button.textContent = '确认移除？'
      button.dataset.r = 'dropOK'
      break
    case 'dropOK': {
      if (button.dataset.version !== removalVersion(key)) {
        $('historyMsg').textContent = '研究已变化或方案关联已更新，未移除。请重新打开历史依据并核对。'
        button.disabled = true
        break
      }
      const plans = projects.map((p) => {
        if (p.temp.review !== key) return p
        const draft = { ...p.temp }
        delete draft.review
        return { ...p, temp: draft }
      })
      const research = rBank.filter((x) => x.uid !== key)
      if (!(await saveWorkspace({ plans, research, removing: { study: key } }))) {
        $('historyMsg').textContent = studyWarning
        break
      }
      // Invalidate pending analyses and searches even if another plan is open.
      if (study?.uid === key) selectStudy(null)
      if (temp.review === key) {
        delete temp.review
        closeResearch()
      } else drawPlan()
      historyR()
      break
    }
    case 'open':
      $('modal').close()
      resumeStudy(rBank.find((r) => r.uid === key))
      break
    case 'coffee': {
      const p = profiles.find((p) => p[0].startsWith('咖啡|')),
        r = {
          ...blankStudy(),
          q: '咖啡',
          title: p[12],
          user: p[2],
          scene: p[3],
          task: p[4],
          pain: p[5],
          alt: p[6],
          plan: p[13],
          trial: p[15],
          method: p[14],
          example: true,
          original: true,
        }
      exampleMarket(r)
      $('modal').close()
      resumeStudy(r)
      break
    }
    case 'tolab':
      closeResearch()
      break
    case 'adopt':
      iterate(true)
      break
  }
})

// A cost field can start an autosave on blur, between pointerdown and click.
// Hold the first action until the write succeeds. Never repeat an explicit
// submission or dispatch against a replacement form.
let queuedClick
for (const type of ['click', 'submit', 'cancel']) {
  document.addEventListener(type, async (event) => {
    if (!workspacePending) return
    const button = event.target.closest('button, a')
    if (type === 'click' && !button) return
    event.preventDefault()
    event.stopImmediatePropagation()
    if (type !== 'click' || queuedClick || document.documentElement.dataset.saving !== 'auto') return
    queuedClick = button
    try {
      while (workspacePending) {
        if ((await workspacePending).error) return
      }
      if (button.isConnected) button.click()
    } finally {
      queuedClick = null
    }
  }, true)
}
