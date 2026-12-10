<template lang="pug">
.voice-picker
  .row
    label(:for="id") Voice
    select(:id="id" v-model="tts.voiceURI")
      option(:value="null") System default
      optgroup(v-for="g in groups" :key="g.lang" :label="g.label")
        option(v-for="v in g.voices" :key="v.voiceURI" :value="v.voiceURI") {{ v.name }}{{ v.online ? ' · online' : '' }}
  .row.opts
    label.check
      input(type="checkbox" v-model="tts.voiceAllLanguages")
      |  All languages
    span.muted.small(v-if="!loading") {{ shownCount }} {{ shownCount === 1 ? 'voice' : 'voices' }}
  .row
    span.lbl Pitch
    SegmentedControl(v-model="tts.pitch" :options="pitches" label="Pitch")
  .row.actions
    button.btn.secondary(type="button" @click="sample") {{ playing ? 'Playing…' : 'Play sample' }}
    button.btn.secondary(v-if="isAndroidApp" type="button" @click="openTtsInstall") Get more voices
  p.muted.small(v-if="!loading && !voices.length") No voices found. {{ isAndroidApp ? 'Install voice data with “Get more voices”.' : 'This browser has no speech voices.' }}
  p.muted.small(v-else-if="hasOnline") “Online” voices need an internet connection and usually sound more natural.
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { listVoices, languageLabel, previewVoice, openTtsInstall } from '@/services/tts'
import { DEFAULT_VOICE } from '@/stores/settings'
import SegmentedControl from './SegmentedControl.vue'

/** tts: the reactive settings.tts object; the picker edits voiceURI, pitch and voiceAllLanguages. */
const props = defineProps({ tts: { type: Object, required: true }, id: { type: String, default: 'tts-voice' } })

const isAndroidApp = !!window.Capacitor?.isNativePlatform?.()
const voices = ref([])
const loading = ref(true)
const playing = ref(false)
const pitches = [[0.8, '−2'], [0.9, '−1'], [1, '0'], [1.1, '+1'], [1.2, '+2']].map(([value, label]) => ({ value, label }))

onMounted(async () => {
  voices.value = await listVoices()
  loading.value = false
  // The default voice isn't on this device (or this is a browser): show and use the system voice.
  if (voices.value.length && props.tts.voiceURI === DEFAULT_VOICE && !voices.value.some((v) => v.voiceURI === DEFAULT_VOICE)) props.tts.voiceURI = null
})

const prefix = (lang) => (lang || '').toLowerCase().split(/[-_]/)[0]
const myLang = computed(() => {
  const chosen = voices.value.find((v) => v.voiceURI === props.tts.voiceURI)
  return prefix(chosen?.lang || navigator.language || 'en')
})
const shown = computed(() => {
  if (props.tts.voiceAllLanguages) return voices.value
  const mine = voices.value.filter((v) => prefix(v.lang) === myLang.value)
  return mine.length ? mine : voices.value
})
const shownCount = computed(() => shown.value.length)
const hasOnline = computed(() => shown.value.some((v) => v.online))
const groups = computed(() => {
  const out = []
  for (const v of shown.value) {
    let g = out.find((x) => x.lang === v.lang)
    if (!g) out.push((g = { lang: v.lang, label: languageLabel(v.lang), voices: [] }))
    g.voices.push(v)
  }
  return out
})

async function sample() {
  playing.value = true
  await previewVoice({ voiceURI: props.tts.voiceURI, rate: props.tts.rate, pitch: props.tts.pitch })
  playing.value = false
}
</script>

<style lang="less" scoped>
.voice-picker { display: flex; flex-direction: column; gap: 10px; }
.row { display: flex; align-items: center; gap: 12px;
  > label, .lbl { width: 64px; flex: none; font-size: 14px; }
  select { flex: 1; min-width: 0; height: 42px; padding: 0 10px; border-radius: 10px; border: 1px solid var(--line); background: var(--surface); color: var(--text); font-size: 14px; }
  :deep(.segmented) { flex: 1; flex-wrap: nowrap; button { font-size: 12px; min-width: 0; padding: 0 4px; } }
}
.opts { justify-content: space-between; padding-left: 76px; }
.check { white-space: nowrap; display: flex; align-items: center; gap: 6px; font-size: 13px; cursor: pointer; input { width: 18px; height: 18px; accent-color: var(--accent); } }
.actions { padding-left: 76px; .btn { flex: 1; height: 40px; font-size: 14px; padding: 0 10px; } }
.small { font-size: 12px; line-height: 1.4; margin: 0; }
</style>
