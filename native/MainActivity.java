package ir.sewingstats.app;   // <-- appId پروژهٔ خودت (inject-native.sh خودش جایگزین می‌کند)

import android.app.Activity;
import android.app.Application;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import java.util.HashMap;
import java.util.Map;

public class MainActivity extends BridgeActivity {
    /* r255: powerSave/powerState/rendererPolicy اضافه شد (H3). */
    /* r23: F4 ثابت کرد crossOriginIsolated در WebView اندروید هرگز true نمی‌شود؛ هدرها سودی ندارند ولی COEP=require-corp می‌تواند زیرمنابع بین‌مبدأ بدون CORP را ببندد.
       برای برگرداندن رفتار قدیمی true کن. */
    private static final boolean ISOLATION_HEADERS = false;
    /* r255 (H3): اولویت پردازهٔ رندر WebView (کش‌شده؛ خواندن/تنظیم فقط روی ترد UI) */
    private volatile String rpNow = "?", rp0 = "";

    /* r263: OCR با صفحهٔ خاموش/تاریک.
       kvOn: JS (حین OCR) درخواست کرده WebView «پنهان» حساب نشود. هنگام pause/stop شدن Activity هر ~۱٫۵ ثانیه به WebView اعلام می‌شود «پنجره آشکار است»
       تا Chromium صفحه را hidden و پس از ~۶۰ ثانیه frozen نکند (در گزارش‌ها: hidden ← دقیقاً ۶۰ ثانیه بعد freeze، حتی با حلقهٔ صوتی). */
    private volatile boolean kvOn = false, kvStopped = false;
    private volatile int kvN = 0;
    private final Handler kvH = new Handler(Looper.getMainLooper());
    private final Runnable kvR = new Runnable() {
        @Override public void run() {
            try {
                if (!kvOn) return;
                WebView w = getBridge().getWebView();
                if (w != null) { w.dispatchWindowVisibilityChanged(View.VISIBLE); kvN++; }
            } catch (Throwable e) { }
            if (kvOn && kvStopped) kvH.postDelayed(this, 1500);
        }
    };

    private void kvPulse() {
        kvH.removeCallbacks(kvR);
        kvH.postDelayed(kvR, 250);
    }

    private void rpRefresh(final WebView w) {
        runOnUiThread(new Runnable() {
            @Override public void run() {
                try {
                    if (Build.VERSION.SDK_INT >= 26) {
                        rpNow = w.getRendererRequestedPriority() + "," + (w.getRendererPriorityWaivedWhenNotVisible() ? 1 : 0);
                        if (rp0.isEmpty()) rp0 = rpNow;
                    } else rpNow = "na";
                } catch (Throwable e) { rpNow = "e"; }
            }
        });
    }

    private void rpSet(final WebView w, final int mode) {
        runOnUiThread(new Runnable() {
            @Override public void run() {
                try {
                    if (Build.VERSION.SDK_INT >= 26) {
                        if (mode == 1) w.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
                        else if (mode == 0 && rp0.indexOf(',') > 0) { String[] p = rp0.split(","); w.setRendererPriorityPolicy(Integer.parseInt(p[0]), "1".equals(p[1])); }
                    }
                } catch (Throwable e) { }
                rpRefresh(w);
            }
        });
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PiperNativePlugin.class);   // باید قبل از super.onCreate باشد
        registerPlugin(OcrNativePlugin.class);     // r19 PoC: ORT بومی (نیازمند OcrNativePlugin.java + وابستگی gradle، مطابق ocr-perf-findings-r18.md §P2)
        registerPlugin(EdgeTtsPlugin.class);       // گوینده آنلاین Edge TTS (نیازمند EdgeTtsPlugin.java + okhttp در gradle؛ inject-native.sh هر دو را می‌گذارد)
        registerPlugin(SupervisorNetPlugin.class); // os-kt-r2: ناظر هوشمند آنلاین (SupervisorNetPlugin.kt؛ بدون وابستگی تازه؛ نیازمند افزودن فایل به inject-native.sh)
        super.onCreate(savedInstanceState);

        /* COOP/COEP روی همهٔ پاسخ‌های محلی (https://localhost) ← crossOriginIsolated ← SharedArrayBuffer ← WASM چندنخی.
           بلافاصله بعد از super.onCreate تنظیم می‌شود تا سند اصلی هم هدرها را بگیرد (نه فقط زیرمنابع). */
        WebView wv = getBridge().getWebView();
        rpRefresh(wv);   // r255 (H3): مقدار اولیهٔ سیاست رندر را کش کن
        /* r18: وضعیت حرارتی سیستم برای حاکم مسیرهای OCR (۰ عادی … ۲ متوسط، ۳+ شدید؛ ۱- = پشتیبانی نمی‌شود) */
        final PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        wv.addJavascriptInterface(new Object() {
            @JavascriptInterface
            public int thermal() {
                try { return Build.VERSION.SDK_INT >= 29 ? pm.getCurrentThermalStatus() : -1; } catch (Throwable e) { return -1; }
            }
            /* r19: headroom حرارتی (API 30+): ۱٫۰ = تروتل شدید؛ ۱- = نامعلوم. سیستم فراخوانی بیش از یک‌بار در چند ثانیه را NaN می‌دهد؛ سمت JS هر ≥۱۰ثانیه صدا می‌زند. */
            @JavascriptInterface
            public float headroom() {
                try {
                    if (Build.VERSION.SDK_INT < 30) return -1f;
                    float h = pm.getThermalHeadroom(10);
                    return Float.isNaN(h) ? -1f : h;
                } catch (Throwable e) { return -1f; }
            }
            /* r23: تعداد هسته‌های «غیر-LITTLE»: همهٔ هسته‌هایی که فرکانس بیشینه‌شان بالاتر از کم‌سرعت‌ترین خوشه است (+۵٪)؛ ۱- = نامعلوم.
               قاعدهٔ r19 (≥۸۵٪ بیشینه) روی SoCهای سه‌خوشه‌ای کلاستر میانی را «little» می‌شمرد (⇒ ۱–۲ هسته) و سقف مسیر/نخ بومی را بی‌دلیل ۱ می‌کرد.
               هستهٔ ناخوانا نادیده گرفته می‌شود (نه شکست کل تابع). تک‌خوشه ⇒ همهٔ هسته‌ها. */
            private int bigCache = -2;
            @JavascriptInterface
            public synchronized int bigCores() {
                if (bigCache != -2) return bigCache;
                try {
                    int n = Runtime.getRuntime().availableProcessors();
                    java.util.ArrayList<Long> f = new java.util.ArrayList<>();
                    for (int i = 0; i < n; i++) {
                        try (java.io.BufferedReader r = new java.io.BufferedReader(new java.io.FileReader("/sys/devices/system/cpu/cpu" + i + "/cpufreq/cpuinfo_max_freq"))) {
                            f.add(Long.parseLong(r.readLine().trim()));
                        } catch (Throwable e) { /* هستهٔ آفلاین/ناخوانا */ }
                    }
                    if (f.isEmpty()) { bigCache = -1; return bigCache; }
                    long lo = java.util.Collections.min(f);
                    int big = 0;
                    for (long x : f) if (x > lo * 1.05) big++;
                    bigCache = big > 0 ? big : f.size();
                } catch (Throwable e) { bigCache = -1; }
                return bigCache;
            }
            /* r255: صرفه‌جویی باتری (۱ روشن، ۰ خاموش، ۱- نامعلوم) — ورودی «هوشمند» */
            @JavascriptInterface
            public int powerSave() {
                try { return pm.isPowerSaveMode() ? 1 : 0; } catch (Throwable e) { return -1; }
            }
            /* r255 (H3): «تعاملی,Doze,صرفه‌جویی» مثلاً «1,0,0» (۱- نامعلوم) */
            @JavascriptInterface
            public String powerState() {
                int i = -1, d = -1, s = -1;
                try { i = pm.isInteractive() ? 1 : 0; } catch (Throwable e) { }
                try { d = Build.VERSION.SDK_INT >= 23 ? (pm.isDeviceIdleMode() ? 1 : 0) : -1; } catch (Throwable e) { }
                try { s = pm.isPowerSaveMode() ? 1 : 0; } catch (Throwable e) { }
                return i + "," + d + "," + s;
            }
            /* r255 (H3): سیاست اولویت پردازهٔ رندر. mode: -1 فقط بخوان؛ 1 ⇒ IMPORTANT و waivedWhenNotVisible=false؛ 0 ⇒ بازگرداندن مقدار اولیه. پاسخ «اولویت,waived» (آخرین مقدار کش‌شده؛ اولویت: 0=WAIVED 1=BOUND 2=IMPORTANT) */
            @JavascriptInterface
            public String rendererPolicy(int mode) {
                if (mode == 1 || mode == 0) rpSet(wv, mode); else rpRefresh(wv);
                return rpNow;
            }
            /* r263: ۰ = عادی؛ ۱ = صفحه خودکار خاموش نشود (FLAG_KEEP_SCREEN_ON)؛ ۲ = ۱ + کمترین روشنایی (حالت «صفحهٔ سیاه» OCR) */
            @JavascriptInterface
            public int keepScreen(final int mode) {
                MainActivity.this.runOnUiThread(new Runnable() {
                    @Override public void run() {
                        try {
                            Window win = getWindow();
                            WindowManager.LayoutParams lp = win.getAttributes();
                            if (mode >= 1) win.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                            else win.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                            lp.screenBrightness = mode >= 2 ? 0.0f : -1f;
                            win.setAttributes(lp);
                        } catch (Throwable e) { }
                    }
                });
                return mode;
            }
            /* r263: ۱ ⇒ حین توقف Activity به WebView «پنجره آشکار است» اعلام شود (فریز نشدن JS با صفحهٔ خاموش)؛ ۰ ⇒ غیرفعال */
            @JavascriptInterface
            public int keepVisible(int on) {
                kvOn = on != 0;
                if (!kvOn) kvH.removeCallbacks(kvR);
                else if (kvStopped) kvPulse();
                return kvOn ? 1 : 0;
            }
            /* r263: شمار اعلان‌های «آشکار است» که واقعاً فرستاده شده (برای گزارش) */
            @JavascriptInterface
            public int kvCount() { return kvN; }
        }, "NativeThermal");
        getApplication().registerActivityLifecycleCallbacks(new Application.ActivityLifecycleCallbacks() {
            @Override public void onActivityCreated(Activity a, Bundle b) { }
            @Override public void onActivityStarted(Activity a) { if (a == MainActivity.this) kvStopped = false; }
            @Override public void onActivityResumed(Activity a) { if (a == MainActivity.this) kvStopped = false; }
            @Override public void onActivityPaused(Activity a) { if (a == MainActivity.this) { kvStopped = true; if (kvOn) kvPulse(); } }
            @Override public void onActivityStopped(Activity a) { if (a == MainActivity.this) { kvStopped = true; if (kvOn) kvPulse(); } }
            @Override public void onActivitySaveInstanceState(Activity a, Bundle b) { }
            @Override public void onActivityDestroyed(Activity a) { if (a == MainActivity.this) { kvOn = false; kvH.removeCallbacks(kvR); } }
        });
        if (ISOLATION_HEADERS) {
            wv.setWebViewClient(new BridgeWebViewClient(getBridge()) {
                @Override
                public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                    WebResourceResponse r = super.shouldInterceptRequest(view, request);
                    if (r != null) {
                        Map<String, String> h = new HashMap<>();
                        if (r.getResponseHeaders() != null) h.putAll(r.getResponseHeaders());
                        h.put("Cross-Origin-Opener-Policy", "same-origin");
                        h.put("Cross-Origin-Embedder-Policy", "require-corp");
                        h.put("Cross-Origin-Resource-Policy", "same-origin");
                        r.setResponseHeaders(h);
                    }
                    return r;
                }
            });
        }
    }
}
