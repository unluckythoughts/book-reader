// Read aloud: sentence splitting, chunking, and a small speechSynthesis driver.

export function splitSentences(paragraph) {
  return paragraph.split(/(?<=[.!?”"’])\s+(?=[“"‘A-Z0-9])/).filter(Boolean)
}

/** Safety cap: text with no ". " for this long is cut at a word boundary. */
export const HARD_MAX = 1000

// A sentence that ends with "." (optionally followed by closing quotes or brackets).
const ENDS_WITH_PERIOD = /\.[”"’')\]]*$/

/**
 * Group sentences into chunks for text-to-speech.
 * A chunk collects sentences until it has at least minChars characters, then ends at the
 * first sentence that finishes with ". ". Sentences ending in "!" or "?" don't end a chunk.
 * sentences: [{ id, text, paraIndex, chapterId }]
 * Returns TtsChunk[] — { chapterId, paraIndex, sentenceIds, text }
 */
export function buildChunks(sentences, { minChars = 200, breakAtParagraph = true } = {}) {
  const chunks = []
  let cur = null
  const flush = () => { if (cur && cur.text) chunks.push(cur); cur = null }
  for (const s of sentences) {
    if (cur && (cur.chapterId !== s.chapterId || (breakAtParagraph && cur.paraIndex !== s.paraIndex))) flush()
    const text = s.text.trim()
    if (!text) continue
    if (!cur) cur = { chapterId: s.chapterId, paraIndex: s.paraIndex, sentenceIds: [], text: '' }
    cur.text += (cur.text ? ' ' : '') + text
    cur.sentenceIds.push(s.id)
    // No ". " for too long: cut at word boundaries so the voice doesn't choke.
    while (cur.text.length > HARD_MAX) {
      let cut = cur.text.lastIndexOf(' ', HARD_MAX)
      if (cut <= 0) cut = HARD_MAX
      chunks.push({ ...cur, sentenceIds: [...cur.sentenceIds], text: cur.text.slice(0, cut).trim() })
      cur = { ...cur, sentenceIds: [s.id], text: cur.text.slice(cut).trim() }
    }
    if (cur.text.length >= minChars && ENDS_WITH_PERIOD.test(text)) flush()
  }
  flush()
  return chunks
}

// ---------- engines ----------
// Android app: Android's own TTS engine through the @capacitor-community/text-to-speech plugin
// (the Android WebView has no working speechSynthesis). Browsers: the Web Speech API.

/** Call a method of the native TextToSpeech plugin, or null outside the Android app. */
function native() {
  const cap = typeof window !== 'undefined' && window.Capacitor
  if (!cap?.isNativePlatform?.() || !cap.nativePromise) return null
  return (method, opts = {}) => cap.nativePromise('TextToSpeech', method, opts)
}

const webSpeech = () => typeof window !== 'undefined' && 'speechSynthesis' in window && !native()

export const ttsSupported = () => !!native() || webSpeech()

let nativeVoices = null

const regionName = (() => {
  try { const d = new Intl.DisplayNames(undefined, { type: 'region' }); return (r) => d.of(r.toUpperCase()) } catch { return (r) => r.toUpperCase() }
})()
const languageName = (() => {
  try { const d = new Intl.DisplayNames(undefined, { type: 'language' }); return (l) => d.of(l) } catch { return (l) => l }
})()

/** "en-US" → "English (United States)". */
export function languageLabel(lang) {
  const [l, r] = (lang || '').replace('_', '-').split('-')
  if (!l) return 'Other'
  return r ? `${languageName(l)} (${regionName(r)})` : languageName(l)
}

/**
 * Android voices all share a display name like "English United States"; the voice name
 * ("en-us-x-tpf-local", "en-gb-x-rjs-network", "en-US-language") is what tells them apart.
 */
function androidVoiceLabel(id) {
  const m = /^[a-z]{2,3}-[a-z]{2,4}-x-([a-z0-9]+)-(local|network)$/i.exec(id)
  if (m) return `Voice ${m[1].toUpperCase()}`
  if (/-language$/i.test(id)) return 'Default voice'
  return id
}

/**
 * Voices as { voiceURI, name, lang, online } sorted by language, then name.
 * name is a short label within its language; online = needs internet (often higher quality).
 */
export async function listVoices() {
  const call = native()
  let list = []
  if (call) {
    try {
      const { voices } = await call('getSupportedVoices')
      // Keep the plugin's order: speak() selects a native voice by its index in this list.
      nativeVoices = (voices || []).map((v, i) => ({
        voiceURI: v.voiceURI || String(i),
        name: androidVoiceLabel(v.voiceURI || ''),
        lang: v.lang || '',
        online: v.localService === false || /-network$/i.test(v.voiceURI || '')
      }))
    } catch {
      nativeVoices = []
    }
    list = nativeVoices
  } else if (webSpeech()) {
    let v = speechSynthesis.getVoices()
    if (!v.length) {
      v = await new Promise((resolve) => {
        const done = () => resolve(speechSynthesis.getVoices())
        speechSynthesis.addEventListener('voiceschanged', done, { once: true })
        setTimeout(done, 1500)
      })
    }
    list = v.map((x) => ({ voiceURI: x.voiceURI, name: x.name, lang: x.lang, online: !x.localService }))
  }
  return [...list].sort((a, b) => a.lang.localeCompare(b.lang) || Number(a.online) - Number(b.online) || a.name.localeCompare(b.name))
}

// What the TextToSpeech plugin says once its engine connection is gone.
const ENGINE_LOST = /language is not supported|not yet initialized/i
let restarting = null

/** Reconnect the native plugin to the speech engine; chunks failing together share one restart. */
function restartEngine() {
  const cap = window.Capacitor
  if (!cap?.isPluginAvailable?.('TtsEngine')) return Promise.reject(new Error('This language is not supported.'))
  restarting ||= cap.nativePromise('TtsEngine', 'restart', {}).finally(() => { setTimeout(() => { restarting = null }, 2000) })
  return restarting
}

// Rejecters of every utterance still queued or speaking; cancelSpeech() rejects them all.
const pending = new Set()
// The simulated engine (no TTS at all) plays queued chunks one after another from here.
let simEnd = 0
let voicesReady = null

/**
 * Speak one chunk; resolves when finished, rejects on cancel/error.
 * queue: add after what is already queued instead of interrupting it, so the next chunks can be
 * handed to the engine ahead of time and play without a gap.
 */
export function speak(text, { rate = 1, pitch = 1, voiceURI = null, queue = false } = {}) {
  return new Promise((resolve, reject) => {
    let timer = null
    const cancel = () => { clearTimeout(timer); reject(new Error('cancel')) }
    pending.add(cancel)
    const done = (fn) => (v) => { pending.delete(cancel); fn(v) }
    resolve = done(resolve)
    reject = done(reject)
    const call = native()
    if (call) {
      const opts = { text, rate, pitch, volume: 1, lang: navigator.language || 'en-US', queueStrategy: queue ? 1 : 0 }
      // Every call waits on the same promise, so queued chunks reach the engine in order.
      if (voiceURI && !nativeVoices) voicesReady ||= listVoices()
      Promise.resolve(voiceURI && !nativeVoices ? voicesReady : null)
        .then(() => {
          if (!pending.has(cancel)) return
          if (voiceURI) {
            const i = nativeVoices.findIndex((v) => v.voiceURI === voiceURI)
            if (i >= 0) { opts.voice = i; opts.lang = nativeVoices[i].lang || opts.lang }
          }
          return call('speak', opts).catch((e) => {
            // The engine's connection died (Android stopped its process): reconnect once, retry.
            if (!ENGINE_LOST.test(e?.message || '') || !pending.has(cancel)) throw e
            return restartEngine().then(() => pending.has(cancel) && call('speak', opts))
          })
        })
        .then(() => resolve(), reject)
      return
    }
    if (!webSpeech()) {
      // No engine: simulate reading time so highlighting still advances.
      const now = Date.now()
      const from = queue ? Math.max(now, simEnd) : now
      simEnd = from + (text.split(/\s+/).length * 360) / rate + 300
      timer = setTimeout(resolve, simEnd - now)
      return
    }
    const u = new SpeechSynthesisUtterance(text)
    u.rate = rate
    u.pitch = pitch
    if (voiceURI) {
      const v = speechSynthesis.getVoices().find((x) => x.voiceURI === voiceURI)
      if (v) u.voice = v
    }
    u.onend = () => resolve()
    u.onerror = (e) => reject(e)
    speechSynthesis.speak(u)
  })
}

export function cancelSpeech() {
  const all = [...pending]
  pending.clear()
  simEnd = 0
  all.forEach((c) => c())
  const call = native()
  if (call) call('stop').catch(() => {})
  else if (webSpeech()) speechSynthesis.cancel()
}

/** Android only: open the system screen to install TTS voice data. */
export function openTtsInstall() {
  const call = native()
  return call ? call('openInstall').catch(() => {}) : Promise.resolve()
}

/** Speak a short sample with the given settings (used by the voice picker). */
export function previewVoice({ voiceURI = null, rate = 1, pitch = 1 } = {}) {
  cancelSpeech()
  return speak('This is how this voice sounds when it reads your novel aloud.', { voiceURI, rate, pitch }).catch(() => {})
}
