// The wake phrase as it might be misheard, and the teaching steps. Text only.
const { Listener } = require('../src/listener')
let did = [], failed = 0, shown = '', own = []
const l = new Listener({ bye: () => did.push('bye'), busy: () => false, pending: () => null, send: (t) => did.push('send ' + t), stop() {}, pause() {}, answer() {}, mute() {}, say() {}, hush() {}, learn: (g) => { own = g; l.learned(g) }, show: (v) => { shown = v.text } })
const check = (n, ok, x = '') => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : x) }
const hear = (t) => { l.sleep(); l.tail = 0; did = []; l.hear(t, false); l.hear(t, true); return did.join() || (l.awake ? 'awake' : '') }
for (const t of ['Hey Juno.', 'Hey, you know.', 'Hey June, oh', 'Hey Junior.', 'Hey Gino', 'Juno?', 'Hi Juno', 'Eh Juno', 'Hello Juno.']) check('wakes: ' + t, hear(t) === 'awake', hear(t))
for (const t of ['Hey, you know, we should go.', 'You know', 'I know.', 'Hey.', 'In June we moved.', 'Hey Julia, open the door.', 'My junior year was hard.', 'Do you know?', 'Hey Dino, sit.']) check('ignores: ' + t, hear(t) === '', hear(t))
check('before teaching, an odd spelling is missed', hear('Hey Duno, open Notepad.') === '')
l.teach(); check('asks for the phrase', /1 of 3/.test(shown), shown)
l.hear('Hey Duno', false); check('shows what it hears', /Hey Duno/.test(shown), shown)
l.hear('Hey Duno.', true); l.hear('yes', true); check('does not learn ordinary answers', /2 of 3/.test(shown), shown)
l.hear('Hey, Duno', true); l.hear('He do no.', true)
check('learns', own.join('|') === 'hey duno|he do no', own.join('|'))
check('then the odd spelling works', hear('Hey Duno, open Notepad.') === 'send open Notepad.', hear('Hey Duno, open Notepad.'))
check('and alone', hear('He do no') === 'awake'); check('but longer words do not match', hear('Hey Dunoway, hello') === '')
l.sleep(); l.tail = 0; did = []; l.hear('Hey Juno, write a note.', true); l.hear('And send it to Sam.', true)
check('words after a short pause are added', did.join() === 'send write a note.,send And send it to Sam.', did.join())
l.tail = 0; did = []; l.hear('And then we went home.', true); check('later talk is not', did.length === 0)
const { match } = require('../src/apps'), list = new Map([['notepad', 1], ['google chrome', 2], ['terminal', 3]])
check('opens exact app names at once', match('Open Notepad.', list) === 1 && match('please open up the Google Chrome app', list) === 2)
check('leaves the rest to Claude', !match('Open Notepad and write a list', list) && !match('open terminal', list) && !match('open my email', list) && !match('notepad', list))

// Starting early and cutting in. This one keeps track of whether Juno is busy or asking.
let busy = false, ask = null, speech = ''
const m = new Listener({ bye: () => did.push('bye'), busy: () => busy, pending: () => ask, spoken: () => true, speech: () => speech, send: (t, how) => { did.push(how + ': ' + t); busy = true }, stop: () => did.push('stop'), pause() {}, answer: (a) => did.push('answer ' + a), mute() {}, say: () => did.push('say'), hush: () => did.push('hush'), learn() {}, show() {} })
const begin = (o = {}) => { m.sleep(); m.minded = 0; m.tail = 0; m.sent = null; m.cutting = false; m.holding = null; did = []; busy = !!o.busy; ask = o.ask || null; speech = o.speech || ''; m.speaking = !!speech }
const talk = (line) => { const w = line.split(' '); for (let i = 1; i <= w.length; i++) m.hear(w.slice(0, i).join(' '), false); const early = did.join(); m.hear(line, true); return early }
begin(); let early = talk('Hey Juno, open Notepad and write a shopping list')
check('starts the first part while you talk', early === 'new: open Notepad', early); check('then adds the rest', did.join('|') === 'new: open Notepad|more: and write a shopping list', did.join('|'))
begin(); talk('Hey Juno, search for cats and dogs'); check('keeps "cats and dogs" whole', did.join('|') === 'new: search for cats and dogs', did.join('|'))
begin(); talk('Hey Juno, open Chrome and go to YouTube and play some music'); check('three parts', did.join('|') === 'new: open Chrome|more: and go to YouTube|more: and play some music', did.join('|'))
begin(); m.hear('Hey Juno, open Chrome and go to', false); check('risky steps wait while you talk', m.holding === 'risky', m.holding); m.hear('Hey Juno, open Chrome and go to YouTube', true); check('and go on after', m.holding === null)
begin({ busy: true }); m.hear('no, the other', false); check('a correction holds every step', m.holding === 'all', m.holding); m.hear('no, the other one', true); check('and needs no name', did.join() === 'fix: no, the other one', did.join())
begin({ busy: true }); talk('did you see the game last night'); check('other talk does not disturb it', !did.length && !m.holding, did.join())
const SAYING = 'I saved the report in Documents. Would you like me to open it?'
begin({ speech: SAYING }); talk('I saved the report in documents'); check('ignores its own voice', !did.length, did.join())
begin({ speech: SAYING }); talk('actually put it on the desktop'); check('cutting in hushes it and is heard', did[0] === 'hush' && did.at(-1) === 'new: actually put it on the desktop', did.join('|'))
begin({ speech: SAYING, busy: true }); m.hear('stop', false); check('stop cuts in at once', did.join() === 'hush,stop', did.join())
const FIRMASK = { firm: true }
begin({ speech: 'Send the email. Say allow it, or no.', ask: FIRMASK, busy: true }); talk('allow it'); check('its own question never approves', !did.length, did.join())
begin({ speech: 'Something else entirely', ask: FIRMASK, busy: true }); talk('yes allow it'); check('no approval while it talks', !did.some((x) => /answer|:/.test(x)), did.join())
begin({ ask: FIRMASK, busy: true }); m.hear('allow it', true); check('approval after it has asked', did.join() === 'answer yes', did.join())
for (const t of ['Never mind, Juno.', 'Nevermind Juno', 'Never mind, you know.', 'Never mind, June, oh', 'Hey Juno, never mind.', 'Hey Juno, never mind, Juno.']) { begin(); m.hear(t, true); check('hides: ' + t, did.join() === 'bye', did.join()) }
for (const t of ['Never mind.', 'Never mind, you know what I mean.', 'Never mind the gap', 'I told Juno never mind that']) { begin(); m.hear(t, true); check('stays: ' + t, !did.length, did.join()) }
begin(); m.hear('Never mind.', true); m.hear('Juno', false); m.hear('Juno.', true); check('hides when a pause splits it', did.join() === 'bye', did.join())
begin(); m.hear('Never mind.', true); m.hear('Hey Juno.', true); check('"Hey Juno" still calls it', !did.length && m.awake, did.join())
begin(); m.hear('Hey Juno', true); did = []; m.hear('Never mind', true); check('after the name, "never mind" is enough', did.join() === 'bye', did.join())
begin({ busy: true, ask: FIRMASK }); m.hear('Never mind, Juno.', true); check('hides during a question, and approves nothing', did.join() === 'bye', did.join())
begin({ speech: SAYING }); m.hear('Never mind, Juno.', true); check('hides while it talks', did.join() === 'hush,bye', did.join())
begin({ busy: true }); m.hear('Hey Juno, never mind', false); m.hear('Hey Juno, never mind the title', false); m.hear('Hey Juno, never mind the title', true); check('"never mind the title" is a correction', did.join() === 'fix: never mind the title', did.join())
m.learned(['hey duno']); begin(); m.hear('Never mind, Duno.', true); check('a taught name works too', did.join() === 'bye', did.join()); m.learned([])
m.sleep(); m.sent = null
console.log(failed ? failed + ' failed' : 'All passed'); process.exit(failed ? 1 : 0)
