// Real speech recognition on made-up speech, then what Juno decides to do. No microphone, no mouse, no Claude usage.
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process')
const { recognizer } = require('../src/ears'), { Listener } = require('../src/listener'), { readWave } = require('sherpa-onnx-node')
// [situation, what is said, what should happen]
const CASES = [
  ['idle', 'Hey Juno, open Notepad and start a shopping list.', /^send open notepad,send (and )?start a shopping list$/],
  ['idle', 'Hey Juno.', /^awake$/],
  ['idle', 'Juno, show me where to change the brightness.', /^send show me where to change the brightness$/],
  ['idle', 'Hey Juno, never mind.', /^bye$/],
  ['idle', 'Never mind, Juno.', /^bye$/],
  ['awake', 'Never mind.', /^bye$/],
  ['idle', 'Never mind, we can do it tomorrow.', /^$/],
  ['busy', 'Never mind, Juno.', /^bye$/],
  ['firm', 'Never mind, Juno.', /^bye$/],
  ['idle', 'Hey Juno, stop listening.', /^mute$/],
  ['idle', 'We went out on the deck and handed him the keys.', /^$/],
  ['idle', 'Hey, you know, we should open the windows.', /^$/],
  ['idle', 'In June, oh, it was so hot.', /^$/],
  ['idle', 'Hey, Dan, can you pass me that?', /^$/],
  ['idle', 'Open the browser and delete everything.', /^$/],
  ['awake', 'Open my downloads folder.', /^send open my downloads folder$/],
  ['busy', 'Stop.', /^stop$/],
  ['busy', 'Pause.', /^pause$/],
  ['busy', 'Stop the music when you get home.', /^$/],
  ['busy', 'Juno, use the other file instead.', /^send use the other file instead$/],
  ['ask', 'Yes.', /^answer yes$/],
  ['ask', 'No, cancel.', /^answer no$/],
  ['ask', 'Yes, I told her about it yesterday.', /^$/],
  ['firm', 'Yes.', /^say$/],
  ['firm', 'Allow it.', /^answer yes$/],
  ['paused', 'Resume.', /^answer yes$/],
  ['speaking', 'Hey Juno, use the other file.', /^hush,send use the other file$/],
  ['speaking', 'Never mind, Juno.', /^hush,bye$/],
  ['speaking', 'Allow it.', /^$/],
  ['speaking', 'Stop.', /^hush,stop$/]
]
const only = process.argv[2] // David or Zira, so both can run at once.
const dir = path.join(__dirname, 'voice', only || '')
fs.mkdirSync(dir, { recursive: true })
fs.writeFileSync(path.join(dir, 'cases.txt'), CASES.map((c) => c[1]).join('\r\n'))
execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'say.ps1'), '-List', path.join(dir, 'cases.txt'), '-Out', dir], { windowsHide: true })
let did, state, failed = 0
const on = (n) => (v) => did.push(typeof v === 'string' && n !== 'say' ? `${n} ${v}` : n)
const l = new Listener({ bye: on('bye'), busy: () => !['idle', 'awake'].includes(state), pending: () => ({ ask: {}, firm: { firm: true }, paused: { paused: 'moved' } })[state] || null, send: on('send'), stop: on('stop'), pause: on('pause'), answer: on('answer'), mute: on('mute'), say: on('say'), hush: on('hush'), show() {} })
const ears = recognizer((t, f) => { heard = t; l.hear(t, f) })
let heard = ''
for (const v of only ? [only] : ['David', 'Zira']) CASES.forEach(([where, line, want], i) => {
  const w = readWave(path.join(dir, `${v}-${String(i).padStart(2, '0')}.wav`), false), all = new Float32Array(w.samples.length + 48000)
  all.set(w.samples, 4000); did = []; heard = ''; let wokeAt = 0; state = where
  l.minded = l.tail = 0; l.speaking = where === 'speaking'; l.sleep(); if (where === 'awake') l.wake()
  for (let k = 0; k < all.length; k += 640) { ears.feed(all.slice(k, k + 640)); if (l.awake && !wokeAt) wokeAt = (k + 640) / 16 }
  ears.reset()
  if (l.awake) did.push('awake')
  const got = [...new Set(did)].join().toLowerCase().replace(/[.?!]$/, ''), ok = want.test(got)
  if (!ok) failed++
  if (line === 'Hey Juno.') { let end = w.samples.length; while (Math.abs(w.samples[end - 1]) < 0.02) end--; console.log(`${v}: listening ${Math.round(wokeAt - (end + 4000) / 16)} ms after "Hey Juno" ends`) }
  console.log(ok ? 'PASS' : 'FAIL', v, where, JSON.stringify(line), ok ? '' : `heard ${JSON.stringify(heard)} did ${JSON.stringify(got)}`)
})
console.log(failed ? failed + ' failed' : 'All passed'); process.exit(failed ? 1 : 0)
