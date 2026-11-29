<template lang="pug">
.cover(:class="size" :style="{ background: color }")
  img(v-if="src && !broken" :src="src" :alt="''" @error="broken = true" loading="lazy")
  template(v-else)
    .rule
    .title {{ title }}
    .author {{ author }}
  slot
</template>

<script setup>
import { ref } from 'vue'

defineProps({
  title: String,
  author: String,
  color: { type: String, default: '#2F4B7C' },
  src: String,
  size: { type: String, default: 'md' }
})
const broken = ref(false)
</script>

<style lang="less" scoped>
.cover {
  position: relative;
  aspect-ratio: 2 / 3;
  border-radius: 8px;
  color: #FFFFFF;
  padding: 9px;
  display: flex; flex-direction: column; justify-content: space-between;
  overflow: hidden;
  // Fill the tile: fit the height and crop the sides of wide images, fit the width and crop
  // the top and bottom of tall ones.
  img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center; }
  .rule { height: 1px; background: rgba(255,255,255,.5); }
  .title { font-family: @font-serif; font-weight: 600; font-size: 13px; line-height: 1.2; }
  .author { font-size: 8px; letter-spacing: .08em; text-transform: uppercase; opacity: .85; }
  &.lg {
    border-radius: 10px; padding: 14px;
    .title { font-size: 19px; line-height: 1.15; }
    .author { font-size: 10px; letter-spacing: .1em; }
  }
  &.fixed { width: 88px; height: 132px; flex: none; aspect-ratio: auto; padding: 10px; .author { font-size: 9px; } }
}
</style>
