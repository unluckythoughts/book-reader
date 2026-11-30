// Source catalog: ready-made sources downloaded from a JSON file ({ "sources": [ … ] }), each in
// the same shape as a source's JSON (name, baseUrl, type, lang, config, custom).
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { load, save, nowIso } from '@/services/storage'
import { parseSourceJson } from '@/services/sourceJson'
import { DEFAULT_CONFIG, tileFor } from '@/services/catalog'
import { useSettings } from './settings'
import { useLibrary } from './library'

export const DEFAULT_CATALOG_URL = 'https://raw.githubusercontent.com/unluckythoughts/chapterly/refs/heads/main/catalogue/catalogue.json'
const STALE_MS = 5 * 60e3

/** Short content hash: the entry's version, so catalog updates can be detected. */
function hash(text) {
  let h = 5381
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0
  return h.toString(36)
}

const hostOf = (url) => { try { return new URL(url).host.replace(/^www\./, '') } catch { return '' } }

/** Validate one raw entry; returns { entry } or { error }. */
function toEntry(raw, i) {
  const { value, errors } = parseSourceJson(JSON.stringify(raw ?? null))
  if (errors.length) return { error: `Entry ${i + 1}${raw?.name ? ` (${raw.name})` : ''}: ${errors[0].message}` }
  const domain = hostOf(value.baseUrl)
  return {
    entry: {
      id: domain.replace(/[^a-z0-9]+/gi, '-').toLowerCase(),
      domain,
      ...value,
      letter: value.name[0].toUpperCase(),
      tile: tileFor(value.name),
      version: hash(JSON.stringify([value.config, value.custom, value.type, value.browser]))
    }
  }
}

/**
 * raw.githubusercontent.com URL → the same file from GitHub's API, or null for other URLs.
 * Handles …/{owner}/{repo}/refs/heads/{branch}/{path} and …/{owner}/{repo}/{branch}/{path}.
 */
function githubApiUrl(rawUrl) {
  const m = /^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/(?:refs\/heads\/)?([^/]+)\/(.+)$/.exec(rawUrl)
  return m ? `https://api.github.com/repos/${m[1]}/${m[2]}/contents/${m[4]}?ref=${encodeURIComponent(m[3])}` : null
}

/**
 * Fetch the catalog file. raw.githubusercontent.com serves files from a CDN that keeps them for
 * up to 5 minutes (query strings don't get around it), so a manual update reads GitHub's API
 * instead, which is current within a minute; if that fails (e.g. its hourly limit), the CDN.
 */
async function download(url, force) {
  const api = force && githubApiUrl(url)
  if (api) {
    try {
      const res = await fetch(api, { cache: 'no-cache', headers: { Accept: 'application/vnd.github.raw' } })
      if (res.ok) return res
    } catch { /* fall back to the CDN */ }
  }
  return fetch(url, { cache: 'no-cache' })
}

export const useCatalog = defineStore('catalog', () => {
  const settings = useSettings()
  const cached = load('catalog', null)
  const entries = ref(cached?.entries || [])
  const skipped = ref(cached?.skipped || [])
  const fetchedAt = ref(cached?.fetchedAt || null)
  const fetchedFrom = ref(cached?.url || null)
  const loading = ref(false)
  const error = ref('')

  const url = computed(() => settings.catalogUrl || DEFAULT_CATALOG_URL)
  const find = (id) => entries.value.find((e) => e.id === id)

  /** Download the catalog (skipped when fresh unless force). Keeps the last good copy on failure. */
  async function refresh({ force = false } = {}) {
    if (loading.value) return
    const fresh = fetchedFrom.value === url.value && fetchedAt.value && Date.now() - new Date(fetchedAt.value) < STALE_MS
    if (fresh && !force) return
    loading.value = true
    error.value = ''
    try {
      const res = await download(url.value, force)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      let data
      try { data = JSON.parse(await res.text()) } catch { throw new Error('the file isn’t valid JSON') }
      if (!data || !Array.isArray(data.sources)) throw new Error('the file has no "sources" list')
      const ok = []
      const bad = []
      data.sources.forEach((raw, i) => {
        const r = toEntry(raw, i)
        if (r.error) bad.push(r.error)
        else if (!ok.some((e) => e.id === r.entry.id)) ok.push(r.entry)
        else bad.push(`Entry ${i + 1} (${r.entry.name}): another entry already uses ${r.entry.domain}`)
      })
      entries.value = ok
      skipped.value = bad
      fetchedAt.value = nowIso()
      fetchedFrom.value = url.value
      save('catalog', { url: url.value, fetchedAt: fetchedAt.value, entries: ok, skipped: bad })
      applyUpdates()
    } catch (e) {
      error.value = `Couldn’t load the catalog: ${e.message}`
    } finally {
      loading.value = false
    }
  }

  /** Sources added from the catalog take its newer config; keys the user edited are kept. */
  function applyUpdates() {
    const lib = useLibrary()
    for (const s of lib.sources) {
      const e = s.catalogId && find(s.catalogId)
      if (!e || e.version === s.catalogVersion) continue
      const mine = new Map((s.custom || []).map((c) => [c.key, c]))
      const custom = [...e.custom.filter((c) => !mine.has(c.key)), ...(s.custom || [])]
      lib.updateSource(s.id, {
        type: e.type,
        browser: e.browser,
        config: { ...DEFAULT_CONFIG, ...e.config, ...(s.overrides || {}) },
        custom,
        catalogVersion: e.version
      })
    }
  }

  /** Has this entry been added (from the catalog, or the same site by URL)? */
  function addedSource(e) {
    const lib = useLibrary()
    return lib.sources.find((s) => s.catalogId === e.id) || lib.sources.find((s) => hostOf(s.baseUrl) === e.domain)
  }

  function add(e) {
    if (addedSource(e)) return null
    return useLibrary().addSource({
      name: e.name, baseUrl: e.baseUrl, type: e.type, browser: e.browser, lang: e.lang, letter: e.letter, tile: e.tile,
      origin: 'catalog', catalogId: e.id, catalogVersion: e.version,
      config: { ...DEFAULT_CONFIG, ...e.config }, custom: e.custom.map((c) => ({ ...c })), overrides: {}
    })
  }

  return { entries, skipped, fetchedAt, loading, error, url, find, refresh, applyUpdates, addedSource, add }
})
