// Phone media controls for read aloud: the lock screen / notification player and headset buttons.
//
// Android app: the MediaSession plugin (@jofr/capacitor-media-session), because the Android WebView
// has no Media Session API. While a session is open the plugin also runs a foreground service, so
// Android keeps the app awake and reading with the screen off or another app in front.
// Browsers: the Media Session Web API.
//
// Both: a silent, looping <audio> plays while speech plays. Speech comes from the TTS engine (on
// Android, from the engine's own process), so without it the system doesn't count this app as
// playing audio: browsers show no media controls, and Android sends headset buttons to whichever
// app played audio last.

const PLUGIN = 'MediaSession'
const ACTIONS = ['play', 'pause', 'previoustrack', 'nexttrack', 'stop']

function nativeCap() {
  const cap = typeof window !== 'undefined' && window.Capacitor
  if (!cap?.isNativePlatform?.() || !cap.nativePromise) return null
  if (cap.isPluginAvailable && !cap.isPluginAvailable(PLUGIN)) return null
  return cap
}
const webSession = () => typeof navigator !== 'undefined' && 'mediaSession' in navigator && !nativeCap()

// ---------- silent audio ----------
let audio = null
/** 10 s of silence as an 8 kHz, 8-bit mono WAV (Chrome skips media controls for clips under 5 s). */
function silentWavUrl() {
  const rate = 8000
  const n = rate * 10
  const buf = new ArrayBuffer(44 + n)
  const v = new DataView(buf)
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVE')
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true)
  str(36, 'data'); v.setUint32(40, n, true)
  new Uint8Array(buf, 44).fill(128) // 8-bit PCM is unsigned: 128 is silence
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }))
}
function keepAudio(on) {
  try {
    if (on) {
      if (!audio) { audio = new Audio(silentWavUrl()); audio.loop = true }
      audio.play()?.catch?.(() => {})
    } else audio?.pause()
  } catch { /* no audio element: controls may not show in a browser, speech still works */ }
}

// ---------- session ----------
let handlers = {}
let registered = false

/** Set what play / pause / previous / next / stop do. Handlers are { play, pause, previoustrack, nexttrack, stop }. */
export function setMediaHandlers(next) {
  handlers = next
  if (registered) return
  registered = true
  const cap = nativeCap()
  if (cap) {
    // Callback calls stay open on the native side; each button press resolves one.
    for (const a of ACTIONS) {
      try { cap.nativeCallback(PLUGIN, 'setActionHandler', { action: a }, (_data, err) => { if (!err) handlers[a]?.() }) } catch { /* old plugin */ }
    }
  } else if (webSession()) {
    for (const a of ACTIONS) {
      try { navigator.mediaSession.setActionHandler(a, () => handlers[a]?.()) } catch { /* action not supported */ }
    }
  }
}

let lastMeta = ''
/** Title / artist shown on the lock screen and in the notification. */
export function setMediaMetadata({ title = '', artist = '', album = '' }) {
  const key = [title, artist, album].join('\n')
  if (key === lastMeta) return
  lastMeta = key
  const cap = nativeCap()
  if (cap) cap.nativePromise(PLUGIN, 'setMetadata', { title, artist, album, artwork: [] }).catch(() => {})
  else if (webSession() && window.MediaMetadata) navigator.mediaSession.metadata = new window.MediaMetadata({ title, artist, album })
}

/** 'playing' and 'paused' show the controls; 'none' removes them. */
export function setMediaState(state) {
  keepAudio(state === 'playing')
  const cap = nativeCap()
  if (cap) cap.nativePromise(PLUGIN, 'setPlaybackState', { playbackState: state }).catch(() => {})
  else if (webSession()) {
    navigator.mediaSession.playbackState = state
    if (state === 'none') navigator.mediaSession.metadata = null
  }
  if (state === 'none') lastMeta = ''
}
