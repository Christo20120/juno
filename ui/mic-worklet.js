// Hands over microphone audio 25 times a second.
registerProcessor('mic', class extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(640); this.n = 0 }
  process([[ch]]) {
    if (ch) for (const v of ch) { this.buf[this.n++] = v; if (this.n === 640) { this.port.postMessage(this.buf.slice()); this.n = 0 } }
    return true
  }
})
