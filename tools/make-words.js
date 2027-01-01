// Adds the plurals, past tenses and app names the voice's word list lacks. Run once: node tools/make-words.js
const fs = require('node:fs'), path = require('node:path'), dir = path.join(__dirname, '..', 'models', 'voice')
const has = new Map()
for (const l of fs.readFileSync(path.join(dir, 'lexicon-us-en.txt'), 'utf8').split('\n')) { const i = l.indexOf(' '); if (i > 0) has.set(l.slice(0, i).toLowerCase(), l.slice(i + 1).trim()) }
const out = new Map(Object.entries({ spotify: 's p ˈ ɑ t ɪ f ˌ I', roblox: 'ɹ ˈ O b l ˌ ɑ k s', gmail: 'ʤ ˈ i m ˌ A l', wifi: 'w ˈ I f ˌ I' }))
const add = (w, p) => { if (!has.has(w) && !out.has(w)) out.set(w, p) }
for (const [w, p] of has) {
  if (!/^[a-z]{3,}$/.test(w) || /ss$|(?:ed|ing|ly)$/.test(w)) continue
  const end = p.split(' ').pop(), hiss = 'szʃʒʧʤ'.includes(end), soft = 'ptkfθ'.includes(end)
  const y = /[^aeiou]y$/.test(w), e = /e$/.test(w), stem = y ? w.slice(0, -1) + 'i' : w
  if (!/s$/.test(w)) add(y ? stem + 'es' : hiss && !e ? w + 'es' : w + 's', p + (hiss ? ' ᵻ z' : soft ? ' s' : ' z'))
  add(e ? w + 'd' : stem + 'ed', p + ('td'.includes(end) ? ' ᵻ d' : hiss && !'zʒʤ'.includes(end) || soft ? ' t' : ' d'))
}
fs.writeFileSync(path.join(dir, 'lexicon-more.txt'), [...out].map(([w, p]) => w + ' ' + p).join('\n') + '\n')
console.log(out.size, 'words added;', ['reports', 'opened', 'downloads', 'emails', 'dogs', 'wanted', 'spotify'].map((w) => w + ' ' + out.get(w)).join(' | '))
