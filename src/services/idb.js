// Minimal IndexedDB wrapper for ChapterContent (keyed by chapterId).
// Falls back to an in-memory map when IndexedDB is missing or doesn't answer
// (some private modes and locked-down browsers), so reading never hangs.
const DB = 'chapterly'
const STORE = 'content'
const OPEN_TIMEOUT = 2500
const memory = new Map()
let dbp

function open() {
  if (!dbp) {
    dbp = new Promise((resolve) => {
      const fail = () => resolve(null)
      const timer = setTimeout(fail, OPEN_TIMEOUT)
      try {
        const req = indexedDB.open(DB, 1)
        req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'chapterId' })
        req.onsuccess = () => { clearTimeout(timer); resolve(req.result) }
        req.onerror = () => { clearTimeout(timer); fail() }
        req.onblocked = () => { clearTimeout(timer); fail() }
      } catch {
        clearTimeout(timer)
        fail()
      }
    })
  }
  return dbp
}

export const persistent = async () => !!(await open())

async function tx(mode, fn, fallback) {
  const db = await open()
  if (!db) return fallback()
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode)
    const req = fn(t.objectStore(STORE))
    t.oncomplete = () => resolve(req && req.result)
    t.onerror = () => reject(t.error)
  })
}

export const getContent = (chapterId) => tx('readonly', (s) => s.get(chapterId), () => memory.get(chapterId)).catch(() => undefined)
export const putContent = (content) => tx('readwrite', (s) => s.put(content), () => void memory.set(content.chapterId, content))
export const deleteContent = (chapterId) => tx('readwrite', (s) => s.delete(chapterId), () => void memory.delete(chapterId))
export const clearContent = () => tx('readwrite', (s) => s.clear(), () => memory.clear())
export const allContent = () => tx('readonly', (s) => s.getAll(), () => [...memory.values()]).catch(() => [])
