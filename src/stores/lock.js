import { defineStore } from 'pinia'
import { reactive, ref, toRefs } from 'vue'
import { load } from '@/services/storage'
import { persist } from './persist'

const DEFAULT_LOCK = { enabled: false, method: 'pin', pinHash: null, delay: 'now', hideInSwitcher: true, lockOnBackground: true, showTitleOnLockScreen: false, lastHiddenAt: null }
const DELAY_MS = { now: 0, '1m': 60e3, '5m': 300e3, '15m': 900e3, '1h': 3600e3 }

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

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      s.lastHiddenAt = Date.now()
      if (s.enabled && s.hideInSwitcher) obscured.value = true
    } else {
      obscured.value = false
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

  return { ...toRefs(s), state: s, locked, obscured, setPin, unlock, lockNow }
})
