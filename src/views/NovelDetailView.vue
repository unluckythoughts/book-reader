<template lang="pug">
.screen(v-if="novel")
  header.top
    BackLink.icon-btn(:to="backTo" aria-label="Back")
      AppIcon(name="back" :stroke="2")
    .right
      button.icon-btn(type="button" :aria-label="dlLabel" :disabled="!net.online || downloading" @click="downloadAll")
        AppIcon(name="download")
      button.icon-btn(type="button" aria-label="More options" :aria-expanded="String(menu)" @click="menu = !menu")
        AppIcon(name="more")
      .menu(v-if="menu" role="menu")
        router-link(role="menuitem" :to="`/novel/${novel.id}/rules`") Hide & replace for this novel
        button(role="menuitem" type="button" @click="markAll(true)") Mark all as read
        button(role="menuitem" type="button" @click="markAll(false)") Mark all as unread
        button(role="menuitem" type="button" :disabled="!net.online" @click="refresh") Refresh chapter list
        a(role="menuitem" :href="novel.url" target="_blank" rel="noopener") Open on website

  .screen-body
    section.hero
      BookCover.fixed(:title="novel.title" :author="novel.author" :color="novel.coverColor" :src="novel.coverUrl")
      .info
        h1 {{ novel.title }}
        .muted {{ novel.author || 'Unknown author' }}
        .pills
          span {{ novel.status }}
          span {{ list.length || novel.chapterCount }} ch
          span {{ source?.name }}
    ul.tags(v-if="novel.tags.length" aria-label="Tags")
      li(v-for="t in novel.tags" :key="t") {{ t }}

    OfflineBanner Offline — only downloaded chapters can be opened.
    p.error(v-if="loadError" role="alert") {{ loadError }}

    .cta
      router-link.btn.primary.continue(v-if="next" :to="`/read/${novel.id}/${next.id}`")
        span.l1 {{ readCount ? 'Continue' : 'Start' }} · Ch. {{ next.num }}
        span.l2 {{ next.title }}{{ next.pct ? ` · ${next.pct}% read` : '' }}
      button.lib(type="button" :aria-pressed="String(novel.inLibrary)" :aria-label="novel.inLibrary ? 'Remove from library' : 'Add to library'" @click="lib.toggleLibrary(novel.id)")
        AppIcon(name="bookmark" :filled="novel.inLibrary")
    .progress(v-if="list.length")
      .bar: div(:style="{ width: pct + '%' }")
      span {{ readCount }} / {{ list.length }} read
    .summary-wrap(v-if="summaryParas.length")
      .summary(ref="summaryEl" :id="'summary-' + novelId" :class="{ clamped: !summaryOpen && summaryLong }")
        p(v-for="(para, i) in summaryParas" :key="i") {{ para }}
      button.more-btn(v-if="summaryLong" type="button" :aria-expanded="summaryOpen" :aria-controls="'summary-' + novelId" @click="summaryOpen = !summaryOpen") {{ summaryOpen ? 'Show less' : 'Show more' }}
    .dl-status(v-if="downloading") Downloading {{ dlDone }} / {{ dlTotal }}…

    section.chapters
      .head
        h2 Chapters
        .r
          span.muted {{ unread }} unread · {{ downloaded }} downloaded
          button.icon-btn(type="button" :aria-label="busy ? 'Loading chapter list' : 'Refresh chapter list from the source'" :aria-busy="String(busy)" title="Refresh chapters" :disabled="busy || !net.online" @click="refresh")
            AppIcon(name="refresh" :size="18" :class="{ spin: busy }")
          button.icon-btn(type="button" :aria-label="novel.chapterSortAsc ? 'Sort newest first' : 'Sort oldest first'" @click="lib.setSort(novel.id, !novel.chapterSortAsc)")
            AppIcon(name="sort" :size="18")
      p.refresh-note(v-if="refreshNote" role="status") {{ refreshNote }}
      .empty(v-if="loading && !list.length") Loading chapters…
      p.more-note(v-else-if="streaming" role="status") Loading more chapters… {{ list.length }} so far
      ol(v-if="list.length")
        li(v-for="c in visible" :key="c.id")
          component.ch(:is="isOff(c) ? 'div' : 'router-link'" :to="isOff(c) ? undefined : `/read/${novel.id}/${c.id}`" :aria-disabled="isOff(c) ? 'true' : null" :class="{ read: c.read, off: isOff(c) }")
            span.num {{ c.num }}
            span.t
              span.title {{ c.title }}
              span.sub(:class="{ cur: isCurrent(c) }") {{ sub(c) }}
            span.new(v-if="c.isNew && net.online") NEW
            AppIcon.st(v-if="c.read && !isOff(c)" name="check" :size="16" :stroke="2.2")
            AppIcon.st(v-else-if="isOff(c)" name="wifiOff" :size="16")
            span.dot(v-else-if="isCurrent(c)")
          button.mark(type="button" :aria-label="c.read ? 'Mark as unread' : 'Mark as read'" @click="lib.markRead(c.id, !c.read)")
            AppIcon(:name="c.read ? 'close' : 'check'" :size="16")
      button.btn.secondary.block(v-if="ordered.length > limit" type="button" @click="limit += 100") Show more chapters
.screen(v-else)
  .empty Novel not found. #[router-link(to="/") Back to library]
</template>

<script setup>
import { ref, computed, watch, nextTick, onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'
import { useLibrary } from '@/stores/library'
import { useConnectivity } from '@/stores/connectivity'
import AppIcon from '@/components/AppIcon.vue'
import BackLink from '@/components/BackLink.vue'
import { addBackHandler } from '@/services/backNav'
import BookCover from '@/components/BookCover.vue'
import OfflineBanner from '@/components/OfflineBanner.vue'

const props = defineProps({ novelId: String })
const route = useRoute()
const lib = useLibrary()
const net = useConnectivity()

const novel = computed(() => lib.novel(props.novelId))
const source = computed(() => novel.value && lib.source(novel.value.sourceId))
const list = computed(() => lib.chaptersOf(props.novelId))
const summaryParas = computed(() => (novel.value?.summary || '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean))
// Long summaries are cut to a few lines with a "Show more" toggle.
const summaryEl = ref(null)
const summaryOpen = ref(false)
const summaryLong = ref(false)
let summaryRo = null
function measureSummary() {
  const el = summaryEl.value
  if (!el || summaryOpen.value) return
  el.classList.add('clamped')
  summaryLong.value = el.scrollHeight > el.clientHeight + 1
  if (!summaryLong.value) el.classList.remove('clamped')
}
watch(summaryEl, (el) => {
  summaryRo?.disconnect()
  if (el && typeof ResizeObserver !== 'undefined') (summaryRo = new ResizeObserver(measureSummary)).observe(el)
})
watch(() => [props.novelId, novel.value?.summary], () => { summaryOpen.value = false; nextTick(measureSummary) }, { immediate: true })
onBeforeUnmount(() => summaryRo?.disconnect())
const readCount = computed(() => list.value.filter((c) => c.read).length)
const unread = computed(() => list.value.length - readCount.value)
const downloaded = computed(() => list.value.filter((c) => c.downloaded).length)
const pct = computed(() => (list.value.length ? Math.round((readCount.value / list.value.length) * 100) : 0))
const next = computed(() => lib.continueChapter(props.novelId))
const backTo = computed(() => (route.query.from === 'library' || novel.value?.inLibrary ? '/' : `/sources/${novel.value?.sourceId}`))

const busy = computed(() => loading.value || refreshing.value || lib.isLoading(props.novelId))
// First load still coming in page by page: show oldest first so the opening chapters are readable now.
const streaming = computed(() => lib.isLoading(props.novelId) && !!novel.value?.listPartial)
const ordered = computed(() => (novel.value?.chapterSortAsc || streaming.value ? list.value : [...list.value].reverse()))
const limit = ref(100)
const visible = computed(() => ordered.value.slice(0, limit.value))

const isOff = (c) => !net.online && !c.downloaded
const isCurrent = (c) => novel.value?.lastRead?.chapterId === c.id && !c.read
function rel(iso) {
  if (!iso) return ''
  const d = Math.floor((Date.now() - new Date(iso)) / 864e5)
  return d <= 0 ? 'Today' : d === 1 ? 'Yesterday' : d < 7 ? `${d} days ago` : new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}
function sub(c) {
  if (isOff(c)) return 'Not downloaded'
  if (isCurrent(c)) return `Reading · ${c.pct}%`
  if (c.read) return 'Read' + (c.readAt ? ' · ' + rel(c.readAt) : '')
  return (c.downloaded ? 'Downloaded' : 'Online') + (c.publishedAt ? ' · ' + rel(c.publishedAt) : '')
}

const loading = ref(false)
const loadError = ref('')
async function load(refresh = false) {
  loadError.value = ''
  loading.value = true
  try { await lib.loadNovel(props.novelId, { refresh }) } catch (e) { loadError.value = 'Couldn’t load chapters: ' + e.message } finally { loading.value = false }
}
watch(() => props.novelId, () => load(false), { immediate: true })

const menu = ref(false)
// Android back: close the options menu first.
const offBack = addBackHandler(() => (menu.value ? ((menu.value = false), true) : false))
onBeforeUnmount(offBack)
const refreshing = ref(false)
const refreshNote = ref('')
let noteTimer
/** Fetch the novel's details and full chapter list from the source again (progress is kept). */
async function refresh() {
  menu.value = false
  if (refreshing.value) return
  if (!net.online) { refreshNote.value = 'You’re offline — connect to refresh the chapter list.'; return }
  refreshing.value = true
  refreshNote.value = ''
  clearTimeout(noteTimer)
  const before = list.value.length
  await load(true)
  refreshing.value = false
  if (loadError.value) return
  const after = list.value.length
  const added = after - before
  refreshNote.value = `Updated · ${after} chapters` + (added > 0 ? ` (${added} new)` : added < 0 ? ` (${-added} fewer)` : ' · no new chapters')
  noteTimer = setTimeout(() => (refreshNote.value = ''), 6000)
}
function markAll(read) { menu.value = false; for (const c of list.value) lib.markRead(c.id, read) }

const downloading = ref(false)
const dlDone = ref(0)
const dlTotal = ref(0)
const dlLabel = computed(() => (downloaded.value === list.value.length ? 'All chapters downloaded' : 'Download chapters'))
async function downloadAll() {
  downloading.value = true
  try {
    await lib.downloadAll(props.novelId, (d, t) => { dlDone.value = d; dlTotal.value = t })
  } finally { downloading.value = false }
}
</script>

<style lang="less" scoped>
.top { padding: 20px 12px 0; display: flex; align-items: center; justify-content: space-between; position: relative;
  .right { display: flex; gap: 4px; } }
.menu { position: absolute; right: 12px; top: 64px; z-index: 5; .card(); border-radius: @radius; padding: 6px; min-width: 240px; box-shadow: 0 8px 24px rgba(0,0,0,.18);
  display: flex; flex-direction: column;
  a, button { .reset-button(); text-align: left; padding: 12px; border-radius: 10px; font-size: 14px; color: var(--text); text-decoration: none;
    &:hover { background: var(--chip); } &:disabled { opacity: .4; } } }
.hero { display: flex; gap: 16px;
  .info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
  h1 { margin: 0; font: 600 22px/1.2 @font-serif; }
  .pills { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px;
    span { font-size: 12px; font-weight: 600; padding: 3px 8px; border-radius: 8px; background: var(--chip); color: var(--muted); } } }
.tags { list-style: none; margin: -8px 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px;
  li { font-size: 12px; padding: 5px 10px; border-radius: 14px; border: 1px solid var(--line); color: var(--muted); } }
.offline-banner { margin: -8px 0 0; }
.error { margin: 0; color: var(--danger); font-size: 13px; }
.cta { display: flex; gap: 10px;
  .continue { flex: 1; height: 56px; flex-direction: column; align-items: flex-start; gap: 2px; padding: 0 18px;
    .l1 { font-size: 15px; } .l2 { font-size: 12px; font-weight: 500; opacity: .85; } }
  .lib { .reset-button(); width: 56px; height: 56px; border-radius: @radius; border: 1px solid var(--line); background: var(--surface); color: var(--muted);
    display: flex; align-items: center; justify-content: center; &[aria-pressed="true"] { color: var(--accent); } } }
.progress { display: flex; align-items: center; gap: 10px; margin-top: -10px; font-size: 12px; color: var(--muted);
  .bar { flex: 1; height: 6px; border-radius: 3px; background: var(--line); overflow: hidden; div { height: 100%; background: var(--accent); } } }
.summary-wrap { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; }
.summary { font-size: 14px; line-height: 1.55; color: var(--muted); display: flex; flex-direction: column; gap: 8px; p { margin: 0; }
  &.clamped { max-height: calc(14px * 1.55 * 4); overflow: hidden;
    mask-image: linear-gradient(to bottom, #000 60%, transparent); -webkit-mask-image: linear-gradient(to bottom, #000 60%, transparent); } }
.more-btn { background: none; border: 0; padding: 4px 0; font: inherit; font-size: 13px; font-weight: 600; color: var(--accent); cursor: pointer; }
.dl-status { font-size: 13px; color: var(--accent); margin-top: -10px; }
.spin { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.more-note { margin: 0 0 8px; font-size: 13px; color: var(--muted); }
.refresh-note { margin: 0; font-size: 13px; color: var(--accent); }
.chapters { display: flex; flex-direction: column; gap: 6px;
  .head { display: flex; align-items: center; justify-content: space-between; h2 { margin: 0; font: 600 18px @font-serif; }
    .r { display: flex; align-items: center; gap: 4px; font-size: 12px; } }
  ol { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; border-bottom: 1px solid var(--line); } }
.ch { flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; padding: 12px 0; text-decoration: none; color: var(--text);
  .num { width: 34px; flex: none; font-size: 13px; color: var(--muted); font-variant-numeric: tabular-nums; }
  .t { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .title { font-size: 15px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .sub { font-size: 12px; color: var(--muted); &.cur { color: var(--accent); } }
  .new { font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 6px; background: var(--accent); color: var(--on-accent); }
  .st { color: var(--done); flex: none; }
  .dot { width: 8px; height: 8px; border-radius: 4px; background: var(--accent); }
  &.read .title { font-weight: 400; color: var(--dim); }
  &.off { opacity: .55; cursor: not-allowed; .st { color: var(--muted); } } }
.mark { .reset-button(); width: 40px; height: 40px; border-radius: 20px; color: var(--muted); display: flex; align-items: center; justify-content: center; opacity: .5;
  &:hover { opacity: 1; background: var(--chip); } }
</style>
