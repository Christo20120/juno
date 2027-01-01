const { app, BrowserWindow, screen } = require('electron'), path = require('node:path'), http = require('node:http')
app.setPath('userData', process.env.JUNO_PRACTICE)
app.whenReady().then(async () => {
  const w = new BrowserWindow({ x: 80, y: 80, width: 560, height: 480, alwaysOnTop: true, kiosk: !!process.env.JUNO_FULL })
  w.removeMenu() // A late menu bar would shift the page after it was measured.
  await w.loadFile(path.join(__dirname, 'practice.html'))
  w.focus()
  // Electron cannot read piped stdin on Windows, so the test asks over local HTTP.
  const server = http.createServer(async (_q, r) => {
    const s = await w.webContents.executeJavaScript(`({...seen,value:i.value,selected:i.value.slice(i.selectionStart,i.selectionEnd),scroll:s.scrollTop})`)
    const b = w.getContentBounds()
    const d = screen.getPrimaryDisplay().bounds
    r.end(JSON.stringify({ ...s, x: b.x, y: b.y, full: b.x <= 0 && b.y <= 0 && b.width >= d.width && b.height >= d.height }))
  })
  server.listen(Number(process.env.JUNO_PORT), '127.0.0.1')
  setTimeout(() => app.quit(), 90000) // Never outlive the test.
})
