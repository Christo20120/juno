const marks = document.getElementById('marks'), cap = document.getElementById('cap')
const NS = 'http://www.w3.org/2000/svg'
function shape(tag, attrs, cls) { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); e.setAttribute('class', cls); marks.append(e) }
window.juno.on(({ type, data: p }) => {
  if (type !== 'ring') return
  if (!p) return document.body.classList.remove('on')
  marks.textContent = ''
  const box = p.w && p.h ? { x: p.x - p.w / 2, y: p.y - p.h / 2, width: p.w, height: p.h, rx: 8 } : null
  if (box) shape('rect', box, 'wash')
  for (const cls of ['casing', 'line']) {
    if (box) shape('rect', box, cls + ' pop')
    else shape('circle', { cx: p.x, cy: p.y, r: 16 }, cls + ' pop')
  }
  if (p.x2 !== undefined) for (const cls of ['casing', 'line']) { shape('path', { d: `M${p.x} ${p.y}L${p.x2} ${p.y2}` }, cls); shape('circle', { cx: p.x2, cy: p.y2, r: 6 }, cls) }
  cap.textContent = p.label || ''
  const reach = box ? p.w / 2 + 8 : 24
  const left = p.x + reach + cap.offsetWidth > innerWidth - 8 ? p.x - reach - cap.offsetWidth : p.x + reach
  // Keep a drag's caption off its own path.
  const drop = p.y2 === undefined ? 0 : p.y2 >= p.y ? -28 : 28
  cap.style.left = Math.max(8, left) + 'px'
  cap.style.top = Math.min(innerHeight - 36, Math.max(8, p.y - cap.offsetHeight / 2 + drop)) + 'px'
  document.body.classList.add('on')
})
