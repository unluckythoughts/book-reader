import { defineStore } from 'pinia'
import { computed, reactive, ref, toRefs } from 'vue'
import { load } from '@/services/storage'
import { biometrics, BIO_PIN, BIO_DEVICE } from '@/services/biometrics'
import { persist } from './persist'

const DEFAULT_LOCK = { enabled: false, method: 'pin', pinHash: null, delay: 'now', hideInSwitcher: true, lockOnBackground: true, showTitleOnLockScreen: false, lastHiddenAt: null }
const DELAY_MS = { now: 0, '1m': 60e3, '5m': 300e3, '15m': 900e3, '1h': 3600e3 }
// The biometric prompt is its own Android screen: page visibility can flip while it's up.
// Those flips aren't the user leaving the app, so they must not lock it again.
const PROMPT_GRACE_MS = 1500

export async function hashPin(pin) {
  const data = new TextEncoder().encode('chapterly:' + pin)
  const buf = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export const useLock = defineStore('lock', () => {
  const s = reactive({ ...DEFAULT_LOCK, ...load('lock', {}) })
  persist('lock', s)
  const locked = ref(s.enabled && !!s.pinHash)
  const obscured = ref(false)

  // ---------- biometrics (Android app only) ----------
  /** native: running in the app with the plugin; available: a fingerprint/face is enrolled. */
  const bio = reactive({ native: biometrics.native, available: false, deviceSecure: false, kind: 'biometrics' })
  let bioCheck = null
  function refreshBiometrics() {
    bioCheck = biometrics.check().then((r) => Object.assign(bio, r))
    return bioCheck
  }
  refreshBiometrics()
  const isBioMethod = (m) => m === BIO_PIN || m === BIO_DEVICE
  /** Whether the current unlock method can use a fingerprint / face right now. */
  const bioReady = computed(() => isBioMethod(s.method) && bio.available)

  let promptOpen = false
  let promptEndedAt = 0
  /** Show the system fingerprint / face prompt for `method`. Resolves true on success. */
  async function verifyBiometrics(method = s.method) {
    await bioCheck
    if (!isBioMethod(method) || !bio.available || promptOpen) return false
    promptOpen = true
    try {
      return await biometrics.verify(method)
    } finally {
      promptOpen = false
      promptEndedAt = Date.now()
    }
  }
  /** Unlock with a fingerprint / face when that's the chosen method. Falls back to the PIN pad. */
  async function unlockWithBiometrics() {
    if (!locked.value) return true
    const ok = await verifyBiometrics()
    if (ok) locked.value = false
    return ok
  }

  document.addEventListener('visibilitychange', () => {
    if (promptOpen || Date.now() - promptEndedAt < PROMPT_GRACE_MS) return
    if (document.hidden) {
      s.lastHiddenAt = Date.now()
      if (s.enabled && s.hideInSwitcher) obscured.value = true
    } else {
      obscured.value = false
      refreshBiometrics() // fingerprints may have been added or removed in Android settings
      if (s.enabled && s.pinHash && s.lockOnBackground && s.lastHiddenAt && Date.now() - s.lastHiddenAt >= DELAY_MS[s.delay]) locked.value = true
    }
  })

  async function setPin(pin) {
    s.pinHash = await hashPin(pin)
  }
  async function unlock(pin) {
    const ok = (await hashPin(pin)) === s.pinHash
    if (ok) locked.value = false
    return ok
  }
  function lockNow() { if (s.enabled && s.pinHash) locked.value = true }

  return {
    ...toRefs(s), state: s, locked, obscured, setPin, unlock, lockNow,
    bio, bioReady, refreshBiometrics, verifyBiometrics, unlockWithBiometrics
  }
})
