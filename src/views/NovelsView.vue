<template lang="pug">
.screen(v-if="source")
  header.sub-header
    BackLink.icon-btn(to="/sources" aria-label="Back to sources")
      AppIcon(name="back" :stroke="2")
    .tile(:style="{ background: source.tile }") {{ source.letter }}
    h1 {{ source.name }}
    router-link.link-btn.edit(:to="`/sources/${source.id}/edit`") Edit

  .controls
    form.search-field(@submit.prevent="load")
      AppIcon(name="search" :size="18")
      label.sr-only(for="nv-search") Search {{ source.name }}
      input#nv-search(v-model="query" type="search" :placeholder="`Search ${source.name}`")
    .tabs-underline(role="tablist" aria-label="Lists")
      button(v-for="t in tabs" :key="t.id" type="button" role="tab" :aria-selected="String(tab === t.id)" @click="tab = t.id") {{ t.label }}
    .meta
      span {{ countLabel }}
      button.link-btn.small(type="button" @click="load")
        AppIcon(name="refresh" :size="14" :stroke="2")
        |  Refresh

  .state(v-if="loading") Loading…
  .state(v-else-if="error && !novels.length")
    .icon-circle
      AppIcon(name="wifiOff" :size="40" :stroke="1.6")
    h2 {{ offline ? `Can’t reach ${source.name}` : 'Couldn’t load this source' }}
    p.muted {{ offline ? 'You’re offline. Novels in your library and downloaded chapters are still available.' : error }}
    button.btn.primary.block(type="button" @click="retry") {{ net.checking ? 'Checking…' : 'Retry' }}
    router-link.link-btn(to="/") Go to Library
  .list(v-else)
    OfflineBanner(v-if="offline") Offline — showing the saved list. New chapters won’t load.
    .grid(v-if="novels.length")
      router-link.novel(v-for="n in novels" :key="n.id" :to="`/novel/${n.id}`")
        BookCover(size="lg" :title="n.title" :author="n.author" :color="n.coverColor" :src="n.coverUrl")
          .in-lib(v-if="n.inLibrary")
            AppIcon(name="check" :size="12" :stroke="2.6")
            | In library
        div
          .name {{ n.title }}
          .muted.small {{ meta(n) }}
    .empty(v-else) No novels found.
.screen(v-else)
  .empty Source not found. #[router-link(to="/sources") Back to sources]
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useLibrary } from '@/stores/library'
import { useConnectivity } from '@/stores/connectivity'
import AppIcon from '@/components/AppIcon.vue'
import BackLink from '@/components/BackLink.vue'
import BookCover from '@/components/BookCover.vue'
import OfflineBanner from '@/components/OfflineBanner.vue'

const props = defineProps({ sourceId: String })
const lib = useLibrary()
const net = useConnectivity()
const source = computed(() => lib.source(props.sourceId))

const tabs = [{ id: 'latest', label: 'Latest' }, { id: 'completed', label: 'Completed' }]
const tab = ref('latest')
const query = ref('')
const novels = ref([])
const loading = ref(false)
const error = ref('')
const offline = computed(() => !net.online)

function ago(iso) {
  if (!iso) return ''
  const m = Math.round((Date.now() - new Date(iso)) / 60e3)
  if (m < 60) return `${m} min ago`
  if (m < 1440) return `${Math.round(m / 60)} h ago`
  if (m < 10080) return `${Math.round(m / 1440)} d ago`
  return `${Math.round(m / 10080)} wk ago`
}
const meta = (n) => tab.value === 'latest'
  ? [n.chapterCount ? `${n.chapterCount} ch` : null, n.sourceUpdatedAt ? `updated ${ago(n.sourceUpdatedAt)}` : null].filter(Boolean).join(' · ')
  : `${n.chapterCount} chapters · ${n.status}`
const countLabel = computed(() => {
  const total = source.value?.totalNovels
  const when = source.value?.listCachedAt ? ` · list updated ${ago(source.value.listCachedAt)}` : ''
  return (total ? `${total.toLocaleString()} novels` : `${novels.value.length} novels`) + when
})

async function load() {
  if (!source.value) return
  loading.value = !novels.value.length
  error.value = ''
  try {
    novels.value = await lib.browse(source.value.id, { tab: tab.value, query: query.value.trim() })
  } catch (e) {
    error.value = e.message
    // Fall back to novels already known from this source.
    novels.value = lib.novels.filter((n) => n.sourceId === props.sourceId && (tab.value !== 'completed' || n.status === 'Completed'))
  } finally {
    loading.value = false
  }
}
async function retry() { await net.retry(); load() }

watch([() => props.sourceId, tab], load, { immediate: true })
</script>

<style lang="less" scoped>
.tile { width: 30px; height: 30px; border-radius: 8px; color: #fff; display: flex; align-items: center; justify-content: center; font: 700 15px @font-serif; flex: none; }
.edit { padding: 0 10px; font-size: 15px; }
.controls { padding: 4px @gutter 0; display: flex; flex-direction: column; gap: 12px; }
.meta { display: flex; align-items: center; justify-content: space-between; font-size: 12px; color: var(--muted);
  .small { font-size: 12px; min-height: 36px; display: inline-flex; align-items: center; gap: 4px; } }
.list { flex: 1; overflow-y: auto; padding: 8px 0 28px; }
.list .offline-banner { margin-bottom: 14px; }
.grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 22px 14px; padding: 0 @gutter; }
.novel { text-decoration: none; color: var(--text); display: flex; flex-direction: column; gap: 8px; min-width: 0;
  .name { font-size: 14px; font-weight: 600; line-height: 1.3; } }
.small { font-size: 12px; margin-top: 3px; }
.in-lib { position: absolute; top: 8px; right: 8px; display: flex; align-items: center; gap: 4px; background: rgba(0,0,0,.55); color: #fff; font-size: 11px; font-weight: 600; padding: 4px 8px; border-radius: 10px; }
.state {
  flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; padding: 0 36px 60px; text-align: center;
  h2 { margin: 6px 0 0; font: 600 22px @font-serif; }
  p { margin: 0; font-size: 14px; line-height: 1.55; }
}
.icon-circle { width: 80px; height: 80px; border-radius: 40px; background: var(--w-bg); color: var(--w-fg); display: flex; align-items: center; justify-content: center; }
</style>
