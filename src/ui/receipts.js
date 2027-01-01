// Normalized UTF-8 snapshots, not payment notices. A row replaces the previous
// state for that reference, never increments a running refund counter.
const receiptHeaders = {
  market: '日期,来源,产品,渠道,规格,整份报价,观察,链接',
  sales:
    '日期,凭据,客源,渠道,样本,独立,触达,付款,交付,全退,每单价,变动成本,获客,固定费,未退件数,部分退款,到期,复购,完整一期,同期老款单量,缺货未付,原来不买,跨品类替代,同类竞品转入,自家旧品转入',
}
const eventReceiptHeader = receiptHeaders.sales + ',场次编号,实际到场日,到场前全退,实际到场人次'
const slotReceiptHeader = receiptHeaders.sales + ',场地与分区,预约日,开始时间,结束时间,实际到访日,到访前全退,实际到访人次'
const venueReceiptHeader = slotReceiptHeader + ',激活日,每卡次数,后续核销,失效次数'
const platformReceiptHeader = receiptHeaders.sales + ',交付前全退,有效供给,有效求购,成功撮合,实际交接,实际交接日,未结争议'
const enterpriseHeader = '签约日期,凭据,企业,渠道,样本,独立,合同编号,模块,收入类型,验收节点,分期款项,变动成本,获客,固定费,完整一期,议价复核,运维到期日,续费状态,追踪凭据'
const deviceReceiptHeader = receiptHeaders.sales + ',收入类型,交付前全退,已激活,已配对,首次同步,首次同步日'
function receiptRows(text, mode, subject) {
  if (text.length > 2000000) throw Error('每次请导入不超过 2 MB 的 UTF-8 文件。')
  const lines = text
    .replace(/^\uFEFF/, '')
    .trim()
    .split(/\r?\n/)
  // Keep the legacy template importable. Missing attendance remains unverified.
  const header = lines.shift()
  const templates = subject === 'connected' ? [deviceReceiptHeader] : subject === 'platform' ? [platformReceiptHeader] :
    subject === 'venue' ? [slotReceiptHeader, venueReceiptHeader] : subject === 'event' ? [eventReceiptHeader] : []
  if (subject === 'enterprise' ? header !== enterpriseHeader : header !== receiptHeaders[mode] && !templates.includes(header)) throw Error('列名或顺序不符，请下载模板。')
  if (!lines.length || lines.length > 1000) throw Error('每次请提供 1 至 1000 行数据。')
  const size = header.split(',').length
  return lines.map((line, i) => {
    const cells = []
    const read = /(?:"((?:[^"]|"")*)"|([^",]*))(?:,|$)/y
    let start = 0
    do {
      const part = read.exec(line)
      if (!part || cells.length >= size) throw Error('第 ' + (i + 2) + ' 行列数或引号有误。')
      cells.push((part[1]?.replaceAll('""', '"') ?? part[2]).trim())
      start = read.lastIndex
    } while (start < line.length)
    if (line.endsWith(',')) cells.push('')
    if (header === venueReceiptHeader && cells.length === size - 4) cells.push('', '', '', '')
    if (cells.length !== size) throw Error('第 ' + (i + 2) + ' 行应有 ' + size + ' 列，不支持单元格内换行。')
    return cells
  })
}
function receiptDraft(mode, text, t, study, subject = study?.subject) {
  const sales = mode === 'sales'
  const original = sales ? study?.batches : t.landscape?.rows
  const rows = [...(original || [])]
  const sample = sales && currentSaleSample(t)
  const key = (x) =>
    sales
      ? saleReferenceKey(x.proof)
      : JSON.stringify([x.date, x.source, x.product, x.channel, x.unit].map(landNorm))
  const known = new Map()
  rows.forEach((x, i) => {
    if (!sales && x.topic !== 'competitor') return
    const k = key(x)
    known.set(k, known.has(k) ? -1 : i)
  })
  const seen = new Set(),
    changes = []
  let added = 0,
    updated = 0
  const platform = sales && study?.kind === 'platform'
  const rule = platform && platformRule(study)
  if (platform && !rule) throw Error('请先在验证条件中确认平台收费规则。')
  const connected = sales && isDeviceStudy(study)
  const device = connected && deviceRule(study)
  if (connected && !device) throw Error('请先在验证条件中确认设备收费规则。')
  const enterprise = sales && study?.enterprise
  if (enterprise && (!enterpriseRule(study) || !sample)) throw Error('请先确认合同条件和试点验收版本。')
  const type = enterprise ? 'enterprise' : connected ? 'connected' : platform ? 'platform' : sales && (subject || ['event', 'venue'].find((k) => sample?.stage && sample.stage === deliveryProfiles[k]?.stage))
  for (const [i, cells] of receiptRows(text, mode, type).entries()) {
    try {
      const bool = (s) => {
        if (!['是', '否'].includes(s)) throw Error('独立与完整一期均需填是或否。')
        return s === '是'
      }
      const n = (s, optional = false) => {
        if (s === '' && optional) return null
        if (!/^\d+(\.\d{1,2})?$/.test(s)) throw Error('金额或计数无效，请用非负数字。')
        return Number(s)
      }
      let item
      if (enterprise) {
        const [date, proof, source, channel, label, unique, number, module, income, stages, payments,
          variable, spend, fixed, period, negotiated, expires, renewal, evidence] = cells
        if (date < sample.date) throw Error('签约早于试点验收。')
        const decode = (list, value) => Object.keys(list).find(k => list[k] === value)
        const parse = (s, size, fn) => s.split(/[;；]/).map(part => {
          const fields = part.split('|').map(x => x.trim())
          if (fields.length !== size) throw Error('请核实验收节点或分期款项列。')
          return fn(...fields)
        })
        item = {
          date, proof, source, channel, sampleId: sample.id, sampleName: sample.name,
          variable: n(variable), spend: n(spend), fixed: n(fixed),
          bias: decode(saleConditions, label), independent: bool(unique),
          contract: {
            rule: enterpriseRule(study), number, module, kind: decode(contractKinds, income), negotiated,
            stages: parse(stages, 7, (site, team, name, live, date, signer, proof) =>
              ({ site, team, stage: decode(contractStages, name), live, date, signer, proof })),
            payments: parse(payments, 6, (label, amount, due, received, on, refund) =>
              ({ label, amount: n(amount), due, received: n(received), on, refund: n(refund) })),
            expires, renewal: decode(renewalStates, renewal || '未追踪'), evidence,
          },
        }
        if (bool(period)) {
          if (!t.commercial) throw Error('完整一期需要已选择的商业方案。')
          item.scope = trialScope(t.commercial)
        }
      } else if (sales) {
        const [
          date,
          proof,
          source,
          channel,
          label,
          unique,
          reach,
          paid,
          delivered,
          refunded,
          price,
          variable,
          spend,
          fixed,
          units,
          partial,
          mature,
          repeat,
          period,
          oldOrders,
          stockouts,
          newUse,
          switched,
          competitor,
          own,
          ...visit
        ] = cells
        const bias = Object.keys(saleConditions).find((k) => saleConditions[k] === label)
        if (!bias) throw Error('样本条件应为 ' + Object.values(saleConditions).join('、') + '。')
        if (sample && date < sample.date) throw Error('试销早于当前样品登记日。')
        item = {
          date,
          proof,
          source,
          channel,
          bias,
          independent: bool(unique),
          sampleId: sample?.id || '',
          sampleName: sample?.name || '',
          reach: n(reach),
          paid: n(paid),
          delivered: n(delivered),
          refunded: n(refunded),
          price: n(price),
          variable: n(variable),
          spend: n(spend),
          fixed: n(fixed),
          units: n(units, true),
          partial: n(partial, true),
          mature: n(mature, true),
          repeat: n(repeat, true),
          oldOrders: n(oldOrders, true),
          stockouts: n(stockouts, true),
          newUse: n(newUse, true),
          switched: n(switched, true),
          competitor: n(competitor, true),
          own: n(own, true),
        }
        if (device) {
          const [income, cancelled, activated, paired, synced, syncedOn] = visit
          const kind = Object.keys(deviceKinds).find(k => deviceKinds[k] === income)
          if (!kind) throw Error('请使用设备模板，在收入类型中填写硬件或会员。')
          item.cancelled = n(cancelled, true)
          item.device = { rule: device, kind }
          for (const [k, v] of Object.entries({ activated, paired, synced }))
            if (v) item.device[k] = n(v)
          if (syncedOn) item.device.syncedOn = syncedOn
        } else if (platform) {
          const [cancelled, supply, demand, matched, handed, handoverOn, disputes] = visit
          item.trade = { rule }
          if (visit.length) {
            item.cancelled = n(cancelled, true)
            for (const [k, v] of Object.entries({ supply, demand, matched, handed, disputes }))
              if (v) item.trade[k] = n(v)
            if (handoverOn) item.trade.handoverOn = handoverOn
          }
        } else if (visit.length) {
          if (type === 'venue') {
            const [resource, scheduledOn, startTime, endTime] = visit.splice(0, 4)
            Object.assign(item, { resource, scheduledOn, startTime, endTime })
          } else item.session = visit.shift()
          const [attendedOn, cancelled, seats, activatedOn, passUses, redemptions, expiredUses] = visit
          Object.assign(item, { attendedOn, cancelled: n(cancelled, true), seats: n(seats, true) })
          if (activatedOn) item.activatedOn = activatedOn === '-' ? '' : activatedOn
          if (passUses) item.passUses = passUses === '-' ? '' : n(passUses)
          if (redemptions) item.redemptions = redemptions === '-' ? '' : redemptions
          if (expiredUses) item.expiredUses = expiredUses === '-' ? '' : n(expiredUses)
        }
        if (bool(period)) {
          if (!t.commercial) throw Error('完整一期需要已选择的商业方案。')
          item.scope = trialScope(t.commercial)
        }
      } else {
        const [date, source, product, channel, unit, price, observation, url] = cells
        if (!price) throw Error('请提供实际观察到的报价。')
        item = {
          date,
          source,
          product,
          channel,
          unit,
          price,
          text: observation,
          url,
          topic: 'competitor',
          gap: '',
          market: null,
        }
        const issue = landRowError(item)
        if (issue) throw Error(issue)
      }
      const k = key(item)
      if (!k || seen.has(k)) throw Error('同一文件含重复或空凭据，报价请区分门店与规格。')
      seen.add(k)
      const index = known.get(k)
      const old = rows[index]
      if (index === -1 || old?.market) throw Error('与已关联的来源或多条旧记录冲突，请单独编辑。')
      item.id = old?.id || crypto.randomUUID()
      if (sales) {
        if (
          old &&
          (old.sampleId !== item.sampleId ||
            old.date !== item.date ||
            old.sampleName !== item.sampleName ||
            saleReferenceKey(old.channel) !== saleReferenceKey(item.channel))
        )
          throw Error('相同凭据的样品、渠道或日期冲突。')
        const terms = serviceRule(study)
        if (old?.serviceRule && old.serviceRule !== terms) throw Error('原采购凭据属于另一结算条件。请编辑原批次或使用新凭据。')
        if (terms) item.serviceRule = terms
        if (old && (enterprise || old.contract) && (!old.contract || !item.contract ||
            old.contract.rule !== item.contract.rule || old.contract.kind !== item.contract.kind ||
            old.contract.number !== item.contract.number || old.contract.module !== item.contract.module ||
            saleReferenceKey(old.source) !== saleReferenceKey(item.source)))
          throw Error('原凭据的付款条件、客户、合同或模块不符。跨范围请使用新凭据。')
        if (old?.resource && item.resource === undefined)
          throw Error('请使用空间模板更正，保留分区、时段、到访与卡种信息。')
        if (old?.session && !old.resource && item.session === undefined)
          throw Error('请使用活动模板更正，保留场次、签到与退票记录。')
        if (old?.trade) {
          if (old.trade.rule !== rule) throw Error('原凭据属于另一收费规则。请编辑原批次更正，或用新凭据记录当前交易。')
          for (const k of Object.keys(tradeCounts))
            if (item.trade[k] == null) item.trade[k] = old.trade[k]
          if (item.trade.handed && !item.trade.handoverOn) item.trade.handoverOn = old.trade.handoverOn
        }
        if (device && old && !old.device)
          throw Error('旧批次未确认设备收费规则，请先按原凭据编辑补录。')
        if (old?.device) {
          if (old.device.rule !== device || old.device.kind !== item.device.kind)
            throw Error('原凭据的收费规则或收入类型不符。请另用新凭据登记新交易。')
          for (const k of Object.keys(deviceCounts))
            if (item.device[k] == null) item.device[k] = old.device[k]
          if (item.device.synced && !item.device.syncedOn) item.device.syncedOn = old.device.syncedOn
        }
        // Missing follow-up columns do not reverse an already confirmed refund.
        if (old)
          for (const k of [...Object.keys(saleOrigins), ...Object.keys(saleOptional), 'repeat', 'oldOrders', 'cancelled',
            'activatedOn', 'passUses', 'redemptions', 'expiredUses'])
            if (item[k] == null && old[k] != null) item[k] = old[k]
        item = readBatches([item])[0]
        if (old && saleBinding([item]) === saleBinding([old])) continue
      } else {
        item.gap = old?.gap || ''
        if (old && Object.keys(item).every((a) => item[a] === old[a])) continue
        item.rev = (old?.rev || 0) + 1
      }
      if (old) {
        rows[index] = item
        updated++
      } else {
        rows.push(item)
        added++
      }
      if (changes.length < 6)
        changes.push(
          [
            old ? '更正' : '新增',
            sales ? item.proof : item.product,
            sales ? saleMoney(saleTotals([item]).balance) : '¥' + item.price,
          ].join(' · '),
        )
    } catch (e) {
      throw Error('第 ' + (i + 2) + ' 行 · ' + e.message)
    }
  }
  let patch
  if (sales) {
    const batches = readBatches(rows)
    const issue = saleReferenceIssue(batches)
    if (issue) throw Error(issue)
    const current = scopedSales({ ...study, batches }, t, subject)
    const totals = saleTotals(current.batches)
    if (!totals.valid) throw Error('金额合计过大，请拆分后核对。')
    changes.push(
      '本版导入后结余 ' + saleMoney(totals.balance),
      platform && platformCoverage(current.batches),
      device && deviceCoverage(current.batches),
      ledgerRisk(current)?.detail || current.saleRestriction || trialPeriods(current, t).restriction,
    )
    patch = { batches }
  } else {
    const landscape = { ...t.landscape, rows }
    if (!validLandscape(landscape)) throw Error('请核对重复观察与原始资料。')
    patch = { landscape }
  }
  return {
    patch,
    added,
    updated,
    description: ['新增 ' + added + ' 条 · 更正 ' + updated + ' 条，未列出的旧记录保持原样。', ...changes]
      .filter(Boolean)
      .join('\n'),
  }
}
function receiptForm(mode) {
  const t = temp,
    r = linkName(t),
    sales = mode === 'sales'
  const event = sales && brief.t === 'event'
  const venue = sales && brief.t === 'venue'
  const platform = sales && platformLedger(r)
  const rule = platform && platformRule(r)
  if (platform && !rule) return toast('请先在验证条件中确认平台收费规则。')
  const connected = sales && connectedLedger(r)
  const device = connected && deviceRule(r)
  if (connected && !device) return toast('请先在验证条件中确认设备收费规则。')
  const enterprise = sales && r?.enterprise
  if (enterprise && (!enterpriseRule(r) || !currentSaleSample(t))) return toast('请先确认合同条件和试点验收版本。')
  const header = enterprise ? enterpriseHeader : connected ? deviceReceiptHeader : platform ? platformReceiptHeader : venue ? venueReceiptHeader : event ? eventReceiptHeader : receiptHeaders[mode]
  const sample = sales && currentSaleSample(t)
  const hint = enterprise
    ? '当前试点 · ' + sample.name + '。一行一笔合同范围，更正按凭据完整替换。独立和完整一期填是或否。收入类型填整体交付、单点试行、模块化交付、伙伴代交付或运维服务。'
    : sales
    ? '当前样品 · ' +
      (sample?.name || '未绑定，仅作参考') +
      '。同价独立首购批次一行，用不含隐私的唯一凭据，输入完整最新状态。只填成功退款总额，不重复计全退。件数、部分退款、到期、复购、同期老款单量、缺货未付人数和原选择未追踪留空，更正时空白保留原值，清零请填 0。独立、完整一期填是或否。样本填' +
      Object.values(saleConditions).join('、') +
      '。'
    : '每个日期、来源门店、产品、渠道与规格一条。报价按整份人民币，链接可空。更正会使原机会假设待复核。'
  modal(
    sales ? '导入试销与退款' : '导入市场报价',
    `<form class="rdForm" id="receiptForm">
    <p class="rdNote">${safe(hint)}</p>
    ${enterprise ? '<p class="rdNote">验收节点用 站点|实施组|阶段|上线日|验收日|签收方|凭证。阶段填试用验收、模块验收、初验或终验。分期款项用 款项|应收|到期日|实收|到账日|退款。多项以分号分隔。未收和未退填 0，日期用 YYYY-MM-DD。运维单独一行，续费填未追踪、未续费或已续费。</p>' : ''}
    ${rule ? '<p class="rdNote">' + safe(tradeHint(rule)) + '日期填付款或登记日，实际交接日用 YYYY-MM-DD。更正时空白保留原值，清零请填 0。</p>' : ''}
    ${device ? '<p class="rdNote">' + safe(deviceHint(device)) + '。收入类型填硬件或会员。更正时追踪项留空保留原值，清零请填 0。</p>' : ''}
    ${venue ? '<p class="rdNote">日期填付款日（未付填登记日），共用席位须用相同场地与分区。预约日、实际到访日用 YYYY-MM-DD，起止时间用 HH:mm。交付与全退按单，未退件数填首访未退席位或卡数。到访前全退只填已退订单，实际人次含到访后全退。未到访留空实际日和人次。</p><p class="rdNote">月卡留空激活日按首次到访起算。次卡每张首访核销一次，后续核销填 日期|开始|结束|人次，多笔用分号分开。末四列选填，空白保留旧值，填 - 清除对应字段。</p>' : ''}
    ${event ? '<p class="rdNote">日期填付款日（未付款填登记日）。同场跨渠道使用同一编号。付款、交付和全退按单，未退件数填到场未退人次。到场前全退填已退单数，实际到场人次含到场后全退。未到场时留空到场日和人次。</p>' : ''}
    ${sales && t.commercial ? '<div class="trialScope">' + scopeCaption(t) + '完整一期指上述客群、周期和费用全部可比。自定义期长请自行核对不重叠。</div>' : ''}
    <div class="rdActions"><button type="button" class="linkbtn" id="receiptTemplate">下载空白模板 ↓</button>
      <input type="file" accept=".csv,.txt" aria-label="选择 CSV" id="receiptFile"></div>
    <label>UTF-8 文件或粘贴表格（含表头）<textarea required id="receiptInput" maxlength="2000000">${header}\n</textarea></label>
    <p id="receiptPreview" role="status"></p><div class="rdError" role="alert"></div>
    <button type="submit" class="primary">检查并预览</button></form>`,
  )
  const f = $('receiptForm'),
    box = $('receiptInput'),
    preview = $('receiptPreview'),
    submit = f.querySelector('[type=submit]')
  const error = f.querySelector('.rdError')
  let pending
  const reset = () => {
    pending = null
    preview.textContent = ''
    error.textContent = ''
    submit.textContent = '检查并预览'
  }
  box.oninput = reset
  $('receiptTemplate').onclick = () =>
    downloadR('\uFEFF' + header + '\r\n', sales ? '试销台账.csv' : '市场报价.csv', 'text/csv')
  const upload = $('receiptFile')
  upload.onchange = async () => {
    reset()
    const file = upload.files[0]
    if (!file) return
    box.value = ''
    try {
      if (file.size > 2000000) throw Error('每次限 2 MB。')
      const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
      if (file === upload.files[0] && f.isConnected) {
        reset()
        box.value = text
      }
    } catch {
      error.textContent = '请使用 2 MB 内的 UTF-8 CSV 文件。'
    }
  }
  f.onsubmit = async (e) => {
    e.preventDefault()
    try {
      if (temp !== t || linkName(t) !== r) throw Error('方案或研究已更新，请重新打开导入。')
      if (!pending || pending.text !== box.value) {
        const draft = receiptDraft(mode, box.value, t, r, brief.t)
        preview.textContent = draft.description
        if (!draft.added && !draft.updated) {
          preview.textContent += '\n没有变更，不重复写入。'
          return
        }
        pending = { ...draft, text: box.value }
        submit.textContent = draft.updated ? '确认更正并复核' : '确认导入'
        return
      }
      submit.disabled = true
      if (sales) await saveSales(pending.patch, '试销已导入并复核')
      else await commitRD(pending.patch, '已更新市场报价')
    } catch (err) {
      reset()
      error.textContent = err.message
    } finally {
      submit.disabled = false
    }
  }
}
if (typeof document !== 'undefined')
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-receipt]')
    if (b && !b.disabled) receiptForm(b.dataset.receipt)
  })
