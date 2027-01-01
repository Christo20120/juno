// Decides what Juno must refuse, and when it must ask the person first.
const BLOCKED = /^(1password|bitwarden|keepass|keepassxc|lastpass|dashlane|protonpass|credentialuibroker|consent|logonui|securityhealthui)/i
const SHELLS = /^(windowsterminal|openconsole|conhost|cmd|powershell|pwsh|wsl|mintty|regedit|mmc)$/i

const blocked = (win) => BLOCKED.test(win.process || '')

// mode: 'ask' (every step) | 'flow' (only steps that matter) | 'never' (acts without asking) | 'guide' (never acts)
function needsApproval(mode, tool, args, win, trusted) {
  if (mode === 'never') return false
  const keys = String(args.keys || '').toLowerCase().replace(/\s/g, '')
  const always = SHELLS.test(win.process || '') || tool === 'open_app' || /(^|\+)win(\+|$)/.test(keys) || keys === 'alt+f4'
  if (always) return true
  if (tool === 'scroll' || tool === 'move') return false
  if (args.consequential) return true
  if (mode === 'ask') return !trusted
  return /(^|\+)(enter|return|delete|del)$/.test(keys) || (tool === 'type_text' && (args.enter || /\n/.test(args.text || '')))
}
module.exports = { blocked, needsApproval }
