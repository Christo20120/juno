// Turns microphone audio into words, entirely on this PC. Runs in its own process so the pill never stutters.
const path = require('node:path'), fs = require('node:fs')
const MODEL = path.join(__dirname, '..', 'models', 'speech')
const have = () => ['encoder.int8.onnx', 'decoder.onnx', 'joiner.int8.onnx', 'tokens.txt'].every((f) => fs.existsSync(path.join(MODEL, f)))

// Returns { feed(samples), reset() }. heard(text, final) fires when the words change, and once more when the person pauses.
function recognizer(heard) {
  const { OnlineRecognizer } = require('sherpa-onnx-node')
  const f = (n) => path.join(MODEL, n)
  const r = new OnlineRecognizer({
    featConfig: { sampleRate: 16000, featureDim: 80 },
    modelConfig: { transducer: { encoder: f('encoder.int8.onnx'), decoder: f('decoder.onnx'), joiner: f('joiner.int8.onnx') }, tokens: f('tokens.txt'), numThreads: 1, provider: 'cpu', debug: 0 },
    decodingMethod: 'greedy_search', enableEndpoint: true, rule1MinTrailingSilence: 2.4, rule2MinTrailingSilence: 0.6, rule3MinUtteranceLength: 30
  })
  const s = r.createStream()
  let last = ''
  return {
    feed(samples) {
      s.acceptWaveform({ samples, sampleRate: 16000 })
      while (r.isReady(s)) r.decode(s)
      const text = r.getResult(s).text.trim()
      if (r.isEndpoint(s)) { r.reset(s); last = ''; if (text) heard(text, true) } else if (text !== last) { last = text; heard(text, false) }
    },
    reset() { r.reset(s); last = '' }
  }
}

if (process.parentPort) {
  const say = (m) => process.parentPort.postMessage(m)
  let ears
  try { ears = recognizer((text, final) => say({ text, final })); say({ ready: true }) } catch (e) { say({ error: e.message }) }
  process.parentPort.on('message', ({ data }) => { if (!ears) return; if (data === 'reset') ears.reset(); else ears.feed(data) })
}

module.exports = { recognizer, have }
