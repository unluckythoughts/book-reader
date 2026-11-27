// Fingerprint / face unlock in the Android app, through the @capgo/capacitor-native-biometric
// plugin (installed by the APK workflow). In a browser there is no plugin: biometrics are
// reported unavailable and the app lock uses the Chapterly PIN only.

export const BIO_PIN = 'bioPin' // biometrics, then the Chapterly PIN pad
export const BIO_DEVICE = 'bioDevice' // biometrics or the phone's own PIN / pattern / password

// Plugin enum values (BiometryType).
const TYPE = { FINGERPRINT: 3, FACE: 4, IRIS: 5, MULTIPLE: 6, DEVICE_CREDENTIAL: 7, TOUCH_ID: 1, FACE_ID: 2 }

function plugin() {
  const cap = typeof window !== 'undefined' && window.Capacitor
  if (!cap?.isNativePlatform?.() || !cap.nativePromise) return null
  if (cap.isPluginAvailable && !cap.isPluginAvailable('NativeBiometric')) return null
  return (method, opts = {}) => cap.nativePromise('NativeBiometric', method, opts)
}

/** Word for what the phone offers, used in labels ("fingerprint", "face", …). */
function kindOf(type) {
  if (type === TYPE.FINGERPRINT || type === TYPE.TOUCH_ID) return 'fingerprint'
  if (type === TYPE.FACE || type === TYPE.FACE_ID) return 'face'
  if (type === TYPE.IRIS) return 'iris'
  return 'biometrics'
}

export const biometrics = {
  native: !!plugin(),

  /** { available, deviceSecure, kind }: available = a fingerprint/face is enrolled and usable. */
  async check() {
    const call = plugin()
    if (!call) return { available: false, deviceSecure: false, kind: 'biometrics' }
    try {
      const r = await call('isAvailable', { useFallback: false, preferMultipleBiometryType: true })
      return { available: !!r?.isAvailable, deviceSecure: !!r?.deviceIsSecure, kind: kindOf(r?.biometryType) }
    } catch {
      return { available: false, deviceSecure: false, kind: 'biometrics' }
    }
  },

  /** Show the system prompt. Resolves true when the user authenticated, false otherwise. */
  async verify(method) {
    const call = plugin()
    if (!call) return false
    const opts = {
      title: 'Unlock Chapterly',
      subtitle: method === BIO_DEVICE ? 'Use your fingerprint, face or screen lock' : 'Use your fingerprint or face',
      maxAttempts: 5
    }
    // Every enrolled biometric (fingerprint and face, strong or weak) is allowed. With the
    // device-passcode method the prompt also offers the phone's PIN / pattern / password
    // (Android then shows no cancel button); otherwise its button goes back to the PIN pad.
    if (method === BIO_DEVICE) opts.allowedBiometryTypes = [TYPE.MULTIPLE, TYPE.DEVICE_CREDENTIAL]
    else opts.negativeButtonText = 'Use PIN'
    try {
      await call('verifyIdentity', opts)
      return true
    } catch {
      return false
    }
  }
}
