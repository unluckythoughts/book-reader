<template lang="pug">
nav.bottom-nav(aria-label="Main")
  router-link(v-for="item in items" :key="item.to" :to="item.to" :aria-current="active(item) ? 'page' : null" :class="{ on: active(item) }")
    AppIcon(:name="item.icon")
    span {{ item.label }}
</template>

<script setup>
import { useRoute } from 'vue-router'
import AppIcon from './AppIcon.vue'

const route = useRoute()
const items = [
  { to: '/', label: 'Library', icon: 'library', match: ['library', 'novel', 'novel-rules'] },
  { to: '/sources', label: 'Sources', icon: 'globe', match: ['sources', 'add-source', 'edit-source', 'novels'] },
  { to: '/history', label: 'History', icon: 'clock', match: ['history'] },
  { to: '/settings', label: 'Settings', icon: 'sliders', match: ['settings', 'rules', 'app-lock'] }
]
const active = (item) => item.match.includes(route.name)
</script>

<style lang="less" scoped>
.bottom-nav {
  // Shown by App.vue below every page: as wide as the pages, centred.
  width: 100%; max-width: @max-w; margin: 0 auto; flex: none;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  padding: 8px 8px 14px;
  background: var(--surface);
  border-top: 1px solid var(--line);
  a {
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
    min-height: 48px; text-decoration: none; color: var(--muted); font-size: 11px; font-weight: 500;
    &.on { color: var(--accent); font-weight: 600; }
  }
}
</style>
