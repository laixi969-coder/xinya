// Software rollouts are a history on an accepted hardware sample. They
// neither mint a sale nor change the sample to which a receipt was bound.
function updateCanPass(x) {
  return x.compatible && x.rollback && x.updated > 0 && x.updated === x.synced &&
    x.updated + x.restored === x.devices
}
function updateOutcome(x) {
  return !updateCanPass(x) ? '升级待整改' : x.review ? '升级已复核' : '升级待复核'
}
function validDeviceUpdates(t) {
  const xs = t.deviceUpdates
  if (!Array.isArray(xs) || !xs.length || xs.length > 100) return false
  const today = new Date().toLocaleDateString('sv-SE')
  const latest = new Map(), proofs = new Set()
  for (const x of xs) {
    if (!teamKeys(x, ['sampleId', 'date', 'from', 'to', 'phoneOS', 'devices', 'updated', 'synced',
        'restored', 'compatible', 'rollback', 'proof', 'usage', 'supply', ...(x?.review ? ['review'] : [])])) return false
    const sample = t.samples?.find(s => s.id === x.sampleId)
    const prev = latest.get(x.sampleId)
    if (!sample?.deviceVersion || sampleVerdict(sample) !== 'pass' ||
        !saleDate(x.date, today) || x.date < (prev?.date || sample.date) ||
        !validDeviceVersion(x.from) || !validDeviceVersion(x.to) ||
        !sameDeviceVersion(x.from, prev?.version || sample.deviceVersion) ||
        x.from.hardware !== x.to.hardware || sameDeviceVersion(x.from, x.to) ||
        !teamString(x.phoneOS, 240) || !teamString(x.proof) || !teamString(x.usage) || !teamString(x.supply) ||
        proofs.has(saleReferenceKey(x.proof)) || !saleReferenceKey(x.proof) ||
        typeof x.compatible !== 'boolean' || typeof x.rollback !== 'boolean' ||
        ![x.devices, x.updated, x.synced, x.restored].every(n => Number.isSafeInteger(n) && n >= 0) ||
        !x.devices || x.updated + x.restored > x.devices || x.synced > x.updated) return false
    if (x.review && (!updateCanPass(x) ||
        !teamKeys(x.review, ['reviewer', 'reason', 'date']) || !teamName(x.review.reviewer) ||
        !teamString(x.review.reason) || !saleDate(x.review.date, today) || x.review.date < x.date)) return false
    proofs.add(saleReferenceKey(x.proof))
    latest.set(x.sampleId, { version: x.review ? x.to : x.from, date: x.review?.date || x.date })
  }
  return true
}
function deviceUpdateState(t) {
  const sample = currentSaleSample(t)
  if (!sample?.deviceVersion) return {}
  const last = t.deviceUpdates?.findLast(x => x.sampleId === sample.id)
  return { sample, last, from: last ? (last.review ? last.to : last.from) : sample.deviceVersion }
}
function deviceUpdateHold(t) {
  const { last } = deviceUpdateState(t)
  if (!last || last.review) return null
  const label = updateOutcome(last)
  const blocked = !updateCanPass(last)
  const detail = deviceVersionText(last.to) + (blocked
    ? '。请排查兼容、同步与失败回退，重新登记实测凭据。'
    : '。请在样品验收复核原客户使用、回退和供货影响。')
  return { done: false, blocked, label, detail }
}
function deviceUpdateLine(x) {
  return [x.date + ' · ' + updateOutcome(x), deviceVersionText(x.from) + ' → ' + deviceVersionText(x.to),
    x.phoneOS, x.compatible ? '兼容通过' : '兼容未通过',
    '存量 ' + x.devices + ' 台，升级成功 ' + x.updated + ' 台，同步成功 ' + x.synced + ' 台，失败已回退 ' + x.restored + ' 台',
    x.rollback ? '回退已验证' : '回退未验证', '使用情况　' + x.usage, '供货影响　' + x.supply, '凭据　' + x.proof,
    x.review && x.review.date + ' · ' + x.review.reviewer + ' 复核　' + x.review.reason].filter(Boolean).join(' · ')
}
function deviceUpdateSummary(t) {
  return ['### 存量设备升级', ...t.deviceUpdates.map(x =>
    t.samples.find(s => s.id === x.sampleId).name + ' · ' + deviceUpdateLine(x))].join('\n\n')
}
function soldDevices(r, sample, date) {
  return (r?.batches || []).reduce((n, b) =>
    b.sampleId === sample.id && b.device?.kind === 'hardware' && b.date <= date
      ? n + deviceUnits(b) : n, 0)
}
function deviceUpdatePanel(t, r) {
  const { sample, last, from } = deviceUpdateState(t)
  const sold = sample && soldDevices(r, sample, dayR())
  if (!sold && !t.deviceUpdates?.length) return ''
  const review = last && !last.review && updateCanPass(last)
  return `<section class="rdSection specRead"><b>存量设备升级</b>
    <p class="rdNote">只核对已售设备的软件变更。原始销售和报价仍归属于原样品。换硬件或变更物料请另登记样品并复核供应。</p>
    ${sample ? '<p>当前基线　' + safe(deviceVersionText(from)) + ' · 交付未退 ' + sold + ' 台</p>' : ''}
    ${last ? '<p>' + safe(deviceUpdateLine(last)) + '</p>' : ''}
    <div class="rdActions">${sold && t.deviceUpdates?.length !== 100 ?
      '<button class="outlined" data-update="add">登记存量升级</button>' : ''}
      ${review ? '<button class="primary" data-update="review">复核升级</button>' : ''}</div>
    ${t.deviceUpdates?.length ? '<details><summary>各样品升级记录</summary>' +
      t.deviceUpdates.map(x => '<p>' + safe(t.samples.find(s => s.id === x.sampleId).name + ' · ' + deviceUpdateLine(x)) + '</p>').join('') + '</details>' : ''}
  </section>`
}

function editDeviceUpdate(review) {
  const { sample, last, from } = deviceUpdateState(temp)
  if (!sample || (review && (!last || last.review || !updateCanPass(last)))) return
  const today = dayR()
  const minDate = last?.review?.date || last?.date || sample.date
  const field = (name, label, value = '', len = 1200) =>
    `<label>${label}<input name="${name}" maxlength="${len}" value="${safe(value)}" required></label>`
  const count = (name, label) => `<label>${label}（台）<input type="number" name="${name}" min="${name === 'devices' ? 1 : 0}" step="1" required></label>`
  const result = (name, label) =>
    `<label>${label}<select name="${name}" required><option value="">请选择</option><option value="yes">已通过</option><option value="no">未通过或未验证</option></select></label>`
  modal(review ? '复核升级' : '登记存量升级', `<form class="rdForm rform" id="deviceUpdate">
    <p class="rdNote">${safe(review ? deviceUpdateLine(last) : '已售设备基线　' + deviceVersionText(from))}</p>
    <label>${review ? '复核' : '实测'}日期<input type="date" name="date" min="${minDate}" max="${today}" value="${today}" required></label>
    ${review ? field('reviewer', '复核人', '', 100) + field('reason', '同意升级的依据与适用范围') : `
      <div class="fields">${field('firmware', '目标固件', from.firmware, 80)}${field('app', '目标 App', from.app, 80)}</div>
      ${field('phoneOS', '手机机型与系统范围', last?.phoneOS || sample.phoneOS, 240)}
      <div class="fields">${count('devices', '参与升级')}${count('updated', '升级成功')}${count('synced', '升级后同步成功')}${count('restored', '失败已回退')}</div>
      <div class="fields">${result('compatible', '兼容性测试')}${result('rollback', '回退验证')}</div>
      ${field('usage', '原客户实际使用、未恢复问题与处理结果')}
      ${field('supply', '供货与支持成本影响、复核依据')}
      ${field('proof', '本次独立实测凭据')}
      <p class="rdNote">有升级成功且全部同步、失败设备已回退、兼容与回退均验证后才可提交复核。未通过可另登记复测。</p>`}
    <div class="rdError" role="alert"></div><div class="rdActions"><button type="submit" class="primary">${review ? '确认复核' : '保存实测'}</button></div></form>`)
  const f = $('deviceUpdate')
  f.onsubmit = async e => {
    e.preventDefault()
    const error = f.querySelector('.rdError')
    const data = Object.fromEntries([...new FormData(f)].map(([k,v]) => [k, v.trim()]))
    const { date, firmware, app, phoneOS, usage, proof, supply } = data
    const xs = temp.deviceUpdates || []
    if (sample !== currentSaleSample(temp) || last !== deviceUpdateState(temp).last)
      return (error.textContent = '依据已变化，请重新打开表单。')
    const available = soldDevices(linkName(temp), sample, review ? last.date : date)
    if ((review ? last.devices : Number(data.devices)) > available)
      return (error.textContent = '参与升级数量超过实测日已交付未退的 ' + available + ' 台，请核对设备批次与日期。')
    let deviceUpdates
    if (review) deviceUpdates = xs.map(x => x === last ? { ...x, review: data } : x)
    else {
      const to = { hardware: from.hardware, firmware, app }
      if (sameDeviceVersion(from, to)) return (error.textContent = '请修改固件或 App 目标版本。')
      if (xs.some(x => saleReferenceKey(x.proof) === saleReferenceKey(proof)))
        return (error.textContent = '该凭据已使用，请提供本次实测的新凭据。')
      const entry = {
        sampleId: sample.id, date, from, to, phoneOS, usage, proof, supply,
        devices: Number(data.devices), updated: Number(data.updated), synced: Number(data.synced),
        restored: Number(data.restored), compatible: data.compatible === 'yes', rollback: data.rollback === 'yes',
      }
      deviceUpdates = [...xs, entry]
    }
    if (!validDeviceUpdates({ ...temp, deviceUpdates }))
      return (error.textContent = '请核实日期和必填项。同步不能超过升级成功数，成功与回退之和不能超过参与数。')
    await commitRD({ deviceUpdates }, review ? '已记录升级复核' : '已记录存量设备实测')
  }
}
if (typeof document !== 'undefined') document.addEventListener('click', e => {
  const button = e.target.closest('button[data-update]')
  if (button) editDeviceUpdate(button.dataset.update === 'review')
})
