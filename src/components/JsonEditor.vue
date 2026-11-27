<template lang="pug">
.json-editor(:class="{ invalid: errorLines.size }")
  .gutter(ref="gutter" aria-hidden="true")
    div(v-for="n in lineCount" :key="n" :class="{ err: errorLines.has(n) }") {{ n }}
  textarea(
    ref="area"
    :id="id"
    :value="modelValue"
    :aria-label="label"
    :aria-invalid="String(errorLines.size > 0)"
    :aria-describedby="describedby"
    spellcheck="false"
    autocomplete="off"
    autocapitalize="off"
    autocorrect="off"
    wrap="off"
    @input="$emit('update:modelValue', $event.target.value)"
    @scroll="syncScroll"
    @keydown="onKey"
  )
</template>

<script setup>
import { ref, computed } from 'vue'

const props = defineProps({
  modelValue: { type: String, default: '' },
  errors: { type: Array, default: () => [] },
  id: String,
  label: { type: String, default: 'JSON' },
  describedby: String
})
const emit = defineEmits(['update:modelValue'])

const area = ref(null)
const gutter = ref(null)
const lineCount = computed(() => props.modelValue.split('\n').length)
const errorLines = computed(() => new Set(props.errors.map((e) => e.line).filter(Boolean)))

function syncScroll() {
  if (gutter.value && area.value) gutter.value.scrollTop = area.value.scrollTop
}

/** Tab / Shift+Tab indent and outdent by two spaces instead of leaving the editor. Esc leaves it. */
function onKey(e) {
  if (e.key === 'Escape') { area.value.blur(); return }
  if (e.key !== 'Tab') return
  e.preventDefault()
  const el = area.value
  const { selectionStart: start, selectionEnd: end, value } = el
  const lineStart = value.lastIndexOf('\n', start - 1) + 1
  if (!e.shiftKey && start === end) {
    el.setRangeText('  ', start, end, 'end')
  } else {
    const block = value.slice(lineStart, end)
    const next = e.shiftKey ? block.replace(/^ {1,2}/gm, '') : block.replace(/^/gm, '  ')
    el.setRangeText(next, lineStart, end, 'select')
  }
  emit('update:modelValue', el.value)
}

/** Put the cursor on a line (used by the error list). */
function goToLine(line, column = 1) {
  const el = area.value
  if (!el || !line) return
  const lines = el.value.split('\n')
  const pos = lines.slice(0, line - 1).reduce((a, l) => a + l.length + 1, 0) + Math.max(0, column - 1)
  el.focus()
  el.setSelectionRange(pos, pos)
  const lh = parseFloat(getComputedStyle(el).lineHeight) || 20
  el.scrollTop = Math.max(0, (line - 4) * lh)
  syncScroll()
}
defineExpose({ goToLine })
</script>

<style lang="less" scoped>
@mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
.json-editor {
  display: flex;
  // Fixed height that never shrinks: when the on-screen keyboard shortens the page, the page
  // scrolls instead of squashing the editor (it clips its overflow, so it could shrink to 0).
  flex: none;
  height: 460px;
  min-height: 240px;
  max-height: 70vh;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--bg);
  overflow: hidden;
  font: 13px/20px @mono;
  &:focus-within { border-color: var(--accent); }
  &.invalid { border-color: var(--danger); }
}
.gutter {
  flex: none;
  min-width: 40px;
  padding: 10px 8px 10px 0;
  text-align: right;
  color: var(--muted);
  background: var(--surface);
  border-right: 1px solid var(--line);
  overflow: hidden;
  user-select: none;
  div { height: 20px; padding-left: 8px; }
  .err { color: var(--danger); font-weight: 700; background: var(--danger-soft); }
}
textarea {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: 0;
  resize: none;
  padding: 10px 12px;
  background: transparent;
  color: var(--text);
  font: inherit;
  white-space: pre;
  tab-size: 2;
}
</style>
