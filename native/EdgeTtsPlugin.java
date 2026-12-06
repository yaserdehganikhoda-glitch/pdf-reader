package ir.sewingstats.app;   // <-- inject-native.sh خودش جایگزین می‌کند

import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.text.SimpleDateFormat;
import java.util.Collections;
import java.util.Date;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.TimeZone;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;
import okio.ByteString;

/**
 * گوینده آنلاین Edge TTS (غیررسمی). فقط انتقال WebSocket را انجام می‌دهد؛ توکن Sec-MS-GEC را index.html می‌سازد (edgeGec).
 * synthesize({ text, voice, rate, pitch, volume, gec, ver }) → { b64: «MP3 24kHz mono»، n: بایت } یا { err, status?, date?, msg? }.
 * کد 403 همراه با هدر Date سرور برمی‌گردد تا JS ساعت را جبران و یک‌بار دوباره تلاش کند.
 */
@CapacitorPlugin(name = "EdgeTts")
public class EdgeTtsPlugin extends Plugin {
    private static final String BASE = "wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1";
    private static final String TOKEN = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
    private static final String UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0";
    private static final long TIMEOUT_MS = 25000;

    private final OkHttpClient client = new OkHttpClient.Builder()
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(30, TimeUnit.SECONDS)
            .build();
    private final Set<WebSocket> live = Collections.synchronizedSet(new HashSet<WebSocket>());
    private final ScheduledExecutorService timer = Executors.newSingleThreadScheduledExecutor();

    private static String stamp() {
        SimpleDateFormat f = new SimpleDateFormat("EEE MMM dd yyyy HH:mm:ss", Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        return f.format(new Date()) + " GMT+0000 (Coordinated Universal Time)";
    }

    private static String hex32(boolean upper) {
        String s = UUID.randomUUID().toString().replace("-", "");
        return upper ? s.toUpperCase(Locale.US) : s;
    }

    private static String esc(String s) {
        StringBuilder b = new StringBuilder(s.length() + 16);
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if ((c <= 8) || (c >= 11 && c <= 12) || (c >= 14 && c <= 31)) b.append(' ');
            else if (c == '&') b.append("&amp;");
            else if (c == '<') b.append("&lt;");
            else if (c == '>') b.append("&gt;");
            else b.append(c);
        }
        return b.toString();
    }

    private static String safe(String s, String def) {
        // فقط مقدارهای ساده برای صفت‌های SSML (نام صدا، +10%، +0Hz)
        if (s == null || !s.matches("[A-Za-z0-9+\\-%.,_ ]{1,40}")) return def;
        return s;
    }

    @PluginMethod
    public void ping(PluginCall call) {
        JSObject o = new JSObject();
        o.put("ok", true);
        o.put("v", 1);
        call.resolve(o);
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        try {
            WebSocket[] a = live.toArray(new WebSocket[0]);
            for (WebSocket w : a) { try { w.cancel(); } catch (Throwable e) { } }
        } catch (Throwable e) { }
        call.resolve();
    }

    private static void fail(PluginCall call, AtomicBoolean done, String err, int status, String date, String msg) {
        if (!done.compareAndSet(false, true)) return;
        JSObject o = new JSObject();
        o.put("err", err);
        if (status > 0) o.put("status", status);
        if (date != null) o.put("date", date);
        if (msg != null) o.put("msg", msg);
        call.resolve(o);
    }

    @PluginMethod
    public void synthesize(final PluginCall call) {
        String text = call.getString("text");
        String gec = call.getString("gec");
        String ver = call.getString("ver");
        if (text == null || text.trim().isEmpty() || gec == null || ver == null || !gec.matches("[0-9A-Fa-f\\-]{20,200}") || !ver.matches("[0-9.\\-]{3,40}")) {
            call.reject("text/gec/ver نامعتبر");
            return;
        }
        final String voice = safe(call.getString("voice"), "fa-IR-FaridNeural");
        final String rate = safe(call.getString("rate"), "+0%");
        final String pitch = safe(call.getString("pitch"), "+0Hz");
        final String volume = safe(call.getString("volume"), "+0%");
        final String ssml = "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'>"
                + "<voice name='" + voice + "'><prosody pitch='" + pitch + "' rate='" + rate + "' volume='" + volume + "'>"
                + esc(text) + "</prosody></voice></speak>";
        final AtomicBoolean done = new AtomicBoolean(false);
        final ByteArrayOutputStream audio = new ByteArrayOutputStream(64 * 1024);
        final boolean[] got = new boolean[] { false };

        String url = BASE + "?TrustedClientToken=" + TOKEN + "&ConnectionId=" + hex32(false)
                + "&Sec-MS-GEC=" + gec + "&Sec-MS-GEC-Version=" + ver;
        Request req = new Request.Builder().url(url)
                .header("Pragma", "no-cache")
                .header("Cache-Control", "no-cache")
                .header("Origin", "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold")
                .header("User-Agent", UA)
                .header("Accept-Language", "en-US,en;q=0.9")
                .header("Cookie", "muid=" + hex32(true) + ";")
                .build();

        final WebSocket[] holder = new WebSocket[1];
        WebSocketListener lis = new WebSocketListener() {
            @Override public void onOpen(WebSocket ws, Response response) {
                try {
                    ws.send("X-Timestamp:" + stamp() + "\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n"
                            + "{\"context\":{\"synthesis\":{\"audio\":{\"metadataoptions\":{\"sentenceBoundaryEnabled\":\"true\",\"wordBoundaryEnabled\":\"false\"},"
                            + "\"outputFormat\":\"audio-24khz-48kbitrate-mono-mp3\"}}}}\r\n");
                    ws.send("X-RequestId:" + hex32(false) + "\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:" + stamp() + "Z\r\nPath:ssml\r\n\r\n" + ssml);
                } catch (Throwable e) {
                    fail(call, done, "net", 0, null, String.valueOf(e.getMessage()));
                    try { ws.cancel(); } catch (Throwable x) { }
                }
            }

            @Override public void onMessage(WebSocket ws, String t) {
                if (t.contains("Path:turn.end")) {
                    live.remove(ws);
                    if (audio.size() > 0) {
                        if (done.compareAndSet(false, true)) {
                            byte[] b = audio.toByteArray();
                            JSObject o = new JSObject();
                            o.put("b64", Base64.encodeToString(b, Base64.NO_WRAP));
                            o.put("n", b.length);
                            call.resolve(o);
                        }
                    } else {
                        fail(call, done, "empty", 0, null, "no audio");
                    }
                    try { ws.close(1000, null); } catch (Throwable e) { }
                }
            }

            @Override public void onMessage(WebSocket ws, ByteString bytes) {
                int n = bytes.size();
                if (n < 2) return;
                int hl = ((bytes.getByte(0) & 0xFF) << 8) | (bytes.getByte(1) & 0xFF);
                if (hl + 2 > n) return;
                String head = bytes.substring(2, 2 + hl).utf8();
                if (head.contains("Path:audio") && n > 2 + hl) {
                    byte[] d = bytes.substring(2 + hl, n).toByteArray();
                    audio.write(d, 0, d.length);
                    got[0] = true;
                }
            }

            @Override public void onClosed(WebSocket ws, int code, String reason) {
                live.remove(ws);
                fail(call, done, "closed", code, null, reason);
            }

            @Override public void onFailure(WebSocket ws, Throwable t, Response response) {
                live.remove(ws);
                if (response != null) fail(call, done, "http", response.code(), response.header("Date"), String.valueOf(t.getMessage()));
                else fail(call, done, "net", 0, null, String.valueOf(t.getMessage()));
            }
        };
        try {
            WebSocket ws = client.newWebSocket(req, lis);
            holder[0] = ws;
            live.add(ws);
            timer.schedule(new Runnable() {
                @Override public void run() {
                    if (done.get()) return;
                    fail(call, done, "timeout", 0, null, "timeout");
                    WebSocket w = holder[0];
                    if (w != null) { live.remove(w); try { w.cancel(); } catch (Throwable e) { } }
                }
            }, TIMEOUT_MS, TimeUnit.MILLISECONDS);
        } catch (Throwable e) {
            fail(call, done, "net", 0, null, String.valueOf(e.getMessage()));
        }
    }
}
