// In-app browser fetches (Android app only), for sites behind a Cloudflare check.
//
// Plain requests to such sites get the "Just a moment…" challenge page. The native WebFetch
// plugin (native/android/WebFetchPlugin.java) loads the page in a hidden WebView instead: being
// a real browser, it runs the site's automatic check, then hands back the page's HTML. When the
// check needs a person (a checkbox or puzzle), the WebView is shown so the user completes it.

const HOSTS_KEY = 'chapterly.browserHosts'

function cap() {
  const c = typeof window !== 'undefined' && window.Capacitor
  return c?.isNativePlatform?.() ? c : null
}

export const webFetchAvailable = () => !!cap()?.isPluginAvailable?.('WebFetch')

/** Does this response look like a Cloudflare challenge page? */
export function isChallenge(status, text) {
  if (status !== 403 && status !== 503 && status !== 429) return false
  return /<title>\s*(Just a moment|Attention Required)|window\._cf_chl_opt|cf-browser-verification|\/cdn-cgi\/challenge-platform\/h\//i.test(text.slice(0, 20000))
}

// Hosts known to need the in-app browser: they skip the plain request (remembered across starts).
const hosts = new Set((() => { try { return JSON.parse(localStorage.getItem(HOSTS_KEY)) || [] } catch { return [] } })())
export const needsBrowser = (host) => hosts.has(host)
export function rememberHost(host) {
  if (hosts.has(host)) return
  hosts.add(host)
  try { localStorage.setItem(HOSTS_KEY, JSON.stringify([...hosts])) } catch { /* not saved */ }
}

// One "complete the check" screen per host at a time; after the user closes it, don't pop it
// up again for that host for a while (background loads would otherwise keep reopening it).
const verifying = new Map()
const declinedAt = new Map()
const DECLINE_PAUSE = 60e3

function verify(host, url) {
  if (Date.now() - (declinedAt.get(host) || 0) < DECLINE_PAUSE) return Promise.resolve(false)
  if (!verifying.has(host)) {
    const p = cap().nativePromise('WebFetch', 'show', { url })
      .then((r) => { if (!r?.cleared) declinedAt.set(host, Date.now()); return !!r?.cleared })
      .finally(() => verifying.delete(host))
    verifying.set(host, p)
  }
  return verifying.get(host)
}

/**
 * GET through the in-app browser, normalised like a fetch: { status, text, type, finalUrl }.
 * waitFor: CSS selector of an element that the page's scripts add (pages drawn after loading).
 */
export async function browserGet(url, { waitFor = '' } = {}) {
  const host = new URL(url).host
  const load = () => cap().nativePromise('WebFetch', 'fetch', { url, waitFor })
  let r
  try {
    r = await load()
  } catch (e) {
    if (e?.code !== 'CHALLENGE') throw new Error(`Couldn’t load ${host} in the in-app browser: ${e?.message || e}`)
    if (!(await verify(host, url))) throw new Error(`${host} wants you to complete its check first. Try again to open it`)
    r = await load()
  }
  return { status: r.status, text: r.text || '', type: r.contentType || '', finalUrl: r.url || url, retryAfter: null }
}
