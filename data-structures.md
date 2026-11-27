# Chapterly — Data Structures

All entities used by the app, derived from the
[Chapterly design canvas](https://claude.ai/artifact/R6QhtGS8rgEGKsQ44sqq4k).
Types are written in TypeScript notation for clarity; the app itself is plain JavaScript.

Conventions:

- `ID` is a string (`crypto.randomUUID()`; catalog entries use a stable slug).
- `ISODate` is an ISO-8601 string (`2026-11-28T21:42:00.000Z`).
- Percentages are stored as numbers `0–100`; fractions as `0–1`.

---

## 1. Overview

```
CatalogEntry ──(add)──▶ Source 1───* Novel 1───* Chapter 1───1 ChapterContent
                           │            │            │
                           │            │            └──* HistoryEntry
                           │            └──* TextRule (scope = "novel")
                           └── SelectorConfig
TextRule (scope = "all")      AppSettings ─┬─ ReaderSettings
AppLock                                    └─ TtsSettings
```

| Entity | Storage | Key |
| --- | --- | --- |
| `Source` | localStorage `chapterly.sources` | `id` |
| `Novel` | localStorage `chapterly.novels` | `id` |
| `Chapter` | localStorage `chapterly.chapters` (object keyed by `novelId` → `Chapter[]`) | `id` |
| `ChapterContent` | IndexedDB `chapterly` / store `content` (in-memory fallback when IndexedDB is unavailable) | `chapterId` |
| `HistoryEntry` | localStorage `chapterly.history` | `id` |
| `TextRule` | localStorage `chapterly.rules` | `id` |
| `AppSettings` | localStorage `chapterly.settings` | singleton |
| `AppLock` | localStorage `chapterly.lock` | singleton |

---

## 2. Sources

### 2.1 `SelectorConfig`

A map of selector keys to CSS selectors run on a source's HTML. Append `@attr` to read an
attribute instead of text (`a@href`, `img.cover@data-src`). URL templates may use `{page}`
and `{query}`.

```ts
interface SelectorConfig {
  // Novel list (browse pages)
  'list.url': string;        // '/novels?sort=popular&page={page}'
  'list.item': string;       // '.novel-grid > article.card'
  'list.title': string;      // 'h3.card-title'
  'list.link': string;       // 'h3.card-title a@href'
  'list.cover': string;      // 'img.cover@data-src'
  'list.nextPage': string;   // 'nav.pager a[rel=next]@href'
  // Search results
  'search.url': string;      // '/search?q={query}&page={page}'
  'search.item': string;     // 'ul.results > li'
  // Novel page (details + chapter list)
  'novel.title': string;
  'novel.author': string;
  'novel.cover': string;
  'novel.status': string;
  'novel.summary': string;
  'novel.tags': string;
  'chapters.item': string;   // '#chapter-list li'
  'chapters.title': string;  // 'a'
  'chapters.link': string;   // 'a@href'
  'chapters.pageUrl': string;  // optional: page n of the chapter list, e.g. '?page={page}' or an API returning { html }
  'chapters.nextPage': string; // optional: next page of the chapter list, e.g. '.pagination a.next@href'
  // Chapter page (reading text)
  'chapter.title': string;
  'chapter.content': string; // '#chapter-content'
  'chapter.remove': string;  // 'script, .ad-slot, .share-bar' — elements stripped before reading
  'chapter.next': string;    // 'a.next-chapter@href'
}

interface CustomSelector {   // "Add key" rows on the By URL form
  key: string;
  value: string;
}

type SelectorGroup = {       // UI grouping on the config form
  title: 'Novel list' | 'Search' | 'Novel page' | 'Chapter page';
  where: string;             // 'browse pages', 'search results', …
  keys: (keyof SelectorConfig)[];
};

interface SelectorTestResult {  // "Test selectors" output per key
  key: keyof SelectorConfig;
  count: number;             // matches found (or elements removed for chapter.remove)
  ok: boolean;               // false → "No match"
}
```

### 2.2 `CatalogEntry`

A ready-made source shipped with the app ("From catalog" tab).

```ts
interface CatalogEntry {
  id: string;                // 'quill'
  name: string;              // 'Quillpost'
  domain: string;            // 'quillpost.example'
  baseUrl: string;           // 'https://quillpost.example'
  lang: Language;
  letter: string;            // tile letter, 'Q'
  tile: string;              // tile colour, '#2F4B7C'
  version: number;           // config version, 3
  updatedAt: ISODate;
  config: SelectorConfig;
}

type Language = 'EN' | 'JA' | 'ES' | 'OTHER';
```

### 2.3 `Source`

A website the app reads from.

```ts
interface Source {
  id: ID;
  name: string;              // 'Ember Library'
  baseUrl: string;           // 'https://emberlibrary.example'
  lang: Language;
  letter: string;
  tile: string;
  origin: 'catalog' | 'url';
  catalogId?: string;        // set when origin = 'catalog'
  catalogVersion?: number;
  config: SelectorConfig;    // effective config (catalog config + overrides)
  overrides: Partial<SelectorConfig>; // keys the user edited; survive catalog updates
  custom: CustomSelector[];
  status: SourceStatus;
  listCachedAt?: ISODate;    // "list updated 5 min ago"
  totalNovels?: number;      // "2,418 novels"
  addedAt: ISODate;
  updatedAt: ISODate;
}

type SourceStatus = 'online' | 'slow' | 'offline' | 'error';
```

---

## 3. Novels and chapters

### 3.1 `Novel`

Exists for every novel seen in a source list; `inLibrary` marks the ones the user tracks.

```ts
interface Novel {
  id: ID;
  sourceId: ID;
  url: string;               // absolute novel page URL
  title: string;
  author: string;
  coverUrl?: string;
  coverColor: string;        // fallback generated cover, '#2F4B7C'
  status: 'Ongoing' | 'Completed' | 'Unknown';
  summary: string;           // paragraphs separated by a blank line (\n\n)
  tags: string[];
  chapterCount: number;
  sourceUpdatedAt?: ISODate; // "updated 2 h ago" on the source list
  inLibrary: boolean;
  addedAt?: ISODate;
  lastCheckedAt?: ISODate;   // last "check for new chapters"
  detailsVersion?: number;   // parser version the details were fetched with; older ones are re-fetched on open
  newCount: number;          // badge "3 new"
  chapterSortAsc: boolean;   // chapter list order on the novel page
  lastRead?: ReadingPosition;
}

interface ReadingPosition {
  chapterId: ID;
  pct: number;               // 0–100 within the chapter
  updatedAt: ISODate;
}

type LibraryFilter = 'all' | 'reading' | 'finished' | 'unread'; // chips on Library
// Derived: unread = 0 read; finished = read ≥ chapterCount; else reading.
```

### 3.2 `Chapter`

```ts
interface Chapter {
  id: ID;                    // `${novelId}:${num}`
  novelId: ID;
  num: number;               // 1-based order
  title: string;
  url: string;
  publishedAt?: ISODate;
  isNew: boolean;            // arrived since the last library visit
  downloaded: boolean;       // ChapterContent exists in IndexedDB
  read: boolean;
  readAt?: ISODate;
  pct: number;               // 0–100 scroll progress
}
```

### 3.3 `ChapterContent`

Original text as fetched. Text rules are applied at display time, so turning a rule off
brings the original back.

```ts
interface ChapterContent {
  chapterId: ID;
  title: string;
  paragraphs: string[];
  fetchedAt: ISODate;
  bytes: number;             // for the storage meter
}
```

---

## 4. Reader

### 4.1 `ReaderSettings` (text style)

```ts
interface ReaderSettings {
  theme: 'light' | 'sepia' | 'dark';
  fontSize: number;          // 13–30 px, default 18
  lineHeight: 1.4 | 1.6 | 1.8 | 2.0;
  font: 'literata' | 'lora' | 'inter' | 'atkinson';
  margin: 'narrow' | 'normal' | 'wide';   // 16 / 24 / 40 px
  align: 'left' | 'justify';
}
```

### 4.2 Reader runtime state (not persisted)

```ts
interface ReaderState {
  novelId: ID;
  loaded: ID[];              // chapters appended to the infinite scroll
  currentIndex: number;      // chapter in view
  pct: number;               // progress of the chapter in view
  sheet: 'none' | 'settings' | 'tts';
  rulesOn: boolean;          // quick toggle for this novel's rules
  blockedChapterId?: ID;     // offline and next chapter not downloaded
}

interface RenderedSentence { // a sentence span in the reader, tappable while TTS is open
  id: number;                // global index in the loaded chapters
  chapterId: ID;
  paraIndex: number;
  text: string;
}
```

### 4.3 Read aloud (TTS)

```ts
interface TtsSettings {
  voiceURI: string | null;   // null → system default
  rate: 0.75 | 1 | 1.25 | 1.5 | 2;
  pitch: 0.8 | 0.9 | 1 | 1.1 | 1.2; // shown as −2 … +2
  voiceAllLanguages: boolean; // voice list shows every language, not just the reader's
  highlight: 'indigo' | 'amber' | 'mint' | 'rose';
  minChars: number;          // 0–600, step 20, default 200: a chunk ends at the first ". " after this many characters
  breakAtParagraph: boolean; // default true: every paragraph starts a new chunk, even below minChars
  background: boolean;       // keep reading with the screen off
  followAlong: boolean;      // scroll to keep the spoken sentence in view
  sleepTimer: 'off' | 'endOfChapter' | 15 | 30 | 60; // minutes
}

interface TtsChunk {         // text actually sent to speechSynthesis
  chapterId: ID;
  sentenceIds: number[];     // sentences covered, for highlighting
  text: string;              // ≥ minChars (unless the paragraph or chapter ends first), ≤ 1000
}

interface TtsState {
  playing: boolean;
  chunkIndex: number;        // chunk being spoken and highlighted
  status: string;            // 'Reading aloud · part 4 of 31'
}
```

---

## 5. Text rules (Hide & replace)

```ts
interface TextRule {
  id: ID;
  label: string;             // 'Site watermark'
  scope: 'all' | 'novel';
  novelId?: ID;              // required when scope = 'novel'
  action: 'hide' | 'replace';
  type: 'text' | 'regex';
  find: string;              // plain text or regex source
  repl: string;              // used when action = 'replace'; regex supports $1, $2…
  caseSensitive: boolean;
  wholeWord: boolean;
  enabled: boolean;
  hits: number;              // matches counted while reading
  order: number;             // rules run top to bottom; 'all' rules before 'novel' rules
}

interface RulePreviewSegment { // editor preview
  text: string;
  kind: 'plain' | 'hidden' | 'inserted';
}
```

---

## 6. History and stats

```ts
interface HistoryEntry {
  id: ID;
  novelId: ID;
  chapterId: ID;
  mode: 'read' | 'listened';
  startedAt: ISODate;
  minutes: number;
  finished: boolean;
  pct: number;
}

type HistoryFilter = 'all' | 'read' | 'listened';

interface WeekStats {        // derived from HistoryEntry
  range: [ISODate, ISODate]; // Mon–Sun
  chapters: number;          // finished chapters
  readingMinutes: number;
  listeningMinutes: number;
  perDay: { label: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun'; chapters: number }[];
  streakDays: number;        // consecutive days with any entry, ending today
}
```

---

## 7. Settings

```ts
interface AppSettings {
  theme: 'system' | 'light' | 'dark';
  reader: ReaderSettings;
  tts: TtsSettings;
  keepAwake: boolean;        // Screen Wake Lock while reading
  volumeKeysScroll: boolean; // native only
  autoNext: boolean;         // infinite scroll into the next chapter
  resume: boolean;           // open where I left off
  markReadWhen: 'end' | '90' | 'open';  // ≥98% scrolled, ≥90%, or on open
  updateEveryHours: 0 | 1 | 6 | 12 | 24;
  wifiOnly: boolean;
  notifyNew: boolean;
  autoDownload: boolean;
  corsProxy: string;         // web build only: prefix for source requests
  backupAt?: ISODate;
}
```

---

## 8. App lock

```ts
interface AppLock {
  enabled: boolean;
  method: 'bioDevice' | 'bioPin' | 'pin'; // bio* = fingerprint/face (Android app, @capgo/capacitor-native-biometric); web: 'pin' only
  pinHash: string | null;    // SHA-256 hex of the 4-digit PIN
  delay: 'now' | '1m' | '5m' | '15m' | '1h';
  hideInSwitcher: boolean;   // blur cover / block screenshots
  lockOnBackground: boolean;
  showTitleOnLockScreen: boolean; // media notification / Now Playing
  lastHiddenAt?: number;     // epoch ms, used with delay
}

interface LockScreenState {  // runtime
  mode: 'bio' | 'pin' | 'setup' | 'confirm';
  entered: string;           // digits typed
  error: string;             // 'Wrong PIN. 4 attempts left.'
  attempts: number;
}
```

---

## 9. Backup

```ts
interface Backup {
  app: 'chapterly';
  version: 1;
  exportedAt: ISODate;
  sources: Source[];
  novels: Novel[];
  chapters: Chapter[];
  history: HistoryEntry[];
  rules: TextRule[];
  settings: AppSettings;     // AppLock is never exported
}
```

---

## 10. Connectivity

```ts
interface Connectivity {
  online: boolean;           // navigator.onLine + failed-fetch detection
  checking: boolean;         // 'Checking…' on Retry
}
```

Offline behaviour per screen: Library dims novels that aren't downloaded, Sources shows
every source as Offline, the source list falls back to the saved list, chapter lists
disable chapters that aren't downloaded, and the reader stops at the first chapter that
isn't downloaded.
