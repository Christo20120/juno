const $ = (id) => document.getElementById(id)
const d = window.juno, body = document.body, dock = $('dock'), log = $('log'), text = $('text')
const voice = new window.Voice($('mic'), (pcm) => d.tell('pcm', pcm), () => mic())
let busy = false, asking = false, signedIn = true, open = false, last = '', turn, steps, current, started, timer, recording = false, shortcut = '', hearing = false, micless = false
const ICONS = { click: 'click', move: 'click', drag: 'click', scroll: 'scroll', type_text: 'type', press_keys: 'keys', open_app: 'open', point_at: 'point' }

function el(tag, cls, t) { const e = document.createElement(tag); if (cls) e.className = cls; if (t) e.textContent = t; return e }
function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS(s.namespaceURI, 'use')
  u.setAttribute('href', '#i-' + name); s.append(u); s.setAttribute('aria-hidden', 'true'); return s
}
// Claude sometimes writes **bold** and `code`. Built as elements, never as HTML.
function rich(p, t) {
  for (const part of t.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/)) {
    if (/^\*\*.+\*\*$/.test(part)) p.append(el('strong', '', part.slice(2, -2)))
    else if (/^`.+`$/.test(part)) p.append(el('code', '', part.slice(1, -1)))
    else p.append(part)
  }
  return p
}

function paint() {
  const focused = document.activeElement === text
  body.dataset.state = asking ? 'asking' : busy ? 'busy' : hearing ? 'hearing' : 'idle'
  $('stop').hidden = $('time').hidden = !busy
  $('send').hidden = !text.value.trim()
  $('approval').hidden = !asking
  $('signin').hidden = signedIn || asking
  log.hidden = !open || asking || !log.children.length
  $('fold').hidden = !log.children.length || asking
  $('fold').setAttribute('aria-expanded', String(!log.hidden))
  $('fold').setAttribute('aria-label', log.hidden ? 'Show activity' : 'Hide activity')
  $('tray').classList.toggle('open', !($('approval').hidden && $('signin').hidden && log.hidden))
  document.querySelector('.field').classList.toggle('typing', focused || !!text.value)
  text.placeholder = busy ? 'Add a correction' : micless && wanted ? 'No microphone found' : voice.on && !focused ? 'Say “Hey Juno”' : 'Ask Juno'
  $('mic').setAttribute('aria-pressed', String(hearing))
  $('mic').title = hearing ? 'Cancel' : 'Speak now'; $('mic').setAttribute('aria-label', $('mic').title)
  dock.classList.toggle('wide', busy || hearing || focused || !!text.value || !log.hidden || !$('signin').hidden)
  $('fresh').disabled = busy || !log.children.length
}
function settingsOpen(on) { $('settings').hidden = !on; $('tune').setAttribute('aria-expanded', String(on)); if (!on && recording) record(false); glass() }
function add(node) { if (!turn) { turn = el('div', 'turn'); log.append(turn) } turn.append(node); log.scrollTop = log.scrollHeight }
function step(s, cls) {
  if (!steps || steps !== turn.lastChild) { steps = el('ol', 'steps'); add(steps) }
  const li = el('li', cls); li.append(icon(ICONS[s.tool] || 'click'), el('span', '', s.text)); steps.append(li); log.scrollTop = log.scrollHeight; return li
}
const state = (t) => { $('state').textContent = t }
function auth(a) {
  signedIn = a.ok
  $('signtitle').textContent = a.missing ? 'Juno needs Claude Code' : 'Sign in to Claude Code'
  $('dosign').textContent = a.missing ? 'Get it' : 'Open'
  $('authnote').textContent = a.missing ? 'Install it from Anthropic, then check again.' : a.loggedIn && !a.ok ? 'This sign-in is billed per use. Allow that in settings, or use your plan.' : 'Open it, type /login, then check again.'
  paint()
}

const handlers = {
  auth,
  focus: () => text.focus(),
  spot: (s) => { body.dataset.spot = s; requestAnimationFrame(glass) },
  glass: (data) => { for (const b of document.querySelectorAll('.blur')) b.style.backgroundImage = `url(data:image/jpeg;base64,${data})` },
  you: (t) => {
    if (!(turn && busy && turn.dataset.open)) {
      turn = el('div', 'turn'); turn.dataset.open = '1'; steps = current = null
      log.append(turn); while (log.children.length > 40) log.firstChild.remove()
    }
    add(el('p', 'you', t)); paint()
  },
  busy: (on) => {
    busy = on; clearInterval(timer)
    if (on) {
      if (turn) delete turn.dataset.open
      last = ''; open = false; settingsOpen(false); text.blur(); state('Starting…'); started = Date.now()
      const tick = () => { const s = Math.floor((Date.now() - started) / 1000); $('clock').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
      tick(); timer = setInterval(tick, 1000)
    }
    paint()
  },
  status: state,
  mic: (on) => { wanted = on; mic() },
  handsfree: (on) => { $('handsfree').checked = on },
  voice: (v) => {
    hearing = v.awake
    if (v.awake) { settingsOpen(false); state(v.text ? (v.text.length > 52 ? '…' + v.text.slice(-50) : v.text) : 'Listening…') } else if (busy && !asking) state('Working…')
    paint()
  },
  speak,
  hush: () => hush(),
  natural: (on) => { natural = on },
  sound: (s) => sound(s),
  doing: (s) => { current = step(s, 'now'); state(s.label); paint() },
  note: (n) => {
    if (n.kind === 'look') return state('Looking…')
    if (n.kind === 'point') step({ tool: 'point_at', text: n.text })
    else if (current) { current.className = n.kind === 'failed' ? 'off' : ''; current = null }
    if (n.kind !== 'failed') state('Checking…')
  },
  say: (t) => { last = t; add(rich(el('p', 'say'), t)) },
  approval: (s) => {
    asking = !!s
    if (s) {
      settingsOpen(false)
      const a = s.args || {}
      state(s.paused ? 'Paused' : 'Needs your OK')
      $('what').textContent = s.paused === 'moved' ? 'You moved the mouse' : s.paused ? 'Paused' : s.why
      $('detail').textContent = s.paused ? 'Juno is holding until you continue.'
        : s.tool === 'type_text' ? `“${a.text}”${a.enter ? ', then press Enter' : ''}` : s.tool === 'press_keys' ? `Press ${a.keys} in ${s.app}` : s.tool === 'open_app' ? `Open ${a.target}`
        : `${s.app ? 'In ' + s.app : 'On this PC'}${s.consequential ? '. May be hard to undo.' : ''}`
      $('yes').textContent = s.paused ? 'Resume' : 'Allow'
      $('no').textContent = s.paused ? 'Stop task' : 'Cancel'
      if (s.spoken) speak(s.paused ? 'Paused. Say resume, or stop.' : `${$('what').textContent.replace(/[.\s]+$/, '')}${s.app ? ', in ' + s.app : ''}. ${s.firm ? 'Say allow it, or no.' : 'Yes or no?'}`)
    } else if (busy) state('Continuing…')
    paint()
  },
  done: (r) => {
    if (current) { current.className = 'off'; current = null }
    if (r.stopped) add(el('p', 'end', 'Stopped. Nothing more will happen.'))
    else if (r.error) add(el('p', 'bad', r.error))
    if (!r.quiet && (r.spoken || $('speak').checked)) speak(r.stopped ? 'Stopped.' : r.error || last)
    open = true; paint()
  }
}
d.on(({ type, data }) => handlers[type] && handlers[type](data))

// Input
// Measured in a hidden twin at the pill's final width, because the pill may still be widening.
const twin = text.cloneNode(); twin.removeAttribute('id'); twin.className = 'twin'; twin.tabIndex = -1; twin.setAttribute('aria-hidden', 'true'); $('ask').append(twin)
function grow() {
  paint()
  twin.style.width = text.offsetWidth + (dock.classList.contains('wide') ? 520 : 300) - dock.offsetWidth + 'px'
  twin.value = text.value
  text.style.height = Math.min(112, Math.max(32, twin.scrollHeight)) + 'px'
}
function send() { const t = text.value.trim(); if (!t) return; d.tell('send', t); text.value = ''; grow() }
text.addEventListener('input', grow)
text.addEventListener('focus', paint); text.addEventListener('blur', paint)
text.addEventListener('mousedown', () => { if (busy) d.tell('want-focus') })
text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send() } })
$('ask').addEventListener('submit', (e) => { e.preventDefault(); send() })

// Voice: the same bar, the same places, only the bars come alive.
let wanted = false, opening = false, utter = null
async function mic() {
  if (opening) return
  if (!wanted) { voice.stop(); return paint() }
  if (voice.on) return
  opening = true
  let ok = true
  try { await voice.start() } catch { ok = false }
  opening = false; micless = !ok; d.tell('mic-state', ok); paint()
  if (!wanted) mic()
}
navigator.mediaDevices.addEventListener('devicechange', () => { if (wanted && !voice.on) mic() })
$('teach').onclick = () => { settingsOpen(false); d.tell('teach') }
$('mic').onclick = () => d.tell('talk')

// The natural voice arrives a sentence at a time and plays without gaps. It goes through this page so echo cancellation knows it.
let natural = false, sayId = 0, out = null, queue = [], ends = 0
function silence() {
  for (const s of queue) { s.onended = null; try { s.stop() } catch {} }
  queue = []; speechSynthesis.cancel()
}
function hush() { sayId++; silence(); utter = null; if (natural) d.tell('say-aloud', { id: sayId, text: '' }); d.tell('speaking', false) }
function speak(t) {
  if (!t) return
  silence()
  const id = ++sayId, words = t.replace(/[*`#]/g, '')
  d.tell('speaking', words)
  if (natural) { ends = 0; return d.tell('say-aloud', { id, text: words }) }
  const u = utter = new SpeechSynthesisUtterance(words)
  u.onend = u.onerror = () => { if (utter === u) { utter = null; d.tell('speaking', false) } }
  speechSynthesis.speak(u)
}
function sound({ id, samples, rate, last: end }) {
  if (id !== sayId) return
  out ||= new AudioContext()
  const buf = out.createBuffer(1, samples.length, rate), s = out.createBufferSource()
  buf.copyToChannel(samples, 0); s.buffer = buf; s.connect(out.destination)
  ends = Math.max(ends, out.currentTime + 0.02); s.start(ends); ends += buf.duration; queue.push(s)
  s.onended = () => { queue = queue.filter((q) => q !== s); if (end && id === sayId) d.tell('speaking', false) }
}

for (const a of ['yes', 'no']) $(a).onclick = () => d.tell('answer', a)
$('stop').onclick = () => d.tell('stop')
$('hide').onclick = () => d.tell('hide')
$('fold').onclick = () => { open = log.hidden; paint() }
$('tune').onclick = () => settingsOpen($('settings').hidden)
$('fresh').onclick = () => { d.tell('fresh'); log.textContent = ''; turn = steps = current = null; open = false; settingsOpen(false); paint() }
$('dosign').onclick = () => { d.tell('sign-in') }
$('recheck').onclick = async () => { $('authnote').textContent = 'Checking…'; const a = await d.auth(); auth(a); if (!a.ok && !a.loggedIn && !a.missing) $('authnote').textContent = 'Not signed in yet. Type /login in Claude Code.' }
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !recording && !$('settings').hidden) settingsOpen(false) })

// Settings
const picked = (n) => document.querySelector(`input[name=${n}]:checked`)?.value
const pick = (n, v) => { const e = document.querySelector(`input[name=${n}][value=${v}]`); if (e) e.checked = true }
function save() { d.tell('settings', { mode: picked('mode'), model: picked('model'), tier: picked('tier'), cursor: Number($('cursor').value), speak: $('speak').checked, handsfree: $('handsfree').checked, api: $('api').checked, notes: $('notes').value }); $('tier').hidden = picked('tier') !== 'fastest' }
$('settings').addEventListener('change', save)
function caps(s) { $('record').textContent = s.replace('Control', 'Ctrl').split('+').join(' + ') }
function hint(t) { $('record').textContent = t }
function record(on) { recording = on; $('record').classList.toggle('on', on); d.record(on); if (on) $('record').textContent = 'Press keys'; else caps(shortcut) }
$('record').onclick = () => record(!recording)
document.addEventListener('keydown', async (e) => {
  if (!recording) return
  e.preventDefault(); e.stopPropagation()
  if (e.key === 'Escape') return record(false)
  if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return
  const key = e.code === 'Space' ? 'Space' : /^Key[A-Z]$/.test(e.code) ? e.code.slice(3) : /^Digit\d$/.test(e.code) ? e.code.slice(5) : /^F\d+$/.test(e.code) ? e.code : ''
  const mods = [e.ctrlKey && 'Control', e.altKey && 'Alt', e.shiftKey && 'Shift'].filter(Boolean)
  if (!key || !(e.ctrlKey || e.altKey || /^F\d/.test(key))) return hint('Add Ctrl or Alt')
  const r = await d.shortcut([...mods, key].join('+'))
  shortcut = r.shortcut; record(false)
  if (!r.ok) { hint('Already in use'); setTimeout(() => caps(shortcut), 1800) }
}, true)

// Glass: a small blurred copy of the desktop behind, lined up under each surface.
function glass() {
  const zones = []
  for (const s of document.querySelectorAll('.glass:not([hidden])')) {
    const r = s.getBoundingClientRect(), b = s.querySelector('.blur').style
    zones.push([r.left, r.top, r.right, r.bottom])
    b.left = -r.left + 'px'; b.top = -r.top + s.scrollTop + 'px'; b.width = innerWidth + 'px'; b.height = innerHeight + 'px'
  }
  d.tell('zones', zones) // Everywhere else lets clicks through.
}
const watch = new ResizeObserver(glass); watch.observe(dock); watch.observe($('settings')); $('settings').addEventListener('scroll', glass); $('settings').addEventListener('animationend', glass)

let dragging = false
// A press that moves 6px becomes a drag, unless it is selecting text in the field.
let grab = null
$('ask').addEventListener('pointerdown', (e) => {
  if (e.button || e.target.closest('button') || (e.target === text && document.activeElement === text)) return
  grab = { x: e.screenX, y: e.screenY, id: e.pointerId }
})
document.addEventListener('pointermove', (e) => {
  if (!grab || dragging || Math.hypot(e.screenX - grab.x, e.screenY - grab.y) < 6) return
  dragging = true; $('ask').setPointerCapture(grab.id); text.blur(); d.tell('drag', true)
})
for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, () => { grab = null; if (dragging) { dragging = false; d.tell('drag', false) } })

state(''); paint()
d.ready().then(({ settings: s, auth: a }) => {
  for (const n of ['mode', 'model', 'tier']) pick(n, s[n])
  $('speak').checked = s.speak; $('handsfree').checked = s.handsfree; $('api').checked = !!s.api; $('cursor').value = s.cursor; $('notes').value = s.notes; $('tier').hidden = s.tier !== 'fastest'
  shortcut = s.shortcut; caps(shortcut); body.dataset.spot = s.spot; auth(a); glass()
})
