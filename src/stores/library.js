import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { load, save, uid, nowIso } from '@/services/storage'
import { getContent, putContent, deleteContent, clearContent, allContent } from '@/services/idb'
import { isDemoSource, isDemoNovel, purgeDemoContent } from '@/services/purgeDemo'
import { DEFAULT_CONFIG, tileFor } from '@/services/catalog'
import * as scraper from '@/services/scraper'
import { persist } from './persist'
import { useSettings } from './settings'
import { useConnectivity } from './connectivity'

export const useLibrary = defineStore('library', () => {
  // Remove demo data seeded by earlier versions (localStorage here, IndexedDB below).
  const sources = ref(load('sources', []).filter((x) => !isDemoSource(x)))
  const novels = ref(load('novels', []).filter((x) => !isDemoNovel(x) && sources.value.some((src) => src.id === x.sourceId)))
  const storedChapters = load('chapters', {})
  for (const list of Object.values(storedChapters)) for (const c of list) c.title = scraper.cleanChapterTitle(c.title) || 'Chapter ' + c.num
  const chapters = ref(Object.fromEntries(Object.entries(storedChapters).filter(([id]) => novels.value.some((n) => n.id === id))))
  save('sources', sources.value)
  save('novels', novels.value)
  save('chapters', chapters.value)
  persist('sources', sources)
  persist('novels', novels)
  persist('chapters', chapters)

  const settings = useSettings()
  const net = useConnectivity()
  const proxy = () => settings.corsProxy

  purgeDemoContent().catch(() => {})

  // ---------- lookups ----------
  const source = (id) => sources.value.find((s) => s.id === id)
  const novel = (id) => novels.value.find((n) => n.id === id)
  const chaptersOf = (novelId) => chapters.value[novelId] || []
  const chapter = (id) => chaptersOf(id.split(':')[0]).find((c) => c.id === id)
  const library = computed(() => novels.value.filter((n) => n.inLibrary))
  const readCount = (novelId) => chaptersOf(novelId).filter((c) => c.read).length
  function status(n) {
    const read = readCount(n.id)
    const total = chaptersOf(n.id).length || n.chapterCount
    return read === 0 ? 'unread' : read >= total ? 'finished' : 'reading'
  }
  const downloadedCount = (novelId) => chaptersOf(novelId).filter((c) => c.downloaded).length

  /** Next chapter to open: last position, else first unread, else chapter 1. */
  function continueChapter(novelId) {
    const n = novel(novelId)
    const list = chaptersOf(novelId)
    if (n?.lastRead && settings.resume) {
      const c = list.find((x) => x.id === n.lastRead.chapterId)
      if (c && !(c.read && c.pct >= 100)) return c
    }
    return list.find((c) => !c.read) || list[list.length - 1] || null
  }

  const continueReading = computed(() => {
    const withPos = library.value.filter((n) => n.lastRead && status(n) !== 'finished')
    withPos.sort((a, b) => b.lastRead.updatedAt.localeCompare(a.lastRead.updatedAt))
    return withPos[0] || null
  })

  // ---------- sources ----------
  function addSource(data) {
    const s = {
      id: uid(), type: 'novel', status: 'online', overrides: {}, custom: [], addedAt: nowIso(), updatedAt: nowIso(),
      letter: (data.name || '?')[0].toUpperCase(), tile: data.tile || tileFor(data.name || 'x'),
      config: { ...DEFAULT_CONFIG }, ...data
    }
    sources.value.push(s)
    return s
  }
  async function updateSource(id, patch) {
    const s = source(id)
    if (!s) return
    const configChanged = patch.config && JSON.stringify(patch.config) !== JSON.stringify(s.config)
    const listKeys = (cfg) => JSON.stringify(Object.entries(cfg || {}).filter(([k]) => k.startsWith('chapters.')))
    const chapterListChanged = patch.config && listKeys(patch.config) !== listKeys(s.config)
    Object.assign(s, patch, { updatedAt: nowIso() })
    // New chapter-list selectors: refresh library novels' chapter lists (progress is kept, matched by URL).
    if (chapterListChanged) {
      for (const n of novels.value.filter((x) => x.sourceId === id && x.inLibrary)) loadNovel(n.id, { refresh: true }).catch(() => {})
    }
    // New selectors: drop downloaded chapter text so it's fetched again with them.
    if (configChanged) {
      for (const n of novels.value.filter((x) => x.sourceId === id)) {
        for (const c of chaptersOf(n.id)) {
          if (!c.downloaded) continue
          await deleteContent(c.id)
          c.downloaded = false
        }
      }
    }
  }
  async function removeSource(id) {
    const ids = novels.value.filter((n) => n.sourceId === id).map((n) => n.id)
    for (const nid of ids) await forgetNovel(nid)
    novels.value = novels.value.filter((n) => n.sourceId !== id)
    sources.value = sources.value.filter((s) => s.id !== id)
  }

  /** Browse a source. Demo sources return seeded novels; real ones scrape list.url / search.url. */
  async function browse(sourceId, { tab = 'latest', query = '', page = 1 } = {}) {
    const s = source(sourceId)
    if (!s) return []
    if (!net.online) throw new scraper.OfflineError('offline')
    try {
      const { items } = await scraper.fetchNovelList(s, { page, query }, proxy())
      s.status = 'online'
      s.listCachedAt = nowIso()
      return items.map((it) => {
        let n = novels.value.find((x) => x.url === it.url)
        if (!n) {
          n = { id: uid(), sourceId, url: it.url, title: it.title, author: '', coverUrl: it.coverUrl, coverColor: tileFor(it.title), status: 'Unknown', summary: '', tags: [], chapterCount: 0, inLibrary: false, newCount: 0, chapterSortAsc: false }
          novels.value.push(n)
        }
        return n
      })
    } catch (e) {
      s.status = 'error'
      throw e
    }
  }

  // ---------- novels ----------
  /** Make sure the novel's details and chapter list are loaded (and refreshed when online). */
  // Bump when fetchNovel parses details differently, so stored novels are fetched again once.
  const DETAILS_VERSION = 2
  // Loads in flight, by novel id: a second call joins the running one instead of fetching again.
  const inFlight = new Map()
  const loadingIds = ref(new Set())
  const isLoading = (novelId) => loadingIds.value.has(novelId)
  function loadNovel(novelId, { refresh = false } = {}) {
    if (inFlight.has(novelId)) return inFlight.get(novelId)
    const n = novel(novelId)
    if (!n) return Promise.resolve()
    // n.listPartial: an earlier load stopped part-way, so the stored list is incomplete.
    if (chapters.value[novelId] && !refresh && !n.listPartial && (n.detailsVersion || 0) >= DETAILS_VERSION) return Promise.resolve()
    if (!net.online) return Promise.resolve()
    const p = fetchNovelInto(n).finally(() => {
      inFlight.delete(novelId)
      loadingIds.value.delete(novelId)
    })
    inFlight.set(novelId, p)
    loadingIds.value.add(novelId)
    return p
  }
  /**
   * Fetch a novel's details and chapter list. Details are applied as soon as the first page
   * arrives; on a first load (no stored list) chapters are shown page by page as they come in.
   * A refresh keeps the stored list on screen and swaps in the new one when it's complete.
   */
  async function fetchNovelInto(n) {
    const novelId = n.id
    const prev = chaptersOf(novelId)
    const stream = !prev.length || n.listPartial
    const known = new Set(prev.map((c) => c.url))
    const byUrl = new Map(prev.map((c) => [c.url, c]))
    const toList = (chs) => chs.map((c) => {
      const old = byUrl.get(c.url)
      return old ? { ...old, num: c.num, title: c.title } : { id: `${novelId}:${c.num}`, novelId, num: c.num, title: c.title, url: c.url, isNew: !stream && !known.has(c.url), downloaded: false, read: false, pct: 0 }
    })
    const applyDetails = (d) => Object.assign(n, {
      title: d.title || n.title, author: d.author || n.author, coverUrl: d.coverUrl || n.coverUrl,
      status: d.status, summary: d.summary, tags: d.tags.length ? d.tags : n.tags
    })
    let first = true
    const onProgress = (d) => {
      if (first) { applyDetails(d); first = false }
      if (!stream) return
      const list = toList(d.chapters)
      chapters.value[novelId] = list
      Object.assign(n, { chapterCount: list.length, listPartial: true })
    }
    const d = await scraper.fetchNovel(source(n.sourceId), n.url, proxy(), onProgress)
    const list = toList(d.chapters)
    chapters.value[novelId] = list
    applyDetails(d)
    Object.assign(n, {
      chapterCount: list.length, lastCheckedAt: nowIso(), detailsVersion: DETAILS_VERSION, listPartial: false,
      newCount: list.filter((c) => c.isNew).length
    })
  }

  async function toggleLibrary(novelId) {
    const n = novel(novelId)
    if (!n) return
    n.inLibrary = !n.inLibrary
    n.addedAt = n.inLibrary ? nowIso() : null
    if (n.inLibrary) await loadNovel(novelId).catch(() => {})
  }

  async function forgetNovel(novelId) {
    for (const c of chaptersOf(novelId)) if (c.downloaded) await deleteContent(c.id)
    delete chapters.value[novelId]
  }

  /** Check every library novel for new chapters. */
  async function checkUpdates() {
    const results = await Promise.allSettled(library.value.map((n) => loadNovel(n.id, { refresh: true })))
    return results.filter((r) => r.status === 'rejected').length
  }

  // ---------- chapters ----------
  /** Get chapter text: IndexedDB first, then the source (stored for offline use). */
  /** Selectors that shape chapter text; saved text fetched with other values is outdated. */
  const contentKey = (s) => JSON.stringify([s.type || 'novel', ...['chapter.content', 'chapter.remove', 'chapter.title', 'chapter.next'].map((k) => s.config[k] || '')])

  async function getChapterContent(chapterId) {
    const cached = await getContent(chapterId)
    const c = chapter(chapterId)
    const n = c && novel(c.novelId)
    const s = n && source(n.sourceId)
    if (cached && (!s || cached.configKey === contentKey(s) || !net.online)) return cached
    if (!c || !s) throw new Error('Unknown chapter')
    if (!net.online) throw new scraper.OfflineError('Chapter not downloaded')
    let data
    try {
      data = await scraper.fetchChapter(s, c.url, proxy())
    } catch (e) {
      if (cached) return cached // outdated, but better than nothing
      throw e
    }
    const content = { chapterId, title: data.title || c.title, paragraphs: data.paragraphs, images: data.images || null, nextUrl: data.nextUrl || null, configKey: contentKey(s), fetchedAt: nowIso(), bytes: JSON.stringify(data.images || data.paragraphs).length }
    await putContent(content)
    c.downloaded = true
    if (c.discovered && data.title) c.title = data.title
    return content
  }

  /**
   * Some sites list only part of a novel's chapters. When the list runs out, follow the last
   * chapter's chapter.next link and add that chapter. Returns the new chapter or null.
   */
  async function discoverNext(novelId) {
    const n = novel(novelId)
    const list = chaptersOf(novelId)
    const last = list[list.length - 1]
    if (!n || !last) return null
    const content = await getChapterContent(last.id)
    const url = content.nextUrl
    const strip = (u) => (u || '').replace(/[#?].*$/, '').replace(/\/$/, '')
    if (!url || strip(url) === strip(n.url) || list.some((c) => strip(c.url) === strip(url))) return null
    const num = last.num + 1
    const c = { id: `${novelId}:${num}`, novelId, num, title: 'Chapter ' + num, url, isNew: false, downloaded: false, read: false, pct: 0, discovered: true }
    list.push(c)
    n.chapterCount = list.length
    return c
  }

  async function downloadAll(novelId, onProgress) {
    const todo = chaptersOf(novelId).filter((c) => !c.downloaded)
    let done = 0
    for (const c of todo) {
      try { await getChapterContent(c.id) } catch (e) { if (e instanceof scraper.OfflineError) break }
      onProgress?.(++done, todo.length)
    }
  }

  function setProgress(chapterId, pct) {
    const c = chapter(chapterId)
    if (!c) return
    c.pct = Math.max(c.read ? 100 : 0, pct)
    const n = novel(c.novelId)
    if (n) n.lastRead = { chapterId, pct, updatedAt: nowIso() }
    const threshold = settings.markReadWhen === 'open' ? 0 : settings.markReadWhen === '90' ? 90 : 98
    if (pct >= threshold) markRead(chapterId, true)
  }

  function markRead(chapterId, read = true) {
    const c = chapter(chapterId)
    if (!c || c.read === read) return
    c.read = read
    c.readAt = read ? nowIso() : null
    if (read) c.pct = 100
    if (read && c.isNew) {
      c.isNew = false
      const n = novel(c.novelId)
      if (n) n.newCount = Math.max(0, n.newCount - 1)
    }
  }

  function setSort(novelId, asc) {
    const n = novel(novelId)
    if (n) n.chapterSortAsc = asc
  }

  async function storageUsage() {
    const all = await allContent()
    const chaptersBytes = all.reduce((a, c) => a + (c.bytes || 0), 0)
    let cache = 0
    try { const est = await navigator.storage?.estimate?.(); cache = Math.max(0, (est?.usage || 0) - chaptersBytes) } catch { /* ignore */ }
    return { chapters: chaptersBytes, cache }
  }

  async function clearDownloads() {
    await clearContent()
    for (const list of Object.values(chapters.value)) for (const c of list) c.downloaded = false
  }

  function replaceAll(data) {
    sources.value = data.sources || []
    novels.value = data.novels || []
    chapters.value = data.chapters || {}
  }

  return {
    sources, novels, chapters, library, continueReading, isLoading,
    source, novel, chapter, chaptersOf, readCount, status, downloadedCount, continueChapter,
    addSource, updateSource, removeSource, browse,
    loadNovel, toggleLibrary, checkUpdates,
    getChapterContent, discoverNext, downloadAll, setProgress, markRead, setSort,
    storageUsage, clearDownloads, replaceAll
  }
})
