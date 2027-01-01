// Checks that the real Claude Code can connect to Juno's tools. Works without signing in; sends no screenshot.
const { spawn } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path')
const { startMcp } = require('../src/mcp'), { cleanEnv, findClaude } = require('../src/brain')
;(async () => {
  const mcp = await startMcp({ call: async () => [{ type: 'text', text: 'test' }] })
  const denied = await fetch(mcp.url, { method: 'POST', body: '{}' })
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'juno-')), 'm.json')
  fs.writeFileSync(f, JSON.stringify({ mcpServers: { desk: { type: 'http', url: mcp.url, headers: { Authorization: `Bearer ${mcp.token}` } } } }))
  const p = spawn(findClaude(), ['-p', 'hi', '--output-format', 'stream-json', '--verbose', '--tools', '', '--strict-mcp-config', '--mcp-config', f, '--setting-sources', '', '--no-session-persistence', '--model', 'haiku'], { env: cleanEnv(), stdio: ['ignore', 'pipe', 'ignore'] })
  let out = ''
  p.stdout.on('data', (d) => {
    out += d
    const line = out.split('\n').find((l) => l.includes('"subtype":"init"'))
    if (!line || !out.includes('\n')) return
    try {
      const m = JSON.parse(line)
      console.log('without token:', denied.status, '| servers:', JSON.stringify(m.mcp_servers), '| tools:', m.tools.join(' '), '| key:', m.apiKeySource)
      p.kill(); mcp.close(); process.exit(0)
    } catch {}
  })
  setTimeout(() => { console.log('timed out', out.slice(0, 500)); p.kill(); process.exit(1) }, 40000)
})()
