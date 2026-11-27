// Status bar / gesture bar look in the Android app (Capacitor SystemBars plugin).
// In a browser (or iOS web) there is no plugin and this does nothing.

/** dark = true → dark bar background with light icons. */
export function setBarsDark(dark) {
  const cap = window.Capacitor
  if (!cap?.isNativePlatform?.()) return
  const opts = { style: dark ? 'DARK' : 'LIGHT' }
  try {
    const plugin = cap.Plugins?.SystemBars
    const p = plugin?.setStyle ? plugin.setStyle(opts) : cap.nativePromise?.('SystemBars', 'setStyle', opts)
    p?.catch?.(() => {})
  } catch { /* plugin missing: keep the system default */ }
}

/** Colour behind the status bar and gesture bar (the app container's background). */
export function setChromeBg(color) {
  if (color) document.documentElement.style.setProperty('--chrome-bg', color)
  else document.documentElement.style.removeProperty('--chrome-bg')
}
