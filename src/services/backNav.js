// Back navigation: the in-app back arrows and the Android back button / gesture.
//
// Android (Capacitor App plugin): back first closes an open sheet or menu, then goes back
// through the app's own history, then up to the Library, and only exits the app from there.
// In a browser there is no plugin; the browser's own back button keeps its usual behaviour.
import router from '@/router'

const HOME = '/'
const handlers = [] // overlay closers, newest last; each returns true when it handled the back press

/** Let an open sheet / menu claim the back press. Returns a function that removes the handler. */
export function addBackHandler(fn) {
  handlers.push(fn)
  return () => { const i = handlers.indexOf(fn); if (i >= 0) handlers.splice(i, 1) }
}

/**
 * Go "up" to `to`. When the previous history entry is that page, step back to it instead of
 * pushing it again, so back arrows don't pile up entries the back gesture then walks through.
 */
export function goUp(to) {
  const target = router.resolve(to).fullPath
  if (window.history.state?.back === target) router.back()
  else router.replace(target)
}

function appPlugin() {
  const cap = window.Capacitor
  if (!cap?.isNativePlatform?.()) return null
  return cap.Plugins?.App || cap.registerPlugin?.('App') || null
}

function onBack() {
  for (let i = handlers.length - 1; i >= 0; i--) if (handlers[i]()) return
  if (window.history.state?.back) router.back()
  else if (router.currentRoute.value.path !== HOME) router.replace(HOME)
  else appPlugin()?.exitApp?.()
}

/** Take over the Android back button. Call once at startup; does nothing outside the app. */
export function initBackButton() {
  const app = appPlugin()
  if (!app?.addListener) return
  try {
    const p = app.addListener('backButton', onBack)
    p?.catch?.(() => {})
  } catch { /* plugin missing: Android's default back behaviour stays */ }
}
