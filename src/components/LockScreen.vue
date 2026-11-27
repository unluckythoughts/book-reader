<template lang="pug">
.lock-screen(role="dialog" aria-modal="true" aria-label="Chapterly is locked")
  .top
    .badge
      AppIcon(name="lock" :size="28")
    h1 {{ title }}
    p {{ subtitle }}
  .dots(role="img" :aria-label="`${entered.length} of 4 digits entered`")
    span(v-for="i in 4" :key="i" :class="{ on: i <= entered.length, err: !!error }")
  .error(role="alert") {{ error }}
  .pad
    button(v-for="k in keys" :key="k.id" type="button" :class="k.kind" :aria-label="k.aria" :disabled="k.kind === 'blank'" @click="press(k)")
      AppIcon(v-if="k.kind === 'del'" name="backspace" :size="26")
      AppIcon(v-else-if="k.kind === 'bio'" name="fingerprint" :size="30")
      template(v-else) {{ k.label }}
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useLock } from '@/stores/lock'
import AppIcon from './AppIcon.vue'

/** mode: 'unlock' (default) checks the stored PIN; 'setup' asks twice and emits `done` with the PIN. */
const props = defineProps({ mode: { type: String, default: 'unlock' } })
const emit = defineEmits(['done', 'cancel'])
const lock = useLock()

const entered = ref('')
const error = ref('')
const attempts = ref(0)
const firstPin = ref('')

const title = computed(() => props.mode === 'setup' ? (firstPin.value ? 'Confirm your PIN' : 'Create a PIN') : 'Enter your PIN')
const bioOn = computed(() => props.mode === 'unlock' && lock.bioReady)
const subtitle = computed(() => {
  if (props.mode === 'setup') return 'A 4-digit PIN just for Chapterly'
  return bioOn.value ? 'Use your fingerprint or face, or enter your PIN' : 'Chapterly is locked'
})

// Bottom-left key: fingerprint / face unlock when that's the chosen method, else empty.
const keys = computed(() => [...'123456789'].map((d) => ({ id: d, label: d, kind: 'digit', aria: d }))
  .concat([
    bioOn.value ? { id: 'bio', kind: 'bio', aria: 'Unlock with fingerprint or face' } : { id: 'b', kind: 'blank', label: '' },
    { id: '0', label: '0', kind: 'digit', aria: '0' }, { id: 'del', kind: 'del', aria: 'Delete' }
  ]))

async function complete() {
  const pin = entered.value
  if (props.mode === 'setup') {
    if (!firstPin.value) { firstPin.value = pin; entered.value = ''; return }
    if (pin === firstPin.value) { emit('done', pin); return }
    error.value = 'PINs didn’t match. Try again.'
    firstPin.value = ''
    entered.value = ''
    return
  }
  if (await lock.unlock(pin)) { entered.value = ''; error.value = ''; return }
  attempts.value++
  error.value = attempts.value >= 5 ? 'Too many attempts. Wait 30 seconds.' : `Wrong PIN. ${5 - attempts.value} attempts left.`
  entered.value = ''
  if (attempts.value >= 5) setTimeout(() => { attempts.value = 0; error.value = '' }, 30000)
}

function press(k) {
  if (k.kind === 'bio') { lock.unlockWithBiometrics(); return }
  if (attempts.value >= 5) return
  if (k.kind === 'del') { entered.value = entered.value.slice(0, -1); return }
  if (k.kind !== 'digit' || entered.value.length >= 4) return
  error.value = ''
  entered.value += k.label
  if (entered.value.length === 4) setTimeout(complete, 120)
}

function onKey(e) {
  if (/^\d$/.test(e.key)) press({ kind: 'digit', label: e.key })
  else if (e.key === 'Backspace') press({ kind: 'del' })
  else if (e.key === 'Escape' && props.mode === 'setup') emit('cancel')
}
onMounted(() => {
  window.addEventListener('keydown', onKey)
  // Ask for a fingerprint / face straight away; cancelling leaves the PIN pad.
  if (props.mode === 'unlock') lock.unlockWithBiometrics()
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<style lang="less" scoped>
.lock-screen {
  position: fixed; inset: 0; z-index: 100;
  background: var(--bg); color: var(--text);
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 18px;
  padding: calc(24px + var(--sat)) calc(24px + var(--sar)) calc(24px + var(--sab)) calc(24px + var(--sal));
}
.top { text-align: center; display: flex; flex-direction: column; align-items: center; gap: 8px; }
.badge { width: 64px; height: 64px; border-radius: 18px; background: var(--accent-soft); color: var(--accent); display: flex; align-items: center; justify-content: center; }
h1 { margin: 8px 0 0; font: 600 22px @font-serif; }
p { margin: 0; color: var(--muted); font-size: 14px; }
.dots {
  display: flex; gap: 18px; margin-top: 8px;
  span { width: 14px; height: 14px; border-radius: 7px; border: 2px solid var(--muted);
    &.on { background: var(--text); border-color: var(--text); }
    &.err { border-color: var(--danger); } }
}
.error { min-height: 20px; color: var(--danger); font-size: 13px; }
.pad {
  display: grid; grid-template-columns: repeat(3, 76px); gap: 16px 28px;
  button {
    .reset-button();
    width: 76px; height: 76px; border-radius: 38px; font-size: 28px; font-weight: 500;
    display: flex; align-items: center; justify-content: center;
    &.digit { background: var(--chip); }
    &.bio { color: var(--accent); }
    &.blank { visibility: hidden; }
    &:active { filter: brightness(.9); }
  }
}
</style>
