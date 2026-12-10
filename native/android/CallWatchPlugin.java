package app.chapterly.reader;

import android.content.Context;
import android.media.AudioManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Tells the web app when a call starts and ends, so read aloud can pause for it.
 *
 * Watches the phone's audio mode, which leaves MODE_NORMAL while a call rings or is on: phone
 * calls and VoIP calls (WhatsApp and the like) alike. No permission is needed for this, unlike
 * the phone call state.
 *
 *   getState() → { inCall, mode }
 *   event "change" → { inCall, mode }, sent when inCall changes
 */
@CapacitorPlugin(name = "CallWatch")
public class CallWatchPlugin extends Plugin {
    private AudioManager audio;
    private final Handler main = new Handler(Looper.getMainLooper());
    private boolean inCall = false;
    private Object modeListener;
    // Before Android 12 there's no mode change listener: check every second instead.
    private final Runnable poll = new Runnable() {
        @Override
        public void run() {
            check();
            main.postDelayed(this, 1000);
        }
    };

    @Override
    public void load() {
        audio = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        if (audio == null) return;
        inCall = isCall(audio.getMode());
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            AudioManager.OnModeChangedListener l = (mode) -> main.post(this::check);
            audio.addOnModeChangedListener(getContext().getMainExecutor(), l);
            modeListener = l;
        } else {
            main.postDelayed(poll, 1000);
        }
    }

    @Override
    protected void handleOnDestroy() {
        main.removeCallbacks(poll);
        if (audio != null && modeListener != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            audio.removeOnModeChangedListener((AudioManager.OnModeChangedListener) modeListener);
        }
    }

    private static boolean isCall(int mode) {
        return mode != AudioManager.MODE_NORMAL && mode != AudioManager.MODE_INVALID && mode != AudioManager.MODE_CURRENT;
    }

    private void check() {
        if (audio == null) return;
        int mode = audio.getMode();
        boolean now = isCall(mode);
        if (now == inCall) return;
        inCall = now;
        notifyListeners("change", state(mode));
    }

    private JSObject state(int mode) {
        JSObject ret = new JSObject();
        ret.put("inCall", inCall);
        ret.put("mode", mode);
        return ret;
    }

    @PluginMethod
    public void getState(PluginCall call) {
        call.resolve(state(audio != null ? audio.getMode() : AudioManager.MODE_NORMAL));
    }
}
