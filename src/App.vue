<template lang="pug">
.app(:class="themeClass")
  router-view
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

const settings = useSettings()
const lock = useLock()
const themeClass = computed(() => (settings.isDark ? 'theme-dark' : 'theme-light'))
watchEffect(() => {
  document.documentElement.className = themeClass.value
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', settings.isDark ? '#0E1014' : '#F6F7F9')
})
</script>

<style lang="less">
.app { height: 100%; background: var(--bg); }
.privacy-cover {
  position: fixed; inset: 0; z-index: 90;
  background: var(--bg);
  backdrop-filter: blur(24px);
  display: flex; align-items: center; justify-content: center; color: var(--accent);
}
</style>
