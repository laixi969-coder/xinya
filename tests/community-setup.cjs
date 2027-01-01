const assert = require('node:assert/strict')
const projectPage = require('./project-page.cjs')
const topic = {
  target: '社区助老服务',
  signal: '独居长者预约探访后反复致电，志愿者换班漏访。',
  change: '双人结对上门，由本人确认，漏访转交下一班，长者免费。',
  test: '每周 10 次预约至少 9 次在 48 小时内上门并获本人确认，漏访 24 小时内补访，长者付费 0 元。',
}
const conditions = {
  user: '独居长者本人',
  scene: '长者申请免费探访',
  pain: '换班遗漏要再拨三次电话',
  alt: '服务站手写交接',
  price: '长者免费',
  payer: '社区服务站',
}
async function community(t, width, mode = 'volunteer') {
  const name = '模拟 · 邻里守望 · ' + mode
  const page = await projectPage(t, width, name, '10F', topic)
  const { p, click, nav, panel, fill, submit } = page
  const sign = (i) => page.sign(i, '核对探访依据 G' + i, '复查排班和经费')
  const configure = async (fields, kind = 'public') => {
    await nav('design')
    await click('#basis [data-r=fromPlan]')
    await click('#req [data-r=setup]')
    await p.selectOption('#rKind', kind)
    await submit(fields)
    await click('#req [data-r=tolab]')
  }
  async function evidence(kind, text, date) {
    await nav('design')
    await click('#basis [data-r=fromPlan]')
    await click('#rContent [data-r=add]')
    await p.selectOption('#eType', kind)
    await submit({ text, when: date, via: '模拟登记表 ' + kind })
    await click('#req [data-r=tolab]')
  }
  async function sample(version, date) {
    await nav('sample')
    await click('[data-spec=addSample]')
    assert.equal(await p.inputValue('#sampleForm [name=stage]'), '服务试点')
    for (const [i, text] of ['10 次中 9 次按时确认', '1 次漏访已在 12 小时内补访', '长者未付费'].entries()) {
      await p.locator('#sampleForm [name=result]').nth(i).selectOption('pass')
      await p.locator('#sampleForm [name=actual]').nth(i).fill(text)
    }
    await submit({ name: version, date, source: '模拟验收 ' + version, change: '按班次登记 ' + version })
  }
  async function record(table, fields, selects, index = '') {
    await nav(table === 'visits' ? 'sales' : 'supply')
    await click('[data-aid=' + table + '][data-index="' + index + '"]')
    for (const [k, v] of Object.entries(selects || {})) await p.selectOption('#aidForm [name=' + k + ']', v)
    await fill(fields)
    await click('#aidForm [type=submit]')
    if (await p.isVisible('#aidForm')) assert.fail(await p.innerText('#aidForm .rdError'))
  }
  const shift = (n, fields = {}) =>
    record('shifts', {
      code: '班' + n,
      team: '双人组',
      area: '东片',
      date: '2025-08-0' + n,
      slot: '上午',
      purpose: '探访经费',
      people: 2,
      pair: 2,
      capacity: 1,
      hours: 2,
      budget: mode === 'volunteer' ? 0 : 20,
      ...fields,
    })
  const fund = (kind, amount, spent, fields = {}) =>
    record(
      'funds',
      {
        code: '经费' + kind,
        source: '社区',
        purpose: '探访经费',
        start: '2025-08-01',
        end: '2025-08-31',
        pledged: amount,
        received: amount,
        refund: 0,
        spent,
        proof: '核销凭据 ' + kind,
        ...fields,
      },
      { kind },
    )
  const visit = (n, fields = {}, selects = {}) =>
    record(
      'visits',
      {
        code: '单' + n,
        person: '匿名甲',
        proxy: '家属乙',
        channel: n === 1 ? '服务站' : '电话',
        booked: '2025-08-01',
        proof: '回执' + n,
        hours: 2,
        cost: mode === 'volunteer' ? 0 : 20,
        followProof: '回访' + n,
        ...fields,
      },
      { shift: '班' + n, consent: 'yes', state: 'done', follow: 'done', ...selects },
    )
  assert.match(await p.innerText('#basis'), /服务体验/)
  assert.equal(await p.locator('[data-aid-mode]').count(), 4)
  assert.equal(await p.locator('[data-business-route]').count(), 0)
  await nav('gates')
  await click('[data-gate=project]')
  await submit({ name, owner: '模拟服务站', deadline: '2030-12-10', next: '核实漏访' })
  await nav('landscape')
  await click('#rdPanel [data-rd=market]')
  await click('[data-r=addMarket]')
  await submit({ via: '模拟服务站访谈', when: '2025-06-01', text: '社区志愿者换班漏访。' })
  await click('#req [data-r=tolab]')
  await sign(0)
  await nav('design')
  await click('[data-aid-mode=' + mode + ']')
  assert.equal(await p.inputValue('#rKind'), 'public')
  assert.equal(await p.inputValue('[name=aidMode]'), mode)
  await submit({ ...conditions, ...(mode === 'purchase' ? { aidRate: 30 } : {}) })
  await click('#req [data-r=tolab]')
  await evidence('old', '纸质登记丢失，长者再打三次电话。', '2025-06-02')
  await evidence('use', '长者试用预约。', '2025-06-03')
  await evidence('use', '又一次早期试用。', '2025-06-10')
  await sign(1)
  await nav('design')
  for (const x of [conditions.user, conditions.alt, conditions.scene])
    assert.ok((await p.innerText('#plan')).includes(x), x)
  await click('#plan [data-lab=experiment]')
  assert.equal(await p.getAttribute('.expinputs', 'data-unit'), 'service')
  for (const [i, n] of [10, 6, 10, 9, 0, 20, 0].entries()) await p.locator('.expinputs input').nth(i).fill(String(n))
  assert.match(await p.innerText('#numbers'), /预约次数.*新版 9\/10.*每次需另筹 20.00/s)
  await click('[data-lab=applydata]')
  await nav('technology')
  await click('[data-tech=add]')
  assert.match(await p.inputValue('#techRoute [name=target]'), /48 小时/)
  assert.equal(await p.inputValue('#techRoute [name=boundary]'), conditions.pain)
  await p.keyboard.press('Escape')
  await nav('spec')
  await click('[data-spec=edit]')
  const targets = await p.locator('#specItems [name=target]').evaluateAll((ns) => ns.map((n) => n.value))
  assert.equal(targets.length, 3)
  assert.ok(targets.every((v, i) => v.includes(['48 小时', '24 小时', '0 元'][i])))
  await submit({ owner: '服务站' })
  await sign(2)
  await sample('试点 B', '2025-07-10')
  await sign(3)
  for (const i of [4, 6, 7]) assert.match(await page.gate(i), /待核/)
  return { ...page, sign, configure, evidence, sample, record, shift, visit, fund }
}
module.exports = { community, conditions }
