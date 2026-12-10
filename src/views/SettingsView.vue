<template lang="pug">
.screen
  header.page-header
    h1 Settings
  .screen-body
    section(aria-label="Appearance")
      h2.section-label Appearance
      .list-card
        .pad
          .lbl App theme
          .themes
            button(v-for="t in themes" :key="t.id" type="button" :aria-pressed="String(s.theme === t.id)" @click="s.theme = t.id")
              span.sw(:style="{ background: t.swatch }")
              | {{ t.label }}

    section(aria-label="Reading")
      h2.section-label Reading
      .list-card
        .pad
          .lbl Default text style
          .muted.small {{ READER_FONTS[s.reader.font][0] }} · {{ s.reader.fontSize }} px · change it from the reader’s Aa menu
        ToggleRow(v-model="s.keepAwake" label="Keep screen on" hint="While the reader is open")
        ToggleRow(v-model="s.autoNext" label="Load next chapter automatically" hint="Continuous scrolling to the end of the novel")
        ToggleRow(v-model="s.resume" label="Open where I left off" hint="Jump to your last position in a chapter")
        router-link.row-link(to="/settings/rules")
          span
            span.block Hide & replace text
            span.muted.small Plain text or regex rules for chapter text
          span.value {{ rules.rules.length }} rules
        .row-link
          label(for="mark-read") Mark chapter read when
          select#mark-read.inline(v-model="s.markReadWhen")
            option(value="end") Scrolled to end
            option(value="90") 90% scrolled
            option(value="open") Opened

    section(aria-label="Read aloud")
      h2.section-label Read aloud
      .list-card
        .pad
          VoicePicker(:tts="s.tts" id="voice")
        .pad
          .lbl Default speed
          SegmentedControl(v-model="s.tts.rate" :options="[0.75, 1, 1.25, 1.5, 2].map((v) => ({ value: v, label: v + '×' }))" label="Default speed")
        .pad.row
          .lbl Highlight colour
          .hls
            button(v-for="(c, k) in HIGHLIGHTS" :key="k" type="button" :aria-label="k" :aria-pressed="String(s.tts.highlight === k)" @click="s.tts.highlight = k")
              span(:style="{ background: c }")
        .pad
          .lbl Text chunks for the voice
          .muted.small How chapter text is split before it’s sent to text-to-speech
          .slider
            .top
              label(for="chunk-min") Min characters per chunk
              b {{ s.tts.minChars }}
            .ctrl
              button(type="button" aria-label="Fewer characters" @click="s.tts.minChars = Math.max(100, s.tts.minChars - 10)") −
              input#chunk-min(v-model.number="s.tts.minChars" type="range" min="100" max="300" step="10")
              button(type="button" aria-label="More characters" @click="s.tts.minChars = Math.min(300, s.tts.minChars + 10)") +
            .scale
              span 100
              span 300
            .muted.small Each chunk ends at the first “. ” after this many characters. Text with no “. ” is cut at 1,000.
        .pad
          .slider
            .top
              label(for="tts-prefetch") Chunks queued ahead
              b {{ s.tts.prefetch }}
            .ctrl
              button(type="button" aria-label="Fewer chunks" @click="s.tts.prefetch = Math.max(1, s.tts.prefetch - 1)") −
              input#tts-prefetch(v-model.number="s.tts.prefetch" type="range" min="1" max="10" step="1")
              button(type="button" aria-label="More chunks" @click="s.tts.prefetch = Math.min(10, s.tts.prefetch + 1)") +
            .scale
              span 1 · no buffer
              span 10
            .muted.small Chunks handed to the voice before they’re reached, so it moves on without a pause. Changes to speed or voice restart the buffer.
        ToggleRow(v-model="s.tts.breakAtParagraph" label="Break at end of paragraph" hint="Start a new chunk at every paragraph, even below the minimum. Turn off to let chunks run across short paragraphs")
        ToggleRow(v-model="s.tts.background" label="Keep reading in background" hint="Continue with the screen off")
        ToggleRow(v-model="s.tts.followAlong" label="Follow along" hint="Scroll to keep the spoken sentence in view")
        .row-link
          label(for="sleep") Sleep timer
          select#sleep.inline(v-model="s.tts.sleepTimer")
            option(value="off") Off
            option(value="endOfChapter") End of chapter

    section(aria-label="Library and downloads")
      h2.section-label Library & downloads
      .list-card
        .row-link
          label(for="upd") Check for new chapters
          select#upd.inline(v-model.number="s.updateEveryHours")
            option(:value="0") Manually
            option(:value="1") Every hour
            option(:value="6") Every 6 hours
            option(:value="12") Every 12 hours
            option(:value="24") Daily
        ToggleRow(v-model="s.wifiOnly" label="Update on Wi-Fi only" hint="Save mobile data")
        ToggleRow(v-model="s.notifyNew" label="Notify about new chapters" hint="For novels in your library")
        ToggleRow(v-model="s.autoDownload" label="Download new chapters" hint="Read offline without waiting")
        .pad
          .storage-top
            span Storage
            span.muted {{ mb(usage.chapters + usage.cache) }} used
          .meter
            div.a(:style="{ flex: usage.chapters || 0.0001 }")
            div.b(:style="{ flex: usage.cache || 0.0001 }")
          .legend
            span #[i.a] Chapters {{ mb(usage.chapters) }}
            span #[i.b] Other {{ mb(usage.cache) }}
          button.btn.secondary.block(type="button" @click="clearDownloads") Delete downloaded chapters
        .pad
          label.lbl(for="proxy") CORS proxy (web only)
          .field
            input#proxy.mono(v-model.trim="s.corsProxy" type="url" placeholder="https://your-proxy.example/?url=")
          .muted.small Leave empty to use the built-in proxy of #[code make dev] / #[code make preview]. On a static host, set a proxy here; Chapterly puts it before each source URL.
        .pad
          label.lbl(for="catalog-url") Source catalog
          .field
            input#catalog-url.mono(v-model.trim="s.catalogUrl" type="url" :placeholder="DEFAULT_CATALOG_URL" @change="catalog.refresh({ force: true })")
          .muted.small A JSON file with a #[code sources] list, shown under #[strong Add source → From catalog]. Leave empty for the default catalog.
          .muted.small(v-if="catalog.error") {{ catalog.error }}

    section(aria-label="Privacy and security")
      h2.section-label Privacy & security
      .list-card
        router-link.row-link(to="/settings/lock")
          span
            span.block App lock
            span.muted.small PIN, auto-lock, App Switcher privacy
          span.value {{ lock.enabled ? 'On' : 'Off' }}

    section(aria-label="Data")
      h2.section-label Data
      .list-card
        button.row-link(type="button" @click="backup")
          span Back up library & progress
          span.value {{ s.backupAt ? 'Last: ' + new Date(s.backupAt).toLocaleDateString() : 'Never' }}
        label.row-link
          span Restore from backup
          input.sr-only(type="file" accept="application/json,.json" @change="restore")
        router-link.row-link(to="/history") Reading history
        button.row-link.danger(type="button" @click="clearHistory") Clear reading history
      p.msg(v-if="msg" role="status") {{ msg }}
    .version
      div Chapterly {{ build.version }}
      div {{ build.sha }}{{ build.dirty ? '+' : '' }} · built {{ new Date(build.date).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) }}
  BottomNav
</template>

<script setup>
// Set at build time in vite.config.js.
const build = __BUILD__
import { ref, onMounted } from 'vue'
import { useSettings, READER_FONTS, HIGHLIGHTS } from '@/stores/settings'
import { useRules } from '@/stores/rules'
import { useLock } from '@/stores/lock'
import { useLibrary } from '@/stores/library'
import { useHistory } from '@/stores/history'
import VoicePicker from '@/components/VoicePicker.vue'
import { useCatalog, DEFAULT_CATALOG_URL } from '@/stores/catalog'
import ToggleRow from '@/components/ToggleRow.vue'
import SegmentedControl from '@/components/SegmentedControl.vue'
import BottomNav from '@/components/BottomNav.vue'

const settings = useSettings()
const s = settings.state
const rules = useRules()
const lock = useLock()
const lib = useLibrary()
const history = useHistory()
const catalog = useCatalog()

const themes = [
  { id: 'system', label: 'System', swatch: 'linear-gradient(135deg, #FFFFFF 50%, #181B21 50%)' },
  { id: 'light', label: 'Light', swatch: '#FFFFFF' },
  { id: 'dark', label: 'Dark', swatch: '#181B21' }
]

const usage = ref({ chapters: 0, cache: 0 })
const msg = ref('')
const mb = (b) => (b >= 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.round(b / 1e3) + ' KB')

onMounted(async () => {
  usage.value = await lib.storageUsage()
})

async function clearDownloads() {
  if (!confirm('Delete all downloaded chapters? You can download them again when online.')) return
  await lib.clearDownloads()
  usage.value = await lib.storageUsage()
}
function clearHistory() {
  if (confirm('Clear all reading history?')) history.clear()
}

function backup() {
  const data = {
    app: 'chapterly', version: 1, exportedAt: new Date().toISOString(),
    sources: lib.sources, novels: lib.novels, chapters: lib.chapters,
    history: history.entries, rules: rules.rules, settings: s
  }
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `chapterly-backup-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
  s.backupAt = new Date().toISOString()
  msg.value = 'Backup saved. Downloaded chapter text isn’t included.'
}

async function restore(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  try {
    const d = JSON.parse(await file.text())
    if (d.app !== 'chapterly') throw new Error('not a Chapterly backup')
    if (!confirm('Replace your library, progress, rules and settings with this backup?')) return
    lib.replaceAll(d)
    history.entries = d.history || []
    rules.rules = d.rules || []
    if (d.settings) settings.replace(d.settings)
    msg.value = 'Backup restored.'
  } catch (err) {
    msg.value = 'Couldn’t restore: ' + err.message
  }
}
</script>

<style lang="less" scoped>
section { display: flex; flex-direction: column; gap: 10px; }
.pad { padding: 14px 16px; display: flex; flex-direction: column; gap: 10px; &.row { flex-direction: row; align-items: center; justify-content: space-between; } }
.lbl { font-size: 15px; }
.small { font-size: 12px; line-height: 1.4; }
.block { display: block; margin-bottom: 2px; }
.themes { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px;
  button { .reset-button(); display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 10px; border-radius: 12px; border: 2px solid var(--line); font-size: 13px; font-weight: 600;
    &[aria-pressed="true"] { border-color: var(--accent); } }
  .sw { width: 36px; height: 36px; border-radius: 18px; border: 1px solid var(--line); } }
select.inline { border: 0; background: transparent; color: var(--muted); font-size: 14px; text-align: right; max-width: 55%; cursor: pointer; }
.hls { display: flex; gap: 8px;
  button { .reset-button(); width: 36px; height: 36px; border-radius: 18px; border: 2px solid transparent; display: flex; align-items: center; justify-content: center;
    span { width: 26px; height: 26px; border-radius: 13px; } &[aria-pressed="true"] { border-color: var(--accent); } } }
.slider { display: flex; flex-direction: column; gap: 8px; margin-top: 4px;
  .top { display: flex; justify-content: space-between; font-size: 14px; }
  .ctrl { display: flex; align-items: center; gap: 10px; input { flex: 1; accent-color: var(--accent); }
    button { .reset-button(); width: 36px; height: 36px; border-radius: 18px; background: var(--chip); font-size: 18px; } }
  .scale { display: flex; justify-content: space-between; font-size: 11px; color: var(--muted); } }
.storage-top { display: flex; justify-content: space-between; font-size: 15px; }
.meter { display: flex; height: 8px; border-radius: 4px; overflow: hidden; background: var(--line); gap: 2px;
  .a { background: var(--accent); } .b { background: var(--bar); } }
.legend { display: flex; gap: 16px; font-size: 12px; color: var(--muted);
  i { display: inline-block; width: 8px; height: 8px; border-radius: 4px; margin-right: 4px; &.a { background: var(--accent); } &.b { background: var(--bar); } } }
.danger { color: var(--danger); }
label.row-link { cursor: pointer; }
.msg { margin: 0; font-size: 13px; color: var(--muted); }
.version { text-align: center; font-size: 12px; color: var(--muted); }
</style>
