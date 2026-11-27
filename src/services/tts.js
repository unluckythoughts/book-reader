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

export const ttsSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window

export function listVoices() {
  if (!ttsSupported()) return Promise.resolve([])
  const v = speechSynthesis.getVoices()
  if (v.length) return Promise.resolve(v)
  return new Promise((resolve) => {
    const done = () => resolve(speechSynthesis.getVoices())
    speechSynthesis.addEventListener('voiceschanged', done, { once: true })
    setTimeout(done, 1500)
  })
}

/** Speak one chunk; resolves when finished, rejects on cancel/error. */
export function speak(text, { rate = 1, voiceURI = null } = {}) {
  return new Promise((resolve, reject) => {
    if (!ttsSupported()) {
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
  if (ttsSupported()) speechSynthesis.cancel()
}
