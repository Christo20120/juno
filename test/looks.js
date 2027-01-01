// Draws each state of Juno over a made-up desktop, to test/looks/*.png. Never touches the mouse or your screen.
const { app, BrowserWindow, ipcMain, nativeTheme } = require('electron'), fs = require('node:fs'), path = require('node:path')
app.commandLine.appendSwitch('use-fake-device-for-media-stream') // A test tone drives the real waveform code.
app.setPath('userData', path.join(app.getPath('temp'), 'juno-looks'))
const out = path.join(__dirname, 'looks'), sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let ok = true
ipcMain.handle('ready', () => ({ settings: { mode: 'flow', model: 'sonnet', tier: 'default', cursor: 3, notes: '', shortcut: 'Control+Space', spot: 'center', speak: false, handsfree: true }, auth: { ok } }))
ipcMain.handle('record', () => {})
const act = (tool, text, label) => [['doing', { tool, text, label }], ['note', { kind: 'act', text }]]
const work = [['busy', true], ['you', 'Export the March report as a PDF'], ...act('open_app', 'Open the report', 'Opening report…'), ...act('click', 'Open the File menu', 'Opening File…'), ['doing', { tool: 'click', text: 'Choose Export', label: 'Clicking Export…' }]]
const states = {
  'a-idle': [], 'b-voice-acting': [['mic', true], ...work], 'c-confirm': [...work, ['approval', { tool: 'click', args: {}, app: 'Reports', why: 'Replace the existing March.pdf', consequential: true }]],
  'a2-waiting': [['mic', true]], 'a3-hearing': [['mic', true], ['voice', { awake: true, text: 'Open Notepad and start a shopping' }]], 'd-settings': ['#tune'], 'e-paused': [...work, ['approval', { paused: 'moved' }]], 'f-typing': ['type'], 'g-activity': [...work, '#fold'],
  'h-done': [...work, ['note', { kind: 'act' }], ['say', 'The report is saved as **March.pdf** in Documents.'], ['busy', false], ['done', {}]], 'i-signin': 'signin'
}
const DESK = `(()=>{const c=document.createElement('canvas');c.width=568;c.height=600;const g=c.getContext('2d');const d=matchMedia('(prefers-color-scheme: dark)').matches;
g.fillStyle=d?'#26323a':'#c9d6dc';g.fillRect(0,0,568,600);g.fillStyle=d?'#4a6a58':'#8fb59c';g.beginPath();g.arc(470,40,150,0,7);g.fill();g.fillStyle=d?'#8a5a3a':'#e2b48c';g.fillRect(40,0,170,110);
g.fillStyle=d?'#1b1d22':'#fff';g.fillRect(30,130,532,440);g.fillStyle=d?'#8d929c':'#555';g.font='14px Segoe UI';for(let i=0;i<14;i++)g.fillText('Quarterly figures, line '+(i+1)+'  ............  '+(i*317+120),60,170+i*28);return c.toDataURL('image/jpeg',.9)})()`
app.whenReady().then(async () => {
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true })
  const w = new BrowserWindow({ width: 568, height: 600, show: false, frame: false, webPreferences: { preload: path.join(__dirname, '../src/preload.js'), sandbox: true, offscreen: true } })
  w.webContents.on('console-message', (e) => console.log('console:', e.message))
  const js = (s) => w.webContents.executeJavaScript(s, true)
  const shots = {}
  for (const theme of ['dark', 'light']) {
    nativeTheme.themeSource = theme
    for (const [name, list] of Object.entries(states)) {
      ok = list !== 'signin'
      await w.loadFile(path.join(__dirname, '../ui/bar.html')); await sleep(60)
      const desk = await js(DESK)
      await w.webContents.insertCSS(`html{background:url(${desk}) 0 0 no-repeat!important}`)
      w.webContents.send('juno', { type: 'glass', data: desk.split(',')[1] })
      for (const m of ok ? list : []) {
        if (m === 'type') { await js(`(()=>{const t=document.getElementById('text');t.focus();t.value='Find the three newest invoices in Downloads, rename them by date and supplier, then put them in the 2027 folder';t.dispatchEvent(new Event('input'))})()`); continue }
        if (typeof m === 'string') { await sleep(60); await js(`document.querySelector('${m}').click()`); continue }
        w.webContents.send('juno', { type: m[0], data: m[1] })
      }
      await sleep(480)
      if (name.startsWith('b')) for (let i = 0; i < 60; i++) { if (await js(`[...document.querySelectorAll('#mic i')].some(e=>new DOMMatrix(getComputedStyle(e).transform).d>.45)`)) break; await sleep(30) }
      const info = await js(`(()=>{const r=document.getElementById('dock').getBoundingClientRect(),q=document.getElementById('ask').getBoundingClientRect();const cut=[...document.querySelectorAll('.glass button,.glass label,.title,.sub')].filter(e=>e.offsetParent&&(e.getBoundingClientRect().right>innerWidth-24||e.scrollWidth>e.clientWidth+1)).map(e=>e.id||e.className||e.textContent);return [Math.round(r.width),Math.round(r.height),'row '+Math.round(q.height),cut.join()||'ok'].join(' ')})()`)
      console.log(theme, name, info)
      ;(shots[theme] ||= {})[name] = (await w.webContents.capturePage()).toPNG().toString('base64')
    }
  }
  const o = new BrowserWindow({ width: 900, height: 300, show: false, frame: false, webPreferences: { preload: path.join(__dirname, '../src/preload.js'), sandbox: true, offscreen: true } })
  const ring = async (bg, data) => { await o.loadFile(path.join(__dirname, '../ui/overlay.html')); await o.webContents.insertCSS(`html{background:${bg}!important}`); o.webContents.send('juno', { type: 'ring', data }); await sleep(500); return (await o.webContents.capturePage()).toPNG().toString('base64') }
  const over = [await ring('#fff', { x: 200, y: 90, label: 'Clicking Export' }), await ring('#1b1d22', { x: 420, y: 150, w: 260, h: 90, label: 'Display brightness' }), await ring('#dfe5e8', { x: 120, y: 80, x2: 500, y2: 200, label: 'Moving the file' })]
  const c = new BrowserWindow({ width: 1200, height: 900, show: false, webPreferences: { offscreen: true } })
  const sheet = async (file, imgs, width) => {
    const f = path.join(out, 'sheet.html')
    fs.writeFileSync(f, `<body style="margin:0;background:#808080;display:flex;flex-wrap:wrap;gap:8px">${imgs.map(([s, h]) => `<div style="width:${width}px;height:${h}px;overflow:hidden"><img src="data:image/png;base64,${s}" style="width:${width}px"></div>`).join('')}`)
    await c.loadFile(f); await sleep(200); fs.writeFileSync(path.join(out, file), (await c.webContents.capturePage()).toPNG()); fs.rmSync(f)
  }
  for (const t in shots) {
    const s = shots[t]
    await sheet(`${t}-main.png`, [[s['a2-waiting'], 130], [s['a3-hearing'], 130], [s['c-confirm'], 560], [s['d-settings'], 568]], 588)
    await sheet(`${t}-more.png`, [[s['e-paused'], 200], [s['f-typing'], 200], [s['g-activity'], 280], [s['h-done'], 280], [s['i-signin'], 200]], 588)
  }
  await sheet('overlay.png', over.map((s) => [s, 290]), 880)
  app.exit(0)
})
