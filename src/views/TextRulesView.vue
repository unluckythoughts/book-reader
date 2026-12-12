<template lang="pug">
.screen
  header.sub-header
    BackLink.icon-btn(:to="backTo" aria-label="Back")
      AppIcon(name="back" :stroke="2")
    h1 Hide & replace text
    button.icon-btn(type="button" aria-label="Add rule" @click="newRule")
      AppIcon(name="plus")
  .scope-wrap
    .tabs-segment(role="tablist" aria-label="Rule scope")
      button(type="button" role="tab" :aria-selected="String(scope === 'all')" @click="scope = 'all'") All novels · {{ rules.list('all').length }}
      button(type="button" role="tab" :aria-selected="String(scope === 'novel')" :disabled="!novel" @click="scope = 'novel'") This novel · {{ novel ? rules.list('novel', novel.id).length : 0 }}
    p.hint {{ scope === 'all' ? 'Applied to every chapter you read or listen to, from every source.' : `Only for ${novel?.title}. These run after the rules for all novels.` }}

  .screen-body
    .rule(v-for="r in list" :key="r.id" :class="{ off: !r.enabled }")
      button.main(type="button" :aria-label="'Edit rule ' + r.label" @click="edit(r)")
        span.tags
          span.act(:class="r.action") {{ r.action === 'hide' ? 'HIDE' : 'REPLACE' }}
          span.type {{ r.type === 'regex' ? '.*' : 'Aa' }}
          span.label {{ r.label }}
        span.pattern
          code {{ r.find }}
          template(v-if="r.action === 'replace'")
            |  →
            code {{ r.repl || '(empty)' }}
        span.meta {{ meta(r) }}
      button.switch(type="button" role="switch" :aria-checked="String(r.enabled)" :aria-label="'Enable ' + r.label" @click="rules.toggle(r.id)")
        span
    .empty(v-if="!list.length") No rules yet. Tap + to hide or replace text.
    p.hint Rules run top to bottom on chapter text before it’s shown and read aloud. Downloaded chapters keep their original text — turn a rule off to bring it back.

  //- ---------- editor ----------
  .scrim(v-if="draft" @click="draft = null")
  section.editor(v-if="draft" :aria-label="draft.id ? 'Edit rule' : 'New rule'")
    .grab
    h2 {{ draft.id ? 'Edit rule' : 'New rule' }}
    .body
      .field
        label(for="rule-name") Name #[span.muted (optional)]
        input#rule-name(v-model="draft.label" type="text" placeholder="e.g. Site watermark")
      .seg-row
        span.lbl Match
        SegmentedControl(v-model="draft.type" :options="[{ value: 'text', label: 'Plain text' }, { value: 'regex', label: 'Regex' }]" label="Match")
      .field
        label(for="rule-find") {{ draft.type === 'regex' ? 'Regular expression' : 'Find text' }}
        input#rule-find.mono(v-model="draft.find" type="text" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off" :class="{ bad: error }" :placeholder="draft.type === 'regex' ? 'e.g. Read more at \\\\S+' : 'e.g. Translator’s note'")
        .err(v-if="error" role="alert") {{ error }}
        .checks
          label
            input(v-model="draft.caseSensitive" type="checkbox")
            |  Match case
          label
            input(v-model="draft.wholeWord" type="checkbox")
            |  Whole word
      .seg-row
        span.lbl Then
        SegmentedControl(v-model="draft.action" :options="[{ value: 'hide', label: 'Hide it' }, { value: 'replace', label: 'Replace it' }]" label="Then")
      .field(v-if="draft.action === 'replace'")
        label(for="rule-repl") Replace with
        input#rule-repl.mono(v-model="draft.repl" type="text" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off")
        .muted.small(v-if="draft.type === 'regex'") Use $1, $2… to insert captured groups.
      .seg-row(v-if="novel")
        span.lbl Applies to
        SegmentedControl(v-model="draft.scope" :options="[{ value: 'all', label: 'All novels' }, { value: 'novel', label: 'This novel' }]" label="Applies to")
      .preview
        .ph
          span Preview
          span.muted {{ error ? '—' : preview.matches === 1 ? '1 match in sample' : preview.matches + ' matches in sample' }}
        .muted.small(v-if="!error && sample.kind === 'built'") Not in the usual sample, so here it is in a sentence of its own.
        .muted.small(v-else-if="!error && sample.kind === 'extra'") Not in the usual sample. Showing another one it matches.
        .sample
          span(v-for="(sg, i) in preview.segs" :key="i" :class="sg.kind")
            template(v-for="(p, k) in markInvisible(sg.text)" :key="k")
              span.inv(v-if="p.mark" :data-label="p.mark.label" :title="p.mark.code") {{ p.text }}
              template(v-else) {{ p.text }}
        .muted.small Struck-through text is hidden; green text is what readers see instead.
      .suggest(v-if="!error && suggestions.length")
        .ph {{ preview.matches ? 'To also catch similar text, try:' : 'Nothing in the samples matches. Try:' }}
        button.sug(v-for="sg in suggestions" :key="sg.label" type="button" @click="applySuggestion(sg)")
          span.sl {{ sg.label }}
          code(v-if="sg.recipe") {{ sg.hint }}
          span.muted.small(v-else) {{ sg.hint }}
    .foot
      button.btn.danger(v-if="draft.id" type="button" @click="remove") Delete
      button.btn.secondary(type="button" @click="draft = null") Cancel
      button.btn.primary(type="button" :disabled="!draft.find || !!error" @click="save") Save rule
</template>

<script setup>
import { ref, computed } from 'vue'
import { useRules } from '@/stores/rules'
import { useLibrary } from '@/stores/library'
import { validate, previewSegments, pickSample, suggestRules, markInvisible } from '@/services/textRules'
import { useRoute } from 'vue-router'
import AppIcon from '@/components/AppIcon.vue'
import BackLink from '@/components/BackLink.vue'
import SegmentedControl from '@/components/SegmentedControl.vue'

const props = defineProps({ novelId: String })
const rules = useRules()
const lib = useLibrary()
const novel = computed(() => (props.novelId ? lib.novel(props.novelId) : null))
const scope = ref(props.novelId ? 'novel' : 'all')
const backTo = computed(() => (props.novelId ? `/novel/${props.novelId}` : '/settings'))

const list = computed(() => rules.list(scope.value, novel.value?.id))
function meta(r) {
  const o = [r.type === 'regex' ? 'Regex' : 'Text']
  if (r.caseSensitive) o.push('match case')
  if (r.wholeWord) o.push('whole word')
  return `${o.join(' · ')} · ${r.hits} matches`
}

const draft = ref(null)
const error = computed(() => (draft.value ? validate(draft.value) : ''))
const sample = computed(() => (draft.value && !error.value ? pickSample(draft.value) : { text: '', kind: 'main' }))
const preview = computed(() => (draft.value ? previewSegments(sample.value.text || pickSample({}).text, draft.value) : { segs: [], matches: 0 }))
const suggestions = computed(() => (draft.value && !error.value ? suggestRules(draft.value) : []))
function applySuggestion(sg) {
  const d = draft.value
  // A ready-made rule replaces the typed one, and names it if it had no name yet.
  if (sg.recipe && !d.label) d.label = sg.label
  Object.assign(d, sg.patch)
}

function newRule() {
  draft.value = { label: '', scope: scope.value, novelId: novel.value?.id, action: 'hide', type: 'text', find: '', repl: '', caseSensitive: false, wholeWord: false, enabled: true, hits: 0 }
}
function edit(r) { draft.value = { ...r } }

// Opened from a hidden character in the reader: start a rule that hides every one of them.
const route = useRoute()
if (route.query.find) {
  newRule()
  Object.assign(draft.value, { type: 'regex', find: String(route.query.find), label: route.query.name ? `Hide ${route.query.name}` : '' })
}
function save() {
  const d = draft.value
  if (!d.find || error.value) return
  if (!d.label) d.label = (d.action === 'hide' ? 'Hide ' : 'Replace ') + d.find.slice(0, 24)
  if (d.scope === 'novel') d.novelId = novel.value?.id
  else delete d.novelId
  rules.upsert(d)
  scope.value = d.scope
  draft.value = null
}
function remove() {
  rules.remove(draft.value.id)
  draft.value = null
}
</script>

<style lang="less" scoped>
.scope-wrap { padding: 4px @gutter 4px; display: flex; flex-direction: column; gap: 8px;
  button:disabled { opacity: .4; cursor: not-allowed; } }
.hint { margin: 0; font-size: 13px; line-height: 1.5; color: var(--muted); }
.screen-body { gap: 12px; }
.rule { .card(); border-radius: @radius; display: flex; align-items: center; gap: 8px; padding-right: 14px;
  &.off .main { opacity: .6; }
  .main { .reset-button(); flex: 1; min-width: 0; text-align: left; padding: 14px 16px; display: flex; flex-direction: column; gap: 8px; }
  .tags { display: flex; align-items: center; gap: 6px; }
  .act { font-size: 10px; font-weight: 700; letter-spacing: .06em; padding: 3px 6px; border-radius: 6px;
    &.hide { background: var(--hide-bg); color: var(--hide-fg); } &.replace { background: var(--repl-bg); color: var(--repl-fg); } }
  .type { font: 600 11px ui-monospace, monospace; color: var(--muted); padding: 2px 5px; border-radius: 5px; background: var(--chip); }
  .label { font-weight: 600; font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pattern { font-size: 13px; color: var(--muted); word-break: break-all; code { font-size: 12px; color: var(--text); background: var(--chip); padding: 1px 5px; border-radius: 5px; } }
  .meta { font-size: 12px; color: var(--muted); } }
.switch { .reset-button(); flex: none; width: 50px; height: 30px; padding: 3px; border-radius: 15px; background: var(--off); display: flex;
  span { width: 24px; height: 24px; border-radius: 12px; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.25); }
  &[aria-checked="true"] { background: var(--accent); justify-content: flex-end; } }
.scrim { position: absolute; inset: 0; background: rgba(0,0,0,.35); z-index: 4; }
.editor { position: absolute; left: 0; right: 0; bottom: 0; max-height: 92%; z-index: 5; background: var(--surface);
  border-radius: 22px 22px 0 0; display: flex; flex-direction: column; box-shadow: 0 -8px 30px rgba(0,0,0,.2);
  .grab { width: 40px; height: 4px; border-radius: 2px; background: var(--line); align-self: center; margin: 8px 0 4px; }
  h2 { margin: 4px @gutter 8px; font: 600 20px @font-serif; }
  .body { flex: 1; overflow-y: auto; padding: 4px @gutter 16px; display: flex; flex-direction: column; gap: 16px; }
  .foot { display: flex; gap: 8px; padding: 12px @gutter 16px; border-top: 1px solid var(--line); .btn { flex: 1; } } }
.seg-row { display: flex; align-items: center; gap: 12px; .lbl { width: 76px; flex: none; font-size: 13px; font-weight: 600; color: var(--muted); } :deep(.segmented) { flex: 1; } }
.field input.mono.bad { border-color: var(--danger); }
.err { color: var(--danger); font-size: 12px; }
.checks { display: flex; gap: 18px; font-size: 14px; label { display: flex; align-items: center; gap: 4px; color: var(--text); font-weight: 400; input { width: 18px; height: 18px; accent-color: var(--accent); } } }
.small { font-size: 12px; }
.preview { border: 1px solid var(--line); border-radius: @radius; padding: 12px; display: flex; flex-direction: column; gap: 8px;
  .ph { display: flex; justify-content: space-between; font-size: 13px; font-weight: 600; }
  .sample { font: 15px/1.6 @font-serif;
    .hidden { text-decoration: line-through; background: var(--danger-soft); color: var(--danger); border-radius: 3px; }
    .inserted { background: var(--ins-bg); color: var(--ins-fg); border-radius: 3px; } } }
.inv { display: inline-block; font: 600 0.6em/1.5 ui-monospace, monospace; vertical-align: 0.2em; padding: 0 3px; margin: 0 1px;
  border-radius: 4px; background: var(--chip); color: var(--accent); &::before { content: attr(data-label); } }
.suggest { display: flex; flex-direction: column; gap: 6px;
  .ph { font-size: 13px; font-weight: 600; }
  .sug { .reset-button(); text-align: left; padding: 10px 12px; border-radius: 12px; background: var(--chip); display: flex; flex-direction: column; gap: 4px;
    .sl { font-size: 14px; font-weight: 600; color: var(--accent); }
    code { font-size: 12px; color: var(--muted); word-break: break-all; } } }
</style>
