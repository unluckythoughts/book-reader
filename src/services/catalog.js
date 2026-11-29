// Built-in catalog of sources and the selector-config schema.

export const SELECTOR_GROUPS = [
  { title: 'Novel list', where: 'browse pages', keys: ['list.url', 'list.item', 'list.title', 'list.link', 'list.cover', 'list.nextPage'] },
  { title: 'Search', where: 'search results', keys: ['search.url', 'search.item'] },
  { title: 'Novel page', where: 'details & chapter list', keys: ['novel.title', 'novel.author', 'novel.cover', 'novel.status', 'novel.summary', 'novel.tags', 'chapters.item', 'chapters.title', 'chapters.link', 'chapters.pageUrl', 'chapters.nextPage'] },
  { title: 'Chapter page', where: 'reading text', keys: ['chapter.title', 'chapter.content', 'chapter.remove', 'chapter.next'] }
]

export const DEFAULT_CONFIG = {
  'list.url': '/novels?sort=popular&page={page}',
  'list.item': '.novel-grid > article.card',
  'list.title': 'h3.card-title',
  'list.link': 'h3.card-title a@href',
  'list.cover': 'img.cover@data-src',
  'list.nextPage': 'nav.pager a[rel=next]@href',
  'search.url': '/search?q={query}&page={page}',
  'search.item': 'ul.results > li',
  'novel.title': 'h1.novel-title',
  'novel.author': '.meta .author a',
  'novel.cover': '.cover img@src',
  'novel.status': '.meta .status',
  'novel.summary': '.synopsis',
  'novel.tags': '.genres a, .tags a',
  'chapters.item': '#chapter-list li',
  'chapters.title': 'a',
  'chapters.link': 'a@href',
  'chapters.pageUrl': '',
  'chapters.nextPage': '',
  'chapter.title': 'h2.chapter-title',
  'chapter.content': '#chapter-content',
  'chapter.remove': 'script, .ad-slot, .share-bar',
  'chapter.next': 'a.next-chapter@href'
}

// The "From catalog" list is downloaded at runtime: see src/stores/catalog.js.

export const SOURCE_TYPES = { novel: 'Novel', comic: 'Comic (manga / manhwa)' }
// Tabs on the Sources and catalog screens.
export const TYPE_TABS = [{ id: 'novel', label: 'Novels' }, { id: 'comic', label: 'Comics' }]
export const typeOf = (s) => (s?.type === 'comic' ? 'comic' : 'novel')

export const LANGS = { EN: 'English', JA: 'Japanese', ES: 'Spanish', OTHER: 'Other' }

export const TILE_COLORS = ['#B4532A', '#2F4B7C', '#2F6B5E', '#6B3F7C', '#7C2F3A', '#6B4F2F', '#24566B', '#5A2F6B']
export const tileFor = (s) => TILE_COLORS[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % TILE_COLORS.length]

// Hints for optional keys that are empty by default (shown as the input placeholder).
export const SELECTOR_HINTS = {
  'chapters.pageUrl': 'optional, e.g. ?page={page}',
  'chapters.nextPage': 'optional, e.g. .pagination a.next@href'
}
