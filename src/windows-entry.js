// Start menu and startup shortcuts, so Windows treats Juno as an app that can be pinned and started at sign-in.
const { app, shell } = require('electron'), fs = require('node:fs'), path = require('node:path')
const ID = 'local.juno', ROOT = path.join(__dirname, '..'), ICON = path.join(ROOT, 'ui', 'icon.ico')
const menu = () => path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs')
const startFile = () => path.join(menu(), 'Startup', 'Juno.lnk')
const write = (file, args) => shell.writeShortcutLink(file, 'create', { target: process.execPath, args, cwd: ROOT, icon: ICON, iconIndex: 0, appUserModelId: ID, description: 'Juno' })

const startsWithWindows = () => fs.existsSync(startFile())
function startWithWindows(on) { if (on) return write(startFile(), `"${ROOT}" --background`); fs.rmSync(startFile(), { force: true }); return true }
const install = () => write(path.join(menu(), 'Juno.lnk'), `"${ROOT}"`) && startWithWindows(true)
// What a taskbar pin made from the running window should open.
const pin = (w) => w.setAppDetails({ appId: ID, appIconPath: ICON, appIconIndex: 0, relaunchCommand: `"${process.execPath}" "${ROOT}"`, relaunchDisplayName: 'Juno' })

module.exports = { ID, install, pin, startsWithWindows, startWithWindows }
