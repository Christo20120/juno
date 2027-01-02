// Starts Juno hidden, as Windows does, and plays "Hey Juno" into a pretend microphone. Never touches the mouse.
const { app, BrowserWindow, ipcMain } = require('electron'), fs = require('node:fs'), path = require('node:path')
const { readWave, writeWave } = require('sherpa-onnx-node')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), data = process.env.JUNO_DATA
const w = Float32Array.from(readWave(path.join(__dirname, 'voice', 'Zira-01.wav'), false).samples), all = new Float32Array(16000 * 24)
for (let i = 0; i < all.length; i++) all[i] = (Math.random() * 2 - 1) * 0.0025
const put = (s, at) => s.forEach((x, i) => { all[at * 16000 + i] += x * 0.3 })
put(w, 10); put(w, 20)
if (!process.env.JUNO_TEACH) put(Float32Array.from(readWave(path.join(__dirname, 'voice', 'Zira-04.wav'), false).samples), 14) // "Never mind, Juno."
const wav = path.join(data, 'mic.wav'); writeWave(wav, { samples: all, sampleRate: 16000 })
app.commandLine.appendSwitch('use-fake-device-for-media-stream')
app.commandLine.appendSwitch('use-file-for-fake-audio-capture', wav + '%noloop')
process.argv.push('--background')
require('../src/main.js')
let chunks = 0, loud = 0
ipcMain.on('pcm', (_e, a) => { chunks++; for (const v of a) loud = Math.max(loud, Math.abs(v)) })
process.on('uncaughtException', (e) => { console.log('FAIL', e.stack); app.exit(1) })
app.whenReady().then(async () => {
  let bar
  while (!(bar = BrowserWindow.getAllWindows().find((x) => x.getTitle() === 'Juno'))) await sleep(20)
  bar.webContents.on('console-message', (e) => console.log('console:', e.message))
  const js = (s) => bar.webContents.executeJavaScript(s), t0 = Date.now(), hidden = !bar.isVisible()
  let last = '', woke = false, left = false, back = false, taught = ''
  const teach = !!process.env.JUNO_TEACH // Presses Teach instead, and expects it to count what it hears.
  if (teach) { await sleep(1500); await js(`document.getElementById('teach').click()`) }
  let heardFrom = 0
  while (Date.now() - (heardFrom || t0) < (heardFrom ? 26000 : 40000)) {
    const s = await js(`[document.body.dataset.state,document.getElementById('state').textContent,text.placeholder,voice.on,voice.ctx&&voice.ctx.state].join(' | ')`) + ' | visible ' + bar.isVisible()
    if (s !== last) console.log(((Date.now() - t0) / 1000).toFixed(1), last = s)
    if (s.startsWith('hearing')) { woke = true; if (left && bar.isVisible()) back = true }
    if (woke && !bar.isVisible()) left = true
    taught += s
    if (!heardFrom && chunks) heardFrom = Date.now()
    await sleep(80)
  }
  console.log('audio pieces', chunks, 'loudest', loud.toFixed(3))
  if (teach) { const ok = /1 of 3/.test(taught) && /2 of 3/.test(taught) && /3 of 3/.test(taught); console.log(ok ? 'PASS' : 'FAIL', 'Teach counts each "Hey Juno"'); return app.exit(ok ? 0 : 1) }
  console.log(hidden ? 'PASS' : 'FAIL', 'starts hidden'); console.log(woke ? 'PASS' : 'FAIL', 'wakes and shows itself'); console.log(left ? 'PASS' : 'FAIL', '"Never mind, Juno" hides it'); console.log(back ? 'PASS' : 'FAIL', '"Hey Juno" brings it back'); app.exit(hidden && woke && left && back ? 0 : 1)
})
