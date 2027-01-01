// "Open Notepad" needs no thinking, so it happens at once. Only exact names of installed apps count; anything else goes to Claude.
const { execFile, spawn } = require('node:child_process')
const clean = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const ASK = /^(?:please )?(?:open|launch|start)(?: up)? (?:the |my )?(.+?)(?: app)?(?: please)?$/
const SHELLS = /terminal|powershell|command prompt|registry|bash|cmd|wsl|console/
const apps = new Map()

const load = () => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '[Console]::OutputEncoding = [Text.Encoding]::UTF8; Get-StartApps | ConvertTo-Json -Compress'], { windowsHide: true, maxBuffer: 1e7, timeout: 30000 }, (e, out) => {
  try { for (const a of [JSON.parse(out)].flat()) if (!/^https?:/i.test(a.AppID)) apps.set(clean(a.Name), { name: a.Name, id: a.AppID }) } catch {}
})
function match(text, list = apps) {
  const m = ASK.exec(clean(text))
  return m && !SHELLS.test(m[1]) && list.get(m[1]) || null
}
const open = (app) => spawn('explorer.exe', ['shell:AppsFolder\\' + app.id], { stdio: 'ignore', detached: true }).on('error', () => {}).unref()
module.exports = { load, match, open, apps }
