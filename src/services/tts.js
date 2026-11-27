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
/** Voices as { voiceURI, name, lang } (native voices are addressed by their index). */
export async function listVoices() {
  const call = native()
  if (call) {
    try {
      const { voices } = await call('getSupportedVoices')
      nativeVoices = (voices || []).map((v, i) => ({ voiceURI: v.voiceURI || v.name || String(i), name: v.name || v.voiceURI || `Voice ${i + 1}`, lang: v.lang || '' }))
    } catch {
      nativeVoices = []
    }
    return nativeVoices
  }
  if (!webSpeech()) return []
  const v = speechSynthesis.getVoices()
  if (v.length) return v
  return new Promise((resolve) => {
    const done = () => resolve(speechSynthesis.getVoices())
    speechSynthesis.addEventListener('voiceschanged', done, { once: true })
    setTimeout(done, 1500)
  })
}

/** Speak one chunk; resolves when finished, rejects on cancel/error. */
export function speak(text, { rate = 1, voiceURI = null } = {}) {
  return new Promise((resolve, reject) => {
    speak._cancel = () => reject(new Error('cancel'))
    const call = native()
    if (call) {
      const opts = { text, rate, pitch: 1, volume: 1, lang: navigator.language || 'en-US', queueStrategy: 0 }
      const run = async () => {
        if (voiceURI) {
          if (!nativeVoices) await listVoices()
          const i = nativeVoices.findIndex((v) => v.voiceURI === voiceURI)
          if (i >= 0) { opts.voice = i; opts.lang = nativeVoices[i].lang || opts.lang }
        }
        return call('speak', opts)
      }
      run().then(() => resolve(), reject)
      return
    }
    if (!webSpeech()) {
      // No engine: simulate reading time so highlighting still advances.
      const ms = (text.split(/\s+/).length * 360) / rate + 300
      const t = setTimeout(resolve, ms)
      speak._cancel = () => { clearTimeout(t); reject(new Error('cancel')) }
      return
    }
    const u = new SpeechSynthesisUtterance(text)
    u.rate = rate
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
  if (speak._cancel) { speak._cancel(); speak._cancel = null }
  const call = native()
  if (call) call('stop').catch(() => {})
  else if (webSpeech()) speechSynthesis.cancel()
}

/** Android only: open the system screen to install TTS voice data. */
export function openTtsInstall() {
  const call = native()
  return call ? call('openInstall').catch(() => {}) : Promise.resolve()
}
