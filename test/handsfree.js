// The whole hands-free path in the real app: recording, recogniser, listener, approvals, mouse. The voice reply is silenced.
const { app, BrowserWindow, screen } = require('electron'), fs = require('node:fs'), path = require('node:path'), { spawn, execFileSync } = require('node:child_process')
const { readWave, writeWave } = require('sherpa-onnx-node')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), data = process.env.JUNO_DATA
// [what is said, seconds of quiet afterwards]
const LINES = [['We went out on the deck and handed him the keys.', 2], ['Hey Juno, press the button.', 6.5], ['Yes.', 3], ['Allow it.', 5], ['Hey Juno.', 2], ['Wait here for a while.', 5], ['Stop.', 3]]
fs.writeFileSync(path.join(data, 'lines.txt'), LINES.map((l) => l[0]).join('\r\n'))
execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'say.ps1'), '-List', path.join(data, 'lines.txt'), '-Out', data], { windowsHide: true })
const parts = [new Float32Array(16000 * 5)]
LINES.forEach(([, gap], i) => parts.push(Float32Array.from(readWave(path.join(data, `Zira-0${i}.wav`), false).samples), new Float32Array(16000 * gap)))
const all = new Float32Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0
for (const p of parts) { all.set(p, at); at += p.length }
const wav = path.join(data, 'mic.wav'), planFile = (process.env.JUNO_VOICE_PLAN = path.join(data, 'plan.json'))
writeWave(wav, { samples: all, sampleRate: 16000 })
app.commandLine.appendSwitch('use-fake-device-for-media-stream')
app.commandLine.appendSwitch('use-file-for-fake-audio-capture', wav + '%noloop')
require('../src/main.js')
let failed = 0
const check = (name, ok) => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', name) }
app.whenReady().then(async () => {
  let bar
  while (!(bar = BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Juno'))) await sleep(20)
  const js = (s) => bar.webContents.executeJavaScript(s)
  // Who approved: a click on the pill, or the voice.
  await js(`window.taps=[];for(const t of ['pointerdown','click'])addEventListener(t,e=>taps.push(t+' '+(e.target.id||e.target.tagName)+' '+Math.round(performance.now())),true);window.said=[];speechSynthesis.speak=(u)=>{said.push(u.text);setTimeout(()=>u.onend(),400)};0`)
  const port = 20000 + Math.floor(Math.random() * 20000)
  const child = spawn(process.execPath, [path.join(__dirname, 'practice.js')], { stdio: 'ignore', env: { ...process.env, JUNO_PRACTICE: path.join(data, 'practice'), JUNO_PORT: String(port) } })
  app.on('will-quit', () => child.kill())
  const ask = async () => (await fetch(`http://127.0.0.1:${port}`)).json()
  let p
  for (let i = 0; i < 40 && !p; i++) { await sleep(200); p = await ask().catch(() => null) }
  const d = screen.getPrimaryDisplay(), k = d.scaleFactor, size = { width: d.size.width * k, height: d.size.height * k }
  fs.writeFileSync(planFile, JSON.stringify([{ ...size, steps: [{ name: 'click', args: { x: (p.x + 90) * k, y: (p.y + 50) * k, why: 'Press the button', consequential: true } }] }, { ...size, steps: [{ name: 'wait', args: { seconds: 10 } }] }]))
  const seen = [], t0 = Date.now(), end = at / 16 + 4000
  let clicksAtYes = null
  while (Date.now() - t0 < end) {
    const s = await js(`({state:document.body.dataset.state,text:document.getElementById('state').textContent,what:document.getElementById('approval').hidden?'':document.getElementById('what').textContent,said:said.join(' | '),log:document.getElementById('log').innerText,mic:voice.on})`)
    s.clicks = (await ask()).clicks
    const key = [s.state, s.text, s.what, s.said, s.clicks].join('~')
    if (!seen.length || seen.at(-1).key !== key) seen.push({ key, ...s, t: ((Date.now() - t0) / 1000).toFixed(1) })
    if (clicksAtYes === null && s.said.includes('This one matters')) clicksAtYes = s.clicks
    if (s.log.includes('Stopped')) break
    await sleep(100)
  }
  const last = seen.at(-1)
  check('microphone opens by itself', seen.some((s) => s.mic))
  check('conversation is ignored', !/keys/.test(last.log))
  check('wake phrase and request start a task', /press the button/i.test(last.log))
  check('approval is asked aloud', /Press the button.*allow it, or no/i.test(last.said))
  check('a loose yes is not enough for a risky step', clicksAtYes === 0)
  check('"allow it" goes ahead', last.clicks === 1)
  check('wake phrase alone listens for the request', seen.some((s) => s.state === 'hearing' && s.text === 'Listening…') && /wait here for a while/i.test(last.log))
  check('a spoken stop ends the task', /Stopped/.test(last.log) && last.said.endsWith('Stopped.'))
  if (failed) { for (const s of seen) console.log(s.t, s.key); console.log('clicks on the practice window', JSON.stringify((await ask()).mouse)); console.log('clicks on the pill', JSON.stringify(await js('taps'))) }
  child.kill(); console.log(failed ? failed + ' failed' : 'All passed'); app.exit(failed ? 1 : 0)
}).catch((e) => { console.log('FAIL', e.stack); app.exit(1) })
