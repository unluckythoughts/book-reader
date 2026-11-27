// localStorage helpers — every read/write is guarded so private mode never breaks the app.
const PREFIX = 'chapterly.'

export function load(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    return raw == null ? fallback : JSON.parse(raw)
  } catch {
    return fallback
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value))
  } catch (e) {
    console.warn('Could not save', key, e)
  }
}

export function remove(key) {
  try { localStorage.removeItem(PREFIX + key) } catch { /* ignore */ }
}

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2))
export const nowIso = () => new Date().toISOString()
