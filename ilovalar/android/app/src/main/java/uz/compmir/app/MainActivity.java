package uz.compmir.app;

import android.Manifest;
import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.ArrayList;

/**
 * COMPMIR — saytni (https://compmiruz-web.github.io/comtech-servis/) ilova ichida ochadi.
 * Sayt yangilansa, ilova ham avtomatik yangilanadi (qayta o'rnatish shart emas).
 */
public class MainActivity extends Activity {
    static final String HOST = "compmiruz-web.github.io";
    static final String START_URL = "https://compmiruz-web.github.io/comtech-servis/";
    static final int REQ_CAMERA = 11;
    static final int REQ_FILE = 12;

    WebView web;
    PermissionRequest pendingPermission;
    ValueCallback<Uri[]> fileCallback;
    Uri cameraUri;
    WebView printView; // chop etish tugaguncha xotirada turishi kerak

    // Yuklab olish (blob:) havolalarini ilova orqali saqlash uchun
    static final String HOOK_JS =
        "(function(){if(window.__cmHook)return;window.__cmHook=1;" +
        "function save(a){var h=a.href||'';if(!a.hasAttribute('download')||!(h.indexOf('blob:')===0||h.indexOf('data:')===0))return false;" +
        "var n=a.getAttribute('download')||'fayl';fetch(h).then(function(r){return r.blob()}).then(function(b){var fr=new FileReader();" +
        "fr.onload=function(){var s=String(fr.result);CompmirAndroid.saveFile(n,b.type||'application/octet-stream',s.slice(s.indexOf(',')+1));};fr.readAsDataURL(b);});return true;}" +
        "var oc=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(!save(this))return oc.call(this);};" +
        "document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[download]');if(a&&save(a))e.preventDefault();},true);" +
        "})();";

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0b1a13"));
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setSupportMultipleWindows(false);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setUserAgentString(s.getUserAgentString() + " CompmirAndroid/1");
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);

        web.addJavascriptInterface(new Bridge(), "CompmirAndroid");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());

        if (state != null) web.restoreState(state);
        else web.loadUrl(START_URL);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    boolean isOurs(Uri u) {
        return u != null && "https".equals(u.getScheme()) && HOST.equalsIgnoreCase(u.getHost());
    }

    void openExternal(Uri u) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, u));
        } catch (Exception e) {
            Toast.makeText(this, "Ochib bo'lmadi: " + u, Toast.LENGTH_SHORT).show();
        }
    }

    class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (isOurs(u)) return false;
            openExternal(u); // Telegram, telefon, Instagram va boshqalar — tashqi ilovada
            return true;
        }

        @Override
        public void onPageFinished(WebView v, String url) {
            v.evaluateJavascript(HOOK_JS, null);
        }

        @Override
        public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError err) {
            if (!r.isForMainFrame()) return;
            String html = "<html><head><meta name=viewport content='width=device-width,initial-scale=1'></head>" +
                "<body style='background:#0b1a13;color:#e8f5ee;font-family:sans-serif;text-align:center;padding:60px 20px'>" +
                "<h2>Internet yo'q</h2><p>Internetni tekshirib, qayta urinib ko'ring.</p>" +
                "<button style='font-size:18px;padding:12px 28px;border-radius:10px;border:0;background:#2ecc71' " +
                "onclick=\"location.href='" + START_URL + "'\">Qayta urinish</button></body></html>";
            v.loadDataWithBaseURL(START_URL, html, "text/html", "utf-8", null);
        }
    }

    class Chrome extends WebChromeClient {
        @Override
        public void onPermissionRequest(PermissionRequest req) {
            runOnUiThread(() -> {
                boolean wantsCamera = false;
                for (String r : req.getResources())
                    if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) wantsCamera = true;
                if (!wantsCamera || !isOurs(req.getOrigin())) { req.deny(); return; }
                if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    req.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                } else {
                    pendingPermission = req;
                    requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_CAMERA);
                }
            });
        }

        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
            if (fileCallback != null) fileCallback.onReceiveValue(null);
            fileCallback = cb;
            Intent pick = p.createIntent();
            if (p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE)
                pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            Intent chooser = Intent.createChooser(pick, "Rasm tanlang");
            cameraUri = null;
            boolean images = false;
            for (String t : p.getAcceptTypes()) if (t != null && t.startsWith("image")) images = true;
            if (images && Build.VERSION.SDK_INT >= 29
                && checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                try {
                    ContentValues cv = new ContentValues();
                    cv.put(MediaStore.Images.Media.DISPLAY_NAME, "compmir_" + System.currentTimeMillis() + ".jpg");
                    cv.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
                    cv.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/COMPMIR");
                    cameraUri = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, cv);
                    Intent cam = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                    cam.putExtra(MediaStore.EXTRA_OUTPUT, cameraUri);
                    chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{cam});
                } catch (Exception ignored) { cameraUri = null; }
            }
            try {
                startActivityForResult(chooser, REQ_FILE);
            } catch (Exception e) {
                fileCallback = null;
                return false;
            }
            return true;
        }
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        if (code != REQ_FILE) { super.onActivityResult(code, result, data); return; }
        if (fileCallback == null) return;
        Uri[] out = null;
        if (result == RESULT_OK) {
            ArrayList<Uri> list = new ArrayList<>();
            if (data != null && data.getClipData() != null) {
                for (int i = 0; i < data.getClipData().getItemCount(); i++)
                    list.add(data.getClipData().getItemAt(i).getUri());
            } else if (data != null && data.getData() != null) {
                list.add(data.getData());
            } else if (cameraUri != null) {
                list.add(cameraUri); // kamera bilan olingan rasm
            }
            if (!list.isEmpty()) out = list.toArray(new Uri[0]);
        } else if (cameraUri != null) {
            try { getContentResolver().delete(cameraUri, null, null); } catch (Exception ignored) {}
        }
        fileCallback.onReceiveValue(out);
        fileCallback = null;
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        if (code == REQ_CAMERA && pendingPermission != null) {
            if (res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED)
                pendingPermission.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            else pendingPermission.deny();
            pendingPermission = null;
        }
    }

    /** Saytdan chaqiriladigan funksiyalar: window.CompmirAndroid.* */
    class Bridge {
        @JavascriptInterface
        public void print(String html, int widthMm, int heightMm) {
            runOnUiThread(() -> doPrint(html, widthMm, heightMm));
        }

        @JavascriptInterface
        public void saveFile(String name, String mime, String b64) {
            byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
            runOnUiThread(() -> doSave(name, mime, bytes));
        }
    }

    void doPrint(String html, int wmm, int hmm) {
        printView = new WebView(this);
        printView.getSettings().setJavaScriptEnabled(false);
        printView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView v, String url) {
                PrintManager pm = (PrintManager) getSystemService(PRINT_SERVICE);
                int w = Math.max(wmm, 20), h = hmm > 0 ? hmm : 297;
                PrintAttributes.MediaSize size = new PrintAttributes.MediaSize(
                    "compmir_" + w + "x" + h, w + " x " + h + " mm",
                    (int) Math.round(w / 25.4 * 1000), (int) Math.round(h / 25.4 * 1000));
                PrintAttributes attrs = new PrintAttributes.Builder()
                    .setMediaSize(size)
                    .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                    .build();
                try {
                    pm.print("COMPMIR", v.createPrintDocumentAdapter("COMPMIR"), attrs);
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "Chop etib bo'lmadi", Toast.LENGTH_SHORT).show();
                }
            }
        });
        printView.loadDataWithBaseURL(START_URL, html, "text/html", "utf-8", null);
    }

    void doSave(String name, String mime, byte[] bytes) {
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues cv = new ContentValues();
                cv.put(MediaStore.Downloads.DISPLAY_NAME, name);
                cv.put(MediaStore.Downloads.MIME_TYPE, mime);
                cv.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/COMPMIR");
                Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                try (OutputStream os = getContentResolver().openOutputStream(uri)) { os.write(bytes); }
            } else {
                if (checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, 13);
                    Toast.makeText(this, "Ruxsat bering va qayta bosing", Toast.LENGTH_LONG).show();
                    return;
                }
                File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "COMPMIR");
                dir.mkdirs();
                try (FileOutputStream fo = new FileOutputStream(new File(dir, name))) { fo.write(bytes); }
            }
            Toast.makeText(this, "Saqlandi: Download/COMPMIR/" + name, Toast.LENGTH_SHORT).show();
        } catch (Exception e) {
            Toast.makeText(this, "Saqlab bo'lmadi: " + e.getMessage(), Toast.LENGTH_LONG).show();
        }
    }
}
