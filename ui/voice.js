// Seven bars driven by the microphone's real level, and the audio itself for Juno's own offline recogniser.
window.Voice = class {
  // At rest the bars settle into a still glyph, so it reads as voice rather than a drag handle.
  static REST = [0.25, 0.5, 0.8, 1, 0.65, 0.4, 0.25]
  constructor(button, heard, ended) {
    this.button = button; this.heard = heard; this.ended = ended
    this.bars = [...button.children].map((el) => ({ el, y: 0.25, v: 0 }))
    this.bars.forEach((b, i) => { b.y = Voice.REST[i]; b.el.style.transform = `scaleY(${b.y})` })
    this.calm = matchMedia('(prefers-reduced-motion: reduce)')
  }
  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
    this.stream.getTracks()[0].onended = () => { this.stop(); this.ended() } // Unplugged.
    this.ctx = new AudioContext({ sampleRate: 16000 })
    await this.ctx.audioWorklet.addModule('mic-worklet.js')
    this.an = this.ctx.createAnalyser()
    this.an.fftSize = 256; this.an.smoothingTimeConstant = 0.5
    const from = this.ctx.createMediaStreamSource(this.stream), node = new AudioWorkletNode(this.ctx, 'mic', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' })
    node.port.onmessage = (e) => { if (this.on) this.heard(e.data) }
    from.connect(this.an); from.connect(node)
    this.data = new Uint8Array(this.an.frequencyBinCount)
    this.on = true
    this.#run()
  }
  stop() {
    if (!this.on) return
    this.on = false
    this.stream.getTracks().forEach((t) => t.stop()); this.ctx.close()
  }
  #run() {
    const run = (this.run = (this.run || 0) + 1) // A newer loop replaces an older one.
    let last = performance.now()
    const order = [3, 2, 4, 1, 5, 0, 6] // Low speech bands in the middle, higher ones outward.
    const frame = (now) => {
      if (run !== this.run) return
      let moving = false
      const dt = Math.min(0.032, (now - last) / 1000); last = now
      if (this.on) this.an.getByteFrequencyData(this.data)
      order.forEach((bar, band) => {
        const b = this.bars[bar]
        let level = 0
        if (this.on) { const from = 2 + band * 7; for (let i = from; i < from + 7; i++) level += this.data[i]; level /= 7 * 255 }
        const goal = this.on ? Math.max(0.19, Math.min(1, level * 1.25)) : Voice.REST[bar]
        if (this.calm.matches) { b.y = goal; b.v = 0 }
        else for (let n = 0; n < 2; n++) { b.v += (420 * (goal - b.y) - 34 * b.v) * dt / 2; b.y += b.v * dt / 2 }
        if (Math.abs(b.y - goal) > 0.002 || Math.abs(b.v) > 0.01) moving = true
        b.el.style.transform = `scaleY(${b.y.toFixed(3)})`
      })
      if (this.on || moving) requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  }
}
