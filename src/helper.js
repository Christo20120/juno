// Starts the native helper and turns its line protocol into promises.
const { spawn, execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const readline = require('node:readline')

const dir = path.join(__dirname, '..', 'native')
const exe = path.join(dir, 'DeskHelper.exe')
const source = path.join(dir, 'DeskHelper.cs')

function build() {
  if (fs.existsSync(exe) && fs.statSync(exe).mtimeMs >= fs.statSync(source).mtimeMs) return
  const csc = path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe')
  execFileSync(csc, ['-nologo', '-optimize+', `-out:${exe}`, '-r:System.Web.Extensions.dll', '-r:System.Drawing.dll', source], { windowsHide: true })
}

class Helper {
  constructor() {
    build()
    this.next = 1
    this.waiting = new Map()
    this.child = spawn(exe, [], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] })
    const fail = () => {
      this.dead = true
      for (const { reject } of this.waiting.values()) reject(new Error('The desktop helper stopped. Restart Juno.'))
      this.waiting.clear()
    }
    this.child.on('exit', fail)
    this.child.on('error', fail)
    this.child.stdin.on('error', () => {})
    readline.createInterface({ input: this.child.stdout }).on('line', (line) => {
      const reply = JSON.parse(line)
      const job = this.waiting.get(reply.id)
      if (!job) return
      this.waiting.delete(reply.id)
      reply.ok ? job.resolve(reply) : job.reject(new Error(reply.error))
    })
  }
  call(op, args = {}) {
    if (this.dead) return Promise.reject(new Error('The desktop helper stopped. Restart Juno.'))
    const id = this.next++
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject })
      this.child.stdin.write(JSON.stringify({ ...args, id, op }) + '\n')
    })
  }
  close() { this.child.kill() }
}
module.exports = { Helper }
