// Juno's voice, made entirely on this PC. Runs in its own process, one sentence at a time, so it starts quickly and stops at once.
const path = require('node:path'), fs = require('node:fs')
const DIR = path.join(__dirname, '..', 'models', 'voice'), f = (n) => path.join(DIR, n)
const haveVoice = () => ['model.onnx', 'voices.bin', 'tokens.txt', 'lexicon-us-en.txt', 'lexicon-more.txt'].every((n) => fs.existsSync(f(n)))
const LISTS = ['lexicon-us-en.txt', 'lexicon-more.txt']
const SPEAKER = 3 // "Heart"

// The voice silently skips words it does not know, so every word is turned into ones it does.
const SAY = { capcut: 'cap cut', github: 'git hub', whatsapp: 'whats app', tiktok: 'tick tock', onedrive: 'one drive', onenote: 'one note', powerpoint: 'power point', fortnite: 'fort night', ok: 'okay', vs: 'V S', app: 'app', apps: 'apps' }
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ')
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
function number(n) {
  if (n < 20) return ONES[n]
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : '')
  if (n < 1000) return ONES[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' ' + number(n % 100) : '')
  for (const [size, name] of [[1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']]) if (n >= size) return number(Math.floor(n / size)) + ' ' + name + (n % size ? ' ' + number(n % size) : '')
}
const digits = (s) => [...s].map((d) => ONES[+d]).join(' ')
const whole = (s) => s.length > 9 || /^0\d/.test(s) ? digits(s) : /^(19|20)[1-9]\d$/.test(s) ? number(+s.slice(0, 2)) + ' ' + (s[2] === '0' ? 'oh ' + ONES[+s[3]] : number(+s.slice(2))) : number(+s)
const LETTER = { a: 'eh', w: 'double you' }

function speakable(text, known) {
  const spell = (w) => [...w.toUpperCase()].map((c) => /\d/.test(c) ? ONES[+c] : c).join(' ')
  const pieces = (w) => { // "livestream" becomes "live stream".
    if (!w) return []
    for (let n = w.length; n >= 3; n--) if (known.has(w.slice(0, n))) { const rest = pieces(w.slice(n)); if (rest) return [w.slice(0, n), ...rest] }
    return null
  }
  const word = (w) => {
    const low = w.toLowerCase()
    if (Object.hasOwn(SAY, low)) return SAY[low]
    if (/^[A-Z]{2,5}$/.test(w) && !(w.length > 3 && known.has(low))) return spell(w)
    if (known.has(low)) return w
    const camel = w.split(/(?<=[a-z])(?=[A-Z])/)
    if (camel.length > 1) return camel.map(word).join(' ')
    if (/'s$/.test(low)) return word(w.slice(0, -2)) + 's'
    return (pieces(low) || [spell(w)]).join(' ')
  }
  return text.replace(/[’‘]/g, "'").replace(/[*`#_~|<>{}\[\]\\]/g, ' ').replace(/https?:\/\/(?:www\.)?([^\s/]+)\S*/g, '$1')
    .replace(/(\d),(?=\d{3}\b)/g, '$1').replace(/\$(\d+)\.(\d\d)\b/g, '$1 dollars $2').replace(/\$(\d+)/g, '$1 dollars').replace(/%/g, ' percent ').replace(/&/g, ' and ').replace(/\+/g, ' plus ').replace(/@/g, ' at ')
    .replace(/\b(\d{1,2}):00\b/g, "$1 o'clock").replace(/\b(\d{1,2}):0(\d)\b/g, '$1 oh $2').replace(/\b(\d{1,2}):(\d\d)\b/g, '$1 $2')
    .replace(/(\d+)\.(\d+)/g, (_, a, b) => whole(a) + ' point ' + digits(b)).replace(/\d+/g, (d) => ' ' + whole(d) + ' ')
    .replace(/(\w)\.(?=\w)/g, '$1 dot ').replace(/[\/\-–—]+/g, (m) => /[–—]/.test(m) ? ', ' : ' ')
    .replace(/[\p{L}']+/gu, word).replace(/\s+([.,!?;:])/g, '$1').replace(/\s+/g, ' ').trim()
}

// The first piece is kept short, because that is the wait the person notices.
function sentences(text) {
  const out = text.split(/(?<=[.!?:;])\s+|\n+/).map((s) => s.trim()).filter(Boolean)
  const m = out[0] && out[0].length > 60 && /^(.{15,70}?,)\s+(.+)$/.exec(out[0])
  if (m) out.splice(0, 1, m[1], m[2])
  return out
}

function voice() {
  const { OfflineTts } = require('sherpa-onnx-node')
  const tts = new OfflineTts({ model: { kokoro: { model: f('model.onnx'), voices: f('voices.bin'), tokens: f('tokens.txt'), lexicon: LISTS.map(f).join(','), lengthScale: 1 }, numThreads: 6, provider: 'cpu', debug: 0 }, maxNumSentences: 1 })
  const known = new Set(LISTS.flatMap((n) => fs.readFileSync(f(n), 'utf8').split('\n')).map((l) => l.slice(0, l.indexOf(' ')).toLowerCase()))
  return { known, rate: tts.sampleRate, make: (s) => tts.generate({ text: speakable(s, known), sid: SPEAKER, speed: 1.05, enableExternalBuffer: false }).samples }
}

if (process.parentPort) {
  const say = (m) => process.parentPort.postMessage(m)
  let v, now = 0
  try { v = voice(); v.make('Ready.'); say({ ready: true }) } catch (e) { say({ error: e.message }) }
  process.parentPort.on('message', async ({ data }) => {
    now = data.id
    if (!v || !data.text) return
    const list = sentences(data.text)
    for (const [i, s] of list.entries()) {
      await new Promise((r) => setImmediate(r)) // Lets a newer request or a hush in.
      if (now !== data.id) return
      try { say({ id: data.id, samples: v.make(s), rate: v.rate, last: i === list.length - 1 }) } catch { say({ id: data.id, samples: new Float32Array(1), rate: v.rate, last: i === list.length - 1 }) }
    }
  })
}
module.exports = { haveVoice, voice, speakable, sentences }
