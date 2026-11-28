<template lang="pug">
//- Read aloud kept going after the reader closed: a small player on the other screens.
.now-playing(v-if="show" role="region" aria-label="Read aloud")
  .bar: div(:style="{ width: reading.ttsPct + '%' }")
  .row
    button.info(type="button" aria-label="Open the reader" @click="openReader")
      .t {{ title }}
      .s {{ reading.novel?.title }} · {{ reading.ttsStatus }}
    button.icon-btn(type="button" aria-label="Previous part" @click="reading.step(-1)")
      AppIcon(name="prev" :size="18")
    button.play(type="button" :aria-label="reading.playing ? 'Pause' : 'Play'" @click="reading.togglePlay()")
      AppIcon(:name="reading.playing ? 'pause' : 'play'" :size="18" :filled="!reading.playing" :stroke="reading.playing ? 2.4 : 1.8")
    button.icon-btn(type="button" aria-label="Next part" @click="reading.step(1)")
      AppIcon(name="next" :size="18")
    button.icon-btn(type="button" aria-label="Stop read aloud" @click="reading.close()")
      AppIcon(name="close" :size="18")
</template>

<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useReading } from '@/stores/reading'
import AppIcon from './AppIcon.vue'

const route = useRoute()
const router = useRouter()
const reading = useReading()
const show = computed(() => reading.active && route.name !== 'reader')
const title = computed(() => {
  const ch = reading.chunkChapter
  return ch ? `Chapter ${ch.num} · ${ch.title}` : ''
})
function openReader() {
  router.push(`/read/${reading.novelId}/${reading.chunkChapter?.id || ''}`)
}
</script>

<style lang="less" scoped>
.now-playing {
  flex: none;
  width: 100%; max-width: @max-w; margin: 0 auto;
  background: var(--surface); border-top: 1px solid var(--line);
}
.bar { height: 2px; background: var(--line); div { height: 100%; background: var(--accent); } }
.row { display: flex; align-items: center; gap: 2px; padding: 6px 8px 6px @gutter; }
.info { .reset-button(); flex: 1; min-width: 0; text-align: left; padding: 4px 0;
  .t { font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .s { font-size: 12px; color: var(--muted); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } }
.icon-btn { flex: none; color: var(--text); }
.play { .reset-button(); flex: none; width: 40px; height: 40px; border-radius: 20px; margin: 0 2px;
  background: var(--accent); color: var(--on-accent, #fff); display: flex; align-items: center; justify-content: center; }
</style>
