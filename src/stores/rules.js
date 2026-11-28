import { defineStore } from 'pinia'
import { ref } from 'vue'
import { load, save, uid } from '@/services/storage'
import { isDemoChapterId } from '@/services/purgeDemo'
import { applyRules } from '@/services/textRules'
import { persist } from './persist'

// Earlier versions added these starter rules to every new install. They're no longer added, and
// are removed once from existing installs (rules the user created have random ids).
const OLD_STARTER_IDS = ['r1', 'r2', 'r3']

export const useRules = defineStore('rules', () => {
  // No rules by default; novel rules left over from demo novels are dropped.
  let saved = load('rules', []).filter((r) => !(r.scope === 'novel' && isDemoChapterId(r.novelId)))
  if (!load('rulesStartersRemoved', false)) {
    saved = saved.filter((r) => !OLD_STARTER_IDS.includes(r.id))
    save('rulesStartersRemoved', true)
  }
  const rules = ref(saved)
  save('rules', rules.value)
  persist('rules', rules)

  /** Rules that apply to a novel: all-novel rules first, then this novel's, each in order. */
  function forNovel(novelId) {
    const sorted = [...rules.value].sort((a, b) => a.order - b.order)
    return [...sorted.filter((r) => r.scope === 'all'), ...sorted.filter((r) => r.scope === 'novel' && r.novelId === novelId)]
  }

  function list(scope, novelId) {
    return rules.value.filter((r) => r.scope === scope && (scope === 'all' || r.novelId === novelId)).sort((a, b) => a.order - b.order)
  }

  function upsert(rule) {
    const i = rules.value.findIndex((r) => r.id === rule.id)
    if (i >= 0) rules.value[i] = { ...rule }
    else rules.value.push({ ...rule, id: uid(), order: rules.value.length, hits: rule.hits || 0 })
  }

  function remove(id) {
    rules.value = rules.value.filter((r) => r.id !== id)
  }

  function toggle(id) {
    const r = rules.value.find((x) => x.id === id)
    if (r) r.enabled = !r.enabled
  }

  /** Apply to paragraphs; counts hits once per chapter load. */
  function apply(paragraphs, novelId, { enabled = true, countHits = false } = {}) {
    if (!enabled) return paragraphs.slice()
    const active = forNovel(novelId)
    const total = {}
    const out = paragraphs.map((p) => {
      const { text, hits } = applyRules(p, active)
      for (const k in hits) total[k] = (total[k] || 0) + hits[k]
      return text
    }).filter(Boolean)
    if (countHits) for (const r of rules.value) if (total[r.id]) r.hits += total[r.id]
    return out
  }

  return { rules, forNovel, list, upsert, remove, toggle, apply }
})
