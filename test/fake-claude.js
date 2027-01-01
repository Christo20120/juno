// Stands in for Claude in tests: speaks the same protocol and calls the real desktop tools.
const fs = require('node:fs'), readline = require('node:readline')
const { url, headers } = JSON.parse(fs.readFileSync(process.argv[2])).mcpServers.desk
const out = (m) => process.stdout.write(JSON.stringify(m) + '\n')
let turn = 0, n = 0, halt = false
const rpc = async (method, params) => (await (await fetch(url, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++n, method, params }) })).json()).result
const say = (text) => out({ type: 'assistant', message: { content: [{ type: 'text', text }] } })
out({ type: 'system', subtype: 'init', apiKeySource: 'none', mcp_servers: [{ name: 'desk', status: 'connected' }] })
readline.createInterface({ input: process.stdin }).on('line', async (line) => {
  const m = JSON.parse(line)
  if (m.type === 'control_request') { halt = true; return out({ type: 'result', subtype: 'error_during_execution', is_error: true }) }
  halt = false
  const said = m.message.content[0].text.split('\n\n(')[0]
  // Spoken requests are plain words, so the test supplies the steps in order.
  const plan = said[0] === '{' ? JSON.parse(said) : JSON.parse(fs.readFileSync(process.env.JUNO_VOICE_PLAN))[turn++]
  const errors = []
  const look = await rpc('tools/call', { name: 'look', arguments: {} })
  const [, w, h] = look.content[0].text.match(/(\d+)x(\d+)/)
  for (const s of plan.steps) {
    if (halt) return
    const a = { why: s.name, consequential: false, ...s.args }
    for (const k of ['x', 'x2']) if (a[k] !== undefined) a[k] = Math.round(a[k] * w / plan.width)
    for (const k of ['y', 'y2']) if (a[k] !== undefined) a[k] = Math.round(a[k] * h / plan.height)
    const r = await rpc('tools/call', { name: s.name, arguments: a })
    if (r.isError) errors.push(r.content[0].text)
  }
  if (halt) return
  say('errors=' + JSON.stringify(errors))
  out({ type: 'result', subtype: 'success', is_error: false, result: 'ok' })
})
