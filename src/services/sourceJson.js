// JSON view of a source (Edit source → JSON): serialise, parse and validate with line numbers.
import { DEFAULT_CONFIG, LANGS, SOURCE_TYPES } from './catalog.js'
import { normalizeCss } from './scraper.js'

const TOP_KEYS = ['name', 'baseUrl', 'type', 'browser', 'lang', 'config', 'custom']
const URL_KEYS = new Set(['list.url', 'search.url', 'chapters.pageUrl'])

export function sourceToJson(src) {
  return JSON.stringify({
    name: src.name,
    baseUrl: src.baseUrl,
    type: src.type || 'novel',
    browser: !!src.browser,
    lang: src.lang,
    config: { ...DEFAULT_CONFIG, ...src.config },
    custom: src.custom || []
  }, null, 2)
}

/** 1-based line and column of a character offset. */
function lineCol(text, pos) {
  const before = text.slice(0, Math.max(0, pos))
  const line = before.split('\n').length
  return { line, column: pos - before.lastIndexOf('\n') }
}

/** Line of the first `"key":` at or after offset `from` (best effort, for schema errors). */
function lineOfKey(text, key, from = 0) {
  const re = new RegExp(JSON.stringify(key).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*:', 'g')
  re.lastIndex = from
  const m = re.exec(text)
  return m ? lineCol(text, m.index).line : null
}

/** Turn a JSON.parse error into { line, column, message } across browser message formats. */
function parseError(text, err) {
  const msg = err.message.replace(/^JSON\.parse:\s*/, '')
  let m = /line (\d+) column (\d+)/i.exec(msg)
  let pos = null
  if (m) return withHints(text, { line: +m[1], column: +m[2], message: tidy(msg) })
  m = /position (\d+)/i.exec(msg)
  if (m) pos = +m[1]
  else if (/unexpected end/i.test(msg)) pos = text.length
  else {
    // Older V8 (Android WebView): `Unexpected token 'x', "…snippet…"... is not valid JSON`.
    // No position, so find the quoted snippet in the text and the token inside it.
    m = /Unexpected token '(.+?)', "(?:\.\.\.)?([\s\S]*?)"(?:\.\.\.)? is not valid JSON/.exec(msg)
    if (m) {
      const at = text.indexOf(m[2])
      if (at >= 0) pos = at + Math.max(0, m[2].indexOf(m[1]))
    }
  }
  const at = pos == null ? { line: null, column: null } : lineCol(text, pos)
  return withHints(text, { ...at, message: tidy(msg) })
}

/** Add a likely cause to common parse errors. */
function withHints(text, e) {
  const curly = /[“”‘’]/.exec(text)
  if (curly) {
    const at = lineCol(text, curly.index)
    return { ...e, line: at.line, column: at.column, message: `Curly quote ${curly[0]} found — JSON needs straight quotes ("). The keyboard or the copied text may have changed them` }
  }
  if (/double-quoted property name/i.test(e.message)) e.message += ' — is there a trailing comma before } or ]?'
  return e
}
const tidy = (m) => {
  const s = m.replace(/\s*(in JSON )?at position \d+.*$/i, '').replace(/\s*at line \d+ column \d+ of the JSON data$/i, '')
    .replace(/, "[\s\S]*"(\.\.\.)? is not valid JSON$/, '').trim()
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function validCss(css) {
  try {
    document.createDocumentFragment().querySelector(normalizeCss(css))
    return true
  } catch {
    return false
  }
}

/**
 * Parse and validate the JSON text.
 * Returns { value, errors } — errors: [{ line, column?, path, message }], value only when valid.
 */
export function parseSourceJson(text) {
  if (!text.trim()) return { errors: [{ line: 1, path: '', message: 'The JSON is empty' }] }
  let data
  try {
    data = JSON.parse(text)
  } catch (e) {
    return { errors: [{ path: '', ...parseError(text, e) }] }
  }
  const errors = []
  const configAt = Math.max(0, text.search(/"config"\s*:/))
  // Selector keys are looked up inside "config", other keys from the top.
  const add = (path, message, key) => errors.push({ path, message, line: key ? lineOfKey(text, key, path.startsWith('config.') ? configAt : 0) : null })

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { errors: [{ line: 1, path: '', message: 'The top level must be an object: { "name": …, "baseUrl": …, "config": { … } }' }] }
  }
  for (const k of Object.keys(data)) {
    if (!TOP_KEYS.includes(k)) add(k, `Unknown field "${k}". Allowed: ${TOP_KEYS.join(', ')}`, k)
  }
  if (typeof data.name !== 'string' || !data.name.trim()) add('name', '"name" is required and must be a non-empty string', 'name')
  if (typeof data.baseUrl !== 'string' || !/^https?:\/\/[^\s/]+/.test(data.baseUrl)) add('baseUrl', '"baseUrl" is required and must start with http:// or https://', 'baseUrl')
  if (data.type !== undefined && !(data.type in SOURCE_TYPES)) add('type', `"type" must be one of ${Object.keys(SOURCE_TYPES).map((t) => `"${t}"`).join(', ')}`, 'type')
  if (data.browser !== undefined && typeof data.browser !== 'boolean') add('browser', '"browser" must be true or false', 'browser')
  if (data.lang !== undefined && !(data.lang in LANGS)) add('lang', `"lang" must be one of ${Object.keys(LANGS).map((l) => `"${l}"`).join(', ')}`, 'lang')

  if (data.config === undefined) add('config', '"config" is required and must be an object of selectors', null)
  else if (!data.config || typeof data.config !== 'object' || Array.isArray(data.config)) add('config', '"config" must be an object of selectors', 'config')
  else {
    for (const [k, v] of Object.entries(data.config)) {
      const path = `config.${k}`
      if (!(k in DEFAULT_CONFIG)) add(path, `Unknown selector key "${k}". Put extra selectors in "custom"`, k)
      else if (typeof v !== 'string') add(path, `"${k}" must be a string`, k)
      else if (URL_KEYS.has(k)) {
        if (v && !/^(\/|[?&]|\{novelUrl\}|https?:\/\/)/.test(v)) add(path, `"${k}" must start with /, ?, & or a full URL`, k)
      } else if (v.trim()) {
        const css = v.replace(/@[\w-]+\s*$/, '').trim()
        if (css && !validCss(css)) add(path, `"${k}" isn’t a valid CSS selector: ${v}`, k)
      }
    }
  }

  if (data.custom !== undefined) {
    if (!Array.isArray(data.custom)) add('custom', '"custom" must be an array of { "key": …, "value": … }', 'custom')
    else data.custom.forEach((c, i) => {
      if (!c || typeof c !== 'object' || typeof c.key !== 'string' || typeof c.value !== 'string') {
        add(`custom[${i}]`, `custom[${i}] must look like { "key": "…", "value": "…" }`, 'custom')
      } else if (Object.keys(c).some((k) => k !== 'key' && k !== 'value')) {
        add(`custom[${i}]`, `custom[${i}] can only have "key" and "value"`, 'custom')
      }
    })
  }

  if (errors.length) return { errors: errors.sort((a, b) => (a.line ?? 1e9) - (b.line ?? 1e9)) }
  return {
    errors: [],
    value: {
      name: data.name.trim(),
      baseUrl: data.baseUrl.trim(),
      type: data.type || 'novel',
      browser: !!data.browser,
      lang: data.lang || 'EN',
      config: { ...DEFAULT_CONFIG, ...data.config },
      custom: (data.custom || []).map((c) => ({ key: c.key, value: c.value }))
    }
  }
}
