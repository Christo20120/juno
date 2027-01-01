const { app, BrowserWindow, screen, ipcMain } = require('electron'), { spawn } = require('node:child_process'), path = require('node:path')
require('../src/main.js')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let failed = 0
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${ok ? '' : extra}`) }
app.whenReady().then(async () => {
  console.log('started')
  await sleep(3000)
  const bar = BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Juno')
  // The practice window has to belong to a different process, as real apps do.
  const port = 20000 + Math.floor(Math.random() * 20000)
  const child = spawn(process.execPath, [path.join(__dirname, 'practice.js')], { stdio: 'ignore', env: { ...process.env, JUNO_PRACTICE: path.join(process.env.JUNO_DATA, 'practice'), JUNO_PORT: String(port) } })
  app.on('will-quit', () => child.kill())
  const ask = async () => (await fetch(`http://127.0.0.1:${port}`)).json()
  let p
  for (let i = 0; i < 40 && !p; i++) { await sleep(250); p = await ask().catch(() => null) }
  check('practice window opened', !!p)
  if (!p) return app.exit(1)
  await sleep(500)
  const dsp = screen.getPrimaryDisplay(), k = dsp.scaleFactor
  const at = (x, y) => ({ x: (p.x + x) * k, y: (p.y + y) * k })
  const js = (s) => bar.webContents.executeJavaScript(s)
  const mode = (m) => js(`(()=>{document.querySelector('input[name=mode][value=${m}]').click()})()`)
  const go = (steps) => js(`window.juno.tell('send', ${JSON.stringify(JSON.stringify({ width: dsp.size.width * k, height: dsp.size.height * k, steps }))})`)
  const idle = async () => { for (let i = 0; i < 80; i++) { await sleep(150); if (await js(`document.getElementById('stop').hidden`)) return } }
  const log = () => js(`document.getElementById('log').innerText`)

  // 1. Every kind of input, in the mode that does not ask for harmless steps.
  await mode('flow'); await sleep(200)
  await go([
    { name: 'click', args: at(90, 50) },
    { name: 'click', args: at(200, 115) },
    { name: 'type_text', args: { text: 'Ahoy, café 42!' } },
    { name: 'press_keys', args: { keys: 'shift+home' } },
    { name: 'press_keys', args: { keys: 'escape' } },
    { name: 'scroll', args: { ...at(200, 220), direction: 'down', amount: 3 } },
    { name: 'drag', args: { ...at(60, 340), x2: at(300, 0).x, y2: at(0, 340).y } }
  ])
  await sleep(1000); await idle()
  let s = await ask()
  check('click', s.clicks === 1, JSON.stringify(s))
  check('typing, accents included', s.value === 'Ahoy, café 42!', JSON.stringify(s))
  check('key combination', s.selected === 'Ahoy, café 42!', s.selected)
  check('Escape reaches the app without stopping the task', s.keys.includes('Escape') && !(await log()).includes('Stopped'), JSON.stringify(s.keys) + (await log()).slice(-200))
  check('scroll', s.scroll > 0)
  check('drag', Math.abs(s.drag - 300) < 4, String(s.drag))
  check('no tool errors', (await log()).includes('errors=[]'), (await log()).slice(-300))

  // 2. Ask mode: nothing happens until allowed, and "Don't" is respected.
  await mode('ask'); await sleep(200)
  await go([{ name: 'click', args: at(90, 50) }])
  await sleep(2000)
  check('asks first', !(await js(`document.getElementById('approval').hidden`)) && (await ask()).clicks === 1)
  await js(`document.getElementById('no').click()`); await idle()
  check('refusal respected', (await ask()).clicks === 1)
  await go([{ name: 'click', args: at(90, 50) }])
  await sleep(2000); await js(`document.getElementById('yes').click()`); await idle()
  s = await ask()
  check('approval works', s.clicks === 2, JSON.stringify(s) + (await log()).slice(-300))

  // 3. A step marked consequential always asks. Guide only never acts.
  await mode('flow'); await sleep(200)
  await go([{ name: 'click', args: { ...at(90, 50), consequential: true } }])
  await sleep(2000)
  check('consequential step asks', !(await js(`document.getElementById('approval').hidden`)))
  await js(`document.getElementById('stop').click()`); await idle()
  check('stop cancels it', (await ask()).clicks === 2 && (await log()).includes('Stopped'))
  await mode('guide'); await sleep(200)
  await go([{ name: 'click', args: at(90, 50) }, { name: 'point_at', args: { ...at(90, 50), label: 'Press' } }])
  await sleep(1500); await idle()
  check('guide only never clicks', (await ask()).clicks === 2)

  // 4. Taking the mouse pauses it. Esc pauses, and Esc again stops.
  const { Helper } = require('../src/helper'), hand = new Helper()
  const tray = () => js(`document.getElementById('approval').hidden ? '' : document.getElementById('what').textContent`)
  await mode('flow'); await sleep(200)
  await go([{ name: 'click', args: at(90, 50) }, { name: 'wait', args: { seconds: 2 } }, { name: 'click', args: at(90, 50) }])
  await sleep(2600); await hand.call('move', at(300, 400)); await sleep(2200)
  check('taking the mouse pauses', (await tray()) === 'You moved the mouse' && (await ask()).clicks === 3, await tray() + JSON.stringify((await ask()).mouse.slice(-8)) + (await log()).slice(-300))
  await js(`document.getElementById('yes').click()`); await idle()
  check('resume rechecks the screen before acting', (await ask()).clicks === 3)
  await go([{ name: 'wait', args: { seconds: 2 } }, { name: 'click', args: at(90, 50) }])
  await sleep(900); await hand.call('keys', { keys: 'escape' }); await sleep(2000)
  check('Esc pauses', (await tray()) === 'Paused', await tray())
  await hand.call('keys', { keys: 'escape' }); await idle()
  check('Esc twice stops', (await ask()).clicks === 3)
  hand.close()

  const fs = require('node:fs')
  if (process.env.JUNO_SNAP) fs.writeFileSync(process.env.JUNO_SNAP, (await bar.webContents.capturePage()).toPNG())
  child.kill()
  console.log(failed ? `${failed} failed` : 'All passed')
  app.exit(failed ? 1 : 0)
}).catch((e) => { console.log('FAIL', e.stack); app.exit(1) })
