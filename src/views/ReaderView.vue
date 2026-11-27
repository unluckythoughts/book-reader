<template lang="pug">
.reader(:class="'rt-' + rs.theme" :style="themeVars")
  header.bar
    BackLink.icon-btn(:to="`/novel/${novelId}`" aria-label="Back to chapters")
      AppIcon(name="back" :stroke="2")
    .title
      .t {{ curTitle }}
      .s {{ chOf }}
    button.icon-btn(type="button" aria-label="Text settings" :aria-expanded="String(sheet === 'settings')" :class="{ on: sheet === 'settings' }" @click="toggleSheet('settings')")
      AppIcon(name="textSize")
    button.icon-btn(type="button" aria-label="Read aloud" :aria-expanded="String(sheet === 'tts')" :class="{ on: sheet === 'tts' }" @click="toggleSheet('tts')")
      AppIcon(name="headphones")
  .progress: div(:style="{ width: pct + '%' }")

  .scroller(ref="scroller" @scroll.passive="onScroll" @click="onTextClick")
    .content(:style="contentStyle")
      p.error(v-if="startError") {{ startError }}
      article(v-for="(ch, ci) in loaded" :key="ch.id" :data-ch="ci")
        .ch-label Chapter {{ ch.num }}
        h2 {{ ch.title }}
        p(v-for="(para, pi) in ch.paras" :key="pi")
          span(v-for="s in para" :key="s.id" :data-s="s.id" :class="{ hl: hlSet.has(s.id), tap: sheet === 'tts' }") {{ s.text + ' ' }}
        .ch-end End of chapter {{ ch.num }}
      .loader(v-if="loadingNext") {{ nextChapter ? `Loading chapter ${nextChapter.num}…` : 'Loading next chapter…' }}
      .blocked(v-else-if="nextError")
        p {{ nextError }}
        button.btn.primary(type="button" @click="loadNext({ manual: true })") Retry
      .blocked(v-else-if="blocked")
        AppIcon(name="wifiOff" :size="32" :stroke="1.6")
        h3 {{ nextChapter ? `Chapter ${nextChapter.num} isn’t downloaded` : 'Next chapter isn’t downloaded' }}
        p You’re offline. Connect to keep reading, or download chapters ahead of time.
        button.btn.primary(type="button" @click="retryNext") {{ net.checking ? 'Checking…' : 'Retry' }}
      .end(v-else-if="atEnd && loaded.length")
        p You’re all caught up.
        router-link.btn.secondary(:to="`/novel/${novelId}`") Back to chapters
      .more(v-else-if="!settings.autoNext && !atEnd && loaded.length")
        button.btn.primary(type="button" @click="loadNext({ manual: true })") {{ nextChapter ? `Next: Ch. ${nextChapter.num}` : 'Next chapter' }}

  //- ---------- Text settings sheet ----------
  .scrim(v-if="sheet === 'settings'" @click="sheet = 'none'")
  section.sheet(v-if="sheet === 'settings'" aria-label="Text settings")
    .grab
    .row.size
      button.sz(type="button" aria-label="Smaller text" @click="rs.fontSize = Math.max(13, rs.fontSize - 1)") A−
      span {{ rs.fontSize }} px
      button.sz.big(type="button" aria-label="Larger text" @click="rs.fontSize = Math.min(30, rs.fontSize + 1)") A+
    .fonts
      button(v-for="(f, key) in READER_FONTS" :key="key" type="button" :aria-pressed="String(rs.font === key)" :style="{ fontFamily: f[1] }" @click="rs.font = key") {{ f[0] }}
    .row
      span.lbl Line spacing
      SegmentedControl(v-model="rs.lineHeight" :options="[1.4, 1.6, 1.8, 2.0].map((v) => ({ value: v, label: v.toFixed(1) }))" label="Line spacing")
    .row
      span.lbl Margins
      SegmentedControl(v-model="rs.margin" :options="[{ value: 'narrow', label: 'Narrow' }, { value: 'normal', label: 'Normal' }, { value: 'wide', label: 'Wide' }]" label="Margins")
    .row
      span.lbl Alignment
      SegmentedControl(v-model="rs.align" :options="[{ value: 'left', label: 'Left' }, { value: 'justify', label: 'Justify' }]" label="Alignment")
    .themes
      button(v-for="t in ['light', 'sepia', 'dark']" :key="t" type="button" :class="'th-' + t" :aria-pressed="String(rs.theme === t)" @click="rs.theme = t") {{ t[0].toUpperCase() + t.slice(1) }}
    .rules-row
      .txt
        .l Hide & replace text
        .h {{ rulesOn ? activeRules + ' rules on' : 'Off' }} · #[router-link(:to="`/novel/${novelId}/rules`") Edit rules]
      button.switch(type="button" role="switch" :aria-checked="String(rulesOn)" aria-label="Apply hide & replace rules" @click="toggleRules")
        span
    button.link-btn(type="button" @click="resetText") Reset to default

  //- ---------- Read aloud sheet ----------
  //- Collapsed: one row with the title and prev / play / next. Expanded adds speed and voice.
  //- Tap the handle or the title, or swipe the handle, to switch.
  section.sheet.tts(v-if="sheet === 'tts'" ref="ttsSheet" aria-label="Read aloud" :class="{ mini: tts.collapsed }")
    button.grab(type="button" :aria-label="tts.collapsed ? 'Expand read aloud' : 'Collapse read aloud'" :aria-expanded="String(!tts.collapsed)" @click="tts.collapsed = !tts.collapsed" @touchstart.passive="grabStart" @touchend="grabEnd")
    .tts-bar: div(:style="{ width: ttsPct + '%' }")
    .tts-head
      button.txt(type="button" :aria-expanded="String(!tts.collapsed)" @click="tts.collapsed = !tts.collapsed")
        .l {{ ttsTitle }}
        .h {{ ttsStatus }}
      .controls(v-if="tts.collapsed")
        button.icon-btn(type="button" aria-label="Previous part" @click="step(-1)")
          AppIcon(name="prev" :size="20")
        button.play(type="button" :aria-label="playing ? 'Pause' : 'Play'" @click="togglePlay")
          AppIcon(:name="playing ? 'pause' : 'play'" :size="20" :filled="!playing" :stroke="playing ? 2.4 : 1.8")
        button.icon-btn(type="button" aria-label="Next part" @click="step(1)")
          AppIcon(name="next" :size="20")
      button.icon-btn(v-else type="button" aria-label="Collapse read aloud" @click="tts.collapsed = true")
        AppIcon(name="chevronDown")
      button.icon-btn(type="button" aria-label="Close read aloud" @click="closeTts")
        AppIcon(name="close" :size="20")
    template(v-if="!tts.collapsed")
      .controls
        button.icon-btn(type="button" aria-label="Previous part" @click="step(-1)")
          AppIcon(name="prev" :size="22")
        button.play(type="button" :aria-label="playing ? 'Pause' : 'Play'" @click="togglePlay")
          AppIcon(:name="playing ? 'pause' : 'play'" :size="24" :filled="!playing" :stroke="playing ? 2.4 : 1.8")
        button.icon-btn(type="button" aria-label="Next part" @click="step(1)")
          AppIcon(name="next" :size="22")
      .row
      span.lbl Speed
      SegmentedControl(v-model="tts.rate" :options="[0.75, 1, 1.25, 1.5, 2].map((v) => ({ value: v, label: v + '×' }))" label="Speed")
      button.link-btn.voice-toggle(type="button" :aria-expanded="String(showVoice)" @click="showVoice = !showVoice") {{ showVoice ? 'Hide voice options' : 'Voice & pitch' }}
      VoicePicker(v-if="showVoice" :tts="tts" id="reader-voice")
      p.hint(v-if="!ttsSupported()") This browser has no speech engine — highlighting runs at reading pace.
      p.hint(v-else) Tap any sentence to read from its part.
    .tts-error(v-if="ttsError" role="alert")
      p {{ ttsError }}
      button.link-btn(v-if="isAndroidApp" type="button" @click="openTtsInstall") Install voice data
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { useLibrary } from '@/stores/library'
import { useSettings, READER_FONTS, HIGHLIGHTS, DEFAULT_SETTINGS } from '@/stores/settings'
import { useRules } from '@/stores/rules'
import { useHistory } from '@/stores/history'
import { useConnectivity } from '@/stores/connectivity'
import { useLock } from '@/stores/lock'
import { OfflineError } from '@/services/scraper'
import { splitSentences, buildChunks, speak, cancelSpeech, ttsSupported, openTtsInstall } from '@/services/tts'
import AppIcon from '@/components/AppIcon.vue'
import BackLink from '@/components/BackLink.vue'
import { addBackHandler } from '@/services/backNav'
import { setBarsDark, setChromeBg } from '@/services/systemBars'
import SegmentedControl from '@/components/SegmentedControl.vue'
import VoicePicker from '@/components/VoicePicker.vue'

const props = defineProps({ novelId: String, chapterId: String })
const router = useRouter()
const lib = useLibrary()
const settings = useSettings()
const rules = useRules()
const history = useHistory()
const net = useConnectivity()
const lock = useLock()

const rs = settings.reader
const tts = settings.tts
const novel = computed(() => lib.novel(props.novelId))
const allChapters = computed(() => lib.chaptersOf(props.novelId))

// ---------- theme ----------
const THEMES = {
  light: { bg: '#FFFFFF', text: '#1C1D21', muted: '#5E636E', line: '#E6E8EC', accent: '#3D4FD1', onAccent: '#FFFFFF', sheet: '#FFFFFF', chip: '#F0F1F4' },
  sepia: { bg: '#F5EDDC', text: '#3A2E22', muted: '#6B5A46', line: '#E2D6BE', accent: '#94461C', onAccent: '#FFFFFF', sheet: '#FBF5E8', chip: '#EDE3CD' },
  dark: { bg: '#121317', text: '#D8DAE0', muted: '#9AA0AC', line: '#262931', accent: '#8E9BFF', onAccent: '#121317', sheet: '#1B1D23', chip: '#262931' }
}
// The strips behind the status bar and gesture bar take the reader's colour while it's open.
watch(() => rs.theme, (t) => {
  setChromeBg((THEMES[t] || THEMES.light).bg)
  setBarsDark(t === 'dark')
}, { immediate: true })

const themeVars = computed(() => {
  const t = THEMES[rs.theme] || THEMES.light
  const hl = rs.theme === 'dark' ? '#323A70' : HIGHLIGHTS[tts.highlight]
  return { '--r-bg': t.bg, '--r-text': t.text, '--r-muted': t.muted, '--r-line': t.line, '--r-accent': t.accent, '--r-on-accent': t.onAccent, '--r-sheet': t.sheet, '--r-chip': t.chip, '--r-hl': hl }
})
const contentStyle = computed(() => ({
  fontFamily: READER_FONTS[rs.font]?.[1],
  fontSize: rs.fontSize + 'px',
  lineHeight: rs.lineHeight,
  textAlign: rs.align,
  padding: `8px ${{ narrow: 16, normal: 24, wide: 40 }[rs.margin]}px ${sheet.value === 'tts' ? ttsSheetH.value + 24 : 80}px`
}))
function resetText() { Object.assign(rs, { ...DEFAULT_SETTINGS.reader, theme: rs.theme }) }

// ---------- chapters ----------
const loaded = ref([])         // [{ id, num, title, paras: [[{id, text}]] }]
const raw = new Map()          // chapterId → original paragraphs
const sentences = ref([])      // flat [{ id, chapterId, paraIndex, text }]
const loadingNext = ref(false)
const blocked = ref(false)
const startError = ref('')
const rulesOn = ref(true)
const activeRules = computed(() => rules.forNovel(props.novelId).filter((r) => r.enabled).length)

const nextChapter = computed(() => {
  const last = loaded.value[loaded.value.length - 1]
  if (!last) return null
  return allChapters.value.find((c) => c.num === last.num + 1) || null
})
const atEnd = computed(() => !nextChapter.value && listEnded.value)

function rebuild() {
  let id = 0
  const flat = []
  loaded.value = loaded.value.map((ch) => {
    const paras = rules.apply(raw.get(ch.id) || [], props.novelId, { enabled: rulesOn.value })
      .map((p, pi) => splitSentences(p).map((text) => {
        const s = { id: id++, chapterId: ch.id, paraIndex: pi, text }
        flat.push(s)
        return s
      }))
    return { ...ch, paras }
  })
  sentences.value = flat
}

async function appendChapter(chapter, { countHits = true } = {}) {
  const content = await lib.getChapterContent(chapter.id)
  raw.set(chapter.id, content.paragraphs)
  if (countHits) rules.apply(content.paragraphs, props.novelId, { enabled: rulesOn.value, countHits: true })
  loaded.value.push({ id: chapter.id, num: chapter.num, title: content.title || chapter.title, paras: [] })
  rebuild()
}

const listEnded = ref(false)
const nextError = ref('')   // set when loading the next chapter failed; auto-loading stops until Retry
async function loadNext({ manual = false } = {}) {
  if (loadingNext.value || !loaded.value.length) return false
  if (nextError.value && !manual) return false
  nextError.value = ''
  if (!nextChapter.value && listEnded.value) return false
  loadingNext.value = true
  blocked.value = false
  let next = nextChapter.value
  try {
    // The site's chapter list may be partial: follow the last chapter's "next" link.
    if (!next) {
      next = await lib.discoverNext(props.novelId)
      if (!next) { listEnded.value = true; return false }
    }
    await appendChapter(next)
    return true
  } catch (e) {
    if (e instanceof OfflineError || !net.online) blocked.value = true
    else nextError.value = `Couldn’t load ${next ? 'chapter ' + next.num : 'the next chapter'}: ${e.message}`
    return false
  } finally {
    loadingNext.value = false
  }
}
async function retryNext() { await net.retry(); if (net.online) loadNext({ manual: true }) }

function toggleRules() { rulesOn.value = !rulesOn.value; rebuild() }
watch(() => rules.rules, rebuild, { deep: true })

// ---------- scrolling + progress ----------
const scroller = ref(null)
const cur = ref(0)
const pct = ref(0)
let raf = 0
function onScroll() {
  if (raf) return
  raf = requestAnimationFrame(() => { raf = 0; measure() })
}
function measure() {
  const el = scroller.value
  if (!el) return
  const arts = el.querySelectorAll('article')
  let ci = 0
  arts.forEach((a, i) => { if (a.offsetTop <= el.scrollTop + 140) ci = i })
  const a = arts[ci]
  let frac = a ? (el.scrollTop + el.clientHeight * 0.6 - a.offsetTop) / Math.max(1, a.offsetHeight) : 0
  if (el.scrollTop + el.clientHeight >= el.scrollHeight - 4 && !nextChapter.value) frac = 1
  const p = Math.round(Math.max(0, Math.min(1, frac)) * 100)
  // Chapters scrolled past are finished.
  for (let k = 0; k < ci; k++) lib.setProgress(loaded.value[k].id, 100)
  if (ci !== cur.value || p !== pct.value) {
    cur.value = ci
    pct.value = p
    if (loaded.value[ci]) {
      lib.setProgress(loaded.value[ci].id, p)
      history.log({ novelId: props.novelId, chapterId: loaded.value[ci].id, mode: 'read', pct: p, finished: p >= 98 })
    }
  }
  if (settings.autoNext && el.scrollTop + el.clientHeight > el.scrollHeight - 600) loadNext()
}

const curChapter = computed(() => loaded.value[cur.value])
const curTitle = computed(() => (curChapter.value ? `Ch. ${curChapter.value.num} · ${curChapter.value.title}` : novel.value?.title || ''))
const chOf = computed(() => (curChapter.value ? `Ch. ${curChapter.value.num} of ${allChapters.value.length} · ${pct.value}%` : ''))

// Reading time → history (one minute per visible, active minute).
const minuteTimer = setInterval(() => {
  if (document.hidden || playing.value || !curChapter.value) return
  history.log({ novelId: props.novelId, chapterId: curChapter.value.id, mode: 'read', pct: pct.value, addMinutes: 1 })
}, 60e3)

// ---------- read aloud ----------
// The loaded text is split into chunks first (Settings → Read aloud rules). Everything below
// works on chunks: what is spoken, the highlight, prev/next, tap-to-play and the status line.
const sheet = ref('none')
const playing = ref(false)
const curChunk = ref(-1)
let session = 0
let listenStart = 0
const ttsError = ref('')
const showVoice = ref(false)
// Read-aloud sheet height, so the chapter text can scroll clear of it.
const ttsSheet = ref(null)
const ttsSheetH = ref(0)
let ttsRo = null
watch(ttsSheet, (el) => {
  ttsRo?.disconnect()
  ttsSheetH.value = el ? el.offsetHeight : 0
  if (el && typeof ResizeObserver !== 'undefined') (ttsRo = new ResizeObserver(() => { ttsSheetH.value = el.offsetHeight })).observe(el)
})
onBeforeUnmount(() => ttsRo?.disconnect())
// Swipe the handle: down collapses, up expands.
let grabY = null
function grabStart(e) { grabY = e.touches[0].clientY }
function grabEnd(e) {
  if (grabY == null) return
  const dy = e.changedTouches[0].clientY - grabY
  grabY = null
  if (Math.abs(dy) < 24) return // a tap: the click handler toggles
  e.preventDefault()
  tts.collapsed = dy > 0
}

// Android back: collapse, then close an open sheet before leaving the reader.
const offBack = addBackHandler(() => {
  if (sheet.value === 'none') return false
  if (sheet.value === 'tts' && !tts.collapsed) { tts.collapsed = true; return true }
  if (sheet.value === 'tts') closeTts(); else sheet.value = 'none'
  return true
})
onBeforeUnmount(offBack)
const isAndroidApp = !!window.Capacitor?.isNativePlatform?.()

const chunks = computed(() => buildChunks(sentences.value, { minChars: tts.minChars, breakAtParagraph: tts.breakAtParagraph }))
const chunkOfSentence = computed(() => {
  const m = new Map()
  chunks.value.forEach((c, i) => c.sentenceIds.forEach((id) => { if (!m.has(id)) m.set(id, i) }))
  return m
})
const hlSet = computed(() => new Set(chunks.value[curChunk.value]?.sentenceIds || []))
// Rules toggled or chunk settings changed: positions no longer line up, so start over.
watch(() => [tts.minChars, tts.breakAtParagraph, rulesOn.value], () => { stop(); curChunk.value = -1 })

function toggleSheet(name) {
  if (sheet.value === 'tts' && name !== 'tts') stop()
  sheet.value = sheet.value === name ? 'none' : name
}
function closeTts() { stop(); sheet.value = 'none'; curChunk.value = -1 }

function firstVisibleChunk() {
  const el = scroller.value
  if (!el) return 0
  for (const node of el.querySelectorAll('[data-s]')) {
    if (node.offsetTop >= el.scrollTop + 10) return chunkOfSentence.value.get(+node.dataset.s) ?? 0
  }
  return 0
}

function scrollToChunk(i) {
  const el = scroller.value
  const id = chunks.value[i]?.sentenceIds[0]
  const node = id != null && el?.querySelector(`[data-s="${id}"]`)
  if (!node) return
  el.scrollTo({ top: Math.max(0, node.offsetTop - el.clientHeight * 0.3), behavior: 'smooth' })
}

async function playFrom(start) {
  const my = ++session
  ttsError.value = ''
  playing.value = true
  listenStart = Date.now()
  let i = start
  const startChapter = chunks.value[i]?.chapterId
  while (playing.value && my === session) {
    if (i >= chunks.value.length) {
      // End of loaded text: pull in the next chapter, or stop.
      if (tts.sleepTimer === 'endOfChapter') break
      if (!(await loadNext()) || i >= chunks.value.length) break
    }
    const chunk = chunks.value[i]
    if (tts.sleepTimer === 'endOfChapter' && startChapter && chunk.chapterId !== startChapter) break
    curChunk.value = i
    if (tts.followAlong) scrollToChunk(i)
    setMediaSession()
    // Preload the next chapter when close to the end.
    if (chunks.value.length - i < 4) loadNext()
    try {
      await speak(chunk.text, { rate: tts.rate, pitch: tts.pitch, voiceURI: tts.voiceURI })
    } catch (e) {
      if (my === session && e?.message !== 'cancel') ttsError.value = `Couldn’t read aloud: ${e?.message || e?.error || 'the speech engine failed'}`
      break
    }
    if (my !== session) return
    const after = chunks.value[i + 1]
    if (!after || after.chapterId !== chunk.chapterId) history.log({ novelId: props.novelId, chapterId: chunk.chapterId, mode: 'listened', pct: 100, finished: true })
    i++
  }
  if (my === session) stop()
}

function stop() {
  session++
  if (playing.value && listenStart) {
    const mins = Math.round((Date.now() - listenStart) / 60e3)
    const c = chunks.value[curChunk.value]
    if (c && mins > 0) history.log({ novelId: props.novelId, chapterId: c.chapterId, mode: 'listened', pct: pct.value, addMinutes: mins })
  }
  playing.value = false
  listenStart = 0
  cancelSpeech()
}

function togglePlay() {
  if (playing.value) stop()
  else playFrom(curChunk.value >= 0 ? curChunk.value : firstVisibleChunk())
}
function step(d) {
  if (!chunks.value.length) return
  const from = curChunk.value < 0 ? firstVisibleChunk() : curChunk.value
  const target = Math.max(0, Math.min(chunks.value.length - 1, from + d))
  const was = playing.value
  stop()
  curChunk.value = target
  scrollToChunk(target)
  if (was) playFrom(target)
}
function onTextClick(e) {
  if (sheet.value !== 'tts') return
  const s = e.target.closest?.('[data-s]')
  const i = s && chunkOfSentence.value.get(+s.dataset.s)
  if (i == null) return
  stop()
  playFrom(i)
}
// Restart the current chunk when the speed, pitch or voice changes mid-speech.
watch(() => [tts.rate, tts.pitch, tts.voiceURI], () => { if (playing.value) { const at = curChunk.value; stop(); playFrom(at) } })

const ttsTitle = computed(() => {
  const c = chunks.value[curChunk.value]
  const ch = c ? loaded.value.find((x) => x.id === c.chapterId) : curChapter.value
  return ch ? `Chapter ${ch.num} · ${ch.title}` : ''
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

function setMediaSession() {
  if (!('mediaSession' in navigator)) return
  const showTitle = !lock.enabled || lock.showTitleOnLockScreen
  navigator.mediaSession.metadata = new window.MediaMetadata({
    title: showTitle ? ttsTitle.value : 'Reading aloud',
    artist: showTitle ? novel.value?.title || '' : 'Chapterly',
    album: 'Chapterly'
  })
  navigator.mediaSession.setActionHandler('play', () => !playing.value && togglePlay())
  navigator.mediaSession.setActionHandler('pause', () => playing.value && togglePlay())
  navigator.mediaSession.setActionHandler('previoustrack', () => step(-1))
  navigator.mediaSession.setActionHandler('nexttrack', () => step(1))
}

// Pause speech when the page is hidden unless "keep reading in background" is on.
function onVisibility() { if (document.hidden && playing.value && !tts.background) stop() }

// ---------- wake lock ----------
let wakeLock = null
async function requestWake() {
  if (!settings.keepAwake || !('wakeLock' in navigator) || document.hidden) return
  try { wakeLock = await navigator.wakeLock.request('screen') } catch { /* not allowed */ }
}
function onVisibilityWake() { if (!document.hidden) requestWake() }

// ---------- lifecycle ----------
async function start() {
  stop()
  loaded.value = []
  raw.clear()
  sentences.value = []
  blocked.value = false
  listEnded.value = false
  nextError.value = ''
  startError.value = ''
  await lib.loadNovel(props.novelId).catch(() => {})
  const chapter = (props.chapterId && lib.chapter(props.chapterId)) || lib.continueChapter(props.novelId)
  if (!chapter) { startError.value = 'No chapters yet.'; return }
  if (!props.chapterId) router.replace(`/read/${props.novelId}/${chapter.id}`)
  try {
    await appendChapter(chapter)
  } catch (e) {
    loaded.value = []
    startError.value = e instanceof OfflineError ? `Chapter ${chapter.num} isn’t downloaded and you’re offline.` : `Couldn’t load chapter ${chapter.num}: ${e.message}`
    return
  }
  await nextTick()
  const last = novel.value?.lastRead
  if (settings.resume && last?.chapterId === chapter.id && last.pct > 0 && last.pct < 100) {
    const a = scroller.value?.querySelector('article')
    if (a) scroller.value.scrollTop = a.offsetTop + (a.offsetHeight * last.pct) / 100 - scroller.value.clientHeight * 0.6
  }
  measure()
}

onMounted(() => {
  start()
  requestWake()
  document.addEventListener('visibilitychange', onVisibility)
  document.addEventListener('visibilitychange', onVisibilityWake)
})
onBeforeUnmount(() => {
  setChromeBg(null)
  setBarsDark(settings.isDark)
  stop()
  clearInterval(minuteTimer)
  document.removeEventListener('visibilitychange', onVisibility)
  document.removeEventListener('visibilitychange', onVisibilityWake)
  wakeLock?.release?.().catch(() => {})
})
watch(() => [props.novelId, props.chapterId], ([n, c], [pn]) => {
  // Ignore the URL update start() makes itself; restart for a different novel or a chapter not on screen.
  if (n === pn && c && loaded.value.some((x) => x.id === c)) return
  start()
})
</script>

<style lang="less" scoped>
.reader {
  max-width: 760px; margin: 0 auto; height: 100%;
  display: flex; flex-direction: column; position: relative; overflow: hidden;
  background: var(--r-bg); color: var(--r-text);
  .icon-btn { color: var(--r-text); &:hover, &.on { background: var(--r-chip); } }
}
.bar {
  display: flex; align-items: center; gap: 4px; padding: 12px 8px 8px;
  .title { flex: 1; min-width: 0; text-align: center;
    .t { font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .s { font-size: 12px; color: var(--r-muted); } }
}
.progress { height: 2px; background: var(--r-line); div { height: 100%; background: var(--r-accent); transition: width .2s; } }
.scroller { flex: 1; overflow-y: auto; }
.content { max-width: 680px; margin: 0 auto; }
article { padding-top: 24px; }
.ch-label { font: 600 12px @font-ui; letter-spacing: .08em; text-transform: uppercase; color: var(--r-muted); }
h2 { margin: 6px 0 20px; font-size: 1.45em; line-height: 1.25; font-weight: 600; }
p { margin: 0 0 1em; }
span.hl { background: var(--r-hl); border-radius: 4px; box-decoration-break: clone; -webkit-box-decoration-break: clone; }
span.tap { cursor: pointer; }
.ch-end { margin: 32px 0 8px; padding: 12px 0; border-top: 1px solid var(--r-line); border-bottom: 1px solid var(--r-line);
  text-align: center; font: 600 12px @font-ui; letter-spacing: .08em; text-transform: uppercase; color: var(--r-muted); }
.loader, .end, .more { text-align: center; padding: 32px 0; font: 14px @font-ui; color: var(--r-muted); }
.blocked { text-align: center; padding: 32px 8px; display: flex; flex-direction: column; align-items: center; gap: 10px; font-family: @font-ui; color: var(--r-muted);
  h3 { margin: 4px 0 0; color: var(--r-text); font-size: 18px; } p { margin: 0; font-size: 14px; line-height: 1.5; text-align: center; } }
.error { font: 14px @font-ui; color: #B3261E; padding-top: 24px; }
.btn.primary { background: var(--r-accent); color: var(--r-on-accent); }
.btn.secondary { background: transparent; color: var(--r-text); border-color: var(--r-line); }

.scrim { position: absolute; inset: 0; background: rgba(0,0,0,.25); z-index: 4; }
.sheet {
  position: absolute; left: 0; right: 0; bottom: 0; z-index: 5;
  background: var(--r-sheet); color: var(--r-text); font-family: @font-ui;
  border-radius: 22px 22px 0 0; box-shadow: 0 -8px 30px rgba(0,0,0,.18);
  padding: 8px 20px 20px;
  display: flex; flex-direction: column; gap: 14px;
  .grab { width: 40px; height: 4px; border-radius: 2px; background: var(--r-line); align-self: center; margin-bottom: 4px; }
  button.grab { .reset-button(); width: 64px; height: 20px; margin: -6px 0 -4px; display: flex; align-items: center; justify-content: center; background: transparent;
    &::before { content: ''; width: 40px; height: 4px; border-radius: 2px; background: var(--r-line); } }
  .row { display: flex; align-items: center; gap: 12px; .lbl { width: 92px; flex: none; font-size: 13px; color: var(--r-muted); } :deep(.segmented) { flex: 1; border-color: var(--r-line); button[aria-pressed="true"] { background: var(--r-text); color: var(--r-bg); } } }
  .link-btn { color: var(--r-accent); align-self: center; }
}
.size { justify-content: space-between;
  span { font-weight: 600; }
  .sz { .reset-button(); width: 64px; height: 44px; border-radius: 12px; background: var(--r-chip); font-size: 15px; font-weight: 600; &.big { font-size: 20px; } } }
.fonts { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px;
  button { .reset-button(); height: 48px; border-radius: 12px; background: var(--r-chip); font-size: 15px; border: 2px solid transparent;
    &[aria-pressed="true"] { border-color: var(--r-accent); } } }
.themes { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px;
  button { .reset-button(); height: 44px; border-radius: 12px; font-weight: 600; border: 2px solid var(--r-line);
    &.th-light { background: #FFFFFF; color: #1C1D21; } &.th-sepia { background: #F5EDDC; color: #3A2E22; } &.th-dark { background: #121317; color: #D8DAE0; }
    &[aria-pressed="true"] { border-color: var(--r-accent); } } }
.rules-row { display: flex; align-items: center; gap: 12px;
  .txt { flex: 1; } .l { font-size: 15px; } .h { font-size: 12px; color: var(--r-muted); margin-top: 2px; a { color: var(--r-accent); } } }
.switch { .reset-button(); flex: none; width: 50px; height: 30px; padding: 3px; border-radius: 15px; background: var(--r-line); display: flex;
  span { width: 24px; height: 24px; border-radius: 12px; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.25); }
  &[aria-checked="true"] { background: var(--r-accent); justify-content: flex-end; } }
.tts-head { display: flex; align-items: center; gap: 4px;
  .txt { .reset-button(); flex: 1; min-width: 0; text-align: left; padding: 4px 0; }
  .l { font-weight: 600; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .h { font-size: 12px; color: var(--r-muted); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } }
.tts-bar { height: 4px; border-radius: 2px; background: var(--r-line); overflow: hidden; div { height: 100%; background: var(--r-accent); } }
.controls { display: flex; align-items: center; justify-content: center; gap: 24px;
  .play { .reset-button(); width: 52px; height: 52px; border-radius: 26px; background: var(--r-accent); color: var(--r-on-accent); display: flex; align-items: center; justify-content: center; } }
.tts-head .controls { gap: 2px; flex: none;
  .play { width: 40px; height: 40px; border-radius: 20px; margin: 0 2px; } }
.hint { margin: 0; font-size: 12px; color: var(--r-muted); text-align: center; }
.sheet.tts {
  // The voice picker uses the app's colour tokens: map them to the reader theme here.
  --surface: var(--r-chip); --text: var(--r-text); --line: var(--r-line); --muted: var(--r-muted);
  --accent: var(--r-accent); --bg: var(--r-bg); --chip: var(--r-chip);
  max-height: 85%; overflow-y: auto; gap: 10px; padding: 8px 16px 14px;
  .voice-toggle { align-self: center; min-height: 32px; font-size: 13px; }
  .row .lbl { width: auto; }
  &.mini { gap: 6px; padding-bottom: 8px; }
}
.tts-error { text-align: center; font-size: 13px; color: #B3261E; p { margin: 0 0 4px; } .link-btn { color: var(--r-accent); min-height: 36px; } }
</style>
