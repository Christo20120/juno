// Decides what spoken words mean: a wake phrase, a request, an answer, or just people talking.
// host: { bye(), busy(), pending(), spoken(), speech(), send(text, how), stop(), pause(), answer(a), mute(), say(text), hush(), show({awake, text}) }
const NAME = '(?:juno+|juneau|junot|junho|juna)(?![\\w\'’])[\\s,.!?:;-]*'
const HEY = '(?:hey|hi|hay|eh|yo|hello|ok|okay)[\\s,.!?]+'
const START = new RegExp(`^[\\s,.!?]*(?:${HEY})?${NAME}`, 'i')
const ANYWHERE = new RegExp(`.*\\b${HEY}${NAME}`, 'is') // The last one wins, so talk before it is dropped.
// What "Hey Juno" is sometimes heard as. Ordinary words, so they only count when nothing else is said.
const ALONE = /^(?:(?:hey|hay|hi|eh|a|yo|hello) )?(?:juno|junior|june|june oh?|jun oh?|gino|geno|jeno|jino|juneau)$|^(?:hey|hay|hi|eh) (?:you know|do you know|you now|you no|genau|general|jona|jonah|joono|juni|julio)$/
const set = (s) => new Set(s.split('|'))
const YES = set('yes|yeah|yep|yes please|ok|okay|sure|allow|approve|go ahead|do it|allow it|yes allow it|approve it|confirm')
const FIRM = set('allow it|yes allow it|approve it|confirm')
const NO = set("no|nope|no thanks|don't|do not|cancel|no cancel|cancel it|cancel that|don't do it|don't allow it|refuse")
const STOP = set('stop|stop it|stop that|stop now|stop stop|stop stop stop|please stop|cancel|cancel that|abort')
const PAUSE = set('pause|wait|hold on|pause it')
const RESUME = set('resume|continue|carry on|go on|keep going|go ahead|yes|yes resume')
const NEVER = set('never mind|nevermind|nothing|forget it|cancel|stop|no')
const MUTE = set('stop listening|go to sleep|mute|mute yourself|turn off hands free|hands free off')
// "Never mind, Juno", and how the name may be misheard at the end of it.
const BYE = /^(?:(?:hey |hi |ok |okay |oh |no )?(?:juno )?)(?:never ?mind|nevermind)(?: (?:hey |then )?(?:juno+|juneau|junot|junho|juna|junior|june|june oh?|jun oh?|gino|geno|jeno|jino|genau|you know|you now|do you know))$/
const NAMED = /^(?:juno+|juneau|junot|junho|juna|junior|june|june oh?|gino|geno|jeno|jino)$/
const DISMISS = set('never mind|nevermind')
const JOIN = set('and|then|also|next')
// Words a request starts with. Both halves need one, so "cats and dogs" stays whole.
const VERB = set('open|go|search|look|find|click|press|tap|write|type|play|pause|close|show|make|create|turn|scroll|check|start|launch|switch|pull|bring|take|copy|paste|move|delete|send|save|read|tell|set|add|put|change|download|upload|rename|reply|email|message|call|buy|order|book|select|choose|pick|sort|minimize|maximize|mute|watch|print|share|post|remove|clear|refresh|log|sign|visit|get|give|draw|start|stop|run|use|summarize|explain|remind|schedule')
const FIX = /^(?:no|nope|wait|actually|hold on|hang on|not that|not the|instead|don't|do not|scratch that|i meant|i mean|sorry)\b/
const FILLER = set('um|uh|hmm|mm|ah|oh|er|okay|ok')

const GENERIC = new Set([...YES, ...NO, ...STOP, ...PAUSE, ...RESUME, ...NEVER, ...FILLER, 'hey', 'hi', 'hello', 'you know'])

const clean = (t) => t.toLowerCase().replace(/’/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim()

class Listener {
  // The ways this person's "Hey Juno" comes out, learned by teach(). Words only, never sound.
  learned(list) { this.own = list.length ? new RegExp(`^[\\s,.!?]*(?:${list.map((a) => a.split(' ').map((w) => w.replace(/[^\p{L}\p{N}']/gu, '')).join('[\\s,.!?-]+')).join('|')})(?![\\w'’])[\\s,.!?:;-]*`, 'iu') : null }

  teach() {
    this.sleep(); this.host.hush(); this.speaking = false
    this.lesson = { left: 3, got: [] }
    this.#lesson()
  }
  #lesson(note = '') {
    clearTimeout(this.timer)
    this.awake = true
    this.host.show({ awake: true, text: `${note}Say “Hey Juno” (${4 - this.lesson.left} of 3)` })
    this.timer = setTimeout(() => this.#taught(), 20000)
  }
  #taught() {
    const got = [...new Set(this.lesson.got)]
    clearTimeout(this.timer); this.lesson = null
    if (got.length) this.host.learn(got)
    this.host.show({ awake: true, text: got.length ? 'Learned. Try “Hey Juno”' : 'I heard nothing. Check your microphone' })
    this.timer = setTimeout(() => this.sleep(), 4000)
    this.awake = got.length === 0 // Still on screen, but already waiting for the name.
    if (got.length) this.timer = setTimeout(() => { if (!this.awake) this.host.show({ awake: false, text: '' }) }, 4000)
  }

  constructor(host) { this.host = host; this.awake = false; this.speaking = false; this.minded = this.tail = 0; this.sent = null; this.holding = null }

  wake(ms = 8000) {
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.sleep(), ms)
    if (this.awake) return
    this.awake = true
    this.host.show({ awake: true, text: '' })
  }
  sleep() {
    clearTimeout(this.timer); clearTimeout(this.early)
    if (!this.awake) return
    this.awake = false
    this.host.show({ awake: false, text: '' })
  }

  hear(raw, final) {
    clearTimeout(this.early)
    if (this.lesson) {
      const said = clean(raw)
      if (!said) return
      if (!final) return this.host.show({ awake: true, text: `Heard “${raw}”` })
      if (GENERIC.has(said) || said.length < 4 || said.split(' ').length > 4) return this.#lesson(`Heard “${raw.slice(0, 18)}”. `)
      this.lesson.got.push(said); this.lesson.left--
      return this.lesson.left ? this.#lesson() : this.#taught()
    }
    const w = (this.own && this.own.exec(raw)) || START.exec(raw) || ANYWHERE.exec(raw) || (final && ALONE.test(clean(raw)) ? [raw] : null), rest = (w ? raw.slice(w[0].length) : raw).trim(), said = clean(rest)
    // Hides Juno at any moment. The name, or having just been called, is what makes it meant for Juno.
    // A pause can split it into "never mind" and then "Juno".
    const split = Date.now() < this.minded && NAMED.test(clean(raw))
    if (split || BYE.test(clean(raw)) || (this.own && /^never ?mind /.test(clean(raw)) && this.#mine(clean(raw).replace(/^never ?mind /, ''))) || (DISMISS.has(said) && (w || this.awake))) {
      if (!final) { this.early = setTimeout(() => this.#bye(), 350); return } // More words may follow.
      return this.#bye()
    }
    if (final) this.minded = DISMISS.has(clean(raw)) ? Date.now() + 2500 : 0
    const busy = this.host.busy(), count = said ? said.split(' ').length : 0

    // While Juno talks, anything that is not its own words coming back is the person cutting in.
    let cut = false
    if (this.speaking) {
      if (YES.has(said) || FIRM.has(said)) return // A yes only counts once the question has been asked.
      if (!STOP.has(said) && !(w && ANYWHERE.test(raw)) && (this.#echo(said) || count < 2)) return
      this.speaking = false; this.barged = true; this.host.hush()
      if (STOP.has(said)) { this.sleep(); if (busy) this.host.stop(); return }
      cut = true; this.cutting = true
    } else if (this.cutting) cut = true

    // Right after a request, more words are the rest of it, so a pause for breath loses nothing.
    const more = Date.now() < this.tail
    if (more) this.tail = Date.now() + 1500
    // While it works on something you asked aloud, "no, the other one" needs no name.
    const fix = busy && !!this.host.spoken?.() && count > 1 && FIX.test(said)
    const mine = !!w || this.awake || more || cut || fix
    const ask = this.host.pending()

    if (!final) {
      // Stop should not wait for the end of a sentence. "Stop the music" keeps changing, so it never lands here.
      if (busy && STOP.has(said) && !ask) this.early = setTimeout(() => this.host.stop(), 300)
      if (!mine) return
      this.wake(); this.host.show({ awake: true, text: rest })
      if (ask) return
      // The first request may begin before the sentence ends. A correction stops everything until it is heard.
      if (busy && !this.sent && !more) this.#hold('all'); else this.#hold('risky')
      return this.#ahead(rest)
    }

    this.cutting = false
    const before = this.sent
    this.sent = null; this.#hold(null)
    if (cut && (YES.has(said) || FIRM.has(said))) return this.sleep()
    if (ask) { this.#answer(ask, w, rest, said); return this.sleep() }
    if (before) { // Part of this sentence has already gone to work.
      this.sleep()
      const words = rest.split(/\s+/), left = words.slice(before.n).join(' '), tail = clean(left)
      if (clean(words.slice(0, before.n).join(' ')) !== before.text) return this.#send(rest, 'fix')
      if (STOP.has(tail)) return this.host.stop()
      if (tail && !FILLER.has(tail)) this.#send(left, 'more')
      return
    }
    if (busy) {
      if (STOP.has(said)) this.host.stop()
      else if (PAUSE.has(said)) this.host.pause()
      else if (mine && said && !FILLER.has(said)) this.#send(rest, more ? 'more' : 'fix')
      else if (w) return this.wake()
      return this.sleep()
    }
    if (!mine) return // Other people's conversation. Dropped.
    if (MUTE.has(said)) { this.sleep(); return this.host.mute() }
    if (!said || FILLER.has(said)) return more ? undefined : this.wake()
    this.sleep()
    if (!NEVER.has(said)) this.#send(rest, more ? 'more' : 'new')
  }

  #mine(name) { const m = this.own.exec(name) || this.own.exec('hey ' + name); return !!m && m[0].length >= name.length }
  #bye() {
    clearTimeout(this.early)
    if (this.speaking) { this.speaking = false; this.barged = true; this.host.hush() }
    this.minded = this.tail = 0; this.sent = null; this.cutting = false; this.#hold(null)
    this.sleep(); this.host.bye()
  }

  // how: 'new' request, 'more' of the same one, or a 'fix' that replaces what it is doing.
  #send(text, how) { this.tail = Date.now() + 1500; this.host.send(text, how) }

  // Its own voice, picked up by the microphone: most of the words are ones it is saying now.
  #echo(said) {
    const own = new Set(clean(this.host.speech?.() || '').split(' ')), words = said.split(' ')
    return words.filter((x) => own.has(x)).length >= words.length * 0.6
  }

  // What must wait while the person is still talking: nothing, 'risky' steps, or 'all' of them.
  #hold(what) {
    clearTimeout(this.holdTimer)
    this.holding = what
    if (what) this.holdTimer = setTimeout(() => { this.holding = null }, 5000)
  }

  // "Open Notepad and write a list": once the second part has clearly begun, the first can start.
  #ahead(rest) {
    const words = rest.split(/\s+/), from = this.sent ? this.sent.n : 0
    for (let k = words.length - 2; k >= from + 2; k--) {
      const here = words.slice(k).map(clean)
      if (!JOIN.has(here[0])) continue
      const next = here.find((x) => !JOIN.has(x))
      const first = words.slice(from).map(clean).find((x) => !JOIN.has(x) && x !== 'please')
      if (!VERB.has(next) || !VERB.has(first)) continue
      const part = words.slice(from, k).join(' ')
      const how = this.sent ? 'more' : this.host.busy() ? (Date.now() < this.tail ? 'more' : 'fix') : 'new'
      this.sent = { n: k, text: clean(words.slice(0, k).join(' ')) }
      return this.#send(part, how)
    }
  }

  #answer(ask, w, rest, said) {
    if (ask.paused) {
      if (RESUME.has(said)) return this.host.answer('yes')
      if (STOP.has(said) || NO.has(said)) return this.host.stop()
      if (w && said) { this.host.send(rest, 'fix'); this.host.answer('yes') }
      return
    }
    if (NO.has(said)) return this.host.answer('no')
    if (STOP.has(said)) return this.host.stop()
    if (ask.firm ? FIRM.has(said) : YES.has(said)) return this.host.answer('yes')
    if (ask.firm && YES.has(said)) return this.host.say('This one matters. Say allow it, or no.')
    if (said && (w || FIX.test(said))) { this.host.send(rest, 'fix'); this.host.answer('no') } // A correction replaces the step.
  }
}
module.exports = { Listener }
