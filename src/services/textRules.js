// Hide & replace rules — applied to chapter text at display / read-aloud time.

// Quote variants: books mix straight and curly quotes, and phone keyboards swap them as you type,
// so any quote in a pattern matches all of its variants.
const QUOTE_SETS = ['"“”„‟″«»', '\'‘’‚‛′`']
const QUOTE_OF = {}
for (const set of QUOTE_SETS) for (const c of set) QUOTE_OF[c] = set.replace(/[\]\\^-]/g, '\\$&')

function widenQuotes(src) {
  let out = ''
  let inClass = false
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    // Ellipsis: "..." and "…" match each other (keyboards and books swap them too).
    if (!inClass && src.startsWith('\\.\\.\\.', i)) { out += '(?:\\.\\.\\.|…)'; i += 5; continue }
    if (!inClass && src.startsWith('\\.{3}', i)) { out += '(?:\\.{3}|…)'; i += 4; continue }
    if (!inClass && c === '…') { out += '(?:…|\\.\\.\\.)'; continue }
    if (inClass && (c === '.' || src.startsWith('\\.', i))) { out += c === '.' ? '.…' : '\\.…'; i += c === '.' ? 0 : 1; continue }
    if (c === '\\') { out += c + (src[i + 1] ?? ''); i++; continue }
    if (inClass ? c === ']' : c === '[') inClass = !inClass
    const set = QUOTE_OF[c]
    out += set ? (inClass ? set : '[' + set + ']') : c
  }
  return out
}

export function makeRegex(rule) {
  if (!rule.find) return null
  let src = widenQuotes(rule.type === 'regex' ? rule.find : rule.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  if (rule.wholeWord) src = '\\b(?:' + src + ')\\b'
  return new RegExp(src, 'g' + (rule.caseSensitive ? '' : 'i'))
}

export function validate(rule) {
  try {
    makeRegex(rule)
    return ''
  } catch (e) {
    return 'That pattern isn’t valid regex: ' + e.message
  }
}

function tidy(text) {
  return text.replace(/\s+([.,!?;:])/g, '$1').replace(/\s{2,}/g, ' ').trim()
}

/** Apply rules (already filtered + ordered) to a paragraph. Returns { text, hits: {ruleId: n} } */
export function applyRules(text, rules) {
  let out = text
  const hits = {}
  for (const r of rules) {
    if (!r.enabled) continue
    let re
    try { re = makeRegex(r) } catch { continue }
    if (!re) continue
    out = out.replace(re, (...m) => {
      hits[r.id] = (hits[r.id] || 0) + 1
      if (r.action === 'hide') return ''
      // Re-run the single match so $1, $2 work for regex rules.
      return m[0].replace(new RegExp(re.source, re.flags.replace('g', '')), r.type === 'regex' ? r.repl : r.repl.replace(/\$/g, '$$$$'))
    })
  }
  return { text: tidy(out), hits }
}

/** Segments for the editor preview: plain, hidden (struck), inserted (green). */
export function previewSegments(sample, rule) {
  const segs = []
  let re
  try { re = makeRegex(rule) } catch { return { segs: [{ text: sample, kind: 'plain' }], matches: 0, error: true } }
  if (!re) return { segs: [{ text: sample, kind: 'plain' }], matches: 0 }
  const one = new RegExp(re.source, re.flags.replace('g', ''))
  let last = 0
  let matches = 0
  let m
  let guard = 0
  while ((m = re.exec(sample)) && guard++ < 500) {
    if (m[0] === '') { re.lastIndex++; continue }
    if (m.index > last) segs.push({ text: sample.slice(last, m.index), kind: 'plain' })
    segs.push({ text: m[0], kind: 'hidden' })
    if (rule.action === 'replace') {
      const ins = m[0].replace(one, rule.repl)
      if (ins) segs.push({ text: ins, kind: 'inserted' })
    }
    last = m.index + m[0].length
    matches++
  }
  if (last < sample.length) segs.push({ text: sample.slice(last), kind: 'plain' })
  return { segs, matches }
}

export const PREVIEW_SAMPLE = 'The flats were still the colour of slate.... Read the latest chapters at emberlibrary.example The lantern burned to a blue thread (TL: a ghost-flame) [Ember Library] and Wren kept walking.'

// More samples, each with junk text web novels often carry, for rules the first sample misses.
export const EXTRA_SAMPLES = [
  'He raised his sword!!! Was this really the end?? Visit www.novelreads.example for faster updates.',
  'The door closed behind her. *** Morning came grey and cold over the harbour.',
  'Chapter 12: The Ash Road (Ed: sorry for the delay!) Find the original at https://ashroad.example/ch-12 before it moves.',
  'Advertisement Wren counted the coins twice. T/N: a copper is worth ten iron bits. Then she paid.',
  'The\u00A0gate\u200B creaked open.\uFEFF Nobody\u00AD answered.\u200B\u200B She waited.'
]

// Ready-made rules for common clutter. hints: words that make a recipe relevant to what was typed.
export const RECIPES = [
  { label: 'Site watermark', type: 'regex', action: 'hide', find: String.raw`(?:Read|Find|Visit)\b[^.!?]*?\b(?:at|on)\s+\S+\.\w+\S*`, hints: ['read', 'visit', 'find', 'latest', 'update', 'site', '.com', 'novel'] },
  { label: 'Links', type: 'regex', action: 'hide', find: String.raw`\b(?:https?://|www\.)\S+`, hints: ['http', 'www', 'url', 'link', '.com', '.net', '.org'] },
  { label: 'Translator notes', type: 'regex', action: 'hide', find: String.raw`\s*\((?:TL|TN|T/N|Ed|E/N)\s*[:.][^)]*\)`, hints: ['tl', 'tn', 't/n', 'ed:', 'note', 'translat', 'editor', '('] },
  { label: 'Loose T/N lines', type: 'regex', action: 'hide', find: String.raw`\b(?:T/N|TN|TL)\s*:[^.]*\.`, hints: ['t/n', 'tn:', 'tl:', 'note'] },
  { label: 'Bracket tags', type: 'regex', action: 'hide', find: String.raw`\s*\[[^\]]*\]`, hints: ['[', ']', 'bracket', 'tag', 'library'] },
  { label: 'Long ellipses', type: 'regex', action: 'replace', find: String.raw`\.{3,}`, repl: '…', hints: ['...', '....', 'ellipsis', 'dots'] },
  { label: 'Repeated !!! / ???', type: 'regex', action: 'replace', find: String.raw`([!?])\1+`, repl: '$1', hints: ['!!', '??', 'exclam', 'question'] },
  { label: 'Scene-break symbols', type: 'regex', action: 'hide', find: String.raw`\s*[*~=#]{3,}\s*`, hints: ['***', '~~~', '===', '###', 'scene', 'break', 'divider'] },
  { label: '"Advertisement"', type: 'text', action: 'hide', find: 'Advertisement', wholeWord: true, hints: ['advert', ' ad ', 'sponsor'] }
]

const matchCount = (text, rule) => {
  let re
  try { re = makeRegex(rule) } catch { return 0 }
  return re ? (text.match(re) || []).filter(Boolean).length : 0
}

/**
 * Text for the editor preview: the main sample if the rule matches it, else another sample that
 * it matches, else (plain text) a made-up sentence around the typed text.
 * Returns { text, kind: 'main' | 'extra' | 'built' }
 */
export function pickSample(rule) {
  if (!rule.find || matchCount(PREVIEW_SAMPLE, rule)) return { text: PREVIEW_SAMPLE, kind: 'main' }
  const other = EXTRA_SAMPLES.find((t) => matchCount(t, rule))
  if (other) return { text: other, kind: 'extra' }
  if (rule.type !== 'regex') {
    const built = `She paused at the threshold. ${rule.find.trim()} The wind carried the smell of rain.`
    if (matchCount(built, rule)) return { text: built, kind: 'built' }
  }
  return { text: PREVIEW_SAMPLE, kind: 'main' }
}

/**
 * Suggestions when a rule matches none of the samples: fixes to the rule itself (a setting
 * that blocks every match), then ready-made rules ranked by how well they fit what was typed.
 * Each is { label, hint, patch } — patch is merged into the rule when picked.
 */
export function suggestRules(rule, max = 3) {
  if (!rule.find) return []
  const samples = [PREVIEW_SAMPLE, ...EXTRA_SAMPLES]
  const anywhere = (r) => samples.some((t) => matchCount(t, r))
  if (anywhere(rule)) return []
  const out = []
  if (rule.caseSensitive && anywhere({ ...rule, caseSensitive: false })) out.push({ label: 'Turn off Match case', hint: 'It matches with any capitalisation', patch: { caseSensitive: false } })
  if (rule.wholeWord && anywhere({ ...rule, wholeWord: false })) out.push({ label: 'Turn off Whole word', hint: 'It matches inside longer words', patch: { wholeWord: false } })
  if (rule.type === 'regex' && anywhere({ ...rule, type: 'text' })) out.push({ label: 'Match as plain text', hint: 'Symbols like . ( [ are literal there', patch: { type: 'text' } })
  if (rule.type === 'text' && /[\\*+?()[\]|^$]/.test(rule.find) && validate({ ...rule, type: 'regex' }) === '' && anywhere({ ...rule, type: 'regex' })) out.push({ label: 'Match as regex', hint: 'It looks like a pattern', patch: { type: 'regex' } })
  const typed = rule.find.toLowerCase()
  const ranked = RECIPES
    .filter((r) => r.find !== rule.find)
    .map((r, i) => {
      // Best fit: the recipe would catch the very text that was typed.
      const catches = matchCount(rule.find, { ...r, caseSensitive: false, wholeWord: !!r.wholeWord }) > 0
      const hits = r.hints.filter((h) => typed.includes(h)).length
      return { r, i, score: (catches ? 10 : 0) + hits }
    })
    .sort((a, b) => b.score - a.score || a.i - b.i)
  // Plain text always gets a preview of its own, so offer only recipes that fit what was typed.
  const top = ranked[0]?.score ? ranked.filter((x) => x.score) : rule.type === 'regex' ? ranked : []
  for (const { r } of top) {
    if (out.length >= max) break
    const { hints, label, ...patch } = r
    out.push({ label, hint: r.find, recipe: true, patch: { caseSensitive: false, wholeWord: false, repl: '', ...patch } })
  }
  return out
}

// ---------- invisible characters ----------
// Characters that print as nothing, or as an ordinary-looking space, which sites slip into text
// (watermarks, anti-copy junk). Shown as small labels in the reader when asked, so a rule can
// target them.
const INVISIBLE_NAMES = {
  0x09: 'TAB', 0xA0: 'NBSP', 0xAD: 'SHY', 0x34F: 'CGJ', 0x61C: 'ALM', 0x115F: 'HF', 0x1160: 'HF', 0x180E: 'MVS',
  0x2000: 'NQSP', 0x2001: 'MQSP', 0x2002: 'ENSP', 0x2003: 'EMSP', 0x2004: '3/MSP', 0x2005: '4/MSP', 0x2006: '6/MSP',
  0x2007: 'FSP', 0x2008: 'PSP', 0x2009: 'THSP', 0x200A: 'HSP', 0x200B: 'ZWSP', 0x200C: 'ZWNJ', 0x200D: 'ZWJ',
  0x200E: 'LRM', 0x200F: 'RLM', 0x2028: 'LSEP', 0x2029: 'PSEP', 0x202A: 'LRE', 0x202B: 'RLE', 0x202C: 'PDF',
  0x202D: 'LRO', 0x202E: 'RLO', 0x202F: 'NNBSP', 0x205F: 'MMSP', 0x2060: 'WJ', 0x2061: 'FA', 0x2062: 'IT',
  0x2063: 'IS', 0x2064: 'IP', 0x2066: 'LRI', 0x2067: 'RLI', 0x2068: 'FSI', 0x2069: 'PDI', 0x3000: 'IDSP',
  0x3164: 'HF', 0xFEFF: 'BOM', 0xFFA0: 'HF'
}
// Built from code point ranges so the source holds no invisible characters itself.
const INVISIBLE_RANGES = [[0x00, 0x1F], [0x7F, 0xA0], [0xAD], [0x34F], [0x61C], [0x115F, 0x1160], [0x17B4, 0x17B5], [0x180E],
  [0x2000, 0x200F], [0x2028, 0x202F], [0x205F, 0x206F], [0x3000], [0x3164], [0xFE00, 0xFE0F], [0xFEFF], [0xFFA0], [0xFFF9, 0xFFFB]]
const uEsc = (c) => '\\u' + c.toString(16).toUpperCase().padStart(4, '0')
export const INVISIBLE_RE = new RegExp('[' + INVISIBLE_RANGES.map(([a, b]) => uEsc(a) + (b ? '-' + uEsc(b) : '')).join('') + ']', 'g')

const hex = (c) => c.toString(16).toUpperCase().padStart(4, '0')

/** Describe one invisible character: { label, code: 'U+200B', escape: '\\u200B' } */
export function describeInvisible(ch) {
  const c = ch.codePointAt(0)
  return { label: INVISIBLE_NAMES[c] || 'U+' + hex(c), code: 'U+' + hex(c), escape: '\\u' + hex(c) }
}

/** Split text into plain runs and invisible characters: [{ text, mark? }] */
export function markInvisible(text) {
  const out = []
  let last = 0
  for (const m of text.matchAll(INVISIBLE_RE)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) })
    out.push({ text: m[0], mark: describeInvisible(m[0]) })
    last = m.index + 1
  }
  if (last < text.length) out.push({ text: text.slice(last) })
  return out
}
