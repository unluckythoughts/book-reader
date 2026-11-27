<template lang="pug">
.screen
  header.sub-header
    BackLink.icon-btn(to="/settings" aria-label="Back to settings")
      AppIcon(name="back" :stroke="2")
    h1 App lock
  .screen-body
    .list-card
      ToggleRow(:model-value="lock.enabled" label="Lock Chapterly" :hint="lock.enabled ? (lock.bioReady ? 'Ask for your fingerprint, face or PIN when you open the app' : 'Ask for your PIN when you open the app') : 'Anyone with your device can open your library'" @update:model-value="setEnabled")

    template(v-if="lock.enabled")
      section
        h2.section-label Unlock with
        .list-card
          label.radio(v-for="m in methods" :key="m.id" :class="{ na: m.off }")
            input(type="radio" name="unlock" :value="m.id" :checked="lock.method === m.id" :disabled="m.off || checking" @change="choose(m, $event)")
            span.t
              span {{ m.label }}
              span.muted.small {{ m.hint }}
          button.row-link(type="button" @click="setup = true")
            span Change Chapterly PIN
            AppIcon(name="chevron" :size="18")

      section
        h2.section-label Lock after leaving the app
        .chips
          button(v-for="d in delays" :key="d.id" type="button" :aria-pressed="String(lock.delay === d.id)" @click="lock.delay = d.id") {{ d.label }}

      section
        h2.section-label Privacy
        .list-card
          ToggleRow(v-model="lock.hideInSwitcher" label="Hide content in App Switcher" hint="Show a cover instead of the page you were reading")
          ToggleRow(v-model="lock.lockOnBackground" label="Lock when Chapterly goes to the background" hint="Uses the delay above; reading aloud keeps playing")
          ToggleRow(v-model="lock.showTitleOnLockScreen" label="Show title on Lock Screen" hint="Now Playing shows the novel and chapter while reading aloud")

      button.btn.secondary.block(type="button" @click="lock.lockNow()")
        AppIcon(name="lock" :size="18")
        | Lock now
      p.foot(v-if="msg" role="status") {{ msg }}
      p.foot Your PIN is stored only as a SHA-256 hash on this device. {{ lock.bio.native ? 'Fingerprints and faces stay with Android: Chapterly only learns whether the check passed. Your PIN always works as a fallback.' : 'Fingerprint and face unlock need the Android app; in a browser Chapterly unlocks with the PIN.' }}

  LockScreen(v-if="setup" mode="setup" @done="onPin" @cancel="cancelSetup")
  button.cancel-setup(v-if="setup" type="button" @click="cancelSetup") Cancel
</template>

<script setup>
import { ref, computed } from 'vue'
import { useLock } from '@/stores/lock'
import AppIcon from '@/components/AppIcon.vue'
import BackLink from '@/components/BackLink.vue'
import ToggleRow from '@/components/ToggleRow.vue'
import LockScreen from '@/components/LockScreen.vue'

const lock = useLock()
const setup = ref(false)
let enableAfterSetup = false

const checking = ref(false)
const msg = ref('')
// Biometric methods: only in the Android app, and only once a fingerprint or face is enrolled.
const bioHint = (ready) => {
  if (!lock.bio.native) return 'Android app only'
  if (!lock.bio.available) return 'Set up a fingerprint or face unlock in Android settings first'
  return ready
}
const methods = computed(() => [
  { id: 'bioDevice', label: 'Fingerprint or face, then phone screen lock', hint: bioHint('Falls back to your phone’s PIN, pattern or password'), off: !lock.bio.available },
  { id: 'bioPin', label: 'Fingerprint or face, then Chapterly PIN', hint: bioHint('Falls back to your Chapterly PIN'), off: !lock.bio.available },
  { id: 'pin', label: 'Chapterly PIN only', hint: 'A separate 4-digit PIN just for Chapterly' }
])
lock.refreshBiometrics()

/** Switching to a biometric method asks for it once, so it's known to work before it's needed. */
async function choose(m, e) {
  msg.value = ''
  if (m.id === 'pin') { lock.method = 'pin'; return }
  checking.value = true
  const ok = await lock.verifyBiometrics(m.id)
  checking.value = false
  if (ok) lock.method = m.id
  else {
    e.target.checked = false // put the radio back on the method still in use
    const cur = document.querySelector(`input[name="unlock"][value="${lock.method}"]`)
    if (cur) cur.checked = true
    msg.value = 'Fingerprint / face check didn’t complete, so the unlock method wasn’t changed.'
  }
}
const delays = [
  { id: 'now', label: 'Immediately' }, { id: '1m', label: 'After 1 min' }, { id: '5m', label: 'After 5 min' },
  { id: '15m', label: 'After 15 min' }, { id: '1h', label: 'After 1 hour' }
]

function setEnabled(on) {
  if (on && !lock.pinHash) { enableAfterSetup = true; setup.value = true; return }
  lock.enabled = on
}
async function onPin(pin) {
  await lock.setPin(pin)
  if (lock.method !== 'bioDevice' && lock.method !== 'bioPin') lock.method = 'pin'
  if (enableAfterSetup) lock.enabled = true
  enableAfterSetup = false
  setup.value = false
}
function cancelSetup() { enableAfterSetup = false; setup.value = false }
</script>

<style lang="less" scoped>
section { display: flex; flex-direction: column; gap: 10px; }
.radio { display: flex; align-items: center; gap: 12px; padding: 12px 16px; cursor: pointer;
  input { width: 20px; height: 20px; accent-color: var(--accent); flex: none; }
  .t { display: flex; flex-direction: column; gap: 2px; font-size: 15px; }
  &.na { opacity: .5; cursor: not-allowed; } }
.small { font-size: 12px; }
.foot { margin: 0; font-size: 12px; line-height: 1.5; color: var(--muted); }
.cancel-setup { position: fixed; top: calc(16px + var(--sat)); right: calc(16px + var(--sar)); z-index: 101; .reset-button(); color: var(--accent); font-weight: 600; min-height: 44px; padding: 0 12px; }
</style>
