// Test screening independently of choice. Method: hiccai-demand 62250f9,
// references/order.md. Survey counts never enter an experimental denominator.
function readOrder(raw, items) {
  const fields = (x, keys) => {
    if (!x || typeof x !== 'object' || Array.isArray(x) || Object.keys(x).some((k) => !keys.includes(k)))
      throw Error('请核对层级检验的字段。')
  }
  const text = (value) => {
    if (
      typeof value !== 'string' ||
      value.length > 400 ||
      !value.replace(/[\s\p{Default_Ignorable_Code_Point}]/gu, '')
    )
      throw Error('层级检验定义、达标口径和已查绕行记录均须填写，限 400 字。')
    return value.trim()
  }
  fields(raw, ['picked', 'passed', 'limits', 'trials'])
  const order = { picked: text(raw.picked) }
  if (raw.passed !== undefined) order.passed = text(raw.passed)
  if (raw.limits !== undefined) {
    fields(raw.limits, ['low', 'high', 'small', 'useful'])
    const { low, high, small, useful } = raw.limits
    if (
      ![low, high, small, useful].every(Number.isFinite) ||
      !(0 < low && low < high && high < 100 && 0 < small && small < useful && useful < 50)
    )
      throw Error('阈值应满足 0 < 低入围线 < 高入围线 < 100，0 < 可忽略差异 < 最小有用差异 < 50。')
    order.limits = { low, high, small, useful }
  }
  if (!Array.isArray(raw.trials) || !raw.trials.length || raw.trials.length > 28)
    throw Error('层级检验应包含 1 至 28 对对照。')
  const keys = 'ABCDEFGH'.slice(0, items.length)
  const seen = new Set()
  order.trials = [...raw.trials].map((t) => {
    fields(t, ['a', 'b', 'kind', 'bypass', 'proof', 'standard', 'groups'])
    const { a, b, kind, bypass = 'unknown' } = t
    if (![a, b].every((k) => typeof k === 'string' && k.length === 1 && keys.includes(k)) || a === b)
      throw Error('A、B 须选本表中两项不同要求。')
    const pair = [a, b].sort().join('')
    if (seen.has(pair)) throw Error('同一对需求只录一次，系统同时计算反向差异。')
    seen.add(pair)
    if (!['random', 'observe'].includes(kind) || !['unknown', 'yes', 'no'].includes(bypass))
      throw Error('请选择分组设计及绕行检查结果。')
    const row = { a, b, kind, bypass, standard: text(t.standard) }
    if (bypass !== 'unknown' || t.proof !== undefined) row.proof = text(t.proof)
    if (!Array.isArray(t.groups) || t.groups.length !== 4) throw Error('请填写四个版本的原始分组结果。')
    row.groups = [...t.groups].map((g) => {
      fields(g, ['n', 'pass', 'pick'])
      const { n, pass, pick } = g
      const measured = pass !== undefined
      if (measured !== (t.groups[0].pass !== undefined) || (measured && !order.passed))
        throw Error('四组均须测入围并填写入围定义，或全部留空。')
      if (
        !Number.isInteger(n) ||
        n < 1 ||
        n > 1000000 ||
        !Number.isInteger(pick) ||
        pick < 0 ||
        pick > n ||
        (measured && (!Number.isInteger(pass) || pick > pass || pass > n))
      )
        throw Error('请按原始分组填写整数，选中 ≤ 入围 ≤ 样本量，每组 1 至 100 万。')
      return measured ? { n, pass, pick } : { n, pick }
    })
    return row
  })
  return order
}

// Invert both Chernoff tails with a shared 5% error budget. Endpoints
// stay on the outside of the bracket, including when x is 0 or n.
function orderRate(x, n, arms) {
  const p = x / n
  if (!arms) return { p }
  const limit = Math.log((2 * arms) / 0.05) / n
  function bound(outside) {
    let inside = p
    for (let i = 0; i < 64; i++) {
      const q = (inside + outside) / 2
      if (q === inside || q === outside) break
      const d = (p ? p * Math.log(p / q) : 0) + (p < 1 ? (1 - p) * Math.log((1 - p) / (1 - q)) : 0)
      if (d > limit) outside = q
      else inside = q
    }
    return outside
  }
  return { p, lo: bound(0), hi: bound(1) }
}
function orderResult(p) {
  if (!p?.order) return { text: '', focus: '', direction: '', results: [], arms: 0, note: '' }
  const { trials, limits, passed, picked } = p.order
  const name = (key) => p.items[key.charCodeAt(0) - 65].name
  const arms = trials.reduce(
    (sum, t) => sum + (t.kind !== 'random' ? 0 : t.groups[0].pass === undefined ? 4 : 8),
    0,
  )
  const gateNames = { 低高低高: 'A单项门槛', 低低高高: 'B单项门槛', 低低低高: '并列门槛', 低高高高: '任选其一' }
  const lines = [
    passed && '入围定义　' + passed,
    '选中定义　' + picked,
    limits
      ? '预设入围低线 ' +
        limits.low +
        '%，高线 ' +
        limits.high +
        '%，可忽略差异 ±' +
        limits.small +
        '，最小有用差异 ' +
        limits.useful +
        ' 个百分点。'
      : '未预设阈值，暂不排序。',
    arms && '按原始分组计算。预设固定样本、组内独立随机时，' + arms + ' 个比例的保守范围同时覆盖至少 95%。',
  ]
  const percent = (x) => Number((100 * x).toFixed(4))
  const range = (a) => percent(a[0]) + ' 至 ' + percent(a[1])
  const fmt = (a, unit = '') =>
    percent(a.p) + unit + (a.lo === undefined ? '' : ' [' + percent(a.lo) + unit + ' 至 ' + percent(a.hi) + unit + ']')
  const results = trials.map((t) => {
    const measured = t.groups[0].pass !== undefined
    const k = t.kind === 'random' ? arms : 0
    const picks = t.groups.map((g) => orderRate(g.pick, g.n, k))
    const rates = measured ? t.groups.map((g) => orderRate(g.pass, g.n, k)) : []
    const levels =
      k && limits
        ? rates.map((r) => (r.hi <= limits.low / 100 ? '低' : r.lo >= limits.high / 100 ? '高' : '未定'))
        : []
    const shape = gateNames[levels.join('')]
    const gate = !k
      ? '仅观察'
      : !measured
        ? '未测'
        : !limits
          ? '未设阈值'
          : shape ||
            (levels.every((v) => v === '高')
              ? '四组均高'
              : levels.every((v) => v === '低')
                ? '四组均低'
                : '未判定')
    const diff = (x, y) => (k ? { p: x.p - y.p, lo: x.lo - y.hi, hi: x.hi - y.lo } : { p: x.p - y.p })
    const effects = {
      缺A加B: diff(picks[2], picks[0]),
      有A加B: diff(picks[3], picks[1]),
      缺B加A: diff(picks[1], picks[0]),
      有B加A: diff(picks[3], picks[2]),
    }
    effects.交互差 = diff(effects.有A加B, effects.缺A加B)
    let bounds
    if (shape) {
      // All four counterfactual responses are never observed on one person.
      const events = rates.map((v, i) => (levels[i] === '高' ? v : { p: 1 - v.p, lo: 1 - v.hi, hi: 1 - v.lo }))
      const lower = (key) => Math.max(0, events.reduce((sum, e) => sum + e[key], 0) - 3)
      const upper = (key) => Math.min(...events.map((e) => e[key]))
      bounds = { point: [lower('p'), upper('p')], interval: [lower('lo'), upper('hi')] }
    }
    let direction = ''
    let reason = {
      仅观察: '观察组只描述差异，需查价格、可得性和客群差异。',
      未测: '缺独立入围记录，不能由选中倒推。',
      未设阈值: '在新样本采集前预设阈值，再检验。',
      四组均高: '两项均未达标仍可入围，按选中增量比较。',
      四组均低: '两项达标仍很少入围，先查其他限制。',
      未判定: '入围模式未确定，先检查分组、范围和反例。',
    }[gate]
    if (!reason) {
      if (t.bypass === 'yes') reason = '发现绕行路径，先按路径拆分复测。'
      else if (t.bypass === 'unknown') reason = '未查绕行，请核实缺一项仍入围的例外。'
      else if (gate === '并列门槛') reason = '两项均达标才达到高入围线，先共同满足。'
      else if (gate === '任选其一') reason = '两项单独都能过线，核查客群和替代关系。'
      else {
        const [u, v] = gate[0] === 'A' ? 'AB' : 'BA'
        const before = effects['缺' + u + '加' + v]
        if (before.lo < -limits.small / 100 || before.hi > limits.small / 100)
          reason = '缺' + u + '时加' + v + '的差异超出可忽略范围或仍不确定。'
        else if (effects['缺' + v + '加' + u].lo < limits.useful / 100)
          reason = '缺' + v + '时加' + u + '的增益下界未达有用线。'
        else if (effects['有' + u + '加' + v].lo < limits.useful / 100)
          reason = u + '达标后加' + v + '的增益下界未达有用线。'
        else {
          direction = u === 'A' ? t.a + t.b : t.b + t.a
          reason =
            '先守住「' + name(direction[0]) + '」，再测「' + name(direction[1]) + '」的新增收益能否覆盖成本。'
        }
      }
    }
    lines.push(
      'A = ' + name(t.a) + '，B = ' + name(t.b) + ' · ' + (k ? '随机' : '观察') + ' · ' + t.standard,
      '绕行检查　' + { yes: '发现', no: '未发现', unknown: '未查' }[t.bypass] + (t.proof ? ' · ' + t.proof : ''),
    )
    t.groups.forEach((g, i) =>
      lines.push(
        ['均未达标', '仅 A 达标', '仅 B 达标', '均达标'][i] +
          '　原始 ' +
          g.n +
          (measured
            ? '，入围 ' + g.pass + '，入围率 ' + fmt(rates[i], '%') + (levels[i] ? ' ' + levels[i] : '')
            : '，入围未测') +
          '，选中 ' +
          g.pick +
          '，选中率 ' +
          fmt(picks[i], '%'),
      ),
    )
    lines.push(
      '选中差异（百分点）　' +
        Object.entries(effects)
          .map(([label, v]) => label + ' ' + fmt(v))
          .join('，'),
    )
    if (bounds)
      lines.push(
        '符合入围模式的群体占比界限（%）　样本 ' +
          range(bounds.point) +
          '，含抽样误差 ' +
          range(bounds.interval) +
          '。无法据此识别个人顺序。',
      )
    lines.push('入围形态　' + gate + '。' + reason)
    return { gate, direction, reason, bounds, effects, rates, picks }
  })
  const edges = results.map((r) => r.direction).filter(Boolean)
  const direction = trials.length === 1 ? results[0].direction : ''
  let note = '限当前任务、阶段与达标口径。'
  if (!edges.length) note = '尚未确定单向关系，按各对的入围形态和判断处理。'
  else if (trials.length > 1) {
    const nodes = new Set(edges.join(''))
    while (nodes.size) {
      const starts = [...nodes].filter((n) => !edges.some((e) => e[1] === n && nodes.has(e[0])))
      if (!starts.length) break
      starts.forEach((n) => nodes.delete(n))
    }
    note = nodes.size ? '方向存在循环，暂停合图，核对阶段与人群。' : '多对仅作局部判断，不能自动串成多层。'
  }
  const focus = trials.length === 1 ? '入围形态 · ' + results[0].gate + '。' + results[0].reason : note
  return { arms, results, direction, note, focus, text: lines.filter(Boolean).concat(note).join('\n') }
}
