// Runs Juno for real against a practice window, with a stand-in for Claude.
// Moves the mouse for a few seconds. Uses no Claude usage.
const { spawn } = require('node:child_process'), os = require('node:os'), fs = require('node:fs'), path = require('node:path')
const env = { ...process.env, JUNO_DATA: fs.mkdtempSync(path.join(os.tmpdir(), 'juno-test-')), JUNO_FAKE_CLAUDE: path.join(__dirname, 'fake-claude.js') }
delete env.ELECTRON_RUN_AS_NODE
const script = process.argv[2] || 'e2e.js' // Or handsfree.js, which listens to a made-up recording instead of the microphone.
fs.writeFileSync(path.join(env.JUNO_DATA, 'settings.json'), JSON.stringify({ mode: 'flow', handsfree: script !== 'e2e.js' }))
const c = spawn(require('electron'), [path.join(__dirname, script)], { env, stdio: 'inherit' })
const t = setTimeout(() => { console.log('FAIL timed out'); c.kill() }, 80000)
c.on('exit', (code) => { clearTimeout(t); process.exit(code === 0 ? 0 : 1) })
