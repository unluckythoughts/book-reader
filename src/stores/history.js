import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { load, save, uid } from '@/services/storage'
import { isDemoHistory } from '@/services/purgeDemo'
import { persist } from './persist'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x }

export const useHistory = defineStore('history', () => {
  const entries = ref(load('history', []).filter((e) => !isDemoHistory(e)))
  save('history', entries.value)
  persist('history', entries)

  /** Start or update the session entry for a chapter (one entry per chapter+mode per day). */
  function log({ novelId, chapterId, mode, pct, finished, addMinutes = 0 }) {
    const today = startOfDay(Date.now()).getTime()
    let e = entries.value.find((x) => x.chapterId === chapterId && x.mode === mode && startOfDay(x.startedAt).getTime() === today)
    if (!e) {
      e = { id: uid(), novelId, chapterId, mode, startedAt: new Date().toISOString(), minutes: 0, finished: false, pct: 0 }
      entries.value.unshift(e)
    }
    e.pct = Math.max(e.pct, pct ?? 0)
    e.finished = e.finished || !!finished
    e.minutes += addMinutes
  }

  function clear() { entries.value = [] }

  const week = computed(() => {
    const now = new Date()
    const monday = startOfDay(now)
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))
    const sunday = new Date(monday); sunday.setDate(sunday.getDate() + 6)
    const inWeek = entries.value.filter((e) => new Date(e.startedAt) >= monday)
    const perDay = DAYS.map((label, i) => ({ label, chapters: 0, today: i === (now.getDay() + 6) % 7 }))
    let reading = 0; let listening = 0; let chapters = 0
    for (const e of inWeek) {
      const di = (new Date(e.startedAt).getDay() + 6) % 7
      if (e.finished) { chapters++; perDay[di].chapters++ }
      if (e.mode === 'read') reading += e.minutes; else listening += e.minutes
    }
    // Streak: consecutive days with activity ending today.
    const days = new Set(entries.value.map((e) => startOfDay(e.startedAt).getTime()))
    let streak = 0
    const d = startOfDay(now)
    while (days.has(d.getTime())) { streak++; d.setDate(d.getDate() - 1) }
    return { monday, sunday, chapters, reading, listening, perDay, streak }
  })

  const totalListenMinutes = computed(() => entries.value.filter((e) => e.mode === 'listened').reduce((a, e) => a + e.minutes, 0))

  return { entries, log, clear, week, totalListenMinutes }
})
