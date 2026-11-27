// One-time cleanup of the demo data earlier versions seeded on first launch.
// Demo records use fixed ids and the reserved ".example" domain, so real data is never touched.
import { allContent, deleteContent } from './idb.js'

const DEMO_SOURCE_IDS = new Set(['ember', 'quill', 'open', 'hik'])
// Catalog entries earlier versions offered (all on made-up .example sites).
const DEMO_CATALOG_IDS = new Set(['quill', 'lark', 'hik', 'pag', 'mun'])
const DEMO_NOVEL_IDS = new Set(['lantern', 'ashes', 'engine', 'kesh', 'saltmarsh', 'doors', 'tidewright', 'orrin', 'clockmaker'])
const DEMO_HISTORY_IDS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7'])

export const isDemoSource = (s) => /\.example$/.test(s.baseUrl || '') && (DEMO_SOURCE_IDS.has(s.id) || DEMO_CATALOG_IDS.has(s.catalogId))
export const isDemoNovel = (n) => DEMO_NOVEL_IDS.has(n.id) && DEMO_SOURCE_IDS.has(n.sourceId)
export const isDemoHistory = (h) => DEMO_HISTORY_IDS.has(h.id) || DEMO_NOVEL_IDS.has(h.novelId)
export const isDemoChapterId = (id) => DEMO_NOVEL_IDS.has(String(id).split(':')[0])

/** Delete demo chapter text from IndexedDB. Returns how many entries were removed. */
export async function purgeDemoContent() {
  const all = await allContent()
  const ids = all.map((c) => c.chapterId).filter(isDemoChapterId)
  for (const id of ids) await deleteContent(id)
  return ids.length
}
