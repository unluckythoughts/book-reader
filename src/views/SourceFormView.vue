<template lang="pug">
.screen
  header.sub-header
    BackLink.icon-btn(:to="backTo" aria-label="Back")
      AppIcon(name="back" :stroke="2")
    h1 {{ isEdit ? 'Edit source' : 'Add a source' }}
  OfflineBanner Connect to the internet to check or add a source.
  .tabs-wrap(v-if="!isEdit")
    .tabs-segment(role="tablist" aria-label="How to add")
      button(type="button" role="tab" :aria-selected="String(tab === 'catalog')" @click="tab = 'catalog'") From catalog
      button(type="button" role="tab" :aria-selected="String(tab === 'url')" @click="tab = 'url'") By URL

  .screen-body(@scroll.passive="tip = null")
    //- ---------- Catalog ----------
    template(v-if="tab === 'catalog' && !cat.entries.length")
      .cat-empty
        AppIcon(name="globe" :size="36" :stroke="1.6")
        template(v-if="cat.loading")
          h2 Loading catalog…
        template(v-else-if="cat.error")
          h2 Catalog unavailable
          p {{ cat.error }}
          button.btn.primary(type="button" :disabled="!net.online" @click="cat.refresh({ force: true })") Retry
        template(v-else)
          h2 The catalog is empty
          p No ready-made sources yet. Set up any site yourself with its CSS selectors.
        button.btn.secondary(type="button" @click="tab = 'url'") Add by URL
    template(v-else-if="tab === 'catalog'")
      label.search-field
        AppIcon(name="search" :size="18")
        span.sr-only Search catalog
        input(v-model="catQuery" type="search" placeholder="Search catalog")
      .tabs-underline.type-tabs(role="tablist" aria-label="Source type")
        button(v-for="t in TYPE_TABS" :key="t.id" type="button" role="tab" :aria-selected="String(settings.sourceType === t.id)" @click="settings.sourceType = t.id") {{ t.label }} · {{ cat.entries.filter((c) => typeOf(c) === t.id).length }}
      .list-card(v-if="catalog.length")
        .cat(v-for="c in catalog" :key="c.id")
          .tile(:style="{ background: c.tile }") {{ c.letter }}
          .body
            .name {{ c.name }}
            .muted.small {{ LANGS[c.lang] }} · {{ c.domain }}
          button(v-if="cat.addedSource(c)" type="button" class="added" disabled :title="'Already in your sources as ' + cat.addedSource(c).name") Added
          button(v-else type="button" :disabled="!net.online" @click="cat.add(c)") Add
      .empty(v-if="!catalog.length && catQuery") No {{ settings.sourceType === 'comic' ? 'comic' : 'novel' }} sources match “{{ catQuery }}”.
      .empty(v-else-if="!catalog.length") No {{ settings.sourceType === 'comic' ? 'comic' : 'novel' }} sources in the catalog yet.
      p.error(v-if="cat.error" role="alert") {{ cat.error }} Showing the saved copy.
      p.note(v-if="cat.skipped.length") Skipped {{ cat.skipped.length }} invalid {{ cat.skipped.length === 1 ? 'entry' : 'entries' }}: {{ cat.skipped.join(' · ') }}
      .cat-foot
        span.muted.small {{ cat.entries.length }} {{ cat.entries.length === 1 ? 'source' : 'sources' }}{{ cat.fetchedAt ? ' · updated ' + ago(cat.fetchedAt) : '' }}
        button.link-btn(type="button" :disabled="cat.loading || !net.online" @click="cat.refresh({ force: true })") {{ cat.loading ? 'Updating…' : 'Update' }}
      p.note Catalog sources come with a ready-made selector config. Can’t find a site? Set one up yourself under #[strong By URL]. To remove one you added, open it from Sources and choose #[strong Edit → Remove source].

    //- ---------- By URL / Edit ----------
    template(v-else)
      section.origin(v-if="isEdit && existing")
        .row
          .tile(:style="{ background: existing.tile }") {{ existing.letter }}
          .body
            .name {{ existing.name }}
            .muted.small {{ originLine }}
          span.badge {{ existing.origin === 'catalog' ? 'CATALOG' : 'BY URL' }}
        p.muted.small {{ existing.origin === 'catalog' ? 'Changes you make here override the catalog config for this source. Catalog updates won’t replace your edited keys.' : 'You set this source up yourself. Edit any selector, then test before saving.' }}
        button.link-btn(v-if="existing.origin === 'catalog'" type="button" @click="resetToCatalog") Reset to catalog version

      .mode-row
        .tabs-segment(role="tablist" aria-label="Edit as")
          button(type="button" role="tab" :aria-selected="String(mode === 'form')" :disabled="mode === 'json' && !jsonValid" :title="mode === 'json' && !jsonValid ? 'Fix the JSON errors first' : null" @click="toForm") Form
          button(type="button" role="tab" :aria-selected="String(mode === 'json')" @click="toJsonMode") JSON

      template(v-if="mode === 'form'")
        .field
          label(for="src-url") Base URL
          input#src-url(v-model.trim="form.baseUrl" type="url" placeholder="https://example.com" inputmode="url")
        .two
          .field
            label(for="src-name") Name
            input#src-name(v-model.trim="form.name" type="text" placeholder="Site name")
          .field
            label(for="src-lang") Language
            select#src-lang(v-model="form.lang")
              option(v-for="(label, code) in LANGS" :key="code" :value="code") {{ label }}
        .field
          label(for="src-type") Type
          select#src-type(v-model="form.type")
            option(v-for="(label, code) in SOURCE_TYPES" :key="code" :value="code") {{ label }}
        .list-card.browser-row
          ToggleRow(v-model="form.browser" label="Load pages in the in-app browser" hint="For sites that draw their pages with scripts. Android app only; slower")
        p.note Each value is a CSS selector run on the page’s HTML. Add #[code @attr] to read an attribute (e.g. #[code a@href]). URLs can use #[code {page}] and #[code {query}]. Negative positions count from the end: #[code :nth-child(-2)] is the last but one.

        section.group(v-for="g in SELECTOR_GROUPS" :key="g.title")
          .ghead
            h2 {{ g.title }}
            span.muted {{ g.where }}
          .list-card
            .sel(v-for="key in g.keys" :key="key")
              .lrow
                label(:for="'cfg-' + key") {{ key }}
                span.res(v-if="tested && key in results" :class="results[key].count > 0 ? 'ok' : 'bad'" :tabindex="results[key].count > 0 ? 0 : null" :aria-describedby="tip && tip.key === key ? 'sel-tip' : null" @mouseenter="showTip(key, $event)" @focus="showTip(key, $event)" @mouseleave="tip = null" @blur="tip = null")
                  AppIcon(:name="results[key].count > 0 ? 'check' : 'close'" :size="12" :stroke="2.6")
                  | {{ resultLabel(key) }}
              input.mono(:id="'cfg-' + key" v-model="form.config[key]" type="text" spellcheck="false" autocomplete="off" :placeholder="DEFAULT_CONFIG[key] || SELECTOR_HINTS[key] || ''" :class="{ bad: tested && results[key]?.count === 0 }")

        section.group(v-if="form.custom.length")
          .ghead: h2 Custom
          .list-card
            .custom(v-for="(c, i) in form.custom" :key="i")
              input.mono(v-model="c.key" type="text" aria-label="Key" placeholder="key" spellcheck="false")
              input.mono(v-model="c.value" type="text" aria-label="Selector" placeholder="selector" spellcheck="false")
              button.icon-btn(type="button" aria-label="Remove key" @click="form.custom.splice(i, 1)")
                AppIcon(name="close" :size="18")
        button.btn.dashed.block(type="button" @click="form.custom.push({ key: '', value: '' })")
          AppIcon(name="plus" :size="18" :stroke="2.2")
          | Add custom key

      template(v-else)
        .json-toolbar
          button.btn.secondary(type="button" :disabled="!!jsonParse.errors.length" title="Re-indent the JSON" @click="formatJson") Format
          button.btn.secondary(type="button" @click="copyJson") {{ copied ? 'Copied' : 'Copy' }}
          button.btn.secondary(type="button" title="Replace with the clipboard's text" @click="pasteJson") Paste
          label.btn.secondary
            input.sr-only(type="file" accept="application/json,.json" @change="importJson")
            | Import
        JsonEditor(ref="editor" v-model="jsonText" id="src-json" label="Source as JSON" :errors="jsonParse.errors" describedby="json-status")
        .json-status#json-status(role="status" :class="jsonValid ? 'ok' : 'bad'")
          template(v-if="jsonValid")
            AppIcon(name="check" :size="14" :stroke="2.4")
            |  Valid · {{ Object.keys(jsonParse.value.config).length }} selectors{{ jsonParse.value.custom.length ? ` · ${jsonParse.value.custom.length} custom` : '' }}
          template(v-else)
            .err-head
              AppIcon(name="close" :size="14" :stroke="2.4")
              |  {{ jsonParse.errors.length }} {{ jsonParse.errors.length === 1 ? 'error' : 'errors' }} — fix {{ jsonParse.errors.length === 1 ? 'it' : 'them' }} to save
            ul
              li(v-for="(e, i) in jsonParse.errors" :key="i")
                button.err-line(v-if="e.line" type="button" @click="editor?.goToLine(e.line, e.column)") Line {{ e.line }}{{ e.column ? ':' + e.column : '' }}
                span {{ e.message }}
        p.note Fields: #[code name], #[code baseUrl], #[code type] (#[code novel] or #[code comic]; comics read #[code chapter.content] as page images), #[code browser] (#[code true] loads pages in the in-app browser, Android only), #[code lang] (#[code EN], #[code JA], #[code ES], #[code OTHER]), #[code config] (selector keys as in the form; missing keys use the defaults) and #[code custom] (#[code [{ "key", "value" }]]).
      p.error(v-if="testError" role="alert") {{ testError }}
      section.danger-zone(v-if="isEdit" aria-label="Remove source")
        p Removing {{ existing.name }} takes its novels out of your library and deletes their downloaded chapters.
        button.btn.danger.block(type="button" @click="removeSource")
          AppIcon(name="trash" :size="18")
          | Remove source

  .sel-tip#sel-tip(v-if="tip" role="tooltip" :style="tip.style")
    .tip-head {{ tip.key }} · {{ tip.count }} {{ tip.key === 'chapter.remove' ? 'removed' : 'found' }}{{ tip.count > tip.values.length ? ` · first ${tip.values.length}` : '' }}
    ol
      li(v-for="(v, i) in tip.values" :key="i") {{ v || '(empty)' }}
  footer.actions
    button.btn.secondary(v-if="tab === 'url'" type="button" :disabled="!net.online || testing || (mode === 'json' ? !jsonValid : !form.baseUrl)" @click="runTest") {{ testing ? 'Testing…' : tested ? 'Test again' : 'Test selectors' }}
    button.btn.primary(type="button" :disabled="tab === 'url' && (!net.online && !isEdit || !canSave)" @click="save") {{ saveLabel }}
</template>

<script setup>
import { ref, reactive, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useLibrary } from '@/stores/library'
import { useSettings } from '@/stores/settings'
import { useConnectivity } from '@/stores/connectivity'
import { SELECTOR_GROUPS, DEFAULT_CONFIG, SELECTOR_HINTS, LANGS, SOURCE_TYPES, TYPE_TABS, typeOf } from '@/services/catalog'
import { useCatalog } from '@/stores/catalog'
import { testSelectors } from '@/services/scraper'
import { sourceToJson, parseSourceJson } from '@/services/sourceJson'
import AppIcon from '@/components/AppIcon.vue'
import BackLink from '@/components/BackLink.vue'
import ToggleRow from '@/components/ToggleRow.vue'
import OfflineBanner from '@/components/OfflineBanner.vue'
import JsonEditor from '@/components/JsonEditor.vue'

const props = defineProps({ sourceId: String })
const router = useRouter()
const lib = useLibrary()
const settings = useSettings()
const net = useConnectivity()

const existing = computed(() => (props.sourceId ? lib.source(props.sourceId) : null))
const isEdit = computed(() => !!existing.value)
const tab = ref(isEdit.value ? 'url' : 'catalog')
const backTo = computed(() => (isEdit.value ? `/sources/${props.sourceId}` : '/sources'))

// ---------- catalog ----------
const catQuery = ref('')
const cat = useCatalog()
cat.refresh()
const catalog = computed(() => cat.entries.filter((c) => typeOf(c) === settings.sourceType && (!catQuery.value || (c.name + c.domain).toLowerCase().includes(catQuery.value.toLowerCase()))))
function ago(iso) {
  const m = Math.round((Date.now() - new Date(iso)) / 60e3)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  if (m < 1440) return `${Math.round(m / 60)} h ago`
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

// ---------- form ----------
const src = existing.value
const form = reactive({
  baseUrl: src?.baseUrl || '',
  name: src?.name || '',
  type: src?.type || settings.sourceType || 'novel',
  browser: !!src?.browser,
  lang: src?.lang || 'EN',
  config: { ...DEFAULT_CONFIG, ...(src?.config || {}) },
  custom: (src?.custom || []).map((c) => ({ ...c }))
})
const canSave = computed(() => (mode.value === 'json' ? jsonValid.value : /^https?:\/\/.+/.test(form.baseUrl) && form.name.length > 0))
const originLine = computed(() => {
  const s = existing.value
  const d = new Date(s.addedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  return s.origin === 'catalog' ? `From catalog · version ${s.catalogVersion || '—'}` : `Added by URL · ${d}`
})
const saveLabel = computed(() => {
  if (tab.value === 'catalog') return 'Done'
  if (!net.online && !isEdit.value) return 'Waiting for connection…'
  return isEdit.value ? 'Save changes' : 'Save source'
})

function resetToCatalog() {
  const c = cat.find(existing.value.catalogId)
  form.type = c?.type || 'novel'
  form.browser = !!c?.browser
  form.config = { ...DEFAULT_CONFIG, ...(c?.config || {}) }
  form.custom = (c?.custom || []).map((x) => ({ ...x }))
  tested.value = false
}

// ---------- test ----------
const testing = ref(false)
const tested = ref(false)
const results = ref({})
const testError = ref('')
const tip = ref(null)
function showTip(key, e) {
  const r = results.value[key]
  if (!r || r.count <= 0) return
  const box = e.currentTarget.getBoundingClientRect()
  const width = Math.min(340, window.innerWidth - 24)
  const left = Math.max(12, Math.min(box.right - width, window.innerWidth - width - 12))
  // Open below the badge, or above it when there's no room underneath.
  const below = box.bottom + 8
  const style = window.innerHeight - below > 220
    ? { top: below + 'px', left: left + 'px', width: width + 'px' }
    : { bottom: window.innerHeight - box.top + 8 + 'px', left: left + 'px', width: width + 'px' }
  tip.value = { key, count: r.count, values: r.values, style }
}
function resultLabel(key) {
  const n = results.value[key]?.count
  if (n < 0) return 'Invalid selector'
  if (n === 0) return 'No match'
  return key === 'chapter.remove' ? `${n} removed` : `${n} found`
}
async function runTest() {
  if (!currentValues()) return
  testing.value = true
  testError.value = ''
  try {
    results.value = await testSelectors({ baseUrl: form.baseUrl, config: form.config }, settings.corsProxy)
    tested.value = true
  } catch (e) {
    testError.value = `Test failed: ${e.message}`
  } finally {
    testing.value = false
  }
}

// ---------- JSON ----------
const mode = ref('form')        // 'form' | 'json'
const editor = ref(null)
const jsonText = ref('')
const jsonParse = computed(() => (mode.value === 'json' ? parseSourceJson(jsonText.value) : { errors: [] }))
const jsonValid = computed(() => mode.value === 'json' && jsonParse.value.errors.length === 0)
const copied = ref(false)

const currentJson = () => sourceToJson(form)
function applyValue(v) {
  form.name = v.name
  form.baseUrl = v.baseUrl
  form.type = v.type
  form.browser = v.browser
  form.lang = v.lang
  form.config = { ...v.config }
  form.custom = v.custom.map((c) => ({ ...c }))
}
function toJsonMode() {
  if (mode.value === 'json') return
  jsonText.value = currentJson()
  mode.value = 'json'
}
function toForm() {
  if (mode.value === 'form') return
  if (!jsonValid.value) return
  applyValue(jsonParse.value.value)
  mode.value = 'form'
}
function formatJson() {
  if (jsonValid.value) jsonText.value = sourceToJson(jsonParse.value.value)
}
async function copyJson() {
  try {
    await navigator.clipboard.writeText(mode.value === 'json' ? jsonText.value : currentJson())
    copied.value = true
    setTimeout(() => (copied.value = false), 1500)
  } catch { /* clipboard blocked */ }
}
async function pasteJson() {
  try {
    const t = await navigator.clipboard.readText()
    if (t) jsonText.value = t
  } catch {
    testError.value = 'The browser blocked reading the clipboard. Click in the editor and press Ctrl+V instead.'
  }
}
async function importJson(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  jsonText.value = await file.text()
  mode.value = 'json'
}

/** Values to save or test: the JSON when in JSON mode (must be valid), else the form. */
function currentValues() {
  if (mode.value === 'json') {
    if (!jsonValid.value) return null
    applyValue(jsonParse.value.value)
  }
  return form
}

// ---------- save ----------
async function save() {
  if (tab.value === 'catalog') { router.push('/sources'); return }
  if (!currentValues() || !canSave.value) return
  const data = { name: form.name, baseUrl: form.baseUrl.replace(/\/$/, ''), type: form.type, browser: form.browser, lang: form.lang, config: { ...form.config }, custom: form.custom.filter((c) => c.key) }
  if (isEdit.value) {
    const s = existing.value
    const base = s.origin === 'catalog' ? { ...DEFAULT_CONFIG, ...(cat.find(s.catalogId)?.config || {}) } : {}
    const overrides = Object.fromEntries(Object.entries(data.config).filter(([k, v]) => base[k] !== v))
    await lib.updateSource(s.id, { ...data, overrides, letter: data.name[0].toUpperCase() })
    router.push(`/sources/${s.id}`)
  } else {
    const s = lib.addSource({ ...data, origin: 'url' })
    router.push(`/sources/${s.id}`)
  }
}
async function removeSource() {
  if (!confirm(`Remove ${existing.value.name}? Its novels leave your library and downloads are deleted.`)) return
  await lib.removeSource(existing.value.id)
  router.push('/sources')
}
</script>

<style lang="less" scoped>
.tabs-wrap { padding: 4px @gutter 8px; }
.type-tabs { margin-bottom: 12px; }
.browser-row { margin-top: 4px; }
.tile { width: 40px; height: 40px; flex: none; border-radius: 10px; color: #fff; display: flex; align-items: center; justify-content: center; font: 700 18px @font-serif; }
.small { font-size: 12px; margin-top: 3px; }
.cat {
  display: flex; align-items: center; gap: 12px; padding: 12px 14px;
  .body { flex: 1; min-width: 0; }
  .name { font-size: 15px; font-weight: 600; }
  button { .reset-button(); height: 34px; padding: 0 14px; border-radius: 17px; background: var(--text); color: var(--bg); font-size: 13px; font-weight: 600;
    &.added { background: transparent; color: var(--muted); border: 1px solid var(--line); }
    &:disabled { opacity: .4; cursor: not-allowed; } }
}
.cat-empty { display: flex; flex-direction: column; align-items: center; gap: 10px; text-align: center; padding: 48px 16px; color: var(--muted);
  h2 { margin: 6px 0 0; font: 600 20px @font-serif; color: var(--text); }
  p { margin: 0 0 8px; font-size: 14px; line-height: 1.5; } }
.cat-foot { display: flex; align-items: center; justify-content: space-between; .link-btn { min-height: 36px; font-size: 13px; } }
.note { margin: 0; font-size: 13px; line-height: 1.5; color: var(--muted);
  code { font-size: 12px; background: var(--chip); padding: 1px 5px; border-radius: 5px; } }
.origin { .card(); padding: 14px; display: flex; flex-direction: column; gap: 8px;
  .row { display: flex; align-items: center; gap: 12px; } .body { flex: 1; } .name { font-weight: 600; }
  .badge { font-size: 10px; font-weight: 700; letter-spacing: .06em; padding: 3px 7px; border-radius: 6px; background: var(--accent-soft); color: var(--accent); }
  p { margin: 0; line-height: 1.45; } .link-btn { align-self: flex-start; min-height: 36px; } }
.two { display: grid; grid-template-columns: 1.4fr 1fr; gap: 10px; }
.mode-row { display: flex; .tabs-segment { flex: 1; } button:disabled { opacity: .45; cursor: not-allowed; } }
.json-toolbar { display: flex; gap: 8px; flex-wrap: wrap; .btn { flex: 1; min-width: 70px; height: 40px; font-size: 14px; padding: 0 10px; } }
.json-status {
  font-size: 13px; line-height: 1.45; border-radius: 12px; padding: 10px 12px;
  &.ok { color: var(--ok); background: var(--done-soft); display: flex; align-items: center; gap: 6px; }
  &.bad { color: var(--danger); background: var(--danger-soft); }
  .err-head { display: flex; align-items: center; gap: 6px; font-weight: 600; }
  ul { margin: 6px 0 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 4px; }
  li { display: flex; gap: 8px; align-items: baseline; color: var(--text); }
  .err-line { .reset-button(); flex: none; font: 600 12px ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--danger); text-decoration: underline; min-height: 24px; }
}
.group { display: flex; flex-direction: column; gap: 8px; }
.ghead { display: flex; align-items: baseline; justify-content: space-between; h2 { margin: 0; font-size: 15px; } span { font-size: 12px; } }
.sel { padding: 10px 12px; display: flex; flex-direction: column; gap: 6px;
  .lrow { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  label { font: 600 12px ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--muted); }
  .res { display: inline-flex; align-items: center; gap: 4px; font-size: 11px; font-weight: 600; &.ok { color: var(--ok); } &.bad { color: var(--danger); } } }
input.mono { width: 100%; height: 40px; padding: 0 10px; border-radius: 10px; border: 1px solid var(--line); background: var(--bg); color: var(--text);
  font: 13px ui-monospace, SFMono-Regular, Menlo, monospace; &.bad { border-color: var(--danger); } }
.custom { display: flex; gap: 8px; padding: 10px 6px 10px 12px; align-items: center; input:first-child { flex: 0 0 34%; } }
.res[tabindex] { cursor: help; border-radius: 6px; padding: 2px 4px; margin: -2px -4px; &:hover, &:focus-visible { background: var(--chip); } }
.sel-tip {
  position: fixed; z-index: 50; max-height: 260px; overflow: auto;
  background: var(--text); color: var(--bg); border-radius: 12px; padding: 10px 12px;
  box-shadow: 0 8px 24px rgba(0,0,0,.25); pointer-events: none;
  .tip-head { font-size: 11px; font-weight: 700; letter-spacing: .04em; opacity: .7; margin-bottom: 6px; }
  ol { margin: 0; padding-left: 20px; display: flex; flex-direction: column; gap: 4px; }
  li { font: 12px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace; word-break: break-all; }
}
.danger-zone { margin-top: 12px; padding-top: 20px; border-top: 1px solid var(--line); display: flex; flex-direction: column; gap: 10px;
  p { margin: 0; font-size: 13px; line-height: 1.45; color: var(--muted); } }
.error { margin: 0; color: var(--danger); font-size: 13px; line-height: 1.45; }
.actions { display: flex; gap: 10px; padding: 12px @gutter 16px; border-top: 1px solid var(--line); background: var(--surface);
  .btn { flex: 1; } }
</style>
