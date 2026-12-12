package app.chapterly.reader;

import android.os.Build;
import android.os.Bundle;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

// Replaces the MainActivity that `cap add android` generates, to register the app's own
// plugins (see .github/workflows/android-apk.yml).
public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(WebFetchPlugin.class);
        registerPlugin(CallWatchPlugin.class);
        registerPlugin(TtsEnginePlugin.class);
        super.onCreate(savedInstanceState);
        // Read aloud runs from the web app: each finished part tells the page to speak the next.
        // By default Android lowers the WebView renderer's priority once the app is out of sight,
        // and after a while freezes or kills it even though the media service keeps the app
        // itself alive, so reading stopped some minutes after switching apps. Keep the
        // renderer as important as the app while it is in the background too.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WebView webView = getBridge().getWebView();
            if (webView != null) webView.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        }
    }
}
