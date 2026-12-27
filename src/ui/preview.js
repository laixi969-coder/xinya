const packForms = {
  box: '纸盒',
  pouch: '自立袋',
  bottle: '圆肩瓶',
  can: '易拉罐',
  tube: '软管',
  bag: '手提袋',
  card: '服务卡套',
  app: '应用界面',
}
const inks = [
  ['群青与晴空', '#1a34ad', '#a1c6ff', '#ffffff', '#ff683d'],
  ['珊瑚与樱桃', '#ed5239', '#ffadab', '#331126', '#fff4ed'],
  ['炭黑与银灰', '#272832', '#bac4d0', '#ffffff', '#e3ff70'],
  ['葡萄与紫藤', '#422267', '#c4a9fa', '#ffffff', '#ffbca4'],
  ['雪白与钴蓝', '#fafaff', '#b0d6fa', '#0a217b', '#0e4ee9'],
  ['酒红与粉雾', '#831939', '#fda2ad', '#fff6fa', '#ffd5ce'],
]
const packStyle = { rings: '涟漪曲线', slope: '几何叠色', petals: '花瓣放射' }
function packSvg(p) {
  const [_, ink, light, fg, accent] = inks[p.ink],
    form = p.form
  const escapeText = (t) => safe(String(t || '').replace(/[\u0000-\u001f]/g, ' '))
  const field = (
    x,
    y,
    str,
    size,
    max,
    fill = fg,
    weight = 500,
    font = 'Arial, PingFang SC, sans-serif',
    align = 'middle',
  ) => {
    const n = Array.from(str).reduce((z, c) => z + (/[^\x00-\xff]/.test(c) ? 1 : 0.61), 0)
    return `<text x="${x}" y="${y}" font-family="${font}" font-weight="${weight}" fill="${fill}" font-size="${Math.min(size, max / Math.max(0.1, n)).toFixed(2)}" text-anchor="${align}">${escapeText(str)}</text>`
  }
  const path = (d, color, more = '') => `<path d="${d}" fill="${color}" ${more}/>`,
    box = (x, y, w, h, color, r = 0) =>
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${color}"/>`,
    oval = (x, y, rx, ry, col) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${col}"/>`
  const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('')
  const gradient = (id, steps, vert = false) =>
    `<linearGradient id="${id}" x2="${vert ? 0 : 1}" y2="${vert ? 1 : 0}">${steps.map(([pos, col, o]) => `<stop offset="${pos}" stop-color="${col}" stop-opacity="${o ?? 1}"/>`).join('')}</linearGradient>`
  const defs =
    gradient(
      'bg',
      [
        [0, '#e2e6ef'],
        [0.46, '#f5f6fa'],
        [1, '#dadee8'],
      ],
      true,
    ) +
    gradient('foil', [
      [0, '#071330', 0.36],
      [0.04, '#030515', 0.11],
      [0.19, '#fff', 0.21],
      [0.36, '#fff', 0.04],
      [0.76, '#151326', 0.02],
      [0.95, '#0c1026', 0.28],
      [1, '#fff', 0.22],
    ]) +
    gradient('metal', [
      [0, '#647080'],
      [0.12, '#e9edf4'],
      [0.4, '#acb2bd'],
      [0.73, '#e2e6f2'],
      [0.94, '#777986'],
      [1, '#c5cad0'],
    ]) +
    gradient(
      'paper',
      [
        [0, '#fff', 0.12],
        [0.55, '#fff', 0],
        [1, '#030822', 0.08],
      ],
      true,
    ) +
    gradient('shade', [
      [0, '#111933', 0.16],
      [1, '#0f1838', 0.35],
    ])
  const mark =
    p.style === 'petals'
      ? `<g transform="translate(203 348)">${repeat(14, (i) => `<ellipse cy="-111" rx="30" ry="112" transform="rotate(${(i * 360) / 14})" fill="${i % 3 === 1 ? accent : light}"/>`)}${oval(0, 0, 54, 54, ink)}${oval(0, 0, 33, 33, fg)}</g>`
      : p.style === 'slope'
        ? oval(287, 301, 75, 75, accent) +
          path('M-15 446 Q30 167 212 340 T420 254 V511 H-15Z', light) +
          path('M-15 420 Q121 467 236 374 T424 382 V510 H-15Z', fg) +
          path('M-15 456 Q200 383 240 449 T420 405 V520 H-10Z', accent)
        : oval(280, 293, 68, 68, accent) +
          repeat(16, (i) =>
            path(
              `M-10 ${242 + 14 * i} Q70 ${202 + 10 * i} 169 ${318 + 10 * i} T420 ${228 + 17 * i}`,
              'none',
              `stroke="${i > 10 ? fg : light}" stroke-width="${5 + i * 0.26}"`,
            ),
          )
  const title = p.name || '品牌名',
    label = p.label || '产品名称'
  const print = `<g>${box(0, 0, 400, 600, ink)}
 ${field(31, 51, p.series || '01 / EDITION', 17, 255, fg, 600, 'Arial, PingFang SC, sans-serif', 'start')}
 ${repeat(3, (i) => box(321 + 16 * i, 27 + 6 * (i % 2), 12, 22 - 6 * (i % 2), i === 1 ? accent : fg, 6))}
 ${box(30, 69, 340, 1.5, fg)}
 ${field(200, 174, title, 86, 338, fg, 800, p.style === 'petals' ? 'Songti SC,serif' : 'Arial,PingFang SC,sans-serif')}
 <g clip-path="url(#band)">${mark}</g>
 ${field(200, 533, label, 32, 342, fg, 620)}
 ${field(200, 572, p.sub, 18, 342, fg, 450)}${box(0, 0, 400, 600, 'url(#paper)')}</g>`
  const artwork = (x, y, w, h) =>
    `<g transform="translate(${x} ${y}) scale(${w / 400} ${h / 600})">${print}</g>`
  let body = '',
    shadow = 260,
    ground = 842
  if (form === 'box') {
    body = `<g transform="translate(346 152)">
 ${path('M0 0 L93 -38 L510 -15 L424 23 Z', light)}
 ${path('M424 23 L510 -15 V620 L424 680Z', ink)}${path('M424 23 L510 -15 V620 L424 680Z', 'url(#shade)')}
 <g transform="matrix(1.06 .0575 0 1.095 0 0)">${print}</g>
 <g transform="matrix(.89 -.47 0 1 441 64)">${field(28, 30, title, 21, 64)}${repeat(6, (i) => box(0, 60 + i * 9, 55 - (i % 3) * 6, 2, fg))}${repeat(23, (i) => box(3 + i * 2.5, 508, 1 + (i % 2) * 0.6, i % 7 === 2 ? 37 : 32, fg))}</g>
 ${path('M424 24V679', 'none', 'stroke="#fff" stroke-width="2" opacity=".4"')}</g>`
    ground = 824
  } else if (form === 'pouch') {
    const bag =
      'M348 119 Q598 131 852 119 L851 174 Q834 183 851 191 L843 253 Q846 302 860 710 L868 811 Q616 870 332 811 L340 710 Q354 300 357 253 L349 191 Q366 183 349 174 Z'
    body = `<clipPath id="skin">${path(bag, 'black')}</clipPath><g clip-path="url(#skin)">${path(bag, ink)}${artwork(343, 205, 514, 598)}
  ${repeat(5, (i) => box(345, 140 + i * 6, 508, 2, light))}${box(345, 191, 508, 4, light)}
  ${path(bag, 'url(#foil)')}${path('M349 208 L390 304 L359 627 L403 790 L337 675 Z M848 176 L811 332 L857 778 L840 465Z', '#fff', 'opacity=".09"')}
  ${path('M339 812 Q556 749 865 806 L901 870 H299Z', '#080915', 'opacity=".11"')}</g>`
  } else if (form === 'can' || form === 'bottle') {
    const bottle = form === 'bottle',
      w = bottle ? 329 : 365,
      x = 600 - w / 2,
      y = bottle ? 301 : 180,
      h = 790 - y
    shadow = w * 0.6
    const top = bottle
      ? path(
          `M${x} 312 Q${x} 250 510 227 Q536 221 536 188 H664 Q664 222 690 227 Q${x + w} 250 ${x + w} 312 Z`,
          light,
        ) +
        box(521, 92, 158, 110, ink, 15) +
        box(522, 93, 156, 110, 'url(#foil)', 15) +
        repeat(25, (i) => box(527 + i * 6, 107, 1, 81, light))
      : path('M418 185 L442 127 H758 L782 185Z', 'url(#metal)') +
        oval(600, 125, 165, 19, '#c0c4cd') +
        oval(600, 122, 162, 17, '#f9fbff') +
        oval(600, 121, 149, 13, '#9297a3') +
        oval(599, 124, 38, 7, '#c8ced4')
    body =
      top +
      box(x, y - 5, w, h + 41, bottle ? light : 'url(#metal)', 20) +
      oval(600, 821, w * 0.455, 16, bottle ? light : '#999ca6') +
      artwork(x, y, w, h) +
      box(x, y, w, h + 39, 'url(#foil)', 9) +
      oval(600, 790, w / 2, 13, ink) +
      oval(600, 790, w / 2, 13, 'url(#foil)') +
      box(x, y, w, h + 6, 'url(#foil)', 2)
  } else if (form === 'tube') {
    const shape = 'M399 113 H801 L731 707 Q602 782 469 707Z'
    shadow = 157
    body =
      box(470, 683, 260, 151, light, 24) +
      box(470, 684, 260, 151, 'url(#foil)', 24) +
      box(472, 792, 256, 2, '#8f9bab') +
      `<clipPath id="skin">${path(shape, 'black')}</clipPath><g clip-path="url(#skin)">${path(shape, ink)}${artwork(446, 163, 308, 524)}${path(shape, 'url(#foil)')}${repeat(61, (i) => box(406 + i * 6.4, 118, 1.6, 21, light))}</g>`
  } else if (form === 'bag') {
    body =
      path('M314 275 H875 L946 243 L932 793 L873 839 H314Z', ink) +
      path('M875 275 L946 243 L932 793 L873 839Z', 'url(#shade)') +
      path('M314 275 L385 243 H946 L875 275Z', '#262830') +
      path('M455 317 C457 13 731 13 730 317', 'none', `stroke="${ink}" stroke-width="17"`) +
      artwork(314, 275, 561, 563) +
      oval(455, 310, 9, 9, light) +
      oval(730, 310, 9, 9, light)
    shadow = 321
  } else if (form === 'app') {
    body =
      box(401, 70, 398, 803, '#1a2033', 55) +
      box(413, 83, 374, 777, '#fff', 45) +
      artwork(413, 139, 374, 598) +
      box(550, 97, 100, 22, '#0b0c10', 14) +
      box(439, 757, 322, 66, ink, 27) +
      field(600, 800, '开始体验  →', 26, 250) +
      box(549, 844, 102, 5, '#151515', 4)
    ground = 873
    shadow = 200
  } else {
    body = `<g transform="rotate(-9 600 500)">${box(278, 309, 682, 411, light, 15)}${artwork(201, 249, 677, 449)}${box(876, 250, 5, 448, 'url(#shade)', 3)}</g>`
    ground = 766
    shadow = 358
  }
  return `<svg width="1200" height="960" viewBox="0 0 1200 960" xmlns="http://www.w3.org/2000/svg"><defs>${defs}<clipPath id="band"><rect y="218" width="400" height="256"/></clipPath><filter id="soft" x="-60%" y="-120%" width="220%" height="340%"><feGaussianBlur stdDeviation="19"/></filter></defs>${box(0, 0, 1200, 960, 'url(#bg)')}<g filter="url(#soft)" opacity=".24">${oval(654, ground + 3, shadow * 1.38, 28, '#334166')}${oval(600, ground, shadow, 19, '#142541')}</g>${body}</svg>`
}
async function previewCanvas(p, w) {
  const im = new Image()
  im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(packSvg(p))
  await im.decode()
  const c = document.createElement('canvas')
  c.width = w
  c.height = w * 0.8
  c.getContext('2d').drawImage(im, 0, 0, c.width, c.height)
  return c
}
async function savePreview(p) {
  const c = await previewCanvas(p, 2400)
  const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/png'))
  if (!blob) throw Error('预览导出失败')
  const uri = URL.createObjectURL(blob)
  artDownload(uri, p.name + '-' + packForms[p.form] + '-设计预览.png')
  setTimeout(() => URL.revokeObjectURL(uri), 4000)
}
