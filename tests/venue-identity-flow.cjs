const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const projectPage = require('./project-page.cjs')

for (const width of [1360, 390]) {
  test('首次到访 · 选题、空间设计、验收指标和独立组对照 ' + width, async (t) => {
    const topic = {
      target: '共享自习室·周末场',
      signal: '新客到店后逐排找座，频繁打断其他读者。',
      change: '入口屏显示静音区空座号，按分区色标直接入座。',
      test: '核对每位新客入门与入座时间。',
    }
    const { p, click, nav, submit } = await projectPage(t, width, topic.target, '10D', topic)
    const download = async (selector) => {
      const [file] = await Promise.all([p.waitForEvent('download'), click(selector)])
      return fs.readFileSync(await file.path())
    }
    const reopen = async () => {
      await p.reload()
      await click('.labtitle [data-lab=archive]')
      await click('.summary [data-lab=load]')
      await nav('design')
    }
    assert.match(await p.innerText('#basis'), /空间场所/)
    await click('#plan [data-lab=experiment]')
    assert.match(await p.innerText('#modal'), /独立分组/)
    await click('#modal [data-lab=cancel]')
    const metric = '90 秒内独立入座人数'
    const promise = '90 秒内独立找到可用座位'
    await nav('spec')
    await click('[data-spec=edit]')
    assert.equal(await p.inputValue('#specForm [name=method]'), topic.test)
    await submit({ promise, metric, target: '20 人中至少 18 人' })
    await nav('sample')
    await click('[data-spec=addSample]')
    assert.equal(await p.inputValue('#sampleForm [name=stage]'), '空间试点')
    await click('#modal [data-act=close]')
    await nav('category')
    await click('[data-cat=define]')
    assert.equal(await p.inputValue('#categoryForm [name=standard]'), metric)
    await submit({ old: '到店问座自习室', name: '到店即坐自习室', channel: '校区读书群' })
    await click('[data-cat=choice]')
    assert.equal(await p.inputValue('#categoryForm [name=action]'), '实际到访')
    await p.check('#categoryForm [name=controlled]')
    await submit({ source: '校区读书群随机样本', price: 25, aN: 20, aY: 10, bN: 20, bY: 17 })
    await click('#rdPanel [data-art=enter]')
    for (const mode of ['local', 'floor']) {
      await click('[data-art=' + mode + ']')
      const svg = await p.textContent('#packImage')
      const prompt = await p.inputValue('#packPrompt')
      for (const text of [svg, prompt]) {
        assert.match(text, /静音区/)
        assert.doesNotMatch(text, /馆藏|借还|新书推荐|取货|结账/)
      }
      assert.match(svg, /座位登记/)
      assert.ok(prompt.includes(topic.change))
      const png = await download('[data-art=png]')
      assert.equal(png.toString('ascii', 1, 4), 'PNG')
      assert.equal(png.readUInt32BE(16), 2400)
    }
    await click('#studio [data-art=save]')
    await click('[data-art=categoryReturn]')
    await reopen()
    const single = (await download('#plan [data-lab=export]')).toString()
    for (const text of [...Object.values(topic), '观察　' + metric, '实际到访', '17/20'])
      assert.ok(single.includes(text), text)
    assert.doesNotMatch(single, /重复排队次数|馆藏|借还/)
    await click('[data-mix=mode][data-value=mix]')
    await click('.choices .pick[aria-pressed=false]')
    assert.ok((await p.innerText('.mixDraft')).includes(metric))
    await click('[data-mix=apply]')
    await click('[data-mix=compare]')
    const form = await p.innerText('#mixForm')
    assert.ok(form.includes(promise) && form.includes(metric))
    assert.match(form, /每组只体验一种方案/)
    for (const [i, count] of ['20', '9', '13', '19'].entries())
      await p.locator('#mixForm [name=count]').nth(i).fill(count)
    await p.fill('#mixForm [name=source]', '三组新客随机分配，各组只测一次入座时间。')
    await click('#mixForm .primary')
    await reopen()
    const combined = (await download('#plan [data-lab=export]')).toString()
    assert.ok(combined.includes('原目标　' + promise + '　' + metric))
    assert.match(combined, /独立分组，每组 20 人/)
    assert.doesNotMatch(combined, /轮换|重复排队次数/)
    await nav('spec')
    await click('[data-spec=edit]')
    assert.equal(await p.inputValue('#specForm [name=metric]'), metric)
    assert.equal(await p.inputValue('#specForm [name=target]'), '')
    const revised = '换区后独立入座人数'
    await submit({ metric: revised, target: '20 人中达到 19 人' })
    await nav('gates')
    await click('[data-gate=autoPlan]')
    const criteria = await p.inputValue('#gateForm [name=metric]')
    assert.ok(criteria.includes('原目标　' + promise + '　' + metric))
    assert.ok(criteria.includes('本版指标　' + revised))
    assert.match(await p.inputValue('#gateForm [name=method]'), /独立分组/)
    await click('#gateForm [data-lab=cancel]')
    await nav('design')

    // The last object still wins when a venue is just the setting for a new product.
    for (const [name, type] of [
      ['共享自习室·24小时', '空间场所'],
      ['共享自习室·大学城店·夜间场', '空间场所'],
      ['共享自习室·静音区', '空间场所'],
      ['共享自习室月卡', '空间场所'],
      ['共享自习室四次卡', '空间场所'],
      ['共享自习室团体预约', '空间场所'],
      ['健身房次卡', '空间场所'],
      ['共享自习室预约 App', '数字应用'],
      ['共享自习室保洁服务', '服务体验'],
      ['共享自习室·读书会', '活动与赛事'],
    ]) {
      await p.fill('#idea', name)
      assert.equal(await p.innerText('#kind option:checked'), '自动 · ' + type, name)
    }
    for (const name of ['书店里的共享自习室', '自习室（书店二楼）', '图书馆自习室']) {
      await p.fill('#idea', name)
      await p.press('#idea', 'Enter')
      assert.match(await p.innerText('#plan'), /不同组分别体验/)
      assert.match(await p.textContent('#plan .cover'), /静音区/)
      assert.doesNotMatch(await p.innerText('#plan'), /借还|取货|收银|结账|同一批人轮换/)
    }
  })
}
