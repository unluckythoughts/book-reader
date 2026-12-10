// Selector-driven scraper: fetches a source's HTML and extracts data with its SelectorConfig.
// Browsers block cross-origin requests, so requests go through a proxy: the custom one from
// Settings → CORS proxy, else the built-in /__proxy of the dev and preview servers.
// Sites behind a Cloudflare check are loaded in the in-app browser instead (Android app only,
// see src/services/webFetch.js).

import { webFetchAvailable, isChallenge, needsBrowser, rememberHost, browserGet } from './webFetch.js'

export class OfflineError extends Error {}

function absolute(base, href) {
  try { return new URL(href, base).toString() } catch { return href || '' }
}

function fill(template, vars) {
  return template.replace(/\{(\w+)\}/g, (_, k) => encodeURIComponent(vars[k] ?? ''))
}

/** Split 'a.title@href' → ['a.title', 'href'] (the @ after the last ] or quote). */
function parseSel(sel) {
  const m = /^(.*?)(?:@([\w-]+))?$/.exec((sel || '').trim())
  return { css: normalizeCss(m[1].trim()), attr: m[2] || null }
}

/**
 * Extensions on top of standard CSS:
 *   :nth-child(-N)   → :nth-last-child(N)    e.g. -1 = last, -2 = last but one
 *   :nth-of-type(-N) → :nth-last-of-type(N)
 * Formulas such as :nth-child(-n+3) are valid CSS already and are left alone.
 */
export function normalizeCss(css) {
  return css.replace(/:nth-(child|of-type)\(\s*-\s*(\d+)\s*\)/g, (_, kind, n) => `:nth-last-${kind}(${n})`)
}

function pick(root, sel) {
  if (!sel) return ''
  const { css, attr } = parseSel(sel)
  const el = css ? root.querySelector(css) : root
  if (!el) return ''
  return attr ? el.getAttribute(attr) || '' : el.textContent.trim()
}

function pickAll(root, sel) {
  if (!sel) return []
  const { css, attr } = parseSel(sel)
  return [...root.querySelectorAll(css)].map((el) => (attr ? el.getAttribute(attr) || '' : el.textContent.trim()))
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// Requests to the same site are spaced at least MIN_GAP apart, so reading and downloading
// don't trip a site's rate limit.
const MIN_GAP = 800
const nextSlot = new Map()
async function pace(url) {
  const host = new URL(url).host
  const now = Date.now()
  const at = Math.max(now, nextSlot.get(host) || 0)
  nextSlot.set(host, at + MIN_GAP)
  if (at > now) await sleep(at - now)
}

let builtIn
/** Is the built-in /__proxy available (dev or preview server)? Checked once. */
function builtInProxy() {
  if (!builtIn) {
    builtIn = fetch('/__proxy?ping=1', { cache: 'no-store' })
      .then((r) => (r.status === 204 ? '/__proxy?url=' : ''))
      .catch(() => '')
  }
  return builtIn
}

export async function resolveProxy(custom) {
  return custom || (await builtInProxy())
}

/** One GET, normalised to { status, text, finalUrl, retryAfter }. */
async function rawGet(url, via) {
  const res = await fetch(via ? via + encodeURIComponent(url) : url)
  return { status: res.status, text: await res.text(), type: res.headers.get('content-type') || '', finalUrl: res.headers.get('x-final-url') || url, retryAfter: res.headers.get('retry-after') }
}

/**
 * How to load a source's page for one selector key: through the in-app browser when the source
 * asks for it (sites drawn by scripts), waiting for that key's elements to appear.
 */
function loadOpts(source, key) {
  if (!source?.browser) return {}
  let waitFor = ''
  try { waitFor = parseSel(source.config[key]).css } catch { /* none */ }
  return { browser: true, waitFor }
}

export async function fetchDoc(url, proxy = '', { browser = false, waitFor = '' } = {}) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new OfflineError('offline')
  const host = new URL(url).host
  const inApp = webFetchAvailable()
  let res
  if (browser && !inApp) {
    throw new Error(`This source loads its pages in the in-app browser, which only the Android app has${window.Capacitor?.isNativePlatform?.() ? ' (install the latest app build)' : ''}`)
  }
  if (inApp && (browser || needsBrowser(host))) {
    await pace(url)
    res = await browserGet(url, { waitFor })
  } else {
    const via = await resolveProxy(proxy)
    try {
      for (let attempt = 0; ; attempt++) {
        await pace(url)
        res = await rawGet(url, via)
        if (res.status !== 429 || attempt >= 2 || isChallenge(res.status, res.text)) break
        // Too many requests: wait as long as the site asks (capped), then try again.
        const after = Number(res.retryAfter)
        await sleep(Math.min(15000, (after > 0 ? after * 1000 : 3000) * (attempt + 1)))
      }
    } catch (e) {
      throw new Error(via
        ? `Couldn’t reach ${host} (${e.message})`
        : `The browser blocked the request to ${host} (CORS). Run the app with \`make dev\` or \`make preview\`, or set a CORS proxy in Settings.`)
    }
    if (isChallenge(res.status, res.text)) {
      if (!inApp) {
        throw new Error(window.Capacitor?.isNativePlatform?.()
          ? `${host} is behind a Cloudflare check. Install the latest app build to open it`
          : `${host} is behind a Cloudflare check, which only the Android app can open`)
      }
      // From now on this site goes straight to the in-app browser.
      rememberHost(host)
      res = await browserGet(url)
    }
  }
  if (res.status === 429) throw new Error(`${new URL(url).host} is limiting requests (HTTP 429). Wait a minute, then try again`)
  if (res.status < 200 || res.status >= 300) throw new Error(`HTTP ${res.status} for ${url}${res.status >= 500 ? ': ' + res.text.slice(0, 160) : ''}`)
  const json = parseJsonBody(res)
  const doc = new DOMParser().parseFromString(json ? json.html : res.text, 'text/html')
  doc.finalUrl = res.finalUrl
  if (json) { doc.fromJson = true; doc.json = json.data }
  return doc
}

/**
 * Some sites load parts of a page from a JSON API, e.g. { "html": "<li>…</li>", "totalPage": 2 }.
 * Returns { html, data } for such responses, or null for HTML.
 */
function parseJsonBody(res) {
  const text = res.text.trimStart()
  if (!/json/i.test(res.type) && !/^[{[]/.test(text)) return null
  let data
  try { data = JSON.parse(text) } catch { return null }
  const html = [data?.html, data?.data?.html, data?.content, data?.data].find((v) => typeof v === 'string')
  if (html == null) throw new Error('The response is JSON without an "html" field to read')
  return { html, data }
}

/** Elements matching css; in a JSON html fragment, its top-level elements if nothing matches. */
function itemsOf(doc, css) {
  const found = [...doc.querySelectorAll(css)]
  return found.length || !doc.fromJson ? found : [...doc.body.children]
}

export async function fetchNovelList(source, { page = 1, query = '' } = {}, proxy) {
  const c = source.config
  const tpl = query ? c['search.url'] : c['list.url']
  const url = absolute(source.baseUrl, fill(tpl, { page, query }))
  const doc = await fetchDoc(url, proxy, loadOpts(source, query ? 'search.item' : 'list.item'))
  const items = [...doc.querySelectorAll(parseSel(query ? c['search.item'] : c['list.item']).css)]
  return {
    items: items.map((el) => ({
      title: pick(el, c['list.title']),
      url: absolute(url, pick(el, c['list.link'])),
      coverUrl: absolute(url, pick(el, c['list.cover']))
    })).filter((n) => n.title && n.url),
    nextPage: pick(doc, c['list.nextPage']) ? page + 1 : null
  }
}

const MAX_CHAPTER_PAGES = 100

/**
 * chapters.pageUrl template → URL of page n. '?…' and '&…' add to the novel URL's query;
 * '{novelUrl}' is the novel URL; anything else is resolved against the novel URL.
 */
export function chapterPageUrl(novelUrl, template, n) {
  const filled = template.replace(/\{page\}/g, String(n))
  if (filled.includes('{novelUrl}')) return filled.replace(/\{novelUrl\}/g, novelUrl)
  if (/^[?&]/.test(filled)) {
    const u = new URL(novelUrl)
    for (const [k, v] of new URLSearchParams(filled.slice(1))) u.searchParams.set(k, v)
    return u.toString()
  }
  return absolute(novelUrl, filled)
}
const sameUrl = (u) => (u || '').replace(/#.*$/, '').replace(/\/$/, '')

/**
 * Novel details and its chapter list. When chapters.nextPage is set, the list is followed
 * page by page (up to MAX_CHAPTER_PAGES) and joined; repeated chapters are skipped.
 * onProgress(partial) is called with the details and the chapters found so far after the
 * first page and after every further chapter page, so callers can show them right away.
 */
export async function fetchNovel(source, novelUrl, proxy, onProgress) {
  const c = source.config
  const doc = await fetchDoc(novelUrl, proxy, loadOpts(source, c['chapters.item'] ? 'chapters.item' : 'novel.title'))
  const status = pick(doc, c['novel.status'])
  const details = {
    title: pick(doc, c['novel.title']),
    author: pick(doc, c['novel.author']),
    coverUrl: absolute(novelUrl, pick(doc, c['novel.cover'])),
    status: /complete/i.test(status) ? 'Completed' : status ? 'Ongoing' : 'Unknown',
    summary: pickParagraphs(doc, c['novel.summary']).join('\n\n'),
    tags: pickAll(doc, c['novel.tags']).filter(Boolean)
  }
  const chapters = [] // { title, url } in page order; numbered by numbered()
  const progress = () => onProgress?.({ ...details, chapters: numbered(chapters) })
  const seenChapters = new Set()
  const collect = (page) => {
    const base = page.finalUrl || novelUrl
    for (const el of itemsOf(page, parseSel(c['chapters.item']).css)) {
      const url = absolute(base, pick(el, c['chapters.link']))
      if (!url || seenChapters.has(sameUrl(url))) continue
      seenChapters.add(sameUrl(url))
      chapters.push({ title: pick(el, c['chapters.title']), url })
    }
  }
  collect(doc)
  progress()
  if (c['chapters.pageUrl']) {
    // Numbered pages (or an API) for the chapter list: request page 2, 3, … until the site's
    // page count is reached or a page adds no new chapters.
    for (let n = 2; n <= MAX_CHAPTER_PAGES + 1; n++) {
      const page = await fetchDoc(chapterPageUrl(novelUrl, c['chapters.pageUrl'], n), proxy, loadOpts(source, 'chapters.item'))
      const before = chapters.length
      collect(page)
      if (chapters.length > before) progress()
      const total = Number(page.json?.totalPage ?? page.json?.totalPages ?? page.json?.last_page ?? page.json?.data?.totalPage)
      if (chapters.length === before || (total && n >= total)) break
    }
  } else if (c['chapters.nextPage']) {
    const seenPages = new Set([sameUrl(doc.finalUrl || novelUrl)])
    let page = doc
    for (let n = 0; n < MAX_CHAPTER_PAGES; n++) {
      const href = pick(page, c['chapters.nextPage'])
      if (!href || /^(javascript:|#)/i.test(href)) break
      const next = absolute(page.finalUrl || novelUrl, href)
      if (seenPages.has(sameUrl(next))) break
      seenPages.add(sameUrl(next))
      page = await fetchDoc(next, proxy, loadOpts(source, 'chapters.item'))
      const before = chapters.length
      collect(page)
      if (chapters.length === before) break // a page with no new chapters: stop
      progress()
    }
  }
  return { ...details, chapters: numbered(chapters) }
}

/**
 * Drop a leading 'Chapter 12: ' / 'Chapter - 12: ' / 'Chapter 12 - ' / 'Ch. 12 ' / 'Ch12:' from a
 * chapter title ('Chosen' is left alone). A bare leading number followed by a separator goes too
 * ('289: Title', '- 289: Title', left by older versions of this cleaner), but not '1984' or
 * '100 Days'.
 */
const DASH = ':\\-\u2010-\u2015\u2212.'
const CHAPTER_PREFIX = new RegExp(`^[\\s\u200b-\u200d\ufeff]*ch(?:apter|\\.)?(?![a-z])[\\s\u200b-\u200d\ufeff${DASH}#]*[0-9]*(?:\\.[0-9]+)?[\\s\u200b-\u200d\ufeff${DASH}]*`, 'i')
const NUMBER_PREFIX = new RegExp(`^[\\s\u200b-\u200d\ufeff${DASH}#]*[0-9]+(?:\\.[0-9]+)?\\s*[${DASH}]+\\s+(?=\\S)`)
export function cleanChapterTitle(title) {
  const t = title || ''
  const m = CHAPTER_PREFIX.exec(t) || NUMBER_PREFIX.exec(t)
  return (m ? t.slice(m[0].length) : t).trim()
}

/** The chapter number in a title: 'Chapter 12', 'Ch. 12.5', 'Episode 3', else its first number. */
function titleNumber(title) {
  const m = /\b(?:chapter|chap|ch|episode|ep)\.?\s*(\d+(?:\.\d+)?)/i.exec(title) || /(\d+(?:\.\d+)?)/.exec(title)
  return m ? Number(m[1]) : null
}

/**
 * Number chapters 1…n, oldest first. Many sites list the newest chapter first: when the first
 * title's chapter number is higher than the last one's, the list is reversed.
 */
function numbered(list) {
  const nums = list.map((c) => titleNumber(c.title)).filter((n) => n != null)
  const newestFirst = nums.length >= 2 && nums[0] > nums[nums.length - 1]
  const ordered = newestFirst ? list.slice().reverse() : list
  return ordered.map((c, i) => ({ num: i + 1, title: cleanChapterTitle(c.title) || 'Chapter ' + (i + 1), url: c.url }))
}

const BLOCK_TAGS = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'UL', 'OL', 'BLOCKQUOTE', 'SECTION', 'ARTICLE', 'PRE', 'TR', 'TABLE', 'HR'])
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE'])

/**
 * Paragraphs inside one element, in document order. Block elements (<p>, <div>, \u2026) and <br>
 * break paragraphs; text outside them (e.g. lines after a first <p>) is kept too. Without any
 * block children, the text is split on line breaks.
 */
function blockParagraphs(el) {
  const clean = (t) => t.replace(/[ \t\r\f\v\u00a0]+/g, ' ').trim()
  const hasBlocks = [...el.querySelectorAll('*')].some((e) => BLOCK_TAGS.has(e.tagName))
  if (!hasBlocks) {
    el.querySelectorAll('br').forEach((br) => br.replaceWith('\n'))
    el.querySelectorAll([...SKIP_TAGS].join(',')).forEach((e) => e.remove())
    return el.textContent.split(/\n/).map(clean).filter(Boolean)
  }
  const out = []
  let cur = ''
  const flush = () => { const t = clean(cur.replace(/\s+/g, ' ')); if (t) out.push(t); cur = '' }
  const walk = (node) => {
    for (const c of node.childNodes) {
      if (c.nodeType === 3) cur += c.textContent
      else if (c.nodeType !== 1 || SKIP_TAGS.has(c.tagName)) continue
      else if (c.tagName === 'BR') flush()
      else if (BLOCK_TAGS.has(c.tagName)) { flush(); walk(c); flush() }
      else walk(c)
    }
  }
  walk(el)
  flush()
  return out
}

/**
 * All text paragraphs a selector matches: each match is a paragraph (or several, if it holds
 * <p>s or line breaks); matches nested inside another match are skipped. Used for novel.summary.
 */
function pickParagraphs(root, sel) {
  if (!sel) return []
  const { css, attr } = parseSel(sel)
  if (attr) return pickAll(root, sel).map((t) => t.trim()).filter(Boolean)
  let els
  try { els = [...root.querySelectorAll(css)] } catch { return [] }
  els = els.filter((el) => !els.some((o) => o !== el && o.contains(el)))
  return els.flatMap((el) => blockParagraphs(el.cloneNode(true)))
}

/**
 * chapter.content may match one element (e.g. '#article') or many (e.g. '#article p').
 * One match: its paragraphs. Several: each match is one paragraph (or more, if it holds <p>s
 * or line breaks). chapter.remove is applied inside the matches first.
 */
export async function fetchChapter(source, chapterUrl, proxy) {
  const c = source.config
  const doc = await fetchDoc(chapterUrl, proxy, loadOpts(source, 'chapter.content'))
  const removeCss = c['chapter.remove'] ? normalizeCss(c['chapter.remove']) : ''
  let matches = [...doc.querySelectorAll(parseSel(c['chapter.content']).css)]
  if (!matches.length) throw new Error('chapter.content matched nothing')
  // Skip matches inside another match (no duplicate text). With several matches, also skip
  // ones chapter.remove targets or that sit inside one (e.g. 'p.ad'); a single container is always kept.
  matches = matches.filter((el) => !matches.some((o) => o !== el && o.contains(el)))
  if (matches.length > 1 && removeCss) matches = matches.filter((el) => !el.closest(removeCss))
  if (removeCss) matches.forEach((el) => el.querySelectorAll(removeCss).forEach((x) => x.remove()))
  const next = pick(doc, c['chapter.next'])
  const base = { title: cleanChapterTitle(pick(doc, c['chapter.title'])), nextUrl: next ? absolute(doc.finalUrl, next) : null }
  if (source.type === 'comic') {
    const images = chapterImages(matches, parseSel(c['chapter.content']).attr, doc.finalUrl || chapterUrl)
    if (!images.length) throw new Error('chapter.content matched no images')
    return { ...base, paragraphs: [], images }
  }
  return { ...base, paragraphs: matches.flatMap((el) => blockParagraphs(el)) }
}

// Lazy-loading sites keep the real image URL in a data attribute and a placeholder in src.
const IMG_ATTRS = ['data-src', 'data-lazy-src', 'data-original', 'data-url', 'data-cfsrc', 'src']

/** Image URL of an <img>: the given attribute, else the first lazy-load attribute with a real URL. */
function imageUrl(img, attr, base) {
  const raw = attr ? img.getAttribute(attr) : IMG_ATTRS.map((a) => img.getAttribute(a)).find((v) => v && !/^data:/.test(v.trim()))
  const v = (raw || img.getAttribute('srcset')?.split(/\s+/)[0] || '').trim()
  return v && !/^data:/.test(v) ? absolute(base, v) : ''
}

/**
 * Comic pages for chapter.content: the matched <img>s, or the <img>s inside matched containers,
 * in document order. '@attr' on the selector names the attribute that holds the URL.
 */
function chapterImages(matches, attr, base) {
  const imgs = matches.flatMap((el) => (el.tagName === 'IMG' ? [el] : [...el.querySelectorAll('img')]))
  const seen = new Set()
  return imgs.map((img) => imageUrl(img, attr, base)).filter((u) => u && !seen.has(u) && seen.add(u))
}

/**
 * "Test selectors": runs every key against the list, novel and chapter pages.
 * Returns { [key]: { count, values } } — count = matches (-1 = invalid selector),
 * values = up to MAX_SAMPLES extracted values for the hover tooltip.
 */
const MAX_SAMPLES = 10
const clip = (t, n = 120) => { const x = t.replace(/\s+/g, ' ').trim(); return x.length > n ? x.slice(0, n - 1) + '…' : x }

export async function testSelectors(source, proxy) {
  const c = source.config
  const results = {}
  // Keys that the scraper reads inside each item, and the item key they belong to.
  const WITHIN = { 'list.title': 'list.item', 'list.link': 'list.item', 'list.cover': 'list.item', 'chapters.title': 'chapters.item', 'chapters.link': 'chapters.item' }
  const describe = (el, key, attr, base) => {
    if (key === 'chapter.remove') {
      const cls = el.classList.length ? '.' + [...el.classList].join('.') : ''
      return `<${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${cls}> ${clip(el.textContent, 60)}`.trim()
    }
    if (attr) {
      const v = el.getAttribute(attr) || ''
      return /^(href|src|data-src)$/.test(attr) && v && !v.startsWith('javascript:') ? absolute(base, v) : clip(v)
    }
    if (key === 'chapter.content' && source.type === 'comic') {
      const img = el.tagName === 'IMG' ? el : el.querySelector('img')
      return img ? imageUrl(img, null, base) : '(no image)'
    }
    return clip(el.textContent, key === 'chapter.content' || key === 'novel.summary' ? 240 : 120)
  }
  const count = (doc, key) => {
    const { css, attr } = parseSel(c[key])
    // A bare '@attr' inside an item reads the item itself (e.g. chapters.link: '@href').
    if (!css && !(WITHIN[key] && attr)) { results[key] = { count: 0, values: [] }; return }
    const base = doc.finalUrl || source.baseUrl
    let els
    try {
      if (WITHIN[key]) {
        // Same as scraping: first match inside each item.
        const items = [...doc.querySelectorAll(parseSel(c[WITHIN[key]]).css)]
        els = items.map((it) => (css ? it.querySelector(css) : it)).filter(Boolean)
      } else if (key === 'chapter.remove') {
        // Only elements inside the chapter text are removed.
        const content = doc.querySelector(parseSel(c['chapter.content']).css)
        els = content ? [...content.querySelectorAll(css)] : []
      } else {
        els = [...doc.querySelectorAll(css)]
      }
    } catch {
      results[key] = { count: -1, values: [] }
      return
    }
    results[key] = { count: els.length, values: els.slice(0, MAX_SAMPLES).map((el) => describe(el, key, attr, base)) }
  }
  const listUrl = absolute(source.baseUrl, fill(c['list.url'], { page: 1 }))
  const listDoc = await fetchDoc(listUrl, proxy, loadOpts(source, 'list.item'))
  ;['list.item', 'list.title', 'list.link', 'list.cover', 'list.nextPage'].forEach((k) => count(listDoc, k))
  const first = listDoc.querySelector(parseSel(c['list.item']).css)
  const novelHref = first && pick(first, c['list.link'])
  if (novelHref) {
    const novelUrl = absolute(listUrl, novelHref)
    const novelDoc = await fetchDoc(novelUrl, proxy, loadOpts(source, c['chapters.item'] ? 'chapters.item' : 'novel.title'))
    ;['novel.title', 'novel.author', 'novel.cover', 'novel.status', 'novel.summary', 'novel.tags', 'chapters.item', 'chapters.title', 'chapters.link', 'chapters.nextPage'].forEach((k) => count(novelDoc, k))
    if (c['chapters.pageUrl']) {
      // Page 2 of the chapter list: how many chapters it adds.
      try {
        const p2 = await fetchDoc(chapterPageUrl(novelUrl, c['chapters.pageUrl'], 2), proxy, loadOpts(source, 'chapters.item'))
        const els = itemsOf(p2, parseSel(c['chapters.item']).css)
        results['chapters.pageUrl'] = { count: els.length, values: els.slice(0, MAX_SAMPLES).map((el) => describe(el, 'chapters.item', null, p2.finalUrl || novelUrl)) }
      } catch {
        results['chapters.pageUrl'] = { count: 0, values: [] }
      }
    }
    const ch = novelDoc.querySelector(parseSel(c['chapters.item']).css)
    const chHref = ch && pick(ch, c['chapters.link'])
    if (chHref) {
      const chDoc = await fetchDoc(absolute(novelUrl, chHref), proxy, loadOpts(source, 'chapter.content'))
      ;['chapter.title', 'chapter.content', 'chapter.remove', 'chapter.next'].forEach((k) => count(chDoc, k))
    }
  }
  return results
}
