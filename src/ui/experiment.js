const expNames = [
  '旧版参与人数',
  '旧版实际选择人数',
  '新版参与人数',
  '新版实际选择人数',
  '新版每单实收（元）',
  '每单变动成本（元）',
  '本次固定投入（元）',
]
function experimentStats(v, countUnit) {
  if (!v || v.every((x) => x === '')) return { text: '', ok: true }
  const service = countUnit === 'service'
  const site = countUnit === 'site'
  const device = countUnit === 'device'
  let [oldN, oldY, newN, newY, price, cost, fixed] = v.map(Number),
    error = (text) => ({ text, ok: false })
  if (
    v.some(
      (x, i) =>
        x !== '' &&
        (!Number.isFinite(+x) ||
          +x < 0 ||
          +x > 999999999 ||
          (i < 4 && !Number.isInteger(+x)) ||
          (i >= 4 && !/^\d+(?:\.\d{1,2})?$/.test(x))),
    )
  )
    return error('数量请填非负整数，金额最多两位小数，每项不超过 999999999。')
  let s = ''
  if (v.slice(0, 4).some((x) => x !== '')) {
    if (v.slice(0, 4).includes('') || !oldN || !newN || oldY > oldN || newY > newN)
      return error(service ? '请填齐预约数与达标次数，达标次数不能多于预约数。' : site ? '请填齐两组站点数，达标站点不能多于受测站点。' : device ? '请填齐两组设备数，参与设备数要大于零，达标设备数不能超过参与设备数。' :
        '请填齐两组人数，参与人数要大于零，实际选择人数不能超过参与人数。')
    let a = (oldY / oldN) * 100,
      b = (newY / newN) * 100,
      d = b - a,
      delta =
        d === 0
          ? '持平'
          : Math.abs(d) < 0.01
            ? '相差不足 0.01 个百分点'
            : (d > 0 ? '高出 ' : '低于 ') + Math.abs(d).toFixed(2) + ' 个百分点'
    s =
      (service ? '按本人确认且达标次数 / 预约次数统计。' : site ? '两组按验收达标站点数 / 受测站点数统计。' : device ? '首次配对独立分组，按达标设备数 / 参与设备数统计。' : '') + '旧版 ' +
      oldY +
      '/' +
      oldN +
      '（' +
      a.toFixed(2) +
      '%），新版 ' +
      newY +
      '/' +
      newN +
      '（' +
      b.toFixed(2) +
      '%），新版与旧版相比' +
      delta +
      '。' +
      (service ? '同一服务单补访仍只计一次，另核对去重受益人数。' : site ? '另选可比站点复测，逐项保留验收凭证。' : device ? '复测请另用未配对设备和首次使用者。' :
        d > 0 ? '换一批目标用户再测，追踪下次主动选择。' : '先问未选择者为什么放弃，再决定改哪一步。') +
      ' 仅描述本次样本，无法确认因果。'
  }
  if (v.slice(4).some((x) => x !== '')) {
    if (v[4] === '' || v[5] === '') return error('请同时填写每单实收和变动成本。')
    let cents = (x) => Math.round(x * 100),
      unit = cents(price) - cents(cost)
    if (service) return {ok: true, text: s + (s ? '\n' : '') + '受益人每次支付 ' + price +
      ' 元，每次支出 ' + cost + ' 元，每次需另筹 ' + (Math.max(0, -unit) / 100).toFixed(2) +
      ' 元。' + (v[6] ? '另有固定投入 ' + fixed + ' 元。' : '') + '请在排班与经费中核对可用资金。'}
    s +=
      (s ? '\n' : '') +
      '每单实收 ' +
      price +
      ' 元，变动成本 ' +
      cost +
      ' 元，每单贡献 ' +
      (unit / 100).toFixed(2) +
      ' 元。' +
      (unit <= 0
        ? '当前每增加一单都无法贡献固定投入，先查定价或交付成本。'
        : v[6] !== ''
          ? '覆盖 ' + fixed + ' 元固定投入至少需要 ' + Math.ceil(cents(fixed) / unit) + ' 单。'
          : '填写固定投入后可估算回本单量。')
  }
  return { text: s, ok: true }
}
function expShow(v, unit) {
  let r = experimentStats(v, unit)
  return r.text ? '<p class="edata">' + safe(r.text) + '</p>' : ''
}
function experimentForm() {
  const current = model(brief, choice, temp)
  const recorded = temp.experiment?.slice(0, 4).some(x => x !== '')
  const device = recorded ? temp.experimentUnit === 'device' : current.firstPair
  const site = recorded ? temp.experimentUnit === 'site' : !!current.acceptance
  const service = recorded ? temp.experimentUnit === 'service' : current.publicService || aidPath()
  const names = service ? ['旧版预约次数','旧版达标次数','新版预约次数','新版达标次数','受益人每次支付（元）','每次支出（元）',expNames[6]] : site ? ['旧版受测站点数', '旧版达标站点数', '新版受测站点数', '新版达标站点数', ...expNames.slice(4)] : device ? ['旧版参与设备数', '旧版达标设备数', '新版参与设备数', '新版达标设备数', ...expNames.slice(4)] : expNames
  const guide = service ? '按预约和本人确认的服务结果统计，补访或回访沿用原单。' + safe(current.serviceTarget || current.metric) : site ? '按相同条件分组核对站点，逐项验证　' + safe(current.acceptance) : device ? firstPairProtocol + '按「' + safe(current.metric) + '」判断达标。' + safe(current.deviceTarget) :
    (current.delivery?.trading
      ? '按「' + safe(current.metric) + '」跟踪同一侧的选择，另查双方交接凭据。每单实收只填平台收入，代收货款不计入。'
      : '先确定统计的是预约、付费还是再次选择。') +
    (firstVisit(brief) ? '首次到访者随机独立分组，每人只体验一个版本。' : '每组每人只计一次。')
  modal(
    '小试数据 · ' + current.name,
    '<p class="muted">' + (site ? '' : '同一时段、可比人群、同一标准。') + guide +
      '</p><div class="fields expinputs" data-unit="' + (service ? 'service' : site ? 'site' : device ? 'device' : '') + '">' +
      names
        .map(
          (n, i) =>
            (i === 4
              ? service ? '<p class="muted">受益人免费请填 0。捐赠、拨款与采购另记。</p>' : '<p class="muted">可选。变动成本包含物料、履约和售后。每单贡献等于实收减去变动成本。</p>'
              : '') +
            '<label>' +
            n +
            '<input type="number" min="0" step="' +
            (i < 4 ? '1' : '0.01') +
            '" value="' +
            safe(temp.experiment?.[i] || '') +
            '"></label>',
        )
        .join('') +
      '</div><div id="numbers" class="rule" role="status"></div><div class="tools2">' +
      labButton('applydata', '记录并保存方案', 'primary') +
      labButton('cancel', '取消', 'outlined') +
      '</div>',
  )
  const update = () => {
    const r = readExperiment()
    $('numbers').textContent = r.text || (service ? '录入两组预约次数和达标次数。' : site ? '录入两组站点数或单笔成本。' : device ? '录入两组设备数或单笔成本。' : '录入两组选择人数或单笔成本，结果会在这里显示。')
    document.querySelector('[data-lab=applydata]').disabled = !r.ok
  }
  document.querySelector('.expinputs').oninput = update
  update()
}
function readExperiment() {
  const unit = document.querySelector('.expinputs').dataset.unit
  let fields = Array.from(document.querySelectorAll('.expinputs input')),
    v = fields.map((x) => x.value)
  return fields.some((x) => !x.validity.valid)
    ? { ok: false, text: '请检查输入，金额精确到分，数量为非负整数。' }
    : { ...experimentStats(v, unit), v, unit }
}
async function applyExperiment() {
  const r = readExperiment()
  if (!r.ok) return
  const review = linkName(temp)
  let next
  if (review) {
    // Never replace accounting data or a user-classified observation with sample economics.
    const prev = experimentStats(temp.experiment, temp.experimentUnit).text
    const note = review.ev.find((e) => e.kind === 'note' && e.via === '方案 · 小试记录' && e.text === prev)
    const changes = evidenceDraft(review)
    if (note && r.text) changes.ev[changes.ev.indexOf(note)] = { ...note, text: r.text }
    else if (note) changes.ev = changes.ev.filter((e) => e !== note)
    else if (r.text)
      entry(changes, {
        text: r.text,
        include: false,
        via: '方案 · 小试记录',
        limit: '样本记录，另核对实际履约条件。',
      })
    const columns = ['revenue', 'variable', 'fixed']
    if (
      review.kind !== 'public' && r.unit !== 'service' && !review.actual &&
      columns.every((k, i) => (review.cost[k] || '') === (temp.experiment?.[i + 4] || ''))
    ) {
      changes.cost = { ...review.cost }
      columns.forEach((k, i) => (changes.cost[k] = r.v[i + 4]))
    }
    next = revisedStudy(review, changes)
    if (!next) return ($('numbers').textContent = studyWarning)
  }
  const draft = { ...temp, experiment: r.v }
  if (r.unit && (r.v[0] || (r.unit === 'service' && r.text))) draft.experimentUnit = r.unit
  else delete draft.experimentUnit
  if (r.text && r.v[0] && (!draft.verdict || draft.verdict === '尚未实测')) draft.verdict = '正在验证'
  if (!(await savePlan({ research: next && withStudy(next), draft })))
    return ($('numbers').textContent = '小试未保存。' + studyWarning)
  if (next) {
    if (study === review) study = next
    else selectStudy(next)
    if (inResearch()) renderR()
  }
  $('modal').close()
}
