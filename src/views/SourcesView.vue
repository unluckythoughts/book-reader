<template lang="pug">
.screen
  header.page-header
    h1 Sources
    router-link.btn.primary.pill(to="/sources/add")
      AppIcon(name="plus" :size="16" :stroke="2.2")
      | Add source
  OfflineBanner You’re offline. Sources can’t be reached — your library still works.
  .type-wrap
    .tabs-underline(role="tablist" aria-label="Source type")
      button(v-for="t in TYPE_TABS" :key="t.id" type="button" role="tab" :aria-selected="String(settings.sourceType === t.id)" @click="settings.sourceType = t.id") {{ t.label }} · {{ countOf(t.id) }}
  .search-wrap
    form.search-field(@submit.prevent="search")
      AppIcon(name="search" :size="18")
      label.sr-only(for="src-search") Search the sources in this tab
      input#src-search(v-model="query" type="search" :placeholder="settings.sourceType === 'comic' ? 'Search comics across comic sources' : 'Search novels across novel sources'")

  .screen-body
    section(v-if="results" aria-label="Search results")
      .head
        h2.section-label Results · {{ results.length }}
        button.link-btn(type="button" @click="results = null") Clear
      .list-card(v-if="results.length")
        router-link.row-link(v-for="n in results" :key="n.id" :to="`/novel/${n.id}`")
          span
            b {{ n.title }}
            .muted.small {{ lib.source(n.sourceId)?.name }}
          AppIcon(name="chevron" :size="18")
      .empty(v-else) No novels found.

    section(aria-label="Your sources")
      .list-card(v-if="shown.length")
        router-link.source(v-for="s in shown" :key="s.id" :to="`/sources/${s.id}`")
          .tile(:style="{ background: s.tile }") {{ s.letter }}
          .body
            .name
              span {{ s.name }}
              span.lang {{ s.lang }}
            .muted.small {{ domain(s) }} · {{ inLib(s) }}
          .status(:style="{ color: statusColor(s) }")
            span.dot(:style="{ background: statusColor(s) }")
            | {{ statusLabel(s) }}
          AppIcon.chev(name="chevron" :size="18")
      .empty(v-else-if="lib.sources.length") No {{ settings.sourceType === 'comic' ? 'comic' : 'novel' }} sources yet.
      .empty(v-else) No sources yet. Add one to start browsing.

    section.tip(aria-label="Tip")
      AppIcon(name="info" :size="20")
      p A source is any website Chapterly can read from. Add one by URL or pick from the catalog — Chapterly fetches its novel list and chapters for offline reading.
  BottomNav
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useLibrary } from '@/stores/library'
import { useSettings } from '@/stores/settings'
import { TYPE_TABS, typeOf } from '@/services/catalog'
import { useConnectivity } from '@/stores/connectivity'
import AppIcon from '@/components/AppIcon.vue'
import BottomNav from '@/components/BottomNav.vue'
import OfflineBanner from '@/components/OfflineBanner.vue'

const lib = useLibrary()
const net = useConnectivity()
const settings = useSettings()
const countOf = (t) => lib.sources.filter((s) => typeOf(s) === t).length
const shown = computed(() => lib.sources.filter((s) => typeOf(s) === settings.sourceType))
// Results belong to the tab they were searched in: switching tabs searches that tab instead.
watch(() => settings.sourceType, () => { if (results.value) search() })
const query = ref('')
const results = ref(null)

const domain = (s) => { try { return new URL(s.baseUrl).host } catch { return s.baseUrl } }
const inLib = (s) => { const n = lib.library.filter((x) => x.sourceId === s.id).length; return n ? `${n} in library` : 'None yet' }
const statusLabel = (s) => (!net.online ? 'Offline' : { online: 'Online', slow: 'Slow', error: 'Error', offline: 'Offline' }[s.status] || 'Online')
const statusColor = (s) => (!net.online ? 'var(--muted)' : s.status === 'online' ? 'var(--ok)' : s.status === 'error' ? 'var(--danger)' : 'var(--warn)')

async function search() {
  const q = query.value.trim()
  if (!q) { results.value = null; return }
  const all = await Promise.allSettled(shown.value.map((s) => lib.browse(s.id, { query: q })))
  results.value = all.flatMap((r) => (r.status === 'fulfilled' ? r.value : []))
}
</script>

<style lang="less" scoped>
.search-wrap { padding: 0 @gutter 12px; }
section { display: flex; flex-direction: column; gap: 10px; }
.type-wrap { padding: 0 @gutter 12px; }
.head { display: flex; align-items: center; justify-content: space-between; min-height: 24px; }
.small { font-size: 12px; margin-top: 3px; }
.source {
  display: flex; align-items: center; gap: 14px; padding: 14px 16px; text-decoration: none; color: var(--text);
  .tile { width: 44px; height: 44px; flex: none; border-radius: 12px; color: #fff; display: flex; align-items: center; justify-content: center; font: 700 20px @font-serif; }
  .body { flex: 1; min-width: 0; }
  .name { display: flex; align-items: center; gap: 8px; font-size: 15px; font-weight: 600; }
  .lang { font-size: 11px; font-weight: 600; padding: 2px 6px; border-radius: 6px; background: var(--chip); color: var(--muted); }
  .status { display: flex; align-items: center; gap: 6px; font-size: 12px; }
  .dot { width: 7px; height: 7px; border-radius: 4px; }
  .chev { color: var(--muted); }
}
.tip {
  flex-direction: row; border: 1px dashed var(--line); border-radius: 16px; padding: 16px; gap: 12px; color: var(--muted);
  svg { flex: none; margin-top: 1px; }
  p { margin: 0; font-size: 13px; line-height: 1.5; }
}
</style>
