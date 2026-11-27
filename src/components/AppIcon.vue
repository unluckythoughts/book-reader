<template lang="pug">
svg(:width="size" :height="size" viewBox="0 0 24 24" fill="none" stroke="currentColor" :stroke-width="stroke" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true")
  path(v-for="(d, i) in paths" :key="i" :d="d" :fill="filled ? 'currentColor' : 'none'")
  circle(v-for="(c, i) in circles" :key="'c' + i" :cx="c[0]" :cy="c[1]" :r="c[2]")
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  name: { type: String, required: true },
  size: { type: [Number, String], default: 22 },
  stroke: { type: [Number, String], default: 1.8 },
  filled: Boolean
})

// Inline stroke icons drawn for Chapterly.
const ICONS = {
  library: { p: ['M4 19V5a1 1 0 0 1 1-1h3v16H5a1 1 0 0 1-1-1z', 'M8 4h4v16H8', 'M14.5 5.2l3.4-.9 3 14.5-3.4.9z'] },
  globe: { p: ['M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z'], c: [[12, 12, 9]] },
  clock: { p: ['M12 7v5l3 2'], c: [[12, 12, 9]] },
  sliders: { p: ['M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12'], c: [[16, 6, 2], [10, 12, 2], [18, 18, 2]] },
  search: { p: ['M20 20l-3.5-3.5'], c: [[11, 11, 7]] },
  refresh: { p: ['M20 11a8 8 0 1 0-2.3 5.7', 'M20 5v6h-6'] },
  sun: { p: ['M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4'], c: [[12, 12, 4]] },
  moon: { p: ['M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z'] },
  back: { p: ['M15 6l-6 6 6 6'] },
  chevron: { p: ['M9 6l6 6-6 6'] },
  chevronUp: { p: ['M6 15l6-6 6 6'] },
  chevronDown: { p: ['M6 9l6 6 6-6'] },
  plus: { p: ['M12 5v14M5 12h14'] },
  close: { p: ['M6 6l12 12M18 6L6 18'] },
  check: { p: ['M5 12.5l4.5 4.5L19 7.5'] },
  play: { p: ['M7 4.5v15l12.5-7.5z'] },
  pause: { p: ['M8 5v14M16 5v14'] },
  prev: { p: ['M18 6l-8 6 8 6zM6 6v12'] },
  next: { p: ['M6 6l8 6-8 6zM18 6v12'] },
  download: { p: ['M12 4v11M7 10l5 5 5-5M5 20h14'] },
  more: { c: [[5, 12, 1.2], [12, 12, 1.2], [19, 12, 1.2]] },
  sort: { p: ['M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4'] },
  filter: { p: ['M4 6h16M7 12h10M10 18h4'] },
  star: { p: ['M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z'] },
  info: { p: ['M12 11v5M12 8h0'], c: [[12, 12, 9]] },
  wifiOff: { p: ['M2 8.5a15 15 0 0 1 4.6-2.9M10.2 5.1A15 15 0 0 1 22 8.5M5 12a10 10 0 0 1 4-2.3M14.6 9.9A10 10 0 0 1 19 12M8.5 15.5a5 5 0 0 1 7 0', 'M3 3l18 18'], c: [[12, 19, 1]] },
  bookmark: { p: ['M6 4h12v16l-6-4-6 4z'] },
  textSize: { p: ['M4 18l5-12 5 12M6 14h6M15 18l3-7 3 7M16 16h4'] },
  headphones: { p: ['M4 15v-3a8 8 0 0 1 16 0v3', 'M4 15h3v5H5a1 1 0 0 1-1-1zM20 15h-3v5h2a1 1 0 0 0 1-1z'] },
  speaker: { p: ['M4 9h4l5-4v14l-5-4H4z', 'M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12'] },
  rules: { p: ['M4 7h10M4 12h7M4 17h9', 'M16 14l5 5M21 14l-5 5'] },
  lock: { p: ['M6 11h12v9H6z', 'M8.5 11V8a3.5 3.5 0 0 1 7 0v3'] },
  trash: { p: ['M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3'] },
  book: { p: ['M4 5h6a3 3 0 0 1 2 1 3 3 0 0 1 2-1h6v14h-6a3 3 0 0 0-2 1 3 3 0 0 0-2-1H4z', 'M12 6v14'] },
  faceId: { p: ['M7 3H5a2 2 0 0 0-2 2v2M17 3h2a2 2 0 0 1 2 2v2M7 21H5a2 2 0 0 1-2-2v-2M17 21h2a2 2 0 0 0 2-2v-2M9 9v1.5M15 9v1.5M12 9v4h-1M9 16c1.7 1.3 4.3 1.3 6 0'] },
  fingerprint: { p: ['M12 11v3a9 9 0 0 1-1.6 5', 'M8.6 9.4A3.6 3.6 0 0 1 15.6 11v2.5a14 14 0 0 1-1 5', 'M6 14v-3a6 6 0 0 1 10.4-4.1', 'M18 10.2v1.3', 'M4.8 7.6A8.2 8.2 0 0 1 12 3.2c1.8 0 3.5.6 4.8 1.6', 'M8.3 18.4A12 12 0 0 0 9 14.2'] },
  backspace: { p: ['M9 5h11v14H9l-6-7z', 'M12.5 9.5l5 5M17.5 9.5l-5 5'] }
}

const icon = computed(() => ICONS[props.name] || { p: [] })
const paths = computed(() => icon.value.p || [])
const circles = computed(() => icon.value.c || [])
</script>
