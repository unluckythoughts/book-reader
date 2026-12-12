// The open novel's loaded text and the read-aloud player.
//
// Lives outside the reader view so read aloud keeps going after the reader is closed: it loads
// the next chapters itself, answers the phone's media controls, and the reader picks the same
// session back up when it opens again (src/components/NowPlaying.vue links back to it).
import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'
import { useLibrary } from './library'
import { useSettings } from './settings'
import { useRules } from './rules'
import { useHistory } from './history'
import { useConnectivity } from './connectivity'
import { useLock } from './lock'
import { OfflineError, cleanChapterTitle } from '@/services/scraper'
import { splitSentences, buildChunks, speak, cancelSpeech } from '@/services/tts'
import { setMediaHandlers, setMediaMetadata, setMediaState } from '@/services/mediaSession'
import { onCallChange } from '@/services/callWatch'

export const useReading = defineStore('reading', () => {
  const lib = useLibrary()
  const settings = useSettings()
  const rules = useRules()
  const history = useHistory()
  const net = useConnectivity()
  const lock = useLock()
  const tts = settings.tts

  // ---------- chapters ----------
  const novelId = ref(null)
  const loaded = ref([])         // [{ id, num, title, paras: [[{id, text}]], images: [url] | null }]
  const raw = new Map()          // chapterId → original paragraphs
  const sentences = ref([])      // flat [{ id, chapterId, paraIndex, text }]
  const loadingNext = ref(false)
  const blocked = ref(false)
  const listEnded = ref(false)
  const nextError = ref('')      // set when loading the next chapter failed; auto-loading stops until Retry
  const rulesOn = ref(true)
  const viewOpen = ref(false)    // the reader view is on screen
  let gen = 0                    // bumped by open(): loads for an earlier novel are dropped

  const novel = computed(() => (novelId.value ? lib.novel(novelId.value) : null))
  const allChapters = computed(() => (novelId.value ? lib.chaptersOf(novelId.value) : []))
  const nextChapter = computed(() => {
    const last = loaded.value[loaded.value.length - 1]
    if (!last) return null
    return allChapters.value.find((c) => c.num === last.num + 1) || null
  })
  const atEnd = computed(() => !nextChapter.value && listEnded.value)

  /** Start over with a novel: stops read aloud and clears the loaded text. */
  function open(id) {
    close()
    gen++
    novelId.value = id
    loaded.value = []
    raw.clear()
    sentences.value = []
    blocked.value = false
    listEnded.value = false
    nextError.value = ''
    nextPromise = null
    loadingNext.value = false
  }

  function rebuild() {
    let id = 0
    const flat = []
    loaded.value = loaded.value.map((ch) => {
      const paras = rules.apply(raw.get(ch.id) || [], novelId.value, { enabled: rulesOn.value })
        .map((p, pi) => splitSentences(p).map((text) => {
          const s = { id: id++, chapterId: ch.id, paraIndex: pi, text }
          flat.push(s)
          return s
        }))
      return { ...ch, paras }
    })
    sentences.value = flat
  }

  /** Load a chapter's text and add it after the loaded ones. Returns false if open() ran meanwhile. */
  async function appendChapter(chapter, { countHits = true, retries = 0 } = {}) {
    const my = gen
    const content = await download(chapter.id, my, retries)
    if (my !== gen) return false
    raw.set(chapter.id, content.paragraphs || [])
    if (countHits && content.paragraphs?.length) rules.apply(content.paragraphs, novelId.value, { enabled: rulesOn.value, countHits: true })
    loaded.value.push({ id: chapter.id, num: chapter.num, title: cleanChapterTitle(content.title) || chapter.title, paras: [], images: content.images?.length ? content.images : null })
    rebuild()
    prefetchNext()
    return true
  }

  // ---------- downloading ahead ----------
  const RETRIES = 5
  /** Run fn, retrying up to `retries` times with exponential backoff (1s, 2s, 4s…). Not when offline. */
  async function withRetry(fn, my, retries = RETRIES) {
    for (let i = 0; ; i++) {
      try { return await fn() } catch (e) {
        if (i >= retries || e instanceof OfflineError || !net.online || my !== gen) throw e
        await new Promise((r) => setTimeout(r, 1000 * 2 ** i))
        if (my !== gen) throw e
      }
    }
  }
  // In-flight downloads, shared so loading a chapter joins its download ahead instead of fetching twice.
  const inflight = new Map()
  function download(chapterId, my, retries = RETRIES) {
    const key = `${my}:${chapterId}`
    if (!inflight.has(key)) inflight.set(key, withRetry(() => lib.getChapterContent(chapterId), my, retries).finally(() => inflight.delete(key)))
    return inflight.get(key)
  }
  let discovering = null
  function discover(my) {
    if (!discovering) discovering = withRetry(() => lib.discoverNext(novelId.value), my).finally(() => { discovering = null })
    return discovering
  }
  /** Download (store) the chapter after the last loaded one, so it's ready, even offline. */
  async function prefetchNext() {
    const my = gen
    try {
      let next = nextChapter.value
      if (!next && !listEnded.value) next = await discover(my)
      if (my !== gen || !next || next.downloaded) return
      await download(next.id, my)
    } catch { /* loadNext reports the error when the reader gets there */ }
  }

  // One load at a time; callers that arrive while it runs share its result. (Read aloud waits on
  // this at the end of a chapter: a preload already under way must not count as "no next chapter".)
  let nextPromise = null
  function loadNext({ manual = false } = {}) {
    if (nextPromise) return nextPromise
    if (!loaded.value.length) return Promise.resolve(false)
    if (nextError.value && !manual) return Promise.resolve(false)
    nextError.value = ''
    if (!nextChapter.value && listEnded.value) return Promise.resolve(false)
    const p = doLoadNext().finally(() => { if (nextPromise === p) nextPromise = null })
    nextPromise = p
    return p
  }
  async function doLoadNext() {
    const my = gen
    loadingNext.value = true
    blocked.value = false
    let next = nextChapter.value
    try {
      // The site's chapter list may be partial: follow the last chapter's "next" link.
      if (!next) {
        next = await discover(my)
        if (my !== gen) return false
        if (!next) { listEnded.value = true; return false }
      }
      return await appendChapter(next, { retries: RETRIES })
    } catch (e) {
      if (my !== gen) return false
      if (e instanceof OfflineError || !net.online) blocked.value = true
      else nextError.value = `Couldn’t load ${next ? 'chapter ' + next.num : 'the next chapter'}: ${e.message}`
      return false
    } finally {
      if (my === gen) loadingNext.value = false
    }
  }
  async function retryNext() { await net.retry(); if (net.online) loadNext({ manual: true }) }

  function toggleRules() { rulesOn.value = !rulesOn.value; rebuild() }
  watch(() => rules.rules, rebuild, { deep: true })

  // ---------- read aloud ----------
  // The loaded text is split into chunks first (Settings → Read aloud rules). Everything below
  // works on chunks: what is spoken, the highlight, prev/next, tap-to-play and the status line.
  const playing = ref(false)
  const curChunk = ref(-1)
  const ttsError = ref('')
  let session = 0
  let listenStart = 0
  let refill = null              // queues more chunks ahead for the running playFrom()

  const chunks = computed(() => buildChunks(sentences.value, { minChars: tts.minChars, breakAtParagraph: tts.breakAtParagraph }))
  const chunkOfSentence = computed(() => {
    const m = new Map()
    chunks.value.forEach((c, i) => c.sentenceIds.forEach((id) => { if (!m.has(id)) m.set(id, i) }))
    return m
  })
  /** A read-aloud session is open (playing or paused at a chunk). */
  const active = computed(() => curChunk.value >= 0 && !!chunks.value[curChunk.value])
  const chunkChapter = computed(() => {
    const c = chunks.value[curChunk.value]
    return c ? loaded.value.find((x) => x.id === c.chapterId) || null : null
  })
  const ttsCounts = computed(() => {
    const c = chunks.value[curChunk.value]
    if (!c) return null
    const inCh = chunks.value.filter((x) => x.chapterId === c.chapterId)
    return { pos: inCh.indexOf(c) + 1, total: inCh.length }
  })
  const ttsStatus = computed(() => {
    const c = ttsCounts.value
    if (!c) return 'Ready · ' + (tts.voiceURI ? 'selected voice' : 'system voice')
    return `${playing.value ? 'Reading aloud' : 'Paused'} · part ${c.pos} of ${c.total}`
  })
  const ttsPct = computed(() => (ttsCounts.value ? Math.round((ttsCounts.value.pos / ttsCounts.value.total) * 100) : 0))

  // Rules toggled or chunk settings changed: positions no longer line up, so start over.
  watch(() => [tts.minChars, tts.breakAtParagraph, rulesOn.value], () => close())
  // Restart the current chunk when the speed, pitch or voice changes mid-speech.
  watch(() => [tts.rate, tts.pitch, tts.voiceURI], () => { if (playing.value) { const at = curChunk.value; stop(); playFrom(at) } })

  async function playFrom(start) {
    const my = ++session
    pausedForCall = false
    const nid = novelId.value
    ttsError.value = ''
    playing.value = true
    listenStart = Date.now()
    let i = start
    const startChapter = chunks.value[i]?.chapterId
    // Chunks i .. queued-1 are already with the speech engine; queue[k] ends when chunk i+k does.
    // Keeping a few queued ahead lets the engine go straight on without a pause between chunks.
    let queued = start
    const queue = []
    // While the app is out of sight, hand the engine everything loaded so far: if the system
    // freezes the page anyway, reading still goes on to the end of the loaded text.
    const fill = () => {
      if (my !== session) return
      const ahead = document.hidden && tts.background ? Infinity : Math.max(1, Math.round(tts.prefetch) || 1)
      while (queued < chunks.value.length && queued - i < ahead) {
        const c = chunks.value[queued]
        if (tts.sleepTimer === 'endOfChapter' && startChapter && c.chapterId !== startChapter) break
        const p = speak(c.text, { rate: tts.rate, pitch: tts.pitch, voiceURI: tts.voiceURI, queue: queued !== start })
        p.catch(() => {})
        queue.push(p)
        queued++
      }
    }
    refill = fill
    while (playing.value && my === session) {
      if (i >= chunks.value.length) {
        // End of loaded text: pull in the next chapter, or stop.
        if (tts.sleepTimer === 'endOfChapter') break
        if (!(await loadNext()) || my !== session || i >= chunks.value.length) break
      }
      const chunk = chunks.value[i]
      if (tts.sleepTimer === 'endOfChapter' && startChapter && chunk.chapterId !== startChapter) break
      curChunk.value = i
      updateMedia()
      // With the reader closed nothing scrolls, so keep the chapter's position here.
      if (!viewOpen.value && ttsCounts.value) lib.setProgress(chunk.chapterId, Math.round(((ttsCounts.value.pos - 1) / ttsCounts.value.total) * 100))
      // Preload the next chapter when close to the end.
      if (chunks.value.length - i < Math.max(4, tts.prefetch + 2)) loadNext()
      try {
        fill()
        await queue.shift()
      } catch (e) {
        if (my === session && e?.message !== 'cancel') ttsError.value = `Couldn’t read aloud: ${e?.message || e?.error || 'the speech engine failed'}`
        break
      }
      if (my !== session) return
      const after = chunks.value[i + 1]
      if (!after || after.chapterId !== chunk.chapterId) {
        history.log({ novelId: nid, chapterId: chunk.chapterId, mode: 'listened', pct: 100, finished: true })
        if (!viewOpen.value) lib.setProgress(chunk.chapterId, 100)
      }
      i++
    }
    if (my === session) stop()
  }

  // Read aloud was paused by a call and picks up again when it ends (unless the user played,
  // paused or closed it in between).
  let pausedForCall = false
  let resumeTimer = null

  /** Pause: the session (and the phone's media controls) stay, ready to resume. */
  function stop() {
    session++
    pausedForCall = false
    clearTimeout(resumeTimer)
    if (playing.value && listenStart) {
      const mins = Math.round((Date.now() - listenStart) / 60e3)
      const c = chunks.value[curChunk.value]
      if (c && mins > 0) history.log({ novelId: novelId.value, chapterId: c.chapterId, mode: 'listened', pct: ttsPct.value, addMinutes: mins })
    }
    const was = playing.value
    playing.value = false
    listenStart = 0
    cancelSpeech()
    if (was && active.value) setMediaState('paused')
  }

  /** End the session: stop speaking and remove the media controls. */
  function close() {
    stop()
    curChunk.value = -1
    setMediaState('none')
  }

  /** Play / pause. `fallback` is the chunk to start from when no session is open. */
  function togglePlay(fallback = 0) {
    if (playing.value) stop()
    else if (chunks.value.length) playFrom(curChunk.value >= 0 ? curChunk.value : fallback)
  }

  function step(d, fallback = 0) {
    if (!chunks.value.length) return
    const from = curChunk.value < 0 ? fallback : curChunk.value
    const target = Math.max(0, Math.min(chunks.value.length - 1, from + d))
    const was = playing.value
    stop()
    curChunk.value = target
    if (was) playFrom(target)
    else updateMedia(null)
  }

  /** Refresh the lock-screen title; `state` null leaves the playback state as it is. */
  function updateMedia(state = 'playing') {
    const ch = chunkChapter.value
    const showTitle = !lock.enabled || lock.showTitleOnLockScreen
    setMediaMetadata({
      title: showTitle && ch ? `Chapter ${ch.num} · ${ch.title}` : 'Reading aloud',
      artist: showTitle ? novel.value?.title || '' : 'Chapterly',
      album: 'Chapterly'
    })
    if (state) setMediaState(state)
  }

  setMediaHandlers({
    play: () => { if (!playing.value && active.value) togglePlay() },
    pause: () => { if (playing.value) stop() },
    previoustrack: () => { if (active.value) step(-1) },
    nexttrack: () => { if (active.value) step(1) },
    stop: () => close()
  })

  // Pause for phone and WhatsApp calls; resume once the call is over (after a moment, while
  // the phone switches its audio back from the call).
  onCallChange(({ inCall }) => {
    if (inCall) {
      if (playing.value) { stop(); pausedForCall = true }
    } else if (pausedForCall) {
      clearTimeout(resumeTimer)
      resumeTimer = setTimeout(() => {
        if (pausedForCall && !playing.value && active.value) playFrom(curChunk.value)
        pausedForCall = false
      }, 1500)
    }
  })

  // Pause speech when the app is hidden unless "keep reading in background" is on.
  // Going into the background with it on: queue the rest of the loaded text, and fetch the next
  // chapter now while the page certainly still runs.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden || !playing.value) return
    if (!tts.background) { stop(); return }
    refill?.()
    loadNext()
  })

  return {
    novelId, novel, allChapters, loaded, sentences, loadingNext, blocked, listEnded, nextError, rulesOn, viewOpen,
    nextChapter, atEnd, open, appendChapter, loadNext, retryNext, toggleRules,
    playing, curChunk, ttsError, chunks, chunkOfSentence, active, chunkChapter, ttsStatus, ttsPct,
    playFrom, stop, close, togglePlay, step
  }
})
