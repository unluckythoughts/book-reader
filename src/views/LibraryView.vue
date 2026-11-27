<template lang="pug">
.screen
  header.page-header
    h1 Library
    .actions
      button.icon-btn(type="button" :aria-label="settings.isDark ? 'Switch to light theme' : 'Switch to dark theme'" @click="toggleTheme")
        AppIcon(:name="settings.isDark ? 'sun' : 'moon'")
      button.icon-btn(type="button" aria-label="Check for new chapters" :disabled="checking" @click="check")
        AppIcon(name="refresh" :class="{ spin: checking }")
      button.icon-btn(type="button" aria-label="Search library" :aria-expanded="String(searching)" @click="searching = !searching")
        AppIcon(name="search")
  OfflineBanner
  .search-wrap(v-if="searching")
    label.search-field
      AppIcon(name="search" :size="18")
      span.sr-only Search library
      input(v-model="query" type="search" placeholder="Search your library" autofocus)

  .screen-body
    section.continue(v-if="cont" aria-label="Continue reading")
      BookCover.fixed(:title="cont.novel.title" :author="cont.novel.author" :color="cont.novel.coverColor" :src="cont.novel.coverUrl")
      .info
        .eyebrow Continue reading
        .title {{ cont.novel.title }}
        .meta Ch. {{ cont.chapter.num }} · {{ cont.chapter.title }} · {{ cont.chapter.pct }}%
        .bar: div(:style="{ width: cont.pct + '%' }")
        .meta {{ cont.read }} of {{ cont.total }} chapters read
        router-link.btn.primary.pill(:to="`/read/${cont.novel.id}/${cont.chapter.id}`")
          AppIcon(name="play" :size="14" filled)
          | Resume

    section.stats(aria-label="Reading stats")
      .stat
        b {{ history.week.chapters }}
        span chapters this week
      .stat
        b {{ history.week.streak }} {{ history.week.streak === 1 ? 'day' : 'days' }}
        span reading streak
      .stat
        b {{ listenHours }}
        span listened with TTS

    section.novels(aria-label="Your novels")
      .chips
        button(v-for="c in chips" :key="c.id" type="button" :aria-pressed="String(filter === c.id)" @click="filter = c.id") {{ c.label }} · {{ c.count }}
      .grid(v-if="shown.length")
        router-link.novel(v-for="n in shown" :key="n.id" :to="`/novel/${n.id}`" :class="{ dim: n.dim }")
          BookCover(:title="n.title" :author="n.author" :color="n.coverColor" :src="n.coverUrl")
            .new-badge(v-if="n.newCount && net.online") {{ n.newCount }} new
          .bar.thin: div(:style="{ width: n.pct + '%', background: n.finished ? 'var(--done)' : 'var(--accent)' }")
          .name {{ n.title }}
          .prog {{ n.prog }}
      .empty(v-else-if="!lib.library.length")
        | Your library is empty.
        br
        router-link(to="/sources") Browse sources
        |  to add novels.
      .empty(v-else) No novels match.
  BottomNav
</template>

<script setup>
import { ref, computed } from 'vue'
import { useLibrary } from '@/stores/library'
import { useSettings } from '@/stores/settings'
import { useHistory } from '@/stores/history'
import { useConnectivity } from '@/stores/connectivity'
import AppIcon from '@/components/AppIcon.vue'
import BookCover from '@/components/BookCover.vue'
import BottomNav from '@/components/BottomNav.vue'
import OfflineBanner from '@/components/OfflineBanner.vue'

const lib = useLibrary()
const settings = useSettings()
const history = useHistory()
const net = useConnectivity()

const filter = ref('all')
const searching = ref(false)
const query = ref('')
const checking = ref(false)

function toggleTheme() {
  settings.theme = settings.isDark ? 'light' : 'dark'
}
async function check() {
  checking.value = true
  try { await lib.checkUpdates() } finally { checking.value = false }
}

const cont = computed(() => {
  const novel = lib.continueReading
  if (!novel) return null
  const chapter = lib.continueChapter(novel.id)
  if (!chapter) return null
  const total = lib.chaptersOf(novel.id).length
  const read = lib.readCount(novel.id)
  return { novel, chapter, total, read, pct: total ? Math.round((read / total) * 100) : 0 }
})

const listenHours = computed(() => {
  const m = history.totalListenMinutes
  return m >= 60 ? Math.round(m / 60) + ' h' : m + ' min'
})

const chips = computed(() => {
  const all = lib.library
  const count = (id) => (id === 'all' ? all.length : all.filter((n) => lib.status(n) === id).length)
  return [['all', 'All'], ['reading', 'Reading'], ['finished', 'Finished'], ['unread', 'Not started']].map(([id, label]) => ({ id, label, count: count(id) }))
})

const shown = computed(() => lib.library
  .filter((n) => filter.value === 'all' || lib.status(n) === filter.value)
  .filter((n) => !query.value || (n.title + ' ' + n.author).toLowerCase().includes(query.value.toLowerCase()))
  .map((n) => {
    const total = lib.chaptersOf(n.id).length || n.chapterCount
    const read = lib.readCount(n.id)
    const st = lib.status(n)
    const offlineMissing = !net.online && lib.downloadedCount(n.id) === 0
    return {
      ...n,
      pct: total ? Math.round((read / total) * 100) : 0,
      finished: st === 'finished',
      dim: offlineMissing,
      prog: offlineMissing ? 'Not downloaded' : st === 'finished' ? `Finished · ${total} ch` : st === 'unread' ? `${total} chapters` : `${read} / ${total}`
    }
  }))
</script>

<style lang="less" scoped>
.actions { display: flex; gap: 4px; }
.actions .icon-btn:first-child { background: var(--chip); }
.spin { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.search-wrap { padding: 0 @gutter 10px; }

.continue {
  .card(); border-radius: @radius-xl; padding: 16px; display: flex; gap: 16px;
  .info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
  .eyebrow { font-size: 11px; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: var(--accent); }
  .title { font: 600 18px/1.25 @font-serif; }
  .meta { font-size: 13px; color: var(--muted); }
  .btn { margin-top: auto; align-self: flex-start; }
}
.bar {
  height: 6px; border-radius: 3px; background: var(--line); overflow: hidden; margin-top: 4px;
  div { height: 100%; background: var(--accent); border-radius: 3px; }
  &.thin { height: 3px; margin: 0; div { border-radius: 2px; } }
}
.stats {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px;
  .stat { .card(); border-radius: @radius; padding: 12px; display: flex; flex-direction: column; gap: 2px;
    b { font-size: 20px; } span { font-size: 12px; color: var(--muted); } }
}
.novels { display: flex; flex-direction: column; gap: 14px; }
.grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 18px 12px; }
.novel {
  text-decoration: none; color: var(--text); display: flex; flex-direction: column; gap: 6px; min-width: 0;
  &.dim { opacity: .45; }
  .name { font-size: 13px; font-weight: 600; line-height: 1.25; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
  .prog { font-size: 12px; color: var(--muted); }
}
.new-badge { position: absolute; top: 6px; right: 6px; background: var(--accent); color: var(--on-accent); font-size: 10px; font-weight: 700; padding: 3px 6px; border-radius: 8px; }
</style>
