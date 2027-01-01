// What each mode asks about, using a pretend desktop. Never touches the real mouse or keyboard.
const { Desk } = require('../src/tools')
const STEPS = { click: { x: 5, y: 5 }, 'risky click': { x: 5, y: 5, consequential: true }, 'press Enter': { keys: 'enter' }, 'type and Enter': { text: 'hi', x: 5, y: 5, enter: true }, 'open an app': { target: 'Notepad' }, 'use a terminal': { x: 5, y: 5, app: 'powershell' }, 'password manager': { x: 5, y: 5, app: 'bitwarden' } }
const TOOL = { 'press Enter': 'press_keys', 'open an app': 'open_app', 'type and Enter': 'type_text' }
const WANT = { // did it ask, did it act
  ask: ['ask', 'ask firm', 'ask firm', 'ask firm', 'ask', 'ask firm', 'refused'], flow: ['act', 'ask firm', 'ask firm', 'ask firm', 'ask', 'ask firm', 'refused'],
  never: ['act', 'act', 'act', 'act', 'act', 'act', 'refused'], guide: ['refused', 'refused', 'refused', 'refused', 'refused', 'refused', 'refused']
}
let failed = 0
;(async () => {
  for (const mode in WANT) for (const [i, name] of Object.keys(STEPS).entries()) {
    const { app = 'notepad', ...args } = STEPS[name], did = []
    const win = { process: app, title: app, pid: 2, width: 100, height: 100, cx: 0, cy: 0 }
    const helper = { call: async (c) => c === 'shot' ? { width: 100, height: 100, data: '' } : ['info', 'at', 'yield'].includes(c) ? win : did.push('act') }
    // Saying no to every question also proves that nothing happens without a yes. Opening apps is checked by its question only.
    const desk = new Desk(helper, { pid: 1, mode: () => mode, approve: async (s) => { did.push(s.firm ? 'ask firm' : 'ask'); return 'no' }, ring() {}, shield() {}, withoutEsc: (f) => f(), stop() {}, fast: () => true, note() {}, doing() {} })
    await desk.call('look').catch(() => did.push('refused'))
    if (name === 'open an app' && mode === 'never') { const { needsApproval } = require('../src/policy'); did.push(needsApproval(mode, 'open_app', args, win) ? 'ask' : 'act') }
    else if (!did.length) await desk.call(TOOL[name] || 'click', { label: 'Testing it', why: 'Test', consequential: false, ...args }).catch(() => { if (!did.length) did.push('refused') })
    const ok = [...new Set(did)].join() === WANT[mode][i]
    if (!ok) failed++
    console.log(ok ? 'PASS' : 'FAIL', mode, name, '->', did.join())
  }
  console.log(failed ? failed + ' failed' : 'All passed'); process.exit(failed ? 1 : 0)
})()
