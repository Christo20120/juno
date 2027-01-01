// The tools Claude can call, and what each one does on this PC.
const { spawn } = require('node:child_process')
const { blocked, needsApproval } = require('./policy')

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const int = (description) => ({ type: 'integer', description })
const X = int('Pixels from the left of the latest full screenshot')
const Y = int('Pixels from the top of the latest full screenshot')
const step = {
  label: { type: 'string', description: 'Live status: two to four words starting with an -ing verb, such as "Clicking Export".' },
  why: { type: 'string', description: 'What this step does, in at most ten plain words. Shown to the person when asking for approval.' },
  consequential: {
    type: 'boolean',
    description: 'True if this step sends, submits, posts, buys, deletes, installs, overwrites, shares, changes a setting, or is otherwise hard to undo.'
  }
}
const tool = (name, description, properties, required, acts = true) => ({
  name,
  description,
  inputSchema: {
    type: 'object',
    properties: acts ? { ...properties, ...step } : properties,
    required: acts ? [...required, 'label', 'why', 'consequential'] : required,
    additionalProperties: false
  }
})

const TOOLS = [
  tool('look', 'Take a fresh screenshot of the main display.', {}, [], false),
  tool('zoom', 'See one region of the latest full screenshot in full detail, for small text. Coordinates for other tools still refer to the full screenshot.', { x: X, y: Y, width: int('Region width'), height: int('Region height') }, ['x', 'y', 'width', 'height'], false),
  tool('point_at', 'Mark something on the screen to show the person where it is. Does not click. x and y are its centre. Give width and height to outline an area instead of a point.', { x: X, y: Y, label: { type: 'string', description: 'At most five words' }, width: int('Optional outline width'), height: int('Optional outline height') }, ['x', 'y', 'label'], false),
  tool('wait', 'Wait for something to load, then take a screenshot.', { seconds: int('1 to 10') }, ['seconds'], false),
  tool('click', 'Click at a point.', { x: X, y: Y, button: { type: 'string', enum: ['left', 'right', 'middle'] }, count: int('1, or 2 for a double-click') }, ['x', 'y']),
  tool('move', 'Move the pointer without clicking, for hover menus.', { x: X, y: Y }, ['x', 'y']),
  tool('drag', 'Press at one point and release at another.', { x: X, y: Y, x2: X, y2: Y }, ['x', 'y', 'x2', 'y2']),
  tool('scroll', 'Scroll at a point.', { x: X, y: Y, direction: { type: 'string', enum: ['up', 'down', 'left', 'right'] }, amount: int('Wheel notches, 1 to 20') }, ['x', 'y', 'direction', 'amount']),
  tool('type_text', 'Type text. Give x and y to click the field first, and enter to press Enter afterwards: one call instead of three. Without x and y it types into whatever has keyboard focus.', { text: { type: 'string' }, x: int('Optional: the field to click first'), y: int('Optional: the field to click first'), enter: { type: 'boolean', description: 'Press Enter afterwards' } }, ['text']),
  tool('press_keys', 'Press one key or a combination, such as enter, ctrl+s or alt+tab.', { keys: { type: 'string' } }, ['keys']),
  tool('open_app', 'Open an installed app by its Start menu name, or an https address in the default browser.', { target: { type: 'string' } }, ['target'])
]

const brief = (a) => { const w = String(a.label || a.why).trim().replace(/[.…]+$/, '').split(/\s+/); return w.slice(0, 4).join(' ') + '…' }
const text = (t) => ({ type: 'text', text: t })

class Desk {
  // host: { mode(), approve(step), ring(point|null), note(event), shield(on), pid }
  constructor(helper, host) {
    this.helper = helper
    this.host = host
    this.epoch = 0
    this.trusted = false
    this.queue = Promise.resolve()
  }
  stop() { this.epoch++; this.trusted = false; this.paused = false; this.resting = null }
  newTask() { this.news = []; this.trusted = false; this.paused = false; this.resting = null }
  pause() { this.paused = true }
  // Juno's own controls were used, so the next pointer move is expected.
  handled() { this.resting = null }

  // Something the person added while it works. Claude reads it after the current step, so the step must not ignore it.
  added(text, fix) { this.news = [...(this.news || []), { text, fix }] }
  async #listen(risky, epoch) {
    const must = () => this.host.holding?.() === 'all' || (risky && this.host.holding?.())
    while (must()) { await sleep(50); this.#check(epoch) }
    const news = this.news || []
    if (!news.some((n) => risky || n.fix)) return null
    this.news = []
    return `The person just added: "${news.map((n) => n.text).join(' ')}". So this step was not done. Take that into account and decide again.`
  }

  // The screen as message content, sent along with a new request.
  async view() {
    const [t, i] = await this.#shot('The screen right now, so there is no need to call look first.')
    return [t, { type: 'image', source: { type: 'base64', media_type: i.mimeType, data: i.data } }]
  }

  // One at a time: parallel tool calls must not fight over the mouse.
  call(name, args) {
    const epoch = this.epoch
    const run = this.queue.then(() => this.#run(name, args || {}, epoch))
    this.queue = run.catch(() => {})
    return run
  }

  #check(epoch) { if (epoch !== this.epoch) throw new Error('The person pressed Stop. Do nothing more.') }

  // Holds while paused, and when the person has taken the mouse since the last step.
  async #hold(epoch) {
    let why = this.paused ? 'esc' : null
    if (!why && this.resting) {
      const c = await this.helper.call('info')
      if (Math.hypot(c.cx - this.resting.x, c.cy - this.resting.y) > 24) why = 'moved'
    }
    if (!why) return
    this.host.shield(false)
    const answer = await this.host.approve({ paused: why })
    this.#check(epoch)
    this.paused = false
    this.resting = null
    if (answer === 'timeout') throw new Error('The person paused you and has not resumed. End your turn and say where you got to.')
    if (answer === 'no') { this.host.stop(); this.#check(epoch) }
    return true
  }

  async #shot(prefix) {
    const front = await this.helper.call('info')
    if (blocked(front)) throw new Error('A password or security window is in front. Ask the person to deal with it, then continue.')
    const s = await this.helper.call('shot', { max: 1280 })
    this.scale = { x: front.width / s.width, y: front.height / s.height, w: s.width, h: s.height }
    return [
      text(`${prefix} Screenshot is ${s.width}x${s.height}. Window in front: "${front.title}" (${front.process}).`),
      { type: 'image', data: s.data, mimeType: 'image/jpeg' }
    ]
  }

  #real(x, y) {
    if (!this.scale) throw new Error('Call look first.')
    if (!(x >= 0 && y >= 0 && x < this.scale.w && y < this.scale.h)) throw new Error('That point is outside the screenshot.')
    return { x: Math.round(x * this.scale.x), y: Math.round(y * this.scale.y) }
  }

  async #run(name, a, epoch) {
    this.#check(epoch)
    const risky = this.host.mode() !== 'guide' && needsApproval('flow', name, a, {}, false) && name !== 'open_app'
    const acts = !['look', 'wait', 'zoom', 'point_at'].includes(name)
    const news = acts && await this.#listen(risky, epoch)
    if (news) return this.#shot(news)
    if (await this.#hold(epoch) && !['look', 'wait', 'zoom', 'point_at'].includes(name)) return this.#shot('The person paused and then resumed, so this step was not done. Look at the screen again and decide.')
    if (!TOOLS.some((t) => t.name === name)) throw new Error('Unknown tool ' + name)
    if (name === 'look') { this.host.note({ kind: 'look', text: 'Looked at the screen' }); return this.#shot('') }
    if (name === 'wait') {
      const until = Date.now() + Math.min(10, Math.max(1, a.seconds)) * 1000
      while (Date.now() < until) { await sleep(200); this.#check(epoch) }
      return this.#shot('Waited.')
    }
    if (name === 'zoom') {
      const p = this.#real(a.x, a.y)
      if (blocked(await this.helper.call('info'))) throw new Error('A password or security window is in front.')
      const s = await this.helper.call('shot', { ...p, w: Math.round(a.width * this.scale.x), h: Math.round(a.height * this.scale.y), max: 1280 })
      this.host.note({ kind: 'look', text: 'Looked closer' })
      return [text('Detail view.'), { type: 'image', data: s.data, mimeType: 'image/jpeg' }]
    }
    if (name === 'point_at') {
      this.host.ring({ ...this.#real(a.x, a.y), w: (a.width || 0) * this.scale.x, h: (a.height || 0) * this.scale.y, label: a.label, hold: true })
      this.host.note({ kind: 'point', text: 'Pointed at ' + a.label })
      return [text('The ring is on screen.')]
    }
    if (this.host.mode() === 'guide') throw new Error('Guide only is on, so you cannot act. Use point_at and tell the person what to do.')

    const at = a.x === undefined ? null : this.#real(a.x, a.y)
    const to = a.x2 === undefined ? null : this.#real(a.x2, a.y2)
    const target = async () => {
      const front = await this.helper.call('yield', { pid: this.host.pid })
      const win = at ? await this.helper.call('at', at) : front
      if (win.pid === this.host.pid && name !== 'open_app') throw new Error(at ? 'Juno itself is at that point. Ask the person to move it.' : 'No app has keyboard focus. Click the field first.')
      if (blocked(win) || blocked(front)) throw new Error('That is a password or security window. Juno never touches those. Ask the person to do this part.')
      return win
    }

    this.host.shield(true)
    const before = name === 'open_app' ? await this.helper.call('info') : null
    let acted = false
    try {
      let win = await target()
      this.host.doing({ tool: name, text: a.why, label: brief(a) })
      if (at) this.host.ring({ ...at, ...(to && { x2: to.x, y2: to.y }), label: brief(a).slice(0, -1) })
      if (needsApproval(this.host.mode(), name, a, win, this.trusted)) {
        this.host.shield(false)
        const answer = await this.host.approve({ tool: name, args: a, app: win.title || win.process, why: a.why, consequential: !!a.consequential, firm: name !== 'open_app' && needsApproval('flow', name, a, win, false) })
        this.#check(epoch)
        if (answer === 'timeout') throw new Error('The person has not answered yet. End your turn and say what you are waiting for.')
        if (answer === 'no') throw new Error('The person said no to this step. Do not retry it. Ask what they would prefer.')
        this.host.shield(true)
        const now = await target()
        if (now.pid !== win.pid) return this.#shot('The window changed while waiting, so nothing was done. Look again and decide.')
        win = now
      }
      this.#check(epoch)
      const late = await this.#listen(risky, epoch)
      if (late) return this.#shot(late)
      if (this.host.mode() === 'guide') throw new Error('The person switched to Guide only. Use point_at instead.')
      await this.#act(name, a, at, to, epoch)
      const c = await this.helper.call('info')
      this.resting = { x: c.cx, y: c.cy }
      acted = true
    } finally {
      this.host.note({ kind: acted ? 'act' : 'failed', text: a.why })
      this.host.shield(false)
      this.host.ring(null)
    }
    await this.#settle(name, before)
    this.#check(epoch)
    return this.#shot('Done.')
  }

  // Goes on as soon as the screen stops changing, instead of always waiting the longest time.
  async #settle(name, before) {
    const end = Date.now() + (name === 'open_app' ? 3000 : this.host.fast() ? 500 : 900)
    while (before && Date.now() < end) {
      await sleep(100)
      const now = await this.helper.call('info')
      if (now.pid !== before.pid || now.title !== before.title) break
    }
    await sleep(before ? 300 : 120)
    let last = null
    while (Date.now() < end) {
      const s = (await this.helper.call('shot', { max: 160 })).data
      if (s === last) return
      last = s
      await sleep(100)
    }
  }

  async #act(name, a, at, to, epoch) {
    const h = this.helper
    if (name === 'click') return h.call('click', { ...at, button: a.button || 'left', count: a.count || 1 })
    if (name === 'move') return h.call('move', at)
    if (name === 'drag') return h.call('drag', { ...at, x2: to.x, y2: to.y })
    if (name === 'scroll') return h.call('scroll', { ...at, direction: a.direction, amount: Math.min(20, Math.max(1, a.amount)) })
    if (name === 'type_text') {
      if (at) { await h.call('click', { ...at, button: 'left', count: 1 }); await sleep(120) }
      // Short chunks keep Stop responsive in long text.
      for (let i = 0; i < a.text.length; i += 40) {
        this.#check(epoch)
        if (this.paused && i) throw new Error(`The person paused you after ${i} characters were typed. Look before continuing.`)
        await h.call('type', { text: a.text.slice(i, i + 40) })
      }
      if (a.enter) { this.#check(epoch); await h.call('keys', { keys: 'enter' }) }
      return
    }
    if (name === 'press_keys') return this.host.withoutEsc(() => h.call('keys', { keys: a.keys }))
    if (name === 'open_app') return openApp(a.target)
  }
}

function openApp(target) {
  return new Promise((resolve, reject) => {
    // The name travels in an environment variable, never as script text.
    const script = `
      $t = $env:JUNO_TARGET
      if ($t -match '^https://') { Start-Process $t; exit 0 }
      $all = Get-StartApps
      $m = @($all | Where-Object { $_.Name -eq $t }) + @($all | Where-Object { $_.Name.ToLower().StartsWith($t.ToLower()) }) + @($all | Where-Object { $_.Name.ToLower().Contains($t.ToLower()) })
      if (-not $m) { exit 3 }
      Start-Process ('shell:AppsFolder\\' + $m[0].AppID)`
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, stdio: 'ignore', env: { ...process.env, JUNO_TARGET: target } })
    child.on('error', reject)
    child.on('exit', (code) => code === 0 ? resolve() : reject(new Error(code === 3 ? `No installed app matches "${target}".` : `Could not open "${target}".`)))
  })
}

module.exports = { Desk, TOOLS }
