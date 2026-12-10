import { defineStore } from 'pinia'
import { reactive, ref, computed, toRefs, watch } from 'vue'
import { load } from '@/services/storage'
import { persist } from './persist'

export const DEFAULT_SETTINGS = {
  theme: 'dark',
  reader: { theme: 'dark', fontSize: 18, lineHeight: 1.6, font: 'literata', margin: 'normal', align: 'left' },
  tts: { voiceURI: null, rate: 1, pitch: 1, voiceAllLanguages: false, highlight: 'indigo', minChars: 200, breakAtParagraph: true, prefetch: 5, background: true, followAlong: true, sleepTimer: 'off', collapsed: false },
  keepAwake: true,
  volumeKeysScroll: false,
  autoNext: true,
  resume: true,
  markReadWhen: 'end',
  updateEveryHours: 6,
  wifiOnly: true,
  notifyNew: true,
  autoDownload: false,
  corsProxy: '',
  sourceType: 'novel',         // Sources / catalog tab: 'novel' | 'comic'
  catalogUrl: '',              // empty = the default catalog (src/stores/catalog.js)
  backupAt: null
}

export const HIGHLIGHTS = { indigo: '#C9D0FF', amber: '#F5D58A', mint: '#BDE8D2', rose: '#F6C6D0' }
export const READER_FONTS = {
  literata: ['Literata', 'Literata, Georgia, serif'],
  lora: ['Lora', 'Lora, Georgia, serif'],
  inter: ['Inter', 'Inter, system-ui, sans-serif'],
  atkinson: ['Atkinson', '"Atkinson Hyperlegible", system-ui, sans-serif']
}

const SETTINGS_VERSION = 3

function merge(def, val) {
  const out = { ...def, ...(val || {}) }
  out.reader = { ...def.reader, ...(val?.reader || {}) }
  out.tts = { ...def.tts, ...(val?.tts || {}) }
  // Settings saved before version 2 had paragraph breaks switched off automatically, not by
  // the user: turn them back on once. After that the user's choice is kept.
  if (val && !(val.version >= SETTINGS_VERSION)) out.tts.breakAtParagraph = true
  // Before version 3 the sleep timer defaulted to "End of chapter", so read aloud stopped at
  // every chapter end. It's off by default now: switch it off once for older settings.
  if (val && !(val.version >= 3) && out.tts.sleepTimer === 'endOfChapter') out.tts.sleepTimer = 'off'
  out.version = SETTINGS_VERSION
  // Older versions stored a maximum chunk size instead of a minimum.
  delete out.tts.maxChars
  delete out.tts.breakAtSentence
  return out
}

export const useSettings = defineStore('settings', () => {
  const s = reactive(merge(DEFAULT_SETTINGS, load('settings')))
  persist('settings', s)

  const mq = window.matchMedia('(prefers-color-scheme: dark)')
  const systemDark = ref(mq.matches)
  mq.addEventListener('change', (e) => (systemDark.value = e.matches))
  const isDark = computed(() => s.theme === 'dark' || (s.theme === 'system' && systemDark.value))

  // The app theme and the reader theme follow each other: a dark app reads in the dark theme, and
  // a light app in light (or sepia, which is kept). Picking dark or light in the reader switches
  // the app too; 'system' stays while it already gives the right shade.
  const syncReader = (dark) => {
    if (dark) s.reader.theme = 'dark'
    else if (s.reader.theme === 'dark') s.reader.theme = 'light'
  }
  syncReader(isDark.value)
  watch(isDark, syncReader)
  watch(() => s.reader.theme, (t) => {
    const dark = t === 'dark'
    if (isDark.value !== dark) s.theme = dark ? 'dark' : 'light'
  })

  function replace(next) {
    Object.assign(s, merge(DEFAULT_SETTINGS, next))
    syncReader(isDark.value)
  }
  return { ...toRefs(s), state: s, isDark, replace }
})
