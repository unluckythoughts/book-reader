<template lang="pug">
.offline-banner(v-if="!net.online || force" role="status")
  AppIcon(name="wifiOff" :size="18" :stroke="1.9")
  span.msg
    slot You’re offline. Downloaded novels and chapters still work.
  button(type="button" @click="net.retry") {{ net.checking ? 'Checking…' : 'Retry' }}
</template>

<script setup>
import { useConnectivity } from '@/stores/connectivity'
import AppIcon from './AppIcon.vue'

defineProps({ force: Boolean })
const net = useConnectivity()
</script>

<style lang="less" scoped>
.offline-banner {
  margin: 0 @gutter 10px;
  padding: 8px 8px 8px 12px;
  border-radius: 12px;
  background: var(--w-bg);
  color: var(--w-fg);
  display: flex; align-items: center; gap: 10px;
  font-size: 13px; line-height: 1.35;
  svg { flex: none; }
  .msg { flex: 1; }
  button {
    .reset-button();
    flex: none; min-height: 34px; padding: 0 12px; border-radius: 10px;
    background: var(--w-btn); color: var(--w-btn-fg); font-weight: 600; font-size: 12px;
  }
}
</style>
