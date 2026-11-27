<template lang="pug">
.screen
  header.page-header
    h1 History
    .actions
      button.icon-btn(type="button" aria-label="Search history" :aria-expanded="String(searching)" @click="searching = !searching")
        AppIcon(name="search")
      button.link-btn(type="button" @click="clear") Clear
  .search-wrap(v-if="searching")
    label.search-field
      AppIcon(name="search" :size="18")
      span.sr-only Search history
      input(v-model="query" type="search" placeholder="Search history" autofocus)

  .screen-body
    section.week(aria-label="This week")
      .head
        h2 This week
        span.muted {{ range }}
      .totals
        div
          b {{ w.chapters }}
          span chapters
        div
          b {{ fmt(w.reading) }}
          span reading
        div
          b {{ fmt(w.listening) }}
          span listening
      .bars(role="img" :aria-label="'Chapters per day: ' + w.perDay.map((d) => d.label + ' ' + d.chapters).join(', ')")
        .day(v-for="d in w.perDay" :key="d.label" :class="{ today: d.today }")
          .bar(:style="{ height: Math.round((d.chapters / maxDay) * 70) + 'px' }")
          span {{ d.label }}

    .chips
      button(v-for="c in chips" :key="c.id" type="button" :aria-pressed="String(filter === c.id)" @click="filter = c.id") {{ c.label }}

    section.group(v-for="g in groups" :key="g.label")
      h2.section-label {{ g.label }}
      router-link.entry(v-for="h in g.items" :key="h.id" :to="`/read/${h.novelId}/${h.chapterId}`")
        .mini(:style="{ background: h.color }") {{ h.title }}
        .body
          .title {{ h.title }}
          .chapter {{ h.chapter }}
          .meta
            AppIcon(:name="h.mode === 'listened' ? 'headphones' : 'book'" :size="14")
            span {{ h.mode === 'listened' ? 'Listened' : 'Read' }} · {{ h.minutes }} min
        .right
          span.when {{ h.when }}
          span.state(:class="{ done: h.finished }") {{ h.finished ? 'Finished' : h.pct + '%' }}
    .empty(v-if="!groups.length") No reading history yet.
  BottomNav
</template>

<script setup>
import { ref, computed } from 'vue'
import { useHistory } from '@/stores/history'
import { useLibrary } from '@/stores/library'
import AppIcon from '@/components/AppIcon.vue'
import BottomNav from '@/components/BottomNav.vue'

const history = useHistory()
const lib = useLibrary()
const filter = ref('all')
const searching = ref(false)
const query = ref('')
const chips = [{ id: 'all', label: 'All' }, { id: 'read', label: 'Read' }, { id: 'listened', label: 'Listened' }]

const w = computed(() => history.week)
const maxDay = computed(() => Math.max(1, ...w.value.perDay.map((d) => d.chapters)))
const range = computed(() => {
  const f = (d) => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  return `${f(w.value.monday)} – ${w.value.sunday.getDate()}`
})
const fmt = (m) => (m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} m` : `${m} m`)

function groupLabel(iso) {
  const d = new Date(iso); d.setHours(0, 0, 0, 0)
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const diff = Math.round((today - d) / 864e5)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  if (diff < 7) return 'Earlier this week'
  return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
}

const groups = computed(() => {
  const out = []
  for (const e of history.entries) {
    if (filter.value !== 'all' && e.mode !== filter.value) continue
    const n = lib.novel(e.novelId)
    const c = lib.chapter(e.chapterId)
    const title = n?.title || 'Unknown novel'
    const chapter = c ? `Ch. ${c.num} · ${c.title}` : e.chapterId
    if (query.value && !(title + chapter).toLowerCase().includes(query.value.toLowerCase())) continue
    const label = groupLabel(e.startedAt)
    const d = new Date(e.startedAt)
    const when = label === 'Today' || label === 'Yesterday' ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }) : d.toLocaleDateString(undefined, { weekday: 'short' })
    let g = out.find((x) => x.label === label)
    if (!g) out.push((g = { label, items: [] }))
    g.items.push({ ...e, title, chapter, when, color: n?.coverColor || '#5B6170' })
  }
  return out
})

function clear() {
  if (confirm('Clear all reading history?')) history.clear()
}
</script>

<style lang="less" scoped>
.actions { display: flex; align-items: center; gap: 4px; }
.search-wrap { padding: 0 @gutter 10px; }
.week {
  .card(); padding: 16px; display: flex; flex-direction: column; gap: 14px;
  .head { display: flex; align-items: baseline; justify-content: space-between; h2 { margin: 0; font-size: 16px; } span { font-size: 12px; } }
}
.totals { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px;
  div { display: flex; flex-direction: column; gap: 2px; } b { font-size: 20px; } span { font-size: 12px; color: var(--muted); } }
.bars { display: grid; grid-template-columns: repeat(7, 1fr); gap: 8px; align-items: end; height: 96px;
  .day { display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 6px; height: 100%;
    span { font-size: 11px; color: var(--muted); font-weight: 500; }
    &.today span { color: var(--text); font-weight: 700; } &.today .bar { background: var(--accent); } }
  .bar { width: 100%; max-width: 28px; min-height: 3px; border-radius: 6px 6px 2px 2px; background: var(--bar); }
}
.group { display: flex; flex-direction: column; gap: 10px; }
.entry {
  display: flex; align-items: center; gap: 12px; text-decoration: none; color: var(--text);
  .mini { width: 40px; height: 60px; flex: none; border-radius: 6px; color: #fff; font: 600 7px/1.2 @font-serif; padding: 5px; overflow: hidden; }
  .body { flex: 1; min-width: 0; }
  .title { font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .chapter { font-size: 13px; color: var(--muted); margin-top: 2px; }
  .meta { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--muted); margin-top: 4px; }
  .right { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; }
  .when { font-size: 12px; color: var(--muted); }
  .state { font-size: 11px; font-weight: 600; padding: 3px 8px; border-radius: 8px; background: var(--accent-soft); color: var(--accent);
    &.done { background: var(--done-soft); color: var(--done); } }
}
</style>
