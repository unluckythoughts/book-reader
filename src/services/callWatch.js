// Calls starting and ending (Android app only), so read aloud can pause for them.
//
// The native CallWatch plugin (native/android/CallWatchPlugin.java) watches the phone's audio
// mode, which changes for phone calls and VoIP calls (WhatsApp and the like). In a browser
// this does nothing.

const PLUGIN = 'CallWatch'

/** Call fn({ inCall }) whenever a call starts or ends. */
export function onCallChange(fn) {
  const cap = typeof window !== 'undefined' && window.Capacitor
  if (!cap?.isNativePlatform?.() || !cap.nativeCallback || !cap.isPluginAvailable?.(PLUGIN)) return
  try {
    cap.nativeCallback(PLUGIN, 'addListener', { eventName: 'change' }, (data, err) => { if (!err && data) fn({ inCall: !!data.inCall }) })
  } catch { /* no plugin: calls are left to the system */ }
}
