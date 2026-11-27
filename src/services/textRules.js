// Hide & replace rules — applied to chapter text at display / read-aloud time.

export function makeRegex(rule) {
  if (!rule.find) return null
  let src = rule.type === 'regex' ? rule.find : rule.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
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
