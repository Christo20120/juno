// Times one real request on a pretend desktop. Never touches the mouse. Uses a little of your Claude plan.
// Usage: node test/speed.js <model> <effort> <look|sent|fix>
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { execFileSync } = require('node:child_process')
const { Desk } = require('../src/tools'), { startMcp } = require('../src/mcp'), { Brain } = require('../src/brain')
const [, , model = 'sonnet', effort = 'low', how = 'sent'] = process.argv
;(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'juno-speed-'))
  execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'desktop.ps1'), '-Out', dir], { windowsHide: true })
  const pic = [0, 1].map((i) => fs.readFileSync(path.join(dir, `desk${i}.jpg`)).toString('base64'))
  let clicks = 0, saved = 0, t0, hit, where = ''
  const win = { process: 'editor', title: 'Shopping list - Editor', pid: 2, width: 1280, height: 720, cx: 0, cy: 0 }
  const helper = { call: async (c, a) => c === 'shot' ? { width: 1280, height: 720, data: pic[saved] } : c === 'click' ? (clicks++, where = `${a.x},${a.y}`, hit = Date.now() - t0, saved = +(a.x > 330 && a.x < 430 && a.y > 150 && a.y < 184)) : win }
  const log = [], desk = new Desk(helper, { pid: 1, mode: () => 'flow', approve: async () => 'yes', ring() {}, shield() {}, withoutEsc: (f) => f(), stop() {}, fast: () => effort === 'low', note() {}, doing() {} })
  const mcp = await startMcp(desk), brain = new Brain({ mcp, dir: path.join(dir, 's') }), opts = { model, effort, notes: '' }
  brain.on('say', (t) => log.push(t))
  brain.warm(opts); await new Promise((r) => setTimeout(r, 4000))
  t0 = Date.now()
  brain.on('done', (r) => {
    console.log(`${model} ${effort} ${how}: clicked after ${hit ? (hit / 1000).toFixed(1) : '-'} s, finished after ${((Date.now() - t0) / 1000).toFixed(1)} s, ${clicks} click(s), ${saved ? 'correct' : 'WRONG ' + where} ${r.error || ''} "${log.join(' ').slice(0, 90)}"`)
    brain.close(); mcp.close(); process.exit(0)
  })
  if (how === 'fix') { // Changes its mind while Claude is already working.
    brain.send('Click in the middle of the text area.', opts, await desk.view())
    await new Promise((r) => setTimeout(r, 400))
    desk.added('No wait, click the Save button instead.', true)
    return brain.send('No wait, click the Save button instead.', opts)
  }
  brain.send('Click the Save button.', opts, how === 'sent' ? await desk.view() : [])
})()
