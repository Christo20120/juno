// Is every word spoken, and how soon? The recogniser listens back. Plays nothing aloud.
const { voice, speakable, sentences } = require('../src/speech'), { recognizer } = require('../src/ears')
const v = voice(); v.make('Ready.')
let out = '', failed = 0
const ears = recognizer((t, f) => { if (f) out += t + ' ' })
const norm = (t) => t.toLowerCase().replace(/[^a-z]+/g, '')
for (const [line, want] of [
  ['I saved the report as a PDF in Documents.', /report.*p ?d ?f.*documents/i], ['Opening Spotify.', /opening.*spot/i], ['Roblox is open.', /(ro|blo).*open/i],
  ['Your Gmail has 3 new messages.', /g ?mail.*(three|3).*messages/i], ["I couldn't find it. Which folder is it in?", /couldn't find it.*which folder/i],
  ['It costs $24.99, about 15% less.', /(twenty.?four|24).*(fifteen|15) ?(percent|%)/i], ['The meeting is at 10:30 on Friday.', /(ten thirty|10.?30).*friday/i], ['Replace March.pdf, in Reports. Say allow it, or no.', /replace.*march.*allow it/i]
]) {
  const t = Date.now(); let first = 0; const all = [new Float32Array(4000)]
  for (const s of sentences(line)) { const a = v.make(s); first ||= Date.now() - t; const n = Math.floor(a.length * 16000 / v.rate), r = new Float32Array(n); for (let i = 0; i < n; i++) r[i] = a[Math.floor(i * v.rate / 16000)]; all.push(r) }
  all.push(new Float32Array(40000)); out = ''
  for (const p of all) for (let i = 0; i < p.length; i += 640) ears.feed(p.slice(i, i + 640))
  ears.reset()
  const ok = want.test(out); if (!ok) failed++
  console.log(ok ? 'PASS' : 'FAIL', `starts in ${first} ms`, JSON.stringify(line), 'heard', JSON.stringify(out.trim()), ok ? '' : 'sent ' + speakable(line, v.known))
}
console.log(failed ? failed + ' failed' : 'All passed'); process.exit(failed ? 1 : 0)
