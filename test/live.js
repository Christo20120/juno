// Checks the running Juno window: click-through, dragging, snapping and the shortcut. Moves the mouse for a few seconds.
// Usage: node test/live.js <main process id>
const { Helper } = require('../src/helper'), { execFileSync } = require('node:child_process')
const pid = Number(process.argv[2]), h = new Helper(), sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const PS = `Add-Type 'using System;using System.Runtime.InteropServices;public class W{[StructLayout(LayoutKind.Sequential)]public struct R{public int L,T,Rt,B;}[DllImport("user32.dll")]public static extern bool GetWindowRect(IntPtr h,out R r);[DllImport("user32.dll")]public static extern IntPtr FindWindow(string c,string t);[DllImport("user32.dll")]public static extern bool IsWindowVisible(IntPtr h);[DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);}';$h=[W]::FindWindow([NullString]::Value,'Juno');$r=New-Object W+R;$o=[uint32]0;[void][W]::GetWindowThreadProcessId($h,[ref]$o);[void][W]::GetWindowRect($h,[ref]$r);"$($r.L) $($r.T) $($r.Rt) $([W]::IsWindowVisible($h) -and $o -eq ${pid})"`
const rect = () => { const [l, t, r, v] = execFileSync('powershell.exe', ['-NoProfile', '-Command', PS], { windowsHide: true }).toString().trim().split(' '); return { l: +l, t: +t, r: +r, visible: v === 'True' } }
let bad = 0
const check = (n, ok, x = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : x) }
;(async () => {
  const sw = (await h.call('info')).width
  let b = rect()
  // Never move the mouse unless the right window is really there.
  if (!pid || !b.visible || b.r - b.l < 300) { console.log('Juno is not open, so nothing was touched'); h.close(); process.exit(1) }
  const mid = (b.l + b.r) / 2
  check('opens top centre', Math.abs(mid - sw / 2) < 3 && b.t < 5, JSON.stringify(b))
  await h.call('move', { x: Math.round(mid), y: b.t + 300 }); await sleep(250)
  check('empty space lets clicks through', (await h.call('at', { x: Math.round(mid), y: b.t + 300 })).pid !== pid)
  await h.call('move', { x: Math.round(mid), y: b.t + 36 }); await sleep(250)
  check('pill takes clicks', (await h.call('at', { x: Math.round(mid), y: b.t + 36 })).pid === pid)
  if (bad) { console.log('stopping before any drag'); h.close(); process.exit(1) }
  await h.call('drag', { x: Math.round(mid), y: b.t + 36, x2: sw - 250, y2: b.t + 120 }); await sleep(900)
  b = rect(); check('snaps to top right', Math.abs(b.r - sw) < 3 && b.t < 5, JSON.stringify(b))
  if (bad) { h.close(); process.exit(1) }
  await h.call('drag', { x: sw - 200, y: b.t + 36, x2: Math.round(sw / 2), y2: b.t + 60 }); await sleep(900)
  b = rect(); check('snaps back to centre', Math.abs((b.l + b.r) / 2 - sw / 2) < 3, JSON.stringify(b))
  await h.call('keys', { keys: 'ctrl+space' }); await sleep(400); const hidden = !rect().visible
  await h.call('keys', { keys: 'ctrl+space' }); await sleep(400)
  check('shortcut hides and shows', hidden && rect().visible)
  h.close(); process.exit(bad ? 1 : 0)
})()
