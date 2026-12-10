<template lang="pug">
.app(:class="themeClass")
  router-view
  NowPlaying
  //- The main tabs, on every page but the reader.
  BottomNav(v-if="route.name && route.name !== 'reader'")
  LockScreen(v-if="lock.locked")
  .privacy-cover(v-else-if="lock.obscured")
    AppIcon(name="book" :size="56")
</template>

<script setup>
import { computed, watchEffect } from 'vue'
import { useSettings } from '@/stores/settings'
import { useLock } from '@/stores/lock'
import LockScreen from '@/components/LockScreen.vue'
import AppIcon from '@/components/AppIcon.vue'
import NowPlaying from '@/components/NowPlaying.vue'
import BottomNav from '@/components/BottomNav.vue'
import { useRoute } from 'vue-router'
import { setBarsDark } from '@/services/systemBars'
import { useCatalog } from '@/stores/catalog'

const settings = useSettings()
const lock = useLock()
const route = useRoute()
// Fetch the source catalog in the background; updates reach sources added from it.
if (navigator.onLine) useCatalog().refresh()
const themeClass = computed(() => (settings.isDark ? 'theme-dark' : 'theme-light'))
watchEffect(() => {
  document.documentElement.className = themeClass.value
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', settings.isDark ? '#0E1014' : '#F6F7F9')
  setBarsDark(settings.isDark)
})
</script>

<style lang="less">
.app {
  height: 100%;
  // Keep everything clear of the status bar, notch and gesture bar.
  padding: var(--sat) var(--sar) var(--sab) var(--sal);
  background: var(--chrome-bg, var(--bg));
  display: flex;
  flex-direction: column;
  // The page fills the space; the now-playing bar (when shown) sits below it. width: 100% is
  // needed because pages centre themselves with margin: 0 auto, and in a flex column auto side
  // margins turn off stretching: the page would shrink to its content's width.
  > :first-child { flex: 1; min-height: 0; width: 100%; }
}
.privacy-cover {
  position: fixed; inset: 0; z-index: 90;
  background: var(--bg);
  backdrop-filter: blur(24px);
  display: flex; align-items: center; justify-content: center; color: var(--accent);
}
</style>
