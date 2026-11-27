<template lang="pug">
.segmented(role="group" :aria-label="label")
  button(v-for="o in options" :key="String(o.value)" type="button" :aria-pressed="String(o.value === modelValue)" @click="$emit('update:modelValue', o.value)") {{ o.label }}
</template>

<script setup>
defineProps({ options: Array, modelValue: [String, Number, Boolean], label: String })
defineEmits(['update:modelValue'])
</script>

<style lang="less" scoped>
.segmented {
  display: flex; flex-wrap: wrap; gap: 4px; padding: 3px; border-radius: 12px; border: 1px solid var(--line);
  button {
    .reset-button();
    flex: 1; min-width: 44px; height: 36px; border-radius: 9px; font-size: 13px; font-weight: 600; padding: 0 8px;
    &[aria-pressed="true"] { background: var(--text); color: var(--bg); }
  }
}
</style>
