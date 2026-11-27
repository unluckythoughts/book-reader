import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useConnectivity = defineStore('connectivity', () => {
  const online = ref(navigator.onLine)
  const checking = ref(false)
  window.addEventListener('online', () => (online.value = true))
  window.addEventListener('offline', () => (online.value = false))

  async function retry() {
    if (checking.value) return
    checking.value = true
    try {
      await fetch(location.origin + '/icon.svg?ping=' + Date.now(), { cache: 'no-store' })
      online.value = navigator.onLine
    } catch {
      online.value = false
    } finally {
      setTimeout(() => (checking.value = false), 600)
    }
  }
  return { online, checking, retry }
})
