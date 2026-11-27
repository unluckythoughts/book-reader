import { watch } from 'vue'
import { save } from '@/services/storage'

/** Persist a reactive value to localStorage whenever it changes (debounced). */
export function persist(key, source) {
  let t
  watch(source, (v) => {
    clearTimeout(t)
    t = setTimeout(() => save(key, v), 150)
  }, { deep: true })
}
