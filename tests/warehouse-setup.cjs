const assert = require('node:assert/strict')
const projectPage = require('./project-page.cjs')

const modes = ['whole', 'pilot', 'module', 'partner']
const topic = {
  target: '智能仓储系统',
  signal: '配件仓白班用纸单拣货，夜班补录 ERP 时重复扣账，仓管每天按箱码逐笔回查。',
  change: '在客户仓部署 WMS、PDA 扫码终端和电子标签，按箱码拦截错拣，断网暂存，重连后向 ERP 去重回写。',
  test: '每仓抽查 1000 行拣货，错拣不超过 1 行。断网 100 条在 5 分钟内回写 ERP，无重复扣账，仓库与信息部联合签收。',
}
const terms = {
  user: '配件仓白班拣货员与夜班复核员', scene: '换班复核出库', pain: '夜班重扣查账 40 分钟', alt: '纸质拣货单加夜班手工补录',
  budgetOwner: '物流总监', buyer: '采购部', approver: '仓储部和信息部', payer: '企业财务', budget: '200000 元',
  price: '每仓 12 万，含联调', scope: '每仓一套出库集成', rate: 120000, terms: '按合同分期回款',
}
const integration = 'WMS 1.1、PDA 2、ERP E1'
async function warehouse(t, width, mode = 'whole', technical = false) {
  const title = '模拟 · 归仓 · ' + mode
  const index = modes.indexOf(mode) - 1
  const channel = mode === 'partner' ? '集成伙伴' : '项目直签'
  const page = await projectPage(t, width, title, '10A', topic)
  const { p, nav, click, fill, submit, panel } = page
  const sign = i => page.sign(i, '模拟核实企业交付 G' + i, '核对实施与回款')
  const configure = async changes => {
    await nav('design')
    await click('#basis [data-r=fromPlan]')
    await click('#req [data-r=setup]')
    assert.equal(await p.inputValue('#rKind'), 'business')
    assert.equal(await p.inputValue('#setupR [name=deliveryMode]'), mode)
    await submit(changes)
    await click('#req [data-r=tolab]')
  }
  async function sample(name, date, version, failed = false) {
    await nav('sample')
    await click('[data-spec=addSample]')
    const form = '#sampleForm '
    assert.equal(await p.inputValue(form + '[name=stage]'), '方案试行')
    await fill({ name, date, integration: version, source: '模拟联签单 ' + name, change: '按箱码核对过账 ' + name })
    const result = p.locator(form + '[name=result]')
    const actual = p.locator(form + '[name=actual]')
    const values = ['千行错 1 行', failed ? '两条重复' : '100 条 4 分钟回写，无漏重', '仓储部与信息部联签', '接口无重扣']
    for (let i = 0; i < await result.count(); i++) {
      await result.nth(i).selectOption(failed && i === 1 ? 'fail' : 'pass')
      await actual.nth(i).fill(values[i])
    }
    if (failed) await fill({ reason: '断网重试造成重扣', fix: '按流水号去重后复测' })
    await submit()
  }
  async function verify(proof, date) {
    await nav('technology')
    await click('[data-tech=verify]')
    await p.selectOption('#techCheck [name=result]', 'pass')
    await p.check('#techCheck [name=confirmed]')
    await submit({ date, actual: '100 条无重复', proof })
  }
  async function funding() {
    await nav('supply')
    await click('[data-supply=quote]')
    await click('[data-supply=bom]')
    await p.selectOption('#supplyQuote [name=qc]', 'pass')
    await submit({ name: '实施联合组', reference: '终端和授权报价', moq: 1, processing: 16000, freight: 6000,
      storage: 8000, sampleDays: 2, lead: 3, qualityNote: '模拟 B 版交付' })
    await click('[data-supply=scenario]')
    await submit({ name: '单组两仓', production: 2, sales: 2, price: 120000, budget: 200000,
      returns: 0, fee: 0, cac: 4000, days: 20, collection: 30 })
  }
  async function startLine(i, opts = {}) {
    await nav('sales')
    await click('[data-sale=add]')
    const date = opts.date || '2025-03-0' + i
    const service = opts.kind === 'service'
    const amount = opts.amount ?? (service ? 12000 : 120000)
    const accepted = opts.accepted || date
    await p.selectOption('#saleForm [name=income]', opts.kind || mode)
    await fill({
      date, source: '客户' + i, number: '合同' + i, module: service ? '季度运维' : '出库模块',
      channel, proof: '签约单据' + i, site: '仓' + i, team: '联合组', accepted, live: accepted,
      signer: '信息部与仓管', receipt: 'UAT' + i, amount, received: amount, on: accepted, due: accepted,
      variable: service ? 5000 : 82000, spend: service ? 0 : 4000, fixed: service ? 0 : 4000,
      ...(service && { expires: '2025-06-30' }), ...opts.fields,
    })
    await p.check('#saleForm [name=independent]')
    if (index >= 0) await p.check('#saleForm [name=fullPeriod]')
  }
  async function record(i, opts) {
    await startLine(i, opts)
    await submit()
  }
  async function edit(i, values, renewal) {
    await nav('sales')
    await click('.rdRow:has-text("签约单据' + i + '") [data-sale=edit]')
    if (renewal) await p.selectOption('#saleForm [name=renewal]', renewal)
    await submit(values)
  }
  async function audit(capacity = 2) {
    await nav('sales')
    await page.reconcile(2, capacity, '模拟企业签收及回款对账')
    await nav('review')
  }

  assert.match(await p.innerText('#basis'), /综合方案/)
  if (index >= 0) {
    if (!await p.isVisible('.bizCards')) await click('[data-mix=mode][data-value=business]')
    await click('.bizEdit summary')
    await p.fill('#bizPeriod', '一个试点周期')
    const card = '[data-business-route="' + index + '"]'
    assert.match(await p.innerText(card), [/单点试行/, /模块化交付/, /伙伴代交付/][index])
    for (const [field,n] of Object.entries({ price:120000, volume:1, capacity:2, cost:88000, fixed:8000 })) {
      const x = p.locator('.bizGrid [data-i="' + index + '"][data-field="' + field + '"]')
      await x.fill(String(n))
      await x.blur()
    }
    await click(card + ' [data-mix=editBusiness]')
    await fill({ channel, customer: '采购企业' })
    await click('#bizForm button.primary')
    await click(card + ' [data-mix=route]')
  }
  await nav('gates')
  await click('[data-gate=project]')
  await submit({ name: title, owner: '交付组', deadline: '2030-01-01', next: '核实采购意愿' })
  await nav('landscape')
  await click('#rdPanel [data-rd=market]')
  await click('[data-r=addMarket]')
  await submit({ via: '模拟配件仓走访', when: '2025-01-10', text: '仓管需要扫码终端和系统联调，减少重复扣账。' })
  await click('#req [data-r=tolab]')
  await sign(0)
  await configure({ ...terms, ...(mode === 'partner' && { payer: '集成伙伴' }) })
  await nav('design')
  await click('#basis [data-r=fromPlan]')
  for (const [kind, text] of [['old', '仓管用纸单拣货，夜班手工补录。'], ['use', '试用扫码拣货，断网后补录去重。']]) {
    await click('#rContent [data-r=add]')
    await p.selectOption('#eType', kind)
    await submit({ text, via: '模拟换班观察', when: '2025-01-12' })
  }
  await click('#req [data-r=tolab]')
  await nav('design')
  if (index >= 0) {
    await click('.mixSteps [data-mix=compare]')
    const form = await p.innerText('#mixForm')
    assert.match(form, /站点数/)
    assert.match(form, /1000 行/)
    assert.match(form, /5 分钟/)
    assert.ok(form.includes(terms.alt))
    assert.doesNotMatch(form, /首次独立完成率|达标人数/)
    const counts = p.locator('#mixForm [name=count], #mixForm [name=without]')
    for (const [i,n] of [40,14,20,34,24,27,23].slice(0, await counts.count()).entries()) await counts.nth(i).fill(String(n))
    await fill({ source: '模拟独立站点，按统一验收条件测试' })
    await click('#mixForm button.primary')
    await p.waitForSelector('#modal', { state: 'hidden' })
  }
  await sign(1)
  if (technical) {
    await nav('technology')
    await click('[data-tech=add]')
    await submit({
      name: '按流水号去重', role: '断网恢复', improve: '减少重复', protect: '日志可回查', opposite: '速度与稳定性',
      design: '唯一号写入过账队列', boundary: '仅出库联调', metric: '重复记录数', target: '100 条无重复',
      method: '暂停接口再重连', resource: 'ERP 测试库', cost: '单站点 60000 元', source: '模拟接口测试',
    })
    await click('#rdPanel [data-tech-spec]')
  } else {
    await nav('spec')
    await click('[data-spec=edit]')
  }
  assert.equal(await p.inputValue('#specForm [name=user]'), terms.user)
  const targets = await p.locator('#specItems [name=target]').evaluateAll(nodes => nodes.map(n => n.value))
  assert.match(targets[0], /1000 行/)
  assert.match(targets[1], /5 分钟/)
  assert.match(targets[2], /联合签收/)
  await click('[data-spec=addMaterial]')
  await submit({ part: 'PDA 终端与授权', qty: 1, price: 60000 })
  await sign(2)
  if (technical) {
    await sample('试点 A', '2025-02-01', 'WMS 1.0、ERP E1', true)
    await page.checkGates('sample', /风险/, [3])
  }
  await sample('试点 B', '2025-02-10', integration)
  if (technical) await verify('仅覆盖 ERP E1', '2025-02-11')
  await sign(3)
  if (technical) await funding()
  await nav('sales')
  return { ...page, startLine, record, edit, audit, sample, verify, configure, sign }
}
module.exports = { warehouse, terms, modes, topic }
