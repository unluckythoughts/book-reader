<template lang="pug">
.reader(:class="['rt-' + rs.theme, { comic: isComic }]" :style="themeVars")
  //- Comics: the bar floats over the pages, hidden until the pages are tapped.
  .top(:class="{ float: isComic, hidden: isComic && !chromeShown }" :aria-hidden="isComic && !chromeShown ? 'true' : null")
   header.bar
    BackLink.icon-btn(:to="`/novel/${novelId}`" aria-label="Back to chapters")
      AppIcon(name="back" :stroke="2")
    button.title(type="button" aria-label="Chapters" :aria-expanded="String(sheet === 'chapters')" @click="toggleSheet('chapters')")
      .t {{ curTitle }} #[AppIcon(name="chevronDown" :size="14" :stroke="2.2")]
      .s {{ chOf }}
    button.icon-btn(v-if="!isComic" type="button" aria-label="Text settings" :aria-expanded="String(sheet === 'settings')" :class="{ on: sheet === 'settings' }" @click="toggleSheet('settings')")
      AppIcon(name="textSize")
    button.icon-btn(v-if="!isComic" type="button" aria-label="Read aloud" :aria-expanded="String(sheet === 'tts')" :class="{ on: sheet === 'tts' }" @click="toggleSheet('tts')")
      AppIcon(name="headphones")
   .progress: div(:style="{ width: pct + '%' }")

  .scroller(ref="scroller" @scroll.passive="onScroll" @click="onTextClick")
    .content(:style="contentStyle")
      p.error(v-if="startError") {{ startError }}
      .loader.first(v-else-if="!loaded.length" role="status")
        .spinner
        | {{ startChapter ? `Loading chapter ${startChapter.num}…` : 'Loading…' }}
      article(v-for="(ch, ci) in loaded" :key="ch.id" :data-ch="ci")
        .ch-label Chapter {{ ch.num }}
        h2 {{ ch.title }}
        .pages(v-if="ch.images")
          img(v-for="(src, ii) in ch.images" :key="ii" :src="src" :alt="`Page ${ii + 1}`" loading="lazy" decoding="async" referrerpolicy="no-referrer" @load="pageLoaded" @error="pageFailed")
        p(v-else v-for="(para, pi) in ch.paras" :key="pi")
          span(v-for="s in para" :key="s.id" :data-s="s.id" :class="{ hl: hlSet.has(s.id), tap: sheet === 'tts' }")
            template(v-if="rs.showInvisible")
              template(v-for="(sg, k) in markInvisible(s.text)" :key="k")
                span.inv(v-if="sg.mark" :data-label="sg.mark.label" :data-esc="sg.mark.escape" :title="sg.mark.code + ' — tap to hide or replace'") {{ sg.text }}
                template(v-else) {{ sg.text }}
              | {{ ' ' }}
            template(v-else) {{ s.text + ' ' }}
        .ch-end End of chapter {{ ch.num }}
      .loader(v-if="loadingNext" role="status")
        .spinner
        | {{ nextChapter ? `Loading chapter ${nextChapter.num}…` : 'Loading next chapter…' }}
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

  //- ---------- Chapters sheet ----------
  .scrim(v-if="sheet === 'chapters'" @click="closeSettings")
  section.sheet.chapters(v-if="sheet === 'chapters'" aria-label="Chapters")
    .grab
    .ch-nav
      button.btn.secondary(type="button" :disabled="!prevChapter" @click="goToChapter(prevChapter)") ‹ Previous
      span {{ allChapters.length }} chapters
      button.btn.secondary(type="button" :disabled="!nextInList" @click="goToChapter(nextInList)") Next ›
    ul.ch-list(ref="chList")
      li(v-for="c in sortedChapters" :key="c.id")
        button(type="button" :aria-current="c.id === curChapter?.id ? 'true' : null" :class="{ read: c.read }" @click="goToChapter(c)")
          span.n {{ c.num }}
          span.tt {{ c.title }}
          AppIcon(v-if="c.downloaded" name="download" :size="14")

  //- ---------- Text settings sheet ----------
  .scrim(v-if="sheet === 'settings'" @click="closeSettings")
  section.sheet(v-if="sheet === 'settings'" :aria-label="isComic ? 'Theme' : 'Text settings'")
    .grab
    template(v-if="!isComic")
     .row.size
       button.sz(type="button" aria-label="Smaller text" @click="rs.fontSize = Math.max(13, rs.fontSize - 1)") A−
       span {{ rs.fontSize }} px
       button.sz.big(type="button" aria-label="Larger text" @click="rs.fontSize = Math.min(30, rs.fontSize + 1)") A+
     .fonts
       button(v-for="(f, key) in READER_FONTS" :key="key" type="button" :aria-pressed="String(rs.font === key)" :style="{ fontFamily: f[1] }" @click="rs.font = key") {{ f[0] }}
     .row.spacing
       label.lbl(for="line-height") Line spacing
       .ctrl
         button(type="button" aria-label="Less line spacing" @click="rs.lineHeight = Math.max(0.9, +(rs.lineHeight - 0.1).toFixed(1))") −
         input#line-height(v-model.number="rs.lineHeight" type="range" min="0.9" max="1.9" step="0.1")
         button(type="button" aria-label="More line spacing" @click="rs.lineHeight = Math.min(1.9, +(rs.lineHeight + 0.1).toFixed(1))") +
         b {{ rs.lineHeight.toFixed(1) }}
    .row(v-if="!isComic")
      span.lbl Margins
      SegmentedControl(v-model="rs.margin" :options="[{ value: 'narrow', label: 'Narrow' }, { value: 'normal', label: 'Normal' }, { value: 'wide', label: 'Wide' }]" label="Margins")
    .row(v-if="!isComic")
      span.lbl Alignment
      SegmentedControl(v-model="rs.align" :options="[{ value: 'left', label: 'Left' }, { value: 'justify', label: 'Justify' }]" label="Alignment")
    .themes
      button(v-for="t in ['light', 'sepia', 'dark']" :key="t" type="button" :class="'th-' + t" :aria-pressed="String(rs.theme === t)" @click="rs.theme = t") {{ t[0].toUpperCase() + t.slice(1) }}
    .rules-row(v-if="!isComic")
      .txt
        .l Show hidden characters
        .h Marks invisible and unusual spaces. Tap one to make a rule for it.
      button.switch(type="button" role="switch" :aria-checked="String(!!rs.showInvisible)" aria-label="Show hidden characters" @click="rs.showInvisible = !rs.showInvisible")
        span
    .rules-row(v-if="!isComic")
      .txt
        .l Hide & replace text
        .h {{ rulesOn ? activeRules + ' rules on' : 'Off' }} · #[router-link(:to="`/novel/${novelId}/rules`") Edit rules]
      button.switch(type="button" role="switch" :aria-checked="String(rulesOn)" aria-label="Apply hide & replace rules" @click="toggleRules")
        span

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
        button.play(type="button" :aria-label="playing ? 'Pause' : 'Play (long-press to stop)'" @click="onPlayClick" @pointerdown="pressStart" @pointerup="pressEnd" @pointerleave="pressEnd" @pointercancel="pressEnd" @contextmenu.prevent)
          AppIcon(:name="playing ? 'pause' : 'play'" :size="20" :filled="!playing" :stroke="playing ? 2.4 : 1.8")
        button.icon-btn(type="button" aria-label="Next part" @click="step(1)")
          AppIcon(name="next" :size="20")
      button.icon-btn(v-else type="button" aria-label="Collapse read aloud" @click="tts.collapsed = true")
        AppIcon(name="chevronDown")
    template(v-if="!tts.collapsed")
      .controls
        button.icon-btn(type="button" aria-label="Previous part" @click="step(-1)")
          AppIcon(name="prev" :size="22")
        button.play(type="button" :aria-label="playing ? 'Pause' : 'Play (long-press to stop)'" @click="onPlayClick" @pointerdown="pressStart" @pointerup="pressEnd" @pointerleave="pressEnd" @pointercancel="pressEnd" @contextmenu.prevent)
          AppIcon(:name="playing ? 'pause' : 'play'" :size="24" :filled="!playing" :stroke="playing ? 2.4 : 1.8")
        button.icon-btn(type="button" aria-label="Next part" @click="step(1)")
          AppIcon(name="next" :size="22")
      .row
      span.lbl Speed
      SegmentedControl(v-model="tts.rate" :options="[0.75, 1, 1.25, 1.5, 2].map((v) => ({ value: v, label: v + '×' }))" label="Speed")
      button.link-btn.voice-toggle(type="button" :aria-expanded="String(showVoice)" @click="showVoice = !showVoice") {{ showVoice ? 'Hide voice options' : 'Voice & pitch' }}
      VoicePicker(v-if="showVoice" :tts="tts" id="reader-voice")
      p.hint(v-if="!ttsSupported()") This browser has no speech engine — highlighting runs at reading pace.
      p.hint(v-else) Tap any sentence to read from its part. Long-press play to stop.
    .tts-error(v-if="ttsError" role="alert")
      p {{ ttsError }}
      button.link-btn(v-if="isAndroidApp" type="button" @click="openTtsInstall") Install voice data
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useLibrary } from '@/stores/library'
import { useSettings, READER_FONTS, HIGHLIGHTS } from '@/stores/settings'
import { useRules } from '@/stores/rules'
import { useHistory } from '@/stores/history'
import { useConnectivity } from '@/stores/connectivity'
import { useReading } from '@/stores/reading'
import { OfflineError } from '@/services/scraper'
import { ttsSupported, openTtsInstall } from '@/services/tts'
import { markInvisible } from '@/services/textRules'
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
// The loaded chapters and the read-aloud player live in a store, so read aloud keeps going
// after the reader closes (see src/stores/reading.js).
const reading = useReading()
const { loaded, loadingNext, blocked, nextError, rulesOn, nextChapter, atEnd, playing, curChunk, ttsError, chunks, chunkOfSentence, chunkChapter, ttsStatus, ttsPct } = storeToRefs(reading)
const { loadNext, retryNext, toggleRules } = reading

const rs = settings.reader
const tts = settings.tts
const novel = computed(() => lib.novel(props.novelId))
// Comic (manga / manhwa) sources: chapters are page images, with no text settings or read aloud.
const isComic = computed(() => lib.source(novel.value?.sourceId)?.type === 'comic')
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
  padding: `8px ${(isComic.value ? 0 : { narrow: 8, normal: 12, wide: 20 }[rs.margin])}px ${sheet.value === 'tts' ? ttsSheetH.value + 24 : 80}px`
}))
// Pages load lazily and change the chapter's height: re-measure progress as they arrive.
function pageLoaded(e) { e.target.classList.add('ok'); onScroll() }
function pageFailed(e) { e.target.classList.add('failed') }

// ---------- chapters ----------
const startError = ref('')
const activeRules = computed(() => rules.forNovel(props.novelId).filter((r) => r.enabled).length)

// ---------- scrolling + progress ----------
const scroller = ref(null)
const cur = ref(0)
const pct = ref(0)
let raf = 0
// Comics: tapping the pages shows or hides the top bar; scrolling on hides it again.
const chromeShown = ref(false)
let lastTop = 0
function onScroll() {
  const top = scroller.value?.scrollTop || 0
  if (chromeShown.value && Math.abs(top - lastTop) > 40) chromeShown.value = false
  if (!chromeShown.value) lastTop = top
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
const sheet = ref('none')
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
  if (sheet.value === 'tts') closeTts(); else if (sheet.value === 'settings' || sheet.value === 'chapters') closeSettings(); else sheet.value = 'none'
  return true
})
onBeforeUnmount(offBack)
const isAndroidApp = !!window.Capacitor?.isNativePlatform?.()

const hlSet = computed(() => new Set(chunks.value[curChunk.value]?.sentenceIds || []))

// Text settings open over read aloud without stopping it; closing them brings the player back.
// The chapters sheet works the same way.
let settingsFromTts = false
function toggleSheet(name) {
  if (name !== 'tts' && sheet.value === name) return closeSettings()
  if (name !== 'tts') settingsFromTts = sheet.value === 'tts' || (sheet.value !== 'none' && settingsFromTts)
  sheet.value = sheet.value === name ? 'none' : name
  if (name === 'chapters' && sheet.value === 'chapters') nextTick(() => chList.value?.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' }))
}
function closeSettings() {
  sheet.value = settingsFromTts || (reading.active && reading.novelId === props.novelId) ? 'tts' : 'none'
}
function closeTts() { reading.close(); sheet.value = 'none' }

// Long-press play while paused stops read aloud and closes the player (it has no close button).
let pressTimer = null
let longPressed = false
function pressStart() {
  longPressed = false
  clearTimeout(pressTimer)
  if (playing.value) return
  pressTimer = setTimeout(() => { longPressed = true; navigator.vibrate?.(30); closeTts() }, 600)
}
function pressEnd() { clearTimeout(pressTimer) }
function onPlayClick() {
  if (longPressed) { longPressed = false; return }
  togglePlay()
}
onBeforeUnmount(() => clearTimeout(pressTimer))

// ---------- chapter picker ----------
const chList = ref(null)
const sortedChapters = computed(() => [...allChapters.value].sort((a, b) => a.num - b.num))
const prevChapter = computed(() => (curChapter.value ? sortedChapters.value.filter((c) => c.num < curChapter.value.num).pop() || null : null))
const nextInList = computed(() => (curChapter.value ? sortedChapters.value.find((c) => c.num > curChapter.value.num) || null : null))
// The chapter being opened, for the loading message.
const startChapter = computed(() => (props.chapterId ? lib.chapter(props.chapterId) : null))
function goToChapter(c) {
  if (!c) return
  closeSettings()
  const i = loaded.value.findIndex((x) => x.id === c.id)
  if (i >= 0) {
    // Already on the page (scrolled on into it): jump there.
    const a = scroller.value?.querySelector(`article[data-ch="${i}"]`)
    if (a) scroller.value.scrollTop = a.offsetTop
    return
  }
  if (sheet.value === 'tts' && !reading.active) sheet.value = 'none'
  router.replace(`/read/${props.novelId}/${c.id}`)
}

function firstVisibleChunk() {
  const el = scroller.value
  if (!el) return 0
  for (const node of el.querySelectorAll('[data-s]')) {
    if (node.offsetTop >= el.scrollTop + 10) return chunkOfSentence.value.get(+node.dataset.s) ?? 0
  }
  return 0
}

function scrollToChunk(i, behavior = 'smooth') {
  const el = scroller.value
  const id = chunks.value[i]?.sentenceIds[0]
  const node = id != null && el?.querySelector(`[data-s="${id}"]`)
  if (!node) return
  el.scrollTo({ top: Math.max(0, node.offsetTop - el.clientHeight * 0.3), behavior })
}
// Keep the spoken part in view (always when stepping while paused).
watch(curChunk, (i) => { if (i >= 0 && (tts.followAlong || !playing.value)) nextTick(() => scrollToChunk(i)) })

function togglePlay() { reading.togglePlay(firstVisibleChunk()) }
function step(d) { reading.step(d, firstVisibleChunk()) }
function onTextClick(e) {
  if (isComic.value) {
    if (e.target.closest?.('a, button')) return
    chromeShown.value = !chromeShown.value
    lastTop = scroller.value?.scrollTop || 0
    return
  }
  const inv = e.target.closest?.('.inv')
  if (inv && window.getSelection()?.isCollapsed) {
    // A marked hidden character: open a new rule for it.
    router.push({ path: `/novel/${props.novelId}/rules`, query: { find: inv.dataset.esc, name: inv.dataset.label } })
    return
  }
  if (sheet.value !== 'tts') return
  if (!window.getSelection()?.isCollapsed) return // finishing a text selection, not a tap
  const s = e.target.closest?.('[data-s]')
  const i = s && chunkOfSentence.value.get(+s.dataset.s)
  if (i == null) return
  reading.stop()
  reading.playFrom(i)
}

const ttsTitle = computed(() => {
  const ch = chunkChapter.value || curChapter.value
  return ch ? `Chapter ${ch.num} · ${ch.title}` : ''
})

// ---------- wake lock ----------
let wakeLock = null
async function requestWake() {
  if (!settings.keepAwake || !('wakeLock' in navigator) || document.hidden) return
  try { wakeLock = await navigator.wakeLock.request('screen') } catch { /* not allowed */ }
}
function onVisibilityWake() { if (!document.hidden) requestWake() }

// ---------- lifecycle ----------
async function start() {
  startError.value = ''
  // Read aloud kept going after the reader closed: pick the same session back up.
  const resume = reading.novelId === props.novelId && reading.active &&
    (!props.chapterId || loaded.value.some((c) => c.id === props.chapterId))
  if (resume) {
    sheet.value = 'tts'
    await nextTick()
    const want = props.chapterId
    if (!want || want === chunkChapter.value?.id) scrollToChunk(curChunk.value, 'auto')
    else {
      const a = scroller.value?.querySelector(`article[data-ch="${loaded.value.findIndex((c) => c.id === want)}"]`)
      if (a) scroller.value.scrollTop = a.offsetTop
    }
    measure()
    return
  }
  reading.open(props.novelId)
  // Wait for the chapter list only when the chapter isn't known yet: a first load of a long list
  // can take a while, and the chapter itself doesn't need it.
  const known = props.chapterId && lib.chapter(props.chapterId)
  const listLoad = lib.loadNovel(props.novelId).catch(() => {})
  if (!known) await listLoad
  const chapter = (props.chapterId && lib.chapter(props.chapterId)) || lib.continueChapter(props.novelId)
  if (!chapter) { startError.value = 'No chapters yet.'; return }
  if (!props.chapterId) router.replace(`/read/${props.novelId}/${chapter.id}`)
  try {
    if (!(await reading.appendChapter(chapter))) return
  } catch (e) {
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
  reading.viewOpen = true
  start()
  requestWake()
  document.addEventListener('visibilitychange', onVisibilityWake)
})
onBeforeUnmount(() => {
  reading.viewOpen = false
  // An open read-aloud session keeps going (or stays paused) after the reader closes.
  if (!reading.active) reading.close()
  setChromeBg(null)
  setBarsDark(settings.isDark)
  clearInterval(minuteTimer)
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
  .title { .reset-button(); flex: 1; min-width: 0; text-align: center; color: inherit; border-radius: 10px; padding: 2px 4px;
    .t :deep(svg) { vertical-align: -2px; color: var(--r-muted); }
    .t { font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .s { font-size: 12px; color: var(--r-muted); } }
}
// Comics: the bar floats over the pages and slides away when hidden.
.top.float { position: absolute; top: 0; left: 0; right: 0; z-index: 3; background: var(--r-bg);
  box-shadow: 0 2px 12px rgba(0,0,0,.2); transition: transform .2s ease, opacity .2s ease;
  &.hidden { transform: translateY(-100%); opacity: 0; pointer-events: none; } }
.progress { height: 2px; background: var(--r-line); div { height: 100%; background: var(--r-accent); transition: width .2s; } }
.scroller { flex: 1; overflow-y: auto; }
.content { max-width: 680px; margin: 0 auto; }
article { padding-top: 24px; }
// Chapter text opts back in to selection (the app disables it globally) so it can be copied.
article h2, article p { -webkit-user-select: text; user-select: text; -webkit-touch-callout: default; }
.ch-label { font: 600 12px @font-ui; letter-spacing: .08em; text-transform: uppercase; color: var(--r-muted); }
h2 { margin: 6px 0 20px; font-size: 1.45em; line-height: 1.25; font-weight: 600; }
p { margin: 0 0 1em; }
// Comic pages: stacked edge to edge; a placeholder height keeps lazy loading and resume sane.
.pages { display: flex; flex-direction: column;
  img { display: block; width: 100%; height: auto; min-height: 60vh; background: var(--r-chip);
    &.ok { min-height: 0; background: none; }
    &.failed { min-height: 120px; } } }
// Comics: pages fill the reader's width (no text-column limit, no padding).
.comic { .content { max-width: none; } .ch-label, h2, .ch-end { margin-left: 12px; margin-right: 12px; } }
// Hidden characters: the label is generated content, so copying text still copies the real one.
span.inv { display: inline-block; font: 600 0.55em/1.5 ui-monospace, monospace; vertical-align: 0.25em; padding: 0 3px; margin: 0 1px;
  border-radius: 4px; background: var(--r-chip); color: var(--r-accent); cursor: pointer;
  &::before { content: attr(data-label); } }
span.hl { background: var(--r-hl); border-radius: 4px; box-decoration-break: clone; -webkit-box-decoration-break: clone; }
span.tap { cursor: pointer; }
.ch-end { margin: 32px 0 8px; padding: 12px 0; border-top: 1px solid var(--r-line); border-bottom: 1px solid var(--r-line);
  text-align: center; font: 600 12px @font-ui; letter-spacing: .08em; text-transform: uppercase; color: var(--r-muted); }
.loader, .end, .more { text-align: center; padding: 32px 0; font: 14px @font-ui; color: var(--r-muted); }
.loader { display: flex; flex-direction: column; align-items: center; gap: 12px; &.first { padding-top: 30vh; } }
.spinner { width: 28px; height: 28px; border-radius: 50%; border: 3px solid var(--r-line); border-top-color: var(--r-accent); animation: spin .8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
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
.spacing { gap: 12px;
  .ctrl { flex: 1; display: flex; align-items: center; gap: 8px;
    input { flex: 1; min-width: 0; accent-color: var(--r-accent); }
    button { .reset-button(); width: 36px; height: 36px; border-radius: 18px; background: var(--r-chip); font-size: 18px; }
    b { width: 28px; text-align: right; font-weight: 600; } } }
.fonts { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px;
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
.sheet.chapters { max-height: 75%; gap: 10px; padding: 8px 12px 12px; }
.ch-nav { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 0 4px;
  span { font-size: 13px; color: var(--r-muted); }
  .btn { min-height: 36px; padding: 0 14px; font-size: 14px; &:disabled { opacity: .4; } } }
.ch-list { list-style: none; margin: 0; padding: 0; overflow-y: auto; min-height: 0; flex: 1;
  button { .reset-button(); width: 100%; display: flex; align-items: center; gap: 12px; padding: 10px 8px; border-radius: 10px; text-align: left; color: var(--r-text); font-size: 14px;
    &.read { color: var(--r-muted); }
    &[aria-current] { background: var(--r-chip); color: var(--r-accent); font-weight: 600; }
    .n { width: 40px; flex: none; text-align: right; font-variant-numeric: tabular-nums; color: var(--r-muted); }
    .tt { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    svg { flex: none; color: var(--r-muted); } } }
.tts-error { text-align: center; font-size: 13px; color: #B3261E; p { margin: 0 0 4px; } .link-btn { color: var(--r-accent); min-height: 36px; } }
</style>
