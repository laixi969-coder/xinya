function saveCosts(form) {
  const { period, book, actual, ...values } = Object.fromEntries(new FormData(form))
  for (const name of Object.keys(values)) {
    const field = form.elements[name]
    if (!field.validity.valid) return
    if (values[name] !== '') values[name] = String(field.valueAsNumber)
  }
  const changed =
    Object.keys(values).some((k) => (study.cost[k] ?? '') !== values[k]) ||
    (study.period || '') !== period.trim() ||
    (study.book || '') !== book.trim() ||
    !!study.actual !== !!actual
  if (!changed) return
  if (storeR({ cost: values, period: period.trim(), book: book.trim(), actual: !!actual })) rReport()
}

document.addEventListener('submit', (e) => {
  const f = e.target
  if (f.id === 'rNumbers') {
    e.preventDefault()
    saveCosts(f)
    toast(rStored ? '测算已更新' : studyWarning)
    if (small.matches) $('rDoc').scrollIntoView()
  }
  if (f.id === 'searchR') {
    e.preventDefault()
    queryMarket($('sTerm').value, $('sCountry').value, $('sMode').value)
  }
})
document.addEventListener('change', (e) => {
  const target = e.target,
    { use, excerpt } = target.dataset
  if (target.form?.id === 'rNumbers') saveCosts(target.form)
  if (target.id === 'rPivot') {
    if (!storeR({ pivot: target.value })) return renderR()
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
    if (!storeR({ ev })) {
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
document.addEventListener('click', (e) => {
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
    case 'evEdit':
      recordForm(key)
      break
    case 'remove':
      button.textContent = '确认移除？'
      button.dataset.r = 'del'
      break
    case 'del':
      if (!storeR({ ev: study.ev.filter((a) => a.id !== key) })) {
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
      jumpStudy()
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
      if (!storeR(draft)) return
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
      downloadR(reportText(study), '真需求研究-' + study.q.replace(/[^\u4e00-\u9fffa-z0-9]/gi, '') + '.md')
      break
    case 'backup':
      downloadR(
        JSON.stringify({ format: 'pinlei-req-1', records: rBank }),
        '真需求研究-' + dayR() + '.json',
        'application/json',
      )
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
      if (!writeResearch(rBank.filter((x) => x.uid !== key))) {
        $('historyMsg').textContent = studyWarning
        break
      }
      // Invalidate pending analyses and searches even if another plan is open.
      if (study?.uid === key) selectStudy(null)
      if (temp.review === key) {
        delete temp.review
        closeResearch()
        if (active) savePlan()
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
