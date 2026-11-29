package app.chapterly.reader;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

// Replaces the MainActivity that `cap add android` generates, to register the app's own
// plugins (see .github/workflows/android-apk.yml).
public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(WebFetchPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
