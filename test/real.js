// One small real task with the real Claude, in a full-screen practice window. Uses a little of your plan's usage.
// Run: node test/real.js
if (!process.versions.electron) {
  const { spawn } = require('node:child_process'), os = require('node:os'), fs = require('node:fs'), path = require('node:path')
  const env = { ...process.env, JUNO_DATA: fs.mkdtempSync(path.join(os.tmpdir(), 'juno-real-')) }
  fs.writeFileSync(path.join(env.JUNO_DATA, 'settings.json'), '{"handsfree":false}') // Leaves the microphone alone.
  delete env.ELECTRON_RUN_AS_NODE; delete env.JUNO_FAKE_CLAUDE
  const c = spawn(require('electron'), [__filename], { env, stdio: 'inherit' })
  const t = setTimeout(() => { console.log('FAIL timed out'); c.kill() }, 85000)
  c.on('exit', (code) => { clearTimeout(t); process.exit(code === 0 ? 0 : 1) })
} else {
  const { app, BrowserWindow } = require('electron'), { spawn } = require('node:child_process'), path = require('node:path')
  require('../src/main.js')
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  app.whenReady().then(async () => {
    const port = 20000 + Math.floor(Math.random() * 20000)
    const child = spawn(process.execPath, [path.join(__dirname, 'practice.js')], { stdio: 'ignore', env: { ...process.env, JUNO_FULL: '1', JUNO_PRACTICE: path.join(process.env.JUNO_DATA, 'practice'), JUNO_PORT: String(port) } })
    app.on('will-quit', () => child.kill())
    const ask = async () => (await fetch(`http://127.0.0.1:${port}`)).json()
    let p
    for (let i = 0; i < 40 && !p; i++) { await sleep(250); p = await ask().catch(() => null) }
    if (!p || !p.full) { console.log('FAIL practice window does not cover the screen, so nothing was sent'); return app.exit(1) }
    await sleep(1500)
    const bar = BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Juno')
    const js = (s) => bar.webContents.executeJavaScript(s)
    await js(`(()=>{document.querySelector('input[name=mode][value=flow]').click()})()`)
    const start = Date.now()
    await js(`window.juno.tell('send', 'Click the Press button once. Then type "hello from Juno" in the text box. Do not press Enter.')`)
    await sleep(4000)
    while (!(await js(`document.getElementById('stop').hidden`))) await sleep(300)
    const s = await ask()
    console.log(await js(`document.getElementById('log').innerText`))
    console.log(`Sign-in prompt showing: ${!(await js(`document.getElementById('signin').hidden`))}`)
    const ok = s.clicks === 1 && s.value === 'hello from Juno'
    console.log(`${ok ? 'PASS' : 'FAIL'} clicks=${s.clicks} value="${s.value}" in ${Math.round((Date.now() - start) / 1000)}s`)
    app.exit(ok ? 0 : 1)
  }).catch((e) => { console.log('FAIL', e.stack); app.exit(1) })
}
