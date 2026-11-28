# Chapterly

A web novel reader. You add websites as **sources**, browse their novels, keep the ones you
follow in your **library**, and read chapters in a reader that scrolls straight into the
next chapter. The reader has text settings, **read aloud** (text-to-speech), **hide &
replace** rules, offline downloads and an optional **app lock**.

The app is built from the [Chapterly design canvas](https://claude.ai/artifact/R6QhtGS8rgEGKsQ44sqq4k).
Every entity is documented in [data-structures.md](data-structures.md).

## Tech stack

| Part | Choice |
| --- | --- |
| Framework | [Vue 3](https://vuejs.org/) (`<script setup>`) |
| Templates | [Pug](https://pugjs.org/) (`<template lang="pug">`) |
| Styles | [Less](https://lesscss.org/). Tokens and mixins live in `src/styles/vars.less`, which is imported into every component automatically |
| State | [Pinia](https://pinia.vuejs.org/), saved to `localStorage` |
| Chapter text | IndexedDB, with an in-memory fallback |
| Routing | Vue Router with hash history, so it runs on any static host |
| Build | [Vite](https://vitejs.dev/) |

## Getting started

You need Node 18 or newer.

```sh
make install      # npm install
make dev          # dev server at http://localhost:5173
make build        # production build in dist/
make preview      # build, then serve dist/
make clean        # remove dist/
make reset        # remove dist/ and node_modules/
```

Run `make` on its own to list these commands. `dev` and `preview` take a port, for example
`make dev PORT=3000`. `dev`, `build` and `preview` run `npm install` first if dependencies
are missing or `package.json` has changed. The npm scripts (`npm run dev`, `npm run build`,
`npm run preview`) still work.

The app starts empty. Add a source from the **Sources** tab, browse its novels and add them
to your library. New installs get three starter hide & replace rules (site watermark,
translator notes, long dot runs).

Earlier versions loaded demo sources, novels, chapters and history on first launch. That
data is removed automatically the next time the app starts, from both `localStorage` and
IndexedDB.

## Features

| Screen | Route | What it does |
| --- | --- | --- |
| Library | `#/` | Continue-reading card, weekly stats, filter chips (All / Reading / Finished / Not started), "N new" badges, check for new chapters, theme toggle |
| Sources | `#/sources` | Your sources and their status, search across all sources |
| Add source | `#/sources/add` | Add **by URL** with a full CSS-selector config, as a form or as JSON text, including Test selectors and custom keys. **From catalog** adds a ready-made source in one tap, from the downloaded source catalog |
| Edit source | `#/sources/:id/edit` | Override catalog selectors, reset to the catalog version, remove the source |
| Source list | `#/sources/:id` | Latest / Completed tabs, search, "In library" badges, saved list when offline |
| Novel | `#/novel/:id` | Details and tags, Continue button, add to or remove from library, download all, chapter list showing read / new / downloaded, sort, mark as read |
| Reader | `#/read/:novelId/:chapterId` | Scrolls into the next chapter, saves and restores your place, text settings (size, font, spacing, margins, alignment, light / sepia / dark), rules toggle, read aloud |
| History | `#/history` | Weekly chart and totals, Read / Listened filter, entries grouped by day |
| Settings | `#/settings` | Theme, reading options, read-aloud chunking, update checks, storage, CORS proxy, backup and restore |
| Hide & replace | `#/settings/rules`, `#/novel/:id/rules` | Plain-text or regex rules for all novels or a single novel, with a live preview |
| App lock | `#/settings/lock` | 4-digit PIN, auto-lock delay, App Switcher cover, title on the lock screen |

### Read aloud

Read aloud uses the browser's Web Speech API; in the Android app it uses Android's own
text-to-speech engine instead, because Android's WebView has no working speech API. Chapter text is split into sentences, and the
sentences are grouped into chunks: a chunk collects at least *Min characters per chunk*
(Settings → Read aloud), then ends at the first sentence that finishes with ". ". Sentences
ending in "!" or "?" don't end a chunk. Every paragraph also starts a new chunk, even below
the minimum; turn off *Break at end of paragraph* to let chunks run across paragraphs. The chapter is split into chunks before reading starts, and
the highlight, Prev / Next and tap-to-play all move one chunk at a time.
Text that goes 1,000 characters without a ". " is cut at a word boundary.

While it plays:

- the chunk being spoken is highlighted and the page scrolls to keep it in view;
- the next chapter loads automatically and reading carries on into it (unless the sleep timer
  is set to *End of chapter*);
- the lock-screen / notification player and headset buttons control it: the Media Session API
  in browsers, the `@jofr/capacitor-media-session` plugin in the Android app (which also runs a
  foreground service so reading continues with the screen off);
- it keeps going after you leave the reader: a small player appears at the bottom of the other
  screens, and tapping it returns to the spoken sentence.

To start from a particular sentence, open the read-aloud sheet and tap the sentence.

Pick a voice and pitch in Settings → Read aloud, or under **Voice & pitch** in the read-aloud
panel. **Play sample** lets you hear a voice first. The list shows voices for your language
(tick **All languages** for the rest). Voices marked "online" need internet and usually sound
more natural. On Android, **Get more voices** opens the system screen for downloading voices.

### Sources and selectors

Each source is described by CSS selectors that run on its HTML (see `SelectorConfig` in
[data-structures.md](data-structures.md)). Add `@attr` to a selector to read an attribute
instead of text, for example `a@href`. URL templates can use `{page}` and `{query}`.

Selectors also accept negative positions, which count from the end: `:nth-child(-1)` is
the last child and `:nth-child(-2)` the last but one (the same as `:nth-last-child(2)`).
`:nth-of-type(-N)` works the same way.

`chapter.content` can match one element or many. One match (`#article`) is split into
paragraphs by its `<p>` tags or line breaks. Several matches (`#article p`) become one
paragraph each, in page order. Changing a source's selectors deletes its downloaded
chapters, so they're fetched again with the new selectors.

Browsers don't let a web page read other websites directly (CORS), so source pages go
through a proxy:

- **`make dev` and `make preview`** include a built-in proxy at `/__proxy?url=…`
  ([proxy-plugin.js](proxy-plugin.js)). The app finds and uses it automatically. It fetches
  pages with the `curl` command when it's installed, because some sites (Cloudflare) reject
  Node's own HTTP client; without `curl` it falls back to Node's `fetch`. It refuses local
  and private addresses. It's meant for your own machine: don't run the server with `--host`
  on a network you don't trust, because anyone who can reach it could use it to fetch pages.
- **On a static host** (just the `dist/` folder) there's no built-in proxy. Set **Settings →
  Library & downloads → CORS proxy** to a proxy that takes the target URL as a suffix, for
  example `https://your-proxy.example/?url=`. Use only a proxy you run or trust, because it
  sees every page you read.

If a novel's chapter list is split across pages, there are two optional keys:

- `chapters.pageUrl`: a URL for page *n* of the list, with `{page}`. A value starting with `?`
  or `&` is added to the novel's URL (for example `?page={page}`); `{novelUrl}` inserts it
  anywhere. The app requests pages 2, 3, … until the site's page count (`totalPage` in a JSON
  reply) is reached, a page adds no new chapters, or 100 pages. It also works with APIs that
  reply with JSON holding the list as HTML in an `html` field: the item selector is tried on
  that HTML, and its top-level elements are used if nothing matches. freewebnovel.com uses
  `?ajax=chapters&page={page}&pageSize=40`.
- `chapters.nextPage`: a "next page" link to follow instead, for example
  `.pagination a.next@href`. It's used only when `chapters.pageUrl` is empty.

Saving a source with changed chapter-list keys refreshes the chapter lists of its novels in
your library; reading progress is kept.

With `chapters.nextPage`, the app follows the link page by page and joins the lists, skipping
repeated chapters. It stops when there's no next link, when a page repeats or adds no new
chapters, or after 100 pages.

Some sites list only part of a novel's chapters. When the reader reaches the end of the
list, it follows the last chapter's `chapter.next` link to keep going.

### Editing a source as JSON

On **Add source → By URL** and **Edit source**, switch from **Form** to **JSON** to copy,
paste or edit the whole source as text. It's checked as you type:

- broken JSON (a missing comma, a trailing comma, an unclosed bracket) is reported with its
  line and column, and the line is marked in the margin;
- the fields are checked too: required `name` and `baseUrl`, allowed `lang` values, unknown
  fields or selector keys, invalid CSS selectors, and the shape of `custom`.

Click an error to jump to its line. You can't save, test or switch back to the form until
the JSON is valid. **Format** re-indents it, **Paste** replaces it with the clipboard, and
**Import** loads a `.json` file. Selector keys left out of `config` use the defaults.

### Source catalog

**Add source → From catalog** lists ready-made sources from a JSON file, by default
[catalogue.json](https://raw.githubusercontent.com/unluckythoughts/chapterly/refs/heads/main/catalogue/catalogue.json)
in the `unluckythoughts/chapterly` repo. Change it in **Settings → Library & downloads → Source
catalog**. The file holds a `sources` list, each entry in the same shape as a source's JSON:

```json
{ "sources": [ { "name": "…", "baseUrl": "https://…", "lang": "EN", "config": { … }, "custom": [] } ] }
```

- The app downloads it when it starts and when you open the catalog (at most every 5 minutes;
  **Update** forces it), and keeps a copy for offline use. Entries that fail the same checks as
  the JSON editor are skipped and listed.
- Each entry's ID is its site's domain, and its version is a hash of its config. A site you
  already have, even one added by URL, shows as **Added**. To remove a source, use **Edit
  source → Remove source**.
- When an entry changes, sources added from it take the new config, except keys you edited.
  **Reset to catalog version** in Edit source drops your edits.

Ready-made configs live in [sources/](sources/). Load one with **Add source → By URL →
JSON → Import**, then **Save source**:

| File | Site |
| --- | --- |
| [sources/freewebnovel.json](sources/freewebnovel.json) | freewebnovel.com (full chapter list through its chapter-list API) |

### Offline

Downloaded chapters are stored in IndexedDB. When you're offline:

- every screen shows an offline banner;
- chapters that aren't downloaded are disabled;
- the reader stops at the first chapter that isn't downloaded.

If the browser doesn't provide IndexedDB (some private modes), downloads are kept in memory
and are lost when the tab closes.

### App lock

The PIN is stored on the device only, as a SHA-256 hash in `localStorage`. Face ID and
fingerprint unlock need a native app wrapper, so the web build can only unlock with the PIN.
The lock hides the screen but doesn't encrypt anything: data in browser storage stays
unencrypted.

## Android APK

The [Build apk](.github/workflows/android-apk.yml) workflow builds a debug APK when you run it
(**Actions → Build apk → Run workflow**). Each run is titled `Build apk @ <commit SHA>`.
Download the APK from the run's **Artifacts** section: the artifact and the file are named
after the first 8 characters of the commit SHA (for example `953a1762.apk`), kept for 30 days.

The repo has no `android/` folder. Each run wraps the built web app with
[Capacitor](https://capacitorjs.com/) 8, generates the Android project and builds it with
Gradle (Java 21). `CapacitorHttp` is turned on, so the app's requests go through Android's
HTTP client instead of the browser's. The CORS block doesn't apply there, so sources work in
the APK without a proxy.

The APK is debug-signed: it installs on a phone once you allow installing unknown apps, but
it can't be published to Google Play. The generated `android/` folder and
`capacitor.config.json` are git-ignored if you run the same steps locally.

## Project structure

```
src/
  main.js, App.vue, router.js
  styles/        vars.less (tokens, mixins), base.less (themes, shared classes)
  services/      storage, idb, scraper, textRules, tts, catalog, purgeDemo
  stores/        settings, library, rules, history, lock, connectivity (Pinia)
  components/    AppIcon, BottomNav, BookCover, OfflineBanner, ToggleRow, SegmentedControl, LockScreen
  views/         one view per screen (see the table above)
sources/             ready-made source configs (Import JSON)
proxy-plugin.js      built-in proxy for the dev and preview servers
.github/workflows/   android-apk.yml: builds the Android APK
data-structures.md   entity reference
```

## Data and privacy

All data stays in your browser. Settings, library and progress are in `localStorage`, and
chapter text is in IndexedDB. **Settings → Data → Back up** downloads a JSON file (the
`Backup` type in data-structures.md). The backup leaves out chapter text and the app-lock
PIN.
