const { app, BrowserWindow, Tray, Menu, globalShortcut, ipcMain, nativeImage, screen, session, shell, utilityProcess } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const { Helper } = require('./helper')
const { Desk } = require('./tools')
const { startMcp } = require('./mcp')
const entry = require('./windows-entry')
const quick = require('./apps')
const { haveVoice } = require('./speech')
const { Listener } = require('./listener')
const { have } = require('./ears')
const { Brain, authStatus, openClaude, findClaude } = require('./brain')

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required') // It may speak before anything is clicked.
if (process.env.JUNO_DATA) app.setPath('userData', process.env.JUNO_DATA)
const installing = process.argv.includes('--install'), quiet = process.argv.includes('--background')
if (!installing && !app.requestSingleInstanceLock()) app.exit(0)

const MODELS = ['sonnet', 'opus', 'haiku']
const MODES = ['ask', 'flow', 'never', 'guide']
const TIERS = ['default', 'fastest']
const SPOTS = ['left', 'center', 'right']
const FALLBACK = 'Control+Alt+D'
const SHORTCUT = /^((Control|Alt|Shift)\+)*(Space|[A-Z0-9]|F\d{1,2})$/
const settings = { mode: 'ask', model: 'sonnet', speak: false, tier: 'default', cursor: 3, notes: '', shortcut: 'Control+Space', spot: 'center', handsfree: true, api: false, wakes: [] }
const W = 568, H = 600
let bar, overlay, tray, helper, sampler, desk, mcp, brain, pending, shielded = false, over = false, ringTimer, hideTimer, dragTimer, lastGlass, quitting = false

const settingsFile = () => path.join(app.getPath('userData'), 'settings.json')
const ui = (type, data) => { if (bar && !bar.isDestroyed()) bar.webContents.send('juno', { type, data }) }
const page = { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false }

function saveSettings(next) {
  if (MODES.includes(next.mode)) settings.mode = next.mode
  if (MODELS.includes(next.model)) settings.model = next.model
  if (typeof next.speak === 'boolean') settings.speak = next.speak
  if (typeof next.api === 'boolean' && next.api !== settings.api) { settings.api = next.api; signedIn = false; if (bar) checkAuth() }
  if (typeof next.handsfree === 'boolean') settings.handsfree = next.handsfree
  if (Array.isArray(next.wakes)) { settings.wakes = [...new Set(next.wakes.filter((w) => typeof w === 'string' && /^[\p{L}\p{N}' ]{4,40}$/u.test(w)))].slice(-12); listener.learned(settings.wakes) }
  if (TIERS.includes(next.tier)) settings.tier = next.tier
  if (SPOTS.includes(next.spot)) settings.spot = next.spot
  if (Number.isInteger(next.cursor) && next.cursor >= 1 && next.cursor <= 5) settings.cursor = next.cursor
  if (typeof next.notes === 'string') settings.notes = next.notes.trim().slice(0, 2000)
  if (typeof next.shortcut === 'string' && SHORTCUT.test(next.shortcut)) settings.shortcut = next.shortcut
  if (helper) helper.call('speed', { steps: [40, 28, 18, 10, 4][settings.cursor - 1] }).catch(() => {})
  fs.writeFileSync(settingsFile(), JSON.stringify(settings))
  if (bar) { micOn(); menu() }
}

function windows() {
  const { bounds } = screen.getPrimaryDisplay()
  bar = new BrowserWindow({
    ...place(), movable: false,
    frame: false, resizable: false, maximizable: false, fullscreenable: false, alwaysOnTop: true, skipTaskbar: false,
    transparent: true, hasShadow: false, show: !quiet, title: 'Juno', icon: path.join(__dirname, '..', 'ui', 'icon.png'), webPreferences: page
  })
  bar.setAlwaysOnTop(true, 'screen-saver')
  bar.setContentProtection(true) // Keeps Juno out of its own screenshots.
  shield(false)
  entry.pin(bar)
  bar.loadFile(path.join(__dirname, '..', 'ui', 'bar.html'))
  bar.on('close', (e) => { if (!quitting) { e.preventDefault(); bar.hide() } })

  overlay = new BrowserWindow({
    ...bounds, frame: false, transparent: true, focusable: false, resizable: false, skipTaskbar: true, alwaysOnTop: true,
    hasShadow: false, show: false, webPreferences: page
  })
  overlay.setAlwaysOnTop(true, 'screen-saver')
  overlay.setIgnoreMouseEvents(true)
  overlay.setContentProtection(true)
  overlay.loadFile(path.join(__dirname, '..', 'ui', 'overlay.html'))
  for (const w of [bar, overlay]) {
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    w.webContents.on('will-navigate', (e) => e.preventDefault())
  }
}

function area() { return screen.getPrimaryDisplay().workArea }
function place() {
  const a = area(), x = { left: a.x, center: a.x + Math.round((a.width - W) / 2), right: a.x + a.width - W }[settings.spot]
  return { x, y: a.y, width: W, height: Math.min(H, a.height) }
}

// Follows the pointer while held, then settles into the nearest of the three spots.
function drag(on) {
  dragging = on
  clearInterval(dragTimer)
  if (on) {
    const from = screen.getCursorScreenPoint(), b = bar.getBounds()
    dragTimer = setInterval(() => {
      const c = screen.getCursorScreenPoint()
      bar.setBounds({ ...b, x: b.x + c.x - from.x, y: Math.max(area().y, b.y + c.y - from.y) })
    }, 8)
    return
  }
  const b = bar.getBounds(), a = area()
  const pill = b.x + { left: 174, center: W / 2, right: W - 174 }[settings.spot]
  const share = (pill - a.x) / a.width
  saveSettings({ spot: share < 0.36 ? 'left' : share > 0.64 ? 'right' : 'center' })
  ui('spot', settings.spot)
  const to = place(), start = Date.now()
  dragTimer = setInterval(() => {
    const t = (Date.now() - start) / 1000
    const k = t > 0.34 ? 1 : 1 - Math.exp(-17 * t) * (Math.cos(11.44 * t) + 1.486 * Math.sin(11.44 * t)) // 420 / 34 spring
    bar.setBounds({ ...to, x: Math.round(b.x + (to.x - b.x) * k), y: Math.round(b.y + (to.y - b.y) * k) })
    if (k === 1) { clearInterval(dragTimer); sample() }
  }, 8)
}

// A tiny local picture of what is behind the pill, so the glass can blur it. Never saved or sent.
async function sample() {
  if (!bar || bar.isDestroyed() || !bar.isVisible()) return
  const b = bar.getBounds(), k = screen.getPrimaryDisplay().scaleFactor
  const s = await sampler.call('shot', { x: Math.round(b.x * k), y: Math.round(b.y * k), w: Math.round(b.width * k), h: Math.round(b.height * k), max: 96 }).catch(() => null)
  if (s && s.data !== lastGlass) { lastGlass = s.data; ui('glass', s.data) }
}

// Watches where the pointer is, because a click-through window is not told when it arrives.
let zones = [], dragging = false
function track() {
  if (!bar || bar.isDestroyed() || !bar.isVisible() || dragging) return
  const c = screen.getCursorScreenPoint(), b = bar.getBounds(), x = c.x - b.x, y = c.y - b.y
  const now = zones.some(([l, t, r, e]) => x >= l && x < r && y >= t && y < e)
  if (now !== over) { over = now; shield(shielded) }
}

function bindShortcut() {
  if (globalShortcut.isRegistered(settings.shortcut) || globalShortcut.register(settings.shortcut, toggle)) return
  settings.shortcut = FALLBACK
  globalShortcut.register(FALLBACK, toggle)
}

const draw = (type, data) => overlay.webContents.send('juno', { type, data })

function ring(p) {
  clearTimeout(ringTimer); clearTimeout(hideTimer)
  if (!p) {
    draw('ring', null)
    hideTimer = setTimeout(() => overlay.hide(), 200) // After the fade.
    return
  }
  const { scaleFactor: k, bounds } = screen.getPrimaryDisplay()
  const out = { label: p.label }
  for (const n of ['x', 'y', 'x2', 'y2', 'w', 'h']) if (p[n] !== undefined) out[n] = p[n] / k
  overlay.setBounds(bounds)
  overlay.showInactive()
  draw('ring', out)
  if (p.hold) ringTimer = setTimeout(() => ring(null), 12000)
}

// Clicks pass through while a step runs, and always through the empty space around the pill.
function shield(on) {
  shielded = on
  if (!bar || bar.isDestroyed()) return
  bar.setIgnoreMouseEvents(on || !over)
}

// Hands-free: the pill records, ears.js turns sound into words, and the listener decides what they mean.
let mouth, speech = '', lastApp = null
let ears, spoken = false, followUp = false, lastSay = '', speakTimer
const listener = new Listener({
  busy: () => brain.busy,
  pending: () => asked,
  send: (t, how) => send(t, true, how),
  spoken: () => spoken,
  speech: () => speech,
  stop, answer, bye,
  pause: () => { desk.pause(); ui('status', 'Pausing…') },
  mute: () => { saveSettings({ handsfree: false }); ui('handsfree', false); ui('speak', 'Hands-free is off.') },
  say: (t) => ui('speak', t),
  learn: (got) => saveSettings({ wakes: [...settings.wakes, ...got] }),
  hush: () => ui('hush'),
  show: (v) => { if (v.awake && signedIn && !brain.busy) brain.warm(options()); if (v.awake && !bar.isVisible()) bar.showInactive(); ui('voice', v); micOn() }
})
listener.hush = () => { if (listener.speaking) ui('hush') }

function micOn() {
  const on = have() && (settings.handsfree || listener.awake || !!listener.lesson)
  if (on && !ears) {
    const p = ears = utilityProcess.fork(path.join(__dirname, 'ears.js'), [], { serviceName: 'Juno speech' })
    p.on('message', (m) => { if (m.error) console.error('speech:', m.error); else if (m.text) listener.hear(m.text, m.final) })
    p.on('exit', () => { if (ears === p) ears = null })
  }
  ui('mic', on)
}

// The voice process. If it cannot run, the pill falls back to the Windows voice.
function openMouth() {
  if (mouth || !haveVoice()) return
  const p = mouth = utilityProcess.fork(path.join(__dirname, 'speech.js'), [], { serviceName: 'Juno voice' })
  p.on('message', (m) => { if (m.ready) ui('natural', true); else if (m.error) { console.error('voice:', m.error); ui('natural', false) } else ui('sound', m) })
  p.on('exit', () => { if (mouth === p) { mouth = null; ui('natural', false) } })
}

// Its own voice is ignored, and what it half-heard is cleared, before it listens again.
function speaking(on) {
  clearTimeout(speakTimer)
  if (on) { speech = typeof on === 'string' ? on : ''; listener.speaking = true; listener.barged = false; speakTimer = setTimeout(() => speaking(false), 60000); return }
  if (listener.barged) { listener.barged = false; followUp = false; return } // Already listening to the person.
  speakTimer = setTimeout(() => {
    if (ears) ears.postMessage('reset')
    listener.speaking = false
    if (followUp) { followUp = false; listener.wake(10000) }
  }, 300)
}

function menu() {
  if (!tray) return
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Show Juno', click: () => { bar.show(); bar.focus() } },
    { label: 'Hands-free', type: 'checkbox', checked: settings.handsfree, click: (i) => { saveSettings({ handsfree: i.checked }); ui('handsfree', i.checked) } },
    { label: 'Start with Windows', type: 'checkbox', checked: entry.startsWithWindows(), click: (i) => entry.startWithWindows(i.checked) },
    { label: 'Quit', click: () => app.quit() }]))
}

let asked = null
function approve(step) {
  asked = step
  return new Promise((resolve) => {
    const timer = setTimeout(() => answer('timeout'), 100000)
    pending = (a) => { clearTimeout(timer); pending = asked = null; ui('approval', null); resolve(a) }
    if (!bar.isVisible()) bar.showInactive()
    ui('approval', { ...step, spoken })
  })
}
function answer(a) { if (pending) pending(a) }

// First Esc pauses at once. A second one stops.
function escape() {
  if (pending || desk.paused) return stop()
  desk.pause()
  ui('status', 'Pausing…')
}
const escOn = () => globalShortcut.register('Escape', escape)
const escOff = () => globalShortcut.unregister('Escape')

// Juno's own Escape key presses must not trigger its stop shortcut.
async function withoutEsc(run) {
  escOff()
  try { return await run() } finally { if (brain.busy) escOn() }
}

function setBusy(on) {
  // Not taking focus while working means menus stay open and typing lands in the right app.
  if (on) { escOn(); bar.setFocusable(false); bar.setAlwaysOnTop(true, 'screen-saver') }
  else { escOff(); bar.setFocusable(true); bar.setSkipTaskbar(false); bar.setAlwaysOnTop(true, 'screen-saver') }
  ui('busy', on)
}

function stop() {
  if (brain && !brain.busy && sending) { stopAsked = true; return }
  if (!brain || !brain.busy) return
  desk.stop()
  answer('no')
  ring(null)
  shield(false)
  brain.stop()
  ui('status', 'Stopping')
}

// "Never mind, Juno": stops, goes quiet and hides. It keeps listening for "Hey Juno".
function bye() {
  leaving = brain.busy || sending
  stop()
  spoken = followUp = false
  ui('hush')
  bar.hide()
}

let leaving = false, signedIn = false, stopAsked = false, sending = false
async function checkAuth() { const a = await authStatus(settings.api); signedIn = a.ok; ui('auth', a); return a }
const options = () => ({ model: settings.model, effort: settings.tier === 'fastest' ? 'low' : 'medium', notes: settings.notes, api: settings.api })

async function send(text, byVoice = false, how = 'fix') {
  text = String(text || '').trim().slice(0, 8000)
  if (!text) return
  let view = []
  const app = !brain.busy && ['flow', 'never'].includes(settings.mode) && quick.match(text)
  if (app) { lastApp = { name: app.name, at: Date.now() }; ui('you', text); quick.open(app); ui('say', `Opening ${app.name}.`); return ui('done', {}) }
  if (!brain.busy) {
    const auth = signedIn ? { ok: true } : await checkAuth()
    if (signedIn) checkAuth()
    if (!auth.ok) { if (byVoice) ui('speak', auth.missing ? 'Please install Claude Code first.' : 'Please sign in to Claude Code first.'); return }
    spoken = byVoice; lastSay = ''; followUp = false
    desk.newTask()
    leaving = stopAsked = false; sending = true
    setBusy(true)
    view = await desk.view().catch(() => []) // Saves Claude a whole turn. Left out if a password window is in front.
    sending = false
    if (stopAsked) { stopAsked = false; setBusy(false); return ui('done', { stopped: true, spoken, quiet: leaving }) }
  }
  else desk.added(text, how === 'fix')
  ui('you', text)
  const opened = !view.length || !lastApp || Date.now() - lastApp.at > 10000 ? '' : `\n\n(Juno has just opened ${lastApp.name} for the first part of this request. It may still be loading.)`
  const note = settings.mode === 'guide' ? '\n\n(Guide only is on: point and explain, do not act.)' : settings.mode === 'never' ? '\n\n(The person chose never to be asked for permission. Carry the request through to the end without checking in, within your limits, and do nothing beyond the request.)' : ''
  const heard = byVoice ? '\n\n(Spoken aloud, so a word may be misheard. If that could change what you do, ask. Your answer is read aloud, so keep it short and plain.)' : ''
  brain.send((how === 'more' ? '(continued) ' : '') + text + opened + note + heard, options(), view)
}

function toggle() {
  if (bar.isVisible() && !brain.busy) return bar.hide()
  bar.show()
  bar.focus()
  ui('focus')
}

app.on('second-instance', (_e, argv) => { if (!argv.includes('--background')) { bar.show(); bar.focus() } })
app.on('window-all-closed', () => {})
app.on('before-quit', () => { quitting = true })
app.on('will-quit', () => {
  globalShortcut.unregisterAll()
  if (brain) brain.close()
  if (helper) helper.close()
  if (sampler) sampler.close()
  if (mcp) mcp.close()
  if (ears) ears.kill()
  if (mouth) mouth.kill()
})

app.whenReady().then(async () => {
  if (installing) return app.exit(entry.install() ? 0 : 1)
  app.setAppUserModelId(entry.ID)
  try { saveSettings(JSON.parse(fs.readFileSync(settingsFile(), 'utf8'))) } catch {}
  helper = new Helper()
  sampler = new Helper()
  saveSettings({})
  desk = new Desk(helper, { pid: process.pid, mode: () => settings.mode, approve, ring, shield, withoutEsc, stop, holding: () => listener.holding, fast: () => settings.tier === 'fastest', note: (n) => ui('note', n), doing: (s) => ui('doing', s) })
  mcp = await startMcp(desk)
  brain = new Brain({ mcp, dir: path.join(app.getPath('userData'), 'session') })
  brain.on('say', (t) => { lastSay = t; ui('say', t) })
  brain.on('status', (t) => ui('status', t))
  brain.on('done', (r) => { answer('no'); setBusy(false); followUp = spoken && !r.stopped && !r.error && /\?\s*$/.test(lastSay); ui('done', { ...r, spoken, quiet: leaving }); leaving = false })

  ipcMain.handle('ready', async () => { micOn(); openMouth(); const auth = await authStatus(settings.api); signedIn = auth.ok; if (signedIn && !brain.child) brain.warm(options()); return { settings, auth } })
  ipcMain.handle('auth', () => checkAuth())
  ipcMain.on('send', (_e, t) => { desk.handled(); send(t) })
  ipcMain.on('stop', stop)
  ipcMain.on('answer', (_e, a) => answer(['yes', 'no'].includes(a) ? a : 'no'))
  ipcMain.on('settings', (_e, s) => saveSettings(s || {}))
  ipcMain.on('sign-in', () => findClaude() ? openClaude(app.getPath('userData')) : shell.openExternal('https://code.claude.com/docs/en/setup'))
  ipcMain.on('zones', (_e, z) => { if (Array.isArray(z)) zones = z.filter((r) => Array.isArray(r) && r.length === 4) })
  ipcMain.on('drag', (_e, on) => drag(!!on))
  ipcMain.handle('record', (_e, on) => { if (on) globalShortcut.unregister(settings.shortcut); else bindShortcut() })
  ipcMain.handle('shortcut', (_e, s) => {
    const before = settings.shortcut
    const ok = SHORTCUT.test(String(s)) && globalShortcut.register(s, toggle)
    if (ok) { globalShortcut.unregister(s); saveSettings({ shortcut: s }) }
    if (!ok) settings.shortcut = before
    return { ok, shortcut: settings.shortcut }
  })
  ipcMain.on('hide', () => bar.hide())
  ipcMain.on('fresh', () => { if (!brain.busy) brain.reset() })
  ipcMain.on('want-focus', () => { desk.handled(); if (!shielded) { bar.setFocusable(true); bar.focus() } })
  // Hands-free. Only Juno's own pill may use the microphone, and only for sound.
  const mine = (c, p, det) => c === bar.webContents && p === 'media' && !(det?.mediaTypes || [det?.mediaType]).includes('video')
  session.defaultSession.setPermissionRequestHandler((c, p, done, det) => done(mine(c, p, det)))
  session.defaultSession.setPermissionCheckHandler((c, p, _o, det) => mine(c, p, det))
  ipcMain.on('talk', () => { desk.handled(); if (listener.awake) listener.sleep(); else if (have()) { listener.hush(); listener.wake() } else ui('status', 'Voice is not installed') })
  ipcMain.on('teach', () => { if (!brain.busy && have()) listener.teach() })
  ipcMain.on('pcm', (_e, a) => { if (ears && a instanceof Float32Array && a.length <= 4800) ears.postMessage(a) })
  ipcMain.on('mic-state', (_e, ok) => { if (!ok && listener.awake) listener.sleep() })
  ipcMain.on('speaking', (_e, on) => speaking(typeof on === 'string' ? on : !!on))
  ipcMain.on('say-aloud', (_e, m) => { if (mouth && m && Number.isInteger(m.id) && typeof m.text === 'string') mouth.postMessage({ id: m.id, text: m.text.slice(0, 2000) }) })

  windows()
  setInterval(sample, 700)
  setInterval(track, 40)
  for (const e of ['display-metrics-changed', 'display-added', 'display-removed']) screen.on(e, () => bar.setBounds(place()))
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, '..', 'ui', 'icon.png')).resize({ width: 16, height: 16 }))
  tray.setToolTip('Juno')
  tray.on('click', toggle)
  menu()
  quick.load()
  bindShortcut()
  globalShortcut.register('Control+Alt+Y', () => answer('yes'))
  globalShortcut.register('Control+Alt+N', () => answer('no'))
})
