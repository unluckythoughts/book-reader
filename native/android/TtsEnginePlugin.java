package app.chapterly.reader;

import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginHandle;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.lang.reflect.Field;

/**
 * Reconnects the TextToSpeech plugin to the phone's speech engine.
 *
 * Android can stop the speech engine's process (the Google TTS app, say) while read aloud runs
 * in the background. The TextToSpeech plugin's connection to it then stays dead: every speak
 * fails with "This language is not supported." until the app restarts. restart() gives the
 * plugin a fresh connection instead.
 *
 *   restart() → resolves once the new engine is ready, rejects after 6 s
 */
@CapacitorPlugin(name = "TtsEngine")
public class TtsEnginePlugin extends Plugin {
    private final Handler main = new Handler(Looper.getMainLooper());

    @PluginMethod
    public void restart(PluginCall call) {
        PluginHandle handle = getBridge().getPlugin("TextToSpeech");
        if (handle == null) {
            call.reject("The TextToSpeech plugin is missing.");
            return;
        }
        Plugin tts = handle.getInstance();
        main.post(() -> {
            try {
                Field f = tts.getClass().getDeclaredField("implementation");
                f.setAccessible(true);
                Object old = f.get(tts);
                if (old != null) {
                    try { old.getClass().getMethod("onDestroy").invoke(old); } catch (Exception ignored) { /* already dead */ }
                }
                tts.load();
                waitReady(call, f, tts, 60);
            } catch (Exception e) {
                call.reject("Couldn't restart the speech engine: " + e.getMessage());
            }
        });
    }

    private void waitReady(PluginCall call, Field f, Plugin tts, int triesLeft) {
        try {
            Object impl = f.get(tts);
            if (impl != null && (boolean) impl.getClass().getMethod("isAvailable").invoke(impl)) {
                call.resolve();
                return;
            }
        } catch (Exception e) {
            call.reject("Couldn't restart the speech engine: " + e.getMessage());
            return;
        }
        if (triesLeft <= 0) {
            call.reject("The speech engine didn't start.");
            return;
        }
        main.postDelayed(() -> waitReady(call, f, tts, triesLeft - 1), 100);
    }
}
