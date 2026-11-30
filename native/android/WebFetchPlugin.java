package app.chapterly.reader;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayDeque;
import org.json.JSONObject;
import org.json.JSONTokener;

/**
 * Loads pages in an in-app browser (a WebView) and returns their HTML, for sites behind a
 * Cloudflare check that plain HTTP requests can't pass.
 *
 *   fetch({ url, waitFor?, timeout? }) → { status, url, contentType, text }
 *     Loads the page in a hidden WebView. A real browser runs the site's automatic check by
 *     itself; once the real page has loaded, its HTML (after scripts ran) is returned. waitFor
 *     (a CSS selector) waits for pages that scripts draw after loading; if it never appears,
 *     the page is returned as it is when the time runs out.
 *     Rejects with code CHALLENGE when the check needs the user (a checkbox or puzzle).
 *   show({ url }) → { cleared }
 *     Shows the WebView full screen so the user can complete the check. Resolves cleared=true
 *     as soon as the real page loads, or cleared=false when the user closes it.
 *
 * One page at a time: calls are queued. The WebView shares cookies with the app, so a passed
 * check carries over to the following fetches.
 */
@CapacitorPlugin(name = "WebFetch")
public class WebFetchPlugin extends Plugin {
    // Is the current document a Cloudflare challenge, has it finished loading, and (for pages
    // drawn by scripts) is the awaited element there yet? %s = the waitFor selector as a JS string.
    private static final String PROBE =
        "(function(){var d=document,t=(d.title||'').trim(),w=%s,f=true;try{f=!w||!!d.querySelector(w)}catch(e){}" +
        "return JSON.stringify({ready:d.readyState,found:f," +
        "challenge:/^(just a moment|attention required|checking your browser|please wait)/i.test(t)" +
        "||!!window._cf_chl_opt||!!d.querySelector('#challenge-form,#challenge-running,#cf-challenge-running,#challenge-stage')})})()";
    // The page as text: JSON / plain text responses as-is, HTML as the current DOM.
    private static final String GRAB =
        "(function(){var d=document,ct=d.contentType||'',raw=/json|text.plain/i.test(ct);" +
        "return JSON.stringify({url:location.href,type:ct,text:raw?(d.body?d.body.textContent:'')" +
        ":'<!DOCTYPE html>'+d.documentElement.outerHTML})})()";
    private static final long POLL_MS = 500;
    // A check still showing after this long in the hidden view needs the user.
    private static final long CHALLENGE_GIVE_UP_MS = 15000;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final ArrayDeque<PluginCall> queue = new ArrayDeque<>();
    private final Runnable tick = this::probe;

    private LinearLayout panel;
    private View bar;
    private WebView web;
    private boolean shown;

    private PluginCall current;
    private boolean showMode;
    private boolean pageDone;
    private boolean grabbing;
    private long challengeSince;
    private boolean sawChallenge;
    private int mainStatus;
    private long deadline;
    private String probe;

    @PluginMethod
    public void fetch(PluginCall call) { enqueue(call); }

    @PluginMethod
    public void show(PluginCall call) { enqueue(call); }

    private void enqueue(PluginCall call) {
        String url = call.getString("url");
        if (url == null || !url.matches("(?i)^https?://.+")) {
            call.reject("A http(s) url is required");
            return;
        }
        main.post(() -> { queue.add(call); next(); });
    }

    private void next() {
        if (current != null || queue.isEmpty()) return;
        current = queue.poll();
        try {
            ensureView();
        } catch (Exception e) {
            fail("ERROR", "The in-app browser couldn’t start: " + e.getMessage());
            return;
        }
        showMode = "show".equals(current.getMethodName());
        pageDone = false;
        grabbing = false;
        sawChallenge = false;
        challengeSince = 0;
        mainStatus = 200;
        probe = String.format(PROBE, JSONObject.quote(showMode ? "" : current.getString("waitFor", "")));
        long timeout = showMode ? 5 * 60_000L : current.getInt("timeout", 30000);
        deadline = System.currentTimeMillis() + timeout;
        // Images aren't needed to read the HTML: skip them while hidden.
        web.getSettings().setBlockNetworkImage(!showMode);
        setShown(showMode);
        web.loadUrl(current.getString("url"));
        main.removeCallbacks(tick);
        main.postDelayed(tick, POLL_MS);
    }

    private void probe() {
        if (current == null || grabbing) return;
        long now = System.currentTimeMillis();
        if (now > deadline) {
            if (showMode) finishShow(false);
            else if (challengeSince != 0) fail("CHALLENGE", "The site’s check needs you to complete it");
            else if (pageDone) grab(); // loaded, but waitFor never appeared: return the page as it is
            else fail("TIMEOUT", "The page took too long to load");
            return;
        }
        web.evaluateJavascript(probe, (raw) -> {
            if (current == null || grabbing) return;
            JSONObject p = parse(raw);
            boolean challenge = p != null && p.optBoolean("challenge");
            if (challenge) {
                sawChallenge = true;
                if (challengeSince == 0) challengeSince = now;
                if (!showMode && now - challengeSince > CHALLENGE_GIVE_UP_MS) {
                    fail("CHALLENGE", "The site’s check needs you to complete it");
                    return;
                }
            } else {
                challengeSince = 0;
            }
            boolean ready = p != null && pageDone && !challenge && "complete".equals(p.optString("ready")) && p.optBoolean("found", true);
            if (!ready) { main.postDelayed(tick, POLL_MS); return; }
            if (showMode) finishShow(true); else grab();
        });
    }

    private void grab() {
        grabbing = true;
        web.evaluateJavascript(GRAB, (raw) -> {
            if (current == null) return;
            JSONObject g = parse(raw);
            if (g == null) { fail("ERROR", "Couldn’t read the page"); return; }
            JSObject out = new JSObject();
            // The challenge answered 403/503; the page it led to loaded fine.
            boolean challengeStatus = mainStatus == 403 || mainStatus == 503;
            out.put("status", sawChallenge && challengeStatus ? 200 : mainStatus);
            out.put("url", g.optString("url"));
            out.put("contentType", g.optString("type"));
            out.put("text", g.optString("text"));
            PluginCall c = current;
            done();
            c.resolve(out);
        });
    }

    private void finishShow(boolean cleared) {
        if (current == null) return;
        JSObject out = new JSObject();
        out.put("cleared", cleared);
        PluginCall c = current;
        done();
        c.resolve(out);
    }

    private void fail(String code, String message) {
        if (current == null) return;
        PluginCall c = current;
        done();
        c.reject(message, code);
    }

    private void done() {
        current = null;
        main.removeCallbacks(tick);
        if (web != null) web.stopLoading();
        if (shown) setShown(false);
        main.post(this::next);
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void ensureView() {
        if (web != null) return;
        Activity a = getActivity();
        web = new WebView(a);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView v, String url, Bitmap favicon) { pageDone = false; }

            @Override
            public void onPageFinished(WebView v, String url) { pageDone = true; }

            @Override
            public void onReceivedHttpError(WebView v, WebResourceRequest r, WebResourceResponse res) {
                if (r.isForMainFrame()) mainStatus = res.getStatusCode();
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame() && current != null && !showMode) fail("NETWORK", String.valueOf(e.getDescription()));
            }
        });

        // Full-screen panel: a bar with a Close button (only while shown) above the WebView.
        panel = new LinearLayout(a);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setBackgroundColor(Color.WHITE);
        LinearLayout b = new LinearLayout(a);
        b.setGravity(Gravity.CENTER_VERTICAL);
        b.setPadding(dp(16), dp(4), dp(4), dp(4));
        TextView title = new TextView(a);
        title.setText("Complete the check to continue");
        title.setTextColor(0xFF1C1D21);
        title.setTextSize(15);
        b.addView(title, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        Button close = new Button(a);
        close.setText("Close");
        close.setOnClickListener((v) -> { if (current != null && showMode) finishShow(false); });
        b.addView(close, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        bar = b;
        panel.addView(b, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        panel.addView(web, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        ViewCompat.setOnApplyWindowInsetsListener(panel, (v, insets) -> {
            Insets i = insets.getInsets(WindowInsetsCompat.Type.systemBars());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return insets;
        });
        // Hidden = behind the app's own WebView: still attached and rendering, so the site's
        // scripts run as in a normal browser, but covered.
        bar.setVisibility(View.GONE);
        root().addView(panel, 0, matchParent());
    }

    private void setShown(boolean on) {
        if (on == shown) return;
        shown = on;
        bar.setVisibility(on ? View.VISIBLE : View.GONE);
        FrameLayout r = root();
        r.removeView(panel);
        if (on) r.addView(panel, matchParent());
        else r.addView(panel, 0, matchParent());
        ViewCompat.requestApplyInsets(panel);
    }

    private FrameLayout root() { return getActivity().findViewById(android.R.id.content); }

    private static FrameLayout.LayoutParams matchParent() {
        return new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
    }

    private int dp(int v) { return Math.round(v * getContext().getResources().getDisplayMetrics().density); }

    /** evaluateJavascript returns the script's value JSON-encoded: here a string of JSON. */
    private static JSONObject parse(String raw) {
        try {
            Object v = new JSONTokener(raw).nextValue();
            return v instanceof String ? new JSONObject((String) v) : null;
        } catch (Exception e) {
            return null;
        }
    }

    @Override
    protected void handleOnDestroy() {
        main.removeCallbacks(tick);
        if (web != null) web.destroy();
        web = null;
    }
}
