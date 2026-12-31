const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const projectPage = require('./project-page.cjs')

function purchase(id, date, n, mature = '', repeat = '') {
  const monthly = mature !== ''
  return [
    date, '模拟开通凭据' + id, '读者会' + id, '专栏订购页', '正常价', '是', monthly ? 100 : 30,
    n, n, 0, monthly ? 29 : 39, 4 * n, 5 * n, 120, n, 0, mature, repeat, '否', '', '', '', '', '', '',
  ].join(',')
}

async function report({ p, click }) {
  const [file] = await Promise.all([p.waitForEvent('download'), click('#rdPanel [data-lab=export]')])
  return fs.readFileSync(await file.path(), 'utf8')
}

async function column(t, width, medium, monthly) {
  const written = medium === '图文'
  const preview = written ? '内容试读' : '内容试播'
  const project = '模拟 · 地图里的城市 · ' + medium + '付费专栏'
  const page = await projectPage(t, width, project, '10F', {
    target: written ? '付费专栏' : '付费专栏' + (width === 390 ? '·' + medium + '版' : '（' + medium + '版）'),
    signal: '读者和听众看完城市故事后记不住地名，第二天反复查资料。',
    change: '每段先用一个城市问句开场，结尾附地图和地名提示。',
    test: '10 名体验者至少 9 人能说出两个地点并复述路线。',
  })
  const { p, nav, click, submit, checkGates, follow, importRows, reconcile, reopenCompleted, projectList } = page
  const sign = (i) => page.sign(i, '编辑已复核 G' + i + ' 依据', '在另一批读者中复测地图专栏')
  async function sample(stage, name, date, result, edit = false) {
    await click(edit ? '[data-spec=editSample]' : '[data-spec=addSample]')
    const select = p.locator('#sampleForm [name=stage]')
    assert.equal(await select.inputValue(), stage)
    assert.ok((await select.innerText()).includes(preview))
    await p.selectOption('#sampleForm [name=result]', result)
    await submit({
      name, date, source: '模拟测试 ' + name, change: '问句开头，末尾附地图',
      ...(result === 'pass' && { actual: '10 人中 9 人可独立说出两处地点和路线' }),
    })
    // For video the technical route depends on this exact acceptance record.
    if (medium === '视频' && result === 'pass') {
      await nav('technology')
      await click('[data-tech=verify]')
      await p.selectOption('#techCheck [name=basis]', '0')
      assert.ok((await p.innerText('#techCheck [name=basis] option:checked')).includes(name))
      await p.check('#techCheck [name=confirmed]')
      await submit()
    }
  }

  await nav('gates')
  await click('[data-gate=project]')
  await submit({ name: project, owner: '编辑', deadline: '2030-01-31', next: '核实试发行条件' })
  await nav('landscape')
  await click('#rdPanel [data-rd=market]')
  await click('[data-r=addMarket]')
  await submit({ via: '模拟编辑访谈', when: '2025-02-01', text: '读者在看完城市故事后反复查找地点。' })
  await click('#req [data-r=tolab]')
  await sign(0)

  await nav('design')
  await click('#basis [data-r=fromPlan]')
  await click('#req [data-r=setup]')
  if (monthly) assert.equal(await p.inputValue('#rKind'), 'undecided')
  else await p.selectOption('#rKind', 'goods')
  await submit({
    payer: '读者本人', price: monthly ? '每 30 天 29 元，按月订阅' : '一套 39 元不续订',
    user: '城市旅行爱好者', scene: '复盘城市故事中的地点和路线', alt: '反复查地图',
  })
  for (const [kind, text] of [['old', '反复查地图耗时二十分钟。'], ['use', '读者用地图在三分钟内核实地点和路线。']]) {
    await click('#rContent [data-r=add]')
    await p.selectOption('#eType', kind)
    await submit({ text, via: '模拟编辑回访', when: '2025-02-02' })
  }
  await click('#req [data-r=tolab]')
  await sign(1)

  await nav('spec')
  await click('[data-spec=edit]')
  assert.match(await p.inputValue('#specForm [name=delivery]'), written ? /试读/ : /试播/)
  await submit({
    promise: '一段介绍后能复述地点和路线', metric: '独立复述正确的人数',
    target: '10 人至少 9 人正确复述', method: '看完或听完首段后背对地图复述并打分。',
  })
  await sign(2)
  if (medium === '视频') {
    await nav('technology')
    await click('[data-tech=add]')
    await submit({ name: '片尾路线图', cost: '首期 120 元', source: '模拟剪辑记录' })
  }
  await nav('sample')
  await sample(preview, '预览版 A', '2025-03-01', 'pass')
  await sign(3)
  for (const i of [4, 6, 7])
    assert.match(await p.locator('.gatePath button').nth(i).getAttribute('title'), /内容试发行/)
  await checkGates('sample', /待核/)

  // Preview sales belong to A. They cannot satisfy or divert B's release acceptance.
  if (!monthly) {
    await nav('sales')
    await importRows('sales', [purchase('预览', '2025-03-06', 12)], /新增/)
  }
  await follow('sample', /内容试发行/)
  await sample('内容试发行', '试发行 B', '2025-04-01', 'pending')
  // Video cites the preview as technical proof. Replacing it also invalidates G3.
  await checkGates('sample', monthly ? /待核/ : /风险/, [4, 6])
  if (medium === '视频') {
    await checkGates('sample', /风险/, [3, 7])
    await nav('gates')
    assert.match(await p.locator('.gatePath button').nth(7).getAttribute('title'), /试发行 B.*技术路线.*已变化/)
  } else await checkGates('sample', monthly ? /待核/ : /风险/, [7])
  await nav('review')
  assert.match(await p.innerText('#rdPanel .rdHead p'), /试发行 B/)
  await follow('sample', /补测内容试发行.*试发行 B/)
  await sample('内容试发行', '试发行 B', '2025-04-01', 'pass', true)

  await nav('category')
  await click('[data-cat=define]')
  await submit({
    old: '城市故事专栏', name: '地图故事专栏', scene: '通勤时查看地点', alternative: '反复查地图',
    standard: '复述路线', channel: '专栏订购页', benefit: '每段都有地图和地名提示',
  })
  await click('#rdPanel [data-art=enter]')
  assert.equal(await p.inputValue('[data-pack=form]'), 'content')
  assert.ok((await p.innerText('#studio')).includes(written ? '电子读物' : medium + '专辑'))
  await p.fill('[data-pack=name]', '地图里的城市')
  await p.fill('[data-pack=label]', '城市故事')
  await click('#studio [data-art=save]')
  await click('[data-art=categoryReturn]')

  await nav('sales')
  if (monthly) await subscription(page, sign)
  else {
    await importRows('sales', [purchase('甲', '2025-04-02', 18), purchase('乙', '2025-04-15', 20)], /新增/)
    await reconcile(38, 60, '两期单次购买授权，A 版单独保留')
    await sign(4)
    await sign(5)
  }
  await sign(6)
  await sign(7)
  await reopenCompleted()
  const markdown = await report(page)
  for (const text of [preview, '内容试发行', monthly ? '订阅与续费' : '900.00', 'G7 扩张决策'])
    assert.ok(markdown.includes(text), text)
  assert.doesNotMatch(markdown, /49 人未追踪/)

  if (monthly) {
    await nav('sales')
    await click('[data-cohort]')
    await click('[data-remove-cohort]')
    await click('[data-remove-cohort]')
    await checkGates('sales', /待核/, [6, 7])
    assert.match(await page.panel(), /观察期/)
    await nav('gates')
    assert.match(await page.panel(), /原评审待复核/)
    assert.equal(await p.locator('.gateHistory').count(), 8)
  } else {
    await nav('spec')
    await click('[data-spec=edit]')
    await submit({ target: '10 人全部复述正确' })
    await p.reload()
    await projectList('risk', true)
    await checkGates('sample', /风险/)
    await follow('sample', /试播/)
  }
}

async function subscription(page, sign) {
  const { p, nav, click, submit, panel, gate, checkGates, follow, importRows, reconcile, projectList } = page
  const second = '2025-09-01'
  async function correct(id, fields) {
    await nav('sales')
    await p.locator('#rdPanel .rdRow').filter({ hasText: '模拟开通凭据' + id }).locator('[data-sale=edit]').click()
    await submit(fields)
    await nav('sales')
    await reconcile(90, 120, '编辑核对两个社群的专栏月订阅账单')
  }
  await importRows('sales', [purchase('甲', '2025-08-01', 40, 40, 20), purchase('乙', second, 50, 50, 0)], /新增/)
  await reconcile(90, 120, '甲乙两个社群的首期订阅')
  await checkGates('research', /待核/)
  await follow('research', /确认收费与使用方式/)
  await click('#req [data-r=setup]')
  await p.selectOption('#rKind', 'subscription')
  await submit()
  await click('#req [data-r=tolab]')
  await sign(4)
  await sign(5)
  await checkGates('sales', /待核/, [6, 7])
  assert.match(await panel(), /订阅续费待核/)
  await follow('sales', /核对订阅续费/)
  await click('[data-cohort]')
  await submit({ days: 30, source: '模拟按月账单，每 30 天核对一次' })
  await checkGates('sales', /风险/, [6, 7])
  assert.match(await panel(), /尚无同客正常价续费/)

  // Today's purchases are not due. Early renewals must not erase the preceding zero.
  await correct('甲', { repeat: 0 })
  await correct('乙', { date: new Date().toLocaleDateString('sv-SE'), repeat: 30 })
  await checkGates('sales', /风险/, [6, 7])
  assert.match(await panel(), /观察期冲突/)
  await correct('乙', { mature: 0, repeat: '' })
  await checkGates('sales', /风险/, [6, 7])
  assert.match(await panel(), /尚无同客正常价续费/)
  await correct('甲', { repeat: 20 })
  await nav('sales')
  assert.match(await panel(), /50 人未到期/)
  assert.doesNotMatch(await panel(), /49 人未追踪|50 人未追踪/)

  await correct('乙', { date: second, mature: 1, repeat: 1 })
  await p.reload()
  await projectList('open', true)
  await nav('sales')
  assert.match(await panel(), /续费追踪覆盖率 1 \/ 50 人（2%）/)
  assert.match(await panel(), /49 人未追踪/)
  await nav('review')
  assert.match(await p.innerText('#rdPanel .rdHead p'), /49 人未追踪/)
  await nav('gates')
  for (const i of [6, 7]) {
    assert.match(await gate(i), /已记录/)
    assert.match(await p.locator('.gatePath button').nth(i).getAttribute('title'), /49 人未追踪/)
  }
  assert.match(await report(page), /续费追踪覆盖率 1 \/ 50 人（2%），49 人未追踪/)
  await correct('乙', { mature: 50, repeat: 30 })
  await nav('sales')
  assert.doesNotMatch(await panel(), /49 人未追踪/)
}

for (const width of [1360, 390]) {
  for (const medium of ['图文', '音频', '视频']) {
    test('地图故事付费专栏 · 订阅 ' + medium + ' ' + width, (t) => column(t, width, medium, true))
    if (medium !== '图文')
      test('地图故事付费专栏 · 整季买断换版 ' + medium + ' ' + width, (t) => column(t, width, medium, false))
  }
}
