package app.servicetracker;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

/** Shows the tracker page from the app's own files and gives it storage, backups and the reminder. */
public class MainActivity extends Activity {
    private static final int EXPORT = 10, IMPORT = 11;
    private static final int MAX_BACKUP = 20_000_000;
    private WebView web;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        ReminderReceiver.createChannel(this);
        Reminder.schedule(this);

        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setAllowContentAccess(false);
        web.addJavascriptInterface(new Bridge(), "Phone");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                // The page never leaves the app's own files. Web links open in the browser.
                if ("https".equals(r.getUrl().getScheme()) && r.hasGesture()) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl()));
                    } catch (android.content.ActivityNotFoundException e) {
                        tell("This phone has no browser to open that link.");
                    }
                }
                return true;
            }

            /** Android can stop the page's process to free memory. Reopen the page, not crash. */
            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                recreate();
                return true;
            }
        });
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.wine));
        root.addView(web);
        // Keep the page clear of the status bar, navigation bar, camera cutout and keyboard.
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((View v, WindowInsets in) -> {
                Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(root);
        if (state == null || web.restoreState(state) == null) web.loadUrl("file:///android_asset/index.html");

        if (Build.VERSION.SDK_INT >= 33 && state == null) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1);
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (Reminder.FIRE.equals(intent.getAction())) js("location.hash='shifts'");
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        js("window.phoneChanged&&phoneChanged()");
    }

    @Override
    protected void onPause() {
        web.onPause();
        super.onPause();
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        js("window.phoneChanged&&phoneChanged()");
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack(); else super.onBackPressed();
    }

    private void js(String code) {
        web.evaluateJavascript(code, null);
    }

    private void tell(String text) {
        js("phoneSays(" + JSONObject.quote(text) + ")");
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (result != RESULT_OK || data == null || data.getData() == null) return;
        Uri uri = data.getData();
        try {
            if (code == EXPORT) {
                String json = Store.load(this);
                try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                    out.write((json == null ? "{}" : json).getBytes(StandardCharsets.UTF_8));
                }
                tell("Backup saved.");
            } else if (code == IMPORT) {
                ByteArrayOutputStream all = new ByteArrayOutputStream();
                try (InputStream in = getContentResolver().openInputStream(uri)) {
                    byte[] buf = new byte[8192];
                    for (int n; (n = in.read(buf)) > 0; ) {
                        all.write(buf, 0, n);
                        if (all.size() > MAX_BACKUP) throw new java.io.IOException("too large");
                    }
                }
                js("phoneImport(" + JSONObject.quote(new String(all.toByteArray(), StandardCharsets.UTF_8)) + ")");
            }
        } catch (Exception e) {
            tell(code == EXPORT ? "The backup could not be saved. Try another folder." : "That file could not be read.");
        }
    }

    /** Called by the page, off the main thread. */
    private final class Bridge {
        /** The saved shifts, "" when there are none yet, or null when the file can't be read. */
        @JavascriptInterface
        public String load() {
            try {
                String json = Store.load(MainActivity.this);
                return json == null ? "" : json;
            } catch (Exception e) {
                return null;
            }
        }

        @JavascriptInterface
        public boolean save(String json) {
            return Store.save(MainActivity.this, json);
        }

        @JavascriptInterface
        public String reminder() throws org.json.JSONException {
            boolean allowed = getSystemService(NotificationManager.class).areNotificationsEnabled();
            return new JSONObject().put("on", Reminder.on(MainActivity.this)).put("hour", Reminder.hour(MainActivity.this))
                    .put("minute", Reminder.minute(MainActivity.this)).put("allowed", allowed).toString();
        }

        @JavascriptInterface
        public void setReminder(boolean on, int hour, int minute) {
            Reminder.prefs(MainActivity.this).edit().putBoolean("on", on).putInt("hour", hour).putInt("minute", minute).commit();
            Reminder.schedule(MainActivity.this);
        }

        @JavascriptInterface
        public void notificationSettings() {
            runOnUiThread(() -> startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName())));
        }

        @JavascriptInterface
        public void copy(String text) {
            runOnUiThread(() -> getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("Bitcoin address", text)));
        }

        @JavascriptInterface
        public void exportBackup(String name) {
            pick(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/json").putExtra(Intent.EXTRA_TITLE, name), EXPORT);
        }

        @JavascriptInterface
        public void importBackup() {
            pick(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*"), IMPORT);
        }

        private void pick(Intent i, int code) {
            runOnUiThread(() -> {
                try {
                    startActivityForResult(i.addCategory(Intent.CATEGORY_OPENABLE), code);
                } catch (android.content.ActivityNotFoundException e) {
                    tell("This phone has no file picker.");
                }
            });
        }
    }
}
