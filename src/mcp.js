// A tiny MCP server on 127.0.0.1. Only the Claude process we start knows its token.
const http = require('node:http')
const crypto = require('node:crypto')
const { TOOLS } = require('./tools')

function startMcp(desk) {
  const token = crypto.randomBytes(32).toString('hex')
  const server = http.createServer((req, res) => {
    const end = (code, body) => {
      res.writeHead(code, { 'content-type': 'application/json' })
      res.end(body === undefined ? undefined : JSON.stringify(body))
    }
    if (req.headers.authorization !== `Bearer ${token}` || req.headers.origin) return end(403)
    if (req.method !== 'POST') return end(405)
    const parts = []
    let size = 0
    req.on('data', (c) => { size += c.length; if (size > 1e6) req.destroy(); else parts.push(c) })
    req.on('end', async () => {
      let m
      try { m = JSON.parse(Buffer.concat(parts).toString('utf8')) } catch { return end(400) }
      if (m.id === undefined) return end(202)
      const ok = (result) => end(200, { jsonrpc: '2.0', id: m.id, result })
      if (m.method === 'initialize') return ok({ protocolVersion: m.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'desk', version: '0.1.0' } })
      if (m.method === 'ping') return ok({})
      if (m.method === 'tools/list') return ok({ tools: TOOLS })
      if (m.method === 'tools/call') {
        try { return ok({ content: await desk.call(m.params.name, m.params.arguments) }) }
        catch (e) { return ok({ content: [{ type: 'text', text: e.message }], isError: true }) }
      }
      end(200, { jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'Not supported' } })
    })
  })
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ token, url: `http://127.0.0.1:${server.address().port}/mcp`, close: () => server.close() })))
}
module.exports = { startMcp }
