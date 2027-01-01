// Juno's voice inside the real app, muted, and being cut off. Never touches the mouse.
const { app, BrowserWindow, ipcMain } = require('electron')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
app.commandLine.appendSwitch('use-fake-device-for-media-stream')
process.argv.push('--background')
require('../src/main.js')
const log = []; ipcMain.on('speaking', (_e, on) => log.push([Date.now(), !!on]))
let failed = 0; const check = (n, ok, x = '') => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', n, x) }
process.on('uncaughtException', (e) => { console.log('FAIL', e.stack); app.exit(1) })
app.whenReady().then(async () => {
  let bar; while (!(bar = BrowserWindow.getAllWindows().find((x) => x.getTitle() === 'Juno'))) await sleep(20)
  bar.webContents.setAudioMuted(true)
  bar.webContents.on('console-message', (e) => console.log('console:', e.message))
  const js = (s) => bar.webContents.executeJavaScript(s), until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return Date.now() - t; await sleep(20) } return -1 }
  const t = await until(() => js('natural').catch(() => false), 25000); check('natural voice ready', t >= 0, t + ' ms')
  await js(`speak('I saved the report in Documents. Would you like me to open it?')`)
  const first = await until(() => js('queue.length > 0'), 8000); check('starts to speak', first >= 0, first + ' ms')
  check('sound is playing', await js(`out.state === 'running'`))
  const end = await until(() => log.length > 1 && !log.at(-1)[1], 12000); check('finishes and listens again', end > 1000, end + ' ms')
  await js(`speak('This is a long sentence that will be cut off before it ends. Here is another one. And one more after that.')`)
  await until(() => js('queue.length > 0'), 8000); await sleep(300); bar.webContents.send('ui', { type: 'hush' }); await js('hush()')
  check('goes quiet at once', await js('queue.length === 0')); await sleep(2500); check('and stays quiet', await js('queue.length === 0'))
  console.log(failed ? failed + ' failed' : 'All passed'); app.exit(failed ? 1 : 0)
})
