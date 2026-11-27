<template lang="pug">
.toggle-row
  .text
    .label(:id="id") {{ label }}
    .hint(v-if="hint") {{ hint }}
  button.switch(type="button" role="switch" :aria-checked="String(modelValue)" :aria-labelledby="id" @click="$emit('update:modelValue', !modelValue)")
    span
</template>

<script setup>
defineProps({ label: String, hint: String, modelValue: Boolean })
defineEmits(['update:modelValue'])
const id = 'tg-' + Math.random().toString(36).slice(2, 8)
</script>

<style lang="less" scoped>
.toggle-row {
  display: flex; align-items: center; gap: 12px; padding: 12px 16px;
  .text { flex: 1; min-width: 0; }
  .label { font-size: 15px; }
  .hint { font-size: 12px; color: var(--muted); margin-top: 2px; line-height: 1.4; }
}
.switch {
  .reset-button();
  flex: none; width: 50px; height: 30px; padding: 3px; border-radius: 15px;
  background: var(--off); display: flex; justify-content: flex-start; transition: background .15s;
  span { width: 24px; height: 24px; border-radius: 12px; background: #FFFFFF; box-shadow: 0 1px 3px rgba(0,0,0,.25); }
  &[aria-checked="true"] { background: var(--accent); justify-content: flex-end; }
}
</style>
