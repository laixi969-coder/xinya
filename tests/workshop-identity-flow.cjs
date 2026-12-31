const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const projectPage = require('./project-page.cjs')

for (const width of [1360, 390]) {
  for (const manual of ['', 'event']) {
    const target = manual ? '下班后的一枚印章' : '线下摄影工作坊·周末场'
    test('活动选题的观察、改动与验证方法带入任务书并重开 · ' + target + ' ' + width, async (t) => {
      const topic = {
        target,
        signal: '三位学员排错入场队伍，错过开场。',
        change: '签到发颜色卡，凭卡到对应实操台。',
        test: '实测 20 位学员中至少 18 位按时进入对应组。',
      }
      const { p, click, nav, submit } = await projectPage(t, width, target, '10D', topic, manual)
      assert.match(await p.innerText('#basis'), /活动与赛事/)
      await nav('spec')
      await click('[data-spec=edit]')
      assert.equal(await p.inputValue('#specForm [name=method]'), topic.test)
      await submit({ target: '20 人中至少 18 人按时到台', owner: '模拟领队' })
      await p.reload()
      await click('.labtitle [data-lab=archive]')
      await click('.summary [data-lab=load]')
      await nav('design')
      assert.equal(await p.innerText('#plan .planSteps'), topic.change)
      assert.equal(await p.inputValue('#observed'), topic.signal)
      await nav('spec')
      assert.ok((await p.innerText('.specCriterion')).includes(topic.test))
      const [file] = await Promise.all([p.waitForEvent('download'), click('#rdPanel [data-lab=export]')])
      const report = fs.readFileSync(await file.path(), 'utf8')
      for (const text of Object.values(topic)) assert.ok(report.includes(text), text)
      await nav('sample')
      await click('[data-spec=addSample]')
      assert.equal(await p.inputValue('#sampleForm [name=stage]'), '活动试办')
      await click('#modal [data-act=close]')
      await nav('category')
      await click('[data-cat=define]')
      await submit({ old: '周末课堂', name: '色卡分组实操场', channel: '线下社群' })
      await click('[data-cat=choice]')
      assert.equal(await p.inputValue('#categoryForm [name=action]'), '实际到场')
      await click('#categoryForm [data-cat=cancel]')
      await click('#rdPanel [data-art=enter]')
      assert.equal(await p.inputValue('[data-pack=form]'), 'event')
      await click('[data-art=categoryReturn]')
      await nav('design')
      await click('[data-mix=mode][data-value=mix]')
      await click('.choices .pick[aria-pressed=false]')
      await click('[data-mix=apply]')
      await click('[data-mix=compare]')
      assert.match(await p.innerText('#mixForm'), /每组只体验一种方案/)
      await click('#modal [data-act=close]')
      // Reapply the unsaved topic but change the object before assigning its type.
      await click('[data-page=shelf]')
      await click('#results [data-open="10D"]')
      await click('#detail [data-act=apply]')
      await p.fill('#idea', '咖啡节')
      await p.selectOption('#kind', 'event')
      assert.equal(await p.inputValue('#observed'), '')
      const plan = await p.innerText('#plan')
      assert.ok(!plan.includes(topic.change) && !plan.includes(topic.test))
    })
  }
}
