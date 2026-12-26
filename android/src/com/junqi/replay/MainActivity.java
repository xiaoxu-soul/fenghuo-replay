package com.junqi.replay;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.util.Log;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStreamWriter;
import java.nio.charset.Charset;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * 烽火复盘 Android 外壳：
 * - 单 HTML 内嵌 assets（完全离线，无网络权限）
 * - WebView 支持一次多选棋谱文件
 * - 原生「导入文件夹」：SAF 递归扫描 .jqh/.jgs/.zip
 * - 选择 ZIP 后在原生层递归解压，自动收集其中全部 .jqh/.jgs，分批回传 JS 导入
 */
public class MainActivity extends Activity {
    private static final String TAG = "JunqiReplay";
    private static final String BASE_URL = "https://junqi.replay.local/";
    private static final int REQ_FILE = 1001;
    private static final int REQ_TREE = 1002;

    private static final long MAX_CHESS_BYTES = 32L * 1024 * 1024;
    private static final long MAX_ZIP_ENTRY_BYTES = 96L * 1024 * 1024;
    private static final long MAX_ZIP_TOTAL_BYTES = 512L * 1024 * 1024;
    private static final int MAX_ZIP_ENTRIES = 20000;
    private static final int MAX_ZIP_DEPTH = 5;

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private volatile boolean nativeImporting = false;

    private static class NamedBytes {
        final String name;
        final byte[] data;

        NamedBytes(String name, byte[] data) {
            this.name = name;
            this.data = data;
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        applyImmersive();

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#F3F1EC"));
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setTextZoom(100);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setUserAgentString(s.getUserAgentString() + " JunqiReplayApp/5.2.8");

        webView.addJavascriptInterface(new Bridge(), "AndroidBridge");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                // 所有内容都在本地单文件里；阻止意外跳转到外部网页
                return true;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (nativeImporting) {
                    callback.onReceiveValue(null);
                    return true;
                }
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                intent.putExtra(Intent.EXTRA_LOCAL_ONLY, true);
                try {
                    startActivityForResult(Intent.createChooser(intent, "选择棋谱或 ZIP 压缩包（可多选）"), REQ_FILE);
                } catch (Exception e) {
                    Log.e(TAG, "file chooser failed", e);
                    filePathCallback = null;
                    callback.onReceiveValue(null);
                    toast("没有可用的文件选择器");
                }
                return true;
            }

            @Override
            public boolean onConsoleMessage(android.webkit.ConsoleMessage msg) {
                Log.i(TAG, msg.message() + " @" + msg.sourceId() + ":" + msg.lineNumber());
                return true;
            }
        });

        setContentView(webView);
        try {
            String html = readAsset("app.html");
            webView.loadDataWithBaseURL(BASE_URL, html, "text/html", "UTF-8", null);
        } catch (Exception e) {
            Log.e(TAG, "load asset failed", e);
            toast("内置页面读取失败");
            finish();
        }
    }

    private String readAsset(String name) throws IOException {
        InputStream in = getAssets().open(name);
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return new String(out.toByteArray(), "UTF-8");
        } finally {
            try { in.close(); } catch (Exception ignore) { }
        }
    }

    private void applyImmersive() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
        }
        View decor = getWindow().getDecorView();
        decor.setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) applyImmersive();
    }

    private void toast(final String msg) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                Toast.makeText(MainActivity.this, msg, Toast.LENGTH_SHORT).show();
            }
        });
    }

    private void evaluateJs(final String js) {
        if (webView != null) webView.evaluateJavascript(js, null);
    }

    private class Bridge {
        @JavascriptInterface
        public void importFolder() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (nativeImporting) {
                        toast("正在导入棋谱，请稍候…");
                        return;
                    }
                    openFolderPicker();
                }
            });
        }

        @JavascriptInterface
        public String getVersion() {
            return "5.2.8";
        }

        @JavascriptInterface
        public void shareTextFile(final String requestedName, final String content) {
            try {
                final File dir = new File(getCacheDir(), "shared_exports");
                if (!dir.exists() && !dir.mkdirs()) throw new IOException("cannot create export dir");
                String safe = sanitizeExportName(requestedName);
                File file = new File(dir, safe);
                OutputStreamWriter w = new OutputStreamWriter(new FileOutputStream(file), Charset.forName("UTF-8"));
                try { w.write(content == null ? "" : content); } finally { w.close(); }
                final Uri uri = Uri.parse("content://" + ExportProvider.AUTHORITY + "/exports/" + Uri.encode(file.getName()));
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        try {
                            Intent send = new Intent(Intent.ACTION_SEND);
                            send.setType("application/json");
                            send.putExtra(Intent.EXTRA_STREAM, uri);
                            send.putExtra(Intent.EXTRA_SUBJECT, file.getName());
                            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            startActivity(Intent.createChooser(send, "分享棋谱文件"));
                        } catch (Exception e) {
                            Log.e(TAG, "share export failed", e);
                            toast("系统分享失败，可改用截图或复制棋谱");
                        }
                    }
                });
            } catch (Exception e) {
                Log.e(TAG, "write export failed", e);
                toast("导出棋谱失败：" + e.getMessage());
            }
        }
    }

    private String sanitizeExportName(String name) {
        String base = name == null ? "烽火军棋棋谱.json" : baseName(name);
        base = base.replaceAll("[\\\\/:*?\"<>|]", "_");
        if (base.length() > 120) base = base.substring(base.length() - 120);
        if (!base.toLowerCase(Locale.ROOT).endsWith(".json")) base += ".json";
        return base;
    }

    private void openFolderPicker() {
        try {
            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
            startActivityForResult(intent, REQ_TREE);
        } catch (Exception e) {
            Log.e(TAG, "folder picker failed", e);
            toast("此设备不支持文件夹选择，请改用「批量导入」");
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_FILE) {
            if (filePathCallback == null) return;
            Uri[] results = null;
            if (resultCode == RESULT_OK && data != null) {
                ClipData clip = data.getClipData();
                if (clip != null && clip.getItemCount() > 0) {
                    results = new Uri[clip.getItemCount()];
                    for (int i = 0; i < clip.getItemCount(); i++) {
                        results[i] = clip.getItemAt(i).getUri();
                    }
                } else if (data.getData() != null) {
                    results = new Uri[]{data.getData()};
                }
            }

            boolean hasZip = false;
            if (results != null) {
                for (Uri uri : results) {
                    if (isZipUri(uri)) {
                        hasZip = true;
                        break;
                    }
                }
            }

            if (hasZip) {
                // ZIP 与混合多选统一交给原生解压/读取，避免 WebView 把压缩包当成无法识别的棋谱。
                filePathCallback.onReceiveValue(null);
                filePathCallback = null;
                if (results != null && results.length > 0) startUrisImport(results);
            } else {
                filePathCallback.onReceiveValue(results);
                filePathCallback = null;
            }
        } else if (requestCode == REQ_TREE) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null && !nativeImporting) {
                Uri treeUri = data.getData();
                try {
                    getContentResolver().takePersistableUriPermission(treeUri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
                } catch (Exception ignore) { }
                startFolderImport(treeUri);
            }
        }
    }

    private void startUrisImport(final Uri[] uris) {
        if (nativeImporting) {
            toast("正在导入棋谱，请稍候…");
            return;
        }
        nativeImporting = true;
        toast("正在读取 ZIP / 棋谱文件…");
        new Thread(new Runnable() {
            @Override
            public void run() {
                List<NamedBytes> files = new ArrayList<>();
                int failed = 0;
                for (Uri uri : uris) {
                    String name = queryDisplayName(uri);
                    try {
                        if (isZipName(name)) {
                            extractZipUri(uri, name, files);
                        } else if (isChessName(name)) {
                            files.add(new NamedBytes(baseName(name), readUri(uri, MAX_CHESS_BYTES)));
                        }
                    } catch (Exception e) {
                        failed++;
                        Log.e(TAG, "import uri failed: " + name, e);
                        if (isZipName(name)) toast("ZIP 读取失败：" + baseName(name) + "（可能已加密或损坏）");
                    }
                }
                dispatchImportFiles(files, failed);
            }
        }).start();
    }

    private void startFolderImport(final Uri treeUri) {
        nativeImporting = true;
        new Thread(new Runnable() {
            @Override
            public void run() {
                final List<String[]> docs = new ArrayList<>();
                try {
                    String rootId = DocumentsContract.getTreeDocumentId(treeUri);
                    collectDocs(treeUri, rootId, docs, 0);
                } catch (Exception e) {
                    Log.e(TAG, "scan folder failed", e);
                }

                List<NamedBytes> files = new ArrayList<>();
                int failed = 0;
                for (String[] doc : docs) {
                    String name = doc[0];
                    try {
                        Uri uri = Uri.parse(doc[1]);
                        if (isZipName(name)) {
                            extractZipUri(uri, name, files);
                        } else {
                            byte[] bytes = readUri(uri, MAX_CHESS_BYTES);
                            if (bytes == null || bytes.length == 0) throw new IOException("empty file");
                            files.add(new NamedBytes(baseName(name), bytes));
                        }
                    } catch (Exception e) {
                        failed++;
                        Log.e(TAG, "folder import file failed: " + name, e);
                    }
                }
                dispatchImportFiles(files, failed);
            }
        }).start();
    }

    private void dispatchImportFiles(final List<NamedBytes> files, int failedCount) {
        int failed = failedCount;
        Collections.sort(files, new Comparator<NamedBytes>() {
            @Override
            public int compare(NamedBytes a, NamedBytes b) {
                return String.valueOf(a.name).compareToIgnoreCase(String.valueOf(b.name));
            }
        });

        final int total = files.size();
        if (total == 0) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    toast("没有找到可导入的 .jqh / .jgs / .json 棋谱；ZIP 请确认未加密且压缩包内包含棋谱文件");
                    evaluateJs("window.__nativeEmptyImport && window.__nativeEmptyImport()");
                }
            });
            nativeImporting = false;
            return;
        }

        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                evaluateJs("window.__nativeImportStart && window.__nativeImportStart({\"total\":" + total + "})");
            }
        });

        int index = 0;
        JSONArray batch = new JSONArray();
        while (index < total) {
            NamedBytes f = files.get(index++);
            try {
                JSONObject o = new JSONObject();
                o.put("name", f.name);
                o.put("b64", Base64.encodeToString(f.data, Base64.NO_WRAP));
                batch.put(o);
            } catch (Exception e) {
                failed++;
            }
            if (batch.length() >= 6 || index >= total) {
                if (batch.length() > 0) {
                    final String payload = batch.toString();
                    batch = new JSONArray();
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            evaluateJs("window.__nativeBatch && window.__nativeBatch(JSON.parse(" + JSONObject.quote(payload) + "))");
                        }
                    });
                    try { Thread.sleep(28); } catch (InterruptedException ie) { break; }
                }
            }
        }

        final int failFinal = failed;
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                evaluateJs("window.__nativeImportDone && window.__nativeImportDone({\"total\":" + total + ",\"failed\":" + failFinal + "})");
            }
        });
        nativeImporting = false;
    }

    private void collectDocs(Uri treeUri, String parentDocId, List<String[]> out, int depth) {
        if (depth > 24) return;
        Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, parentDocId);
        Cursor c = null;
        try {
            c = getContentResolver().query(children, new String[]{
                    DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                    DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                    DocumentsContract.Document.COLUMN_MIME_TYPE
            }, null, null, null);
            if (c == null) return;
            int iId = c.getColumnIndex(DocumentsContract.Document.COLUMN_DOCUMENT_ID);
            int iName = c.getColumnIndex(DocumentsContract.Document.COLUMN_DISPLAY_NAME);
            int iMime = c.getColumnIndex(DocumentsContract.Document.COLUMN_MIME_TYPE);
            while (c.moveToNext()) {
                String id = iId >= 0 ? c.getString(iId) : null;
                String name = iName >= 0 ? c.getString(iName) : null;
                String mime = iMime >= 0 ? c.getString(iMime) : null;
                if (id == null) continue;
                if (DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)) {
                    collectDocs(treeUri, id, out, depth + 1);
                } else if (isChessName(name) || isZipName(name)) {
                    Uri uri = DocumentsContract.buildDocumentUriUsingTree(treeUri, id);
                    out.add(new String[]{name, uri.toString()});
                }
            }
        } catch (Exception e) {
            Log.e(TAG, "query children failed", e);
        } finally {
            if (c != null) try { c.close(); } catch (Exception ignore) { }
        }
    }

    private boolean isChessName(String name) {
        if (name == null) return false;
        String lower = name.toLowerCase(Locale.ROOT);
        return lower.endsWith(".jqh") || lower.endsWith(".jgs") || lower.endsWith(".json");
    }

    private boolean isZipName(String name) {
        return name != null && name.toLowerCase(Locale.ROOT).endsWith(".zip");
    }

    private boolean isZipUri(Uri uri) {
        if (uri == null) return false;
        if (isZipName(queryDisplayName(uri))) return true;
        try {
            String mime = getContentResolver().getType(uri);
            if (mime != null) {
                String lower = mime.toLowerCase(Locale.ROOT);
                return lower.contains("zip") || lower.contains("x-zip-compressed");
            }
        } catch (Exception ignore) { }
        return false;
    }

    private String queryDisplayName(Uri uri) {
        if (uri == null) return "";
        Cursor c = null;
        try {
            c = getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null);
            if (c != null && c.moveToFirst()) {
                int idx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) {
                    String name = c.getString(idx);
                    if (name != null && name.length() > 0) return name;
                }
            }
        } catch (Exception ignore) {
        } finally {
            if (c != null) try { c.close(); } catch (Exception ignore) { }
        }
        String last = uri.getLastPathSegment();
        return last == null ? "" : last;
    }

    private String baseName(String path) {
        if (path == null) return "";
        String name = path.replace('\\', '/');
        int slash = name.lastIndexOf('/');
        if (slash >= 0 && slash < name.length() - 1) name = name.substring(slash + 1);
        return name;
    }

    private byte[] readUri(Uri uri, long maxBytes) throws IOException {
        InputStream in = getContentResolver().openInputStream(uri);
        if (in == null) return null;
        try {
            return readBounded(in, maxBytes);
        } finally {
            try { in.close(); } catch (Exception ignore) { }
        }
    }

    private byte[] readBounded(InputStream in, long maxBytes) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int n;
        long total = 0;
        while ((n = in.read(buf)) > 0) {
            total += n;
            if (total > maxBytes) throw new IOException("file too large");
            out.write(buf, 0, n);
        }
        return out.toByteArray();
    }

    private void extractZipUri(Uri uri, String label, List<NamedBytes> out) throws IOException {
        InputStream in = getContentResolver().openInputStream(uri);
        if (in == null) throw new IOException("cannot open zip: " + label);
        try {
            extractZipStream(in, label, 0, out, new int[]{0}, new long[]{0});
        } finally {
            try { in.close(); } catch (Exception ignore) { }
        }
    }

    private void extractZipBytes(byte[] data, String label, int depth, List<NamedBytes> out,
                                int[] entryCount, long[] totalBytes) throws IOException {
        ByteArrayInputStream in = new ByteArrayInputStream(data);
        try {
            extractZipStream(in, label, depth, out, entryCount, totalBytes);
        } finally {
            try { in.close(); } catch (Exception ignore) { }
        }
    }

    private void extractZipStream(InputStream input, String label, int depth, List<NamedBytes> out,
                                  int[] entryCount, long[] totalBytes) throws IOException {
        if (depth > MAX_ZIP_DEPTH) throw new IOException("zip nesting too deep: " + label);

        // Windows 资源管理器生成的中文 ZIP 常为 GBK 文件名；若条目带 UTF-8 标记，Java 会优先按 UTF-8 解码。
        ZipInputStream zin = new ZipInputStream(input, Charset.forName("GBK"));
        ZipEntry entry;
        while ((entry = zin.getNextEntry()) != null) {
            try {
                if (entry.isDirectory()) continue;
                String raw = entry.getName() == null ? "" : entry.getName().replace('\\', '/');
                String base = baseName(raw);
                if (base.length() == 0 || base.startsWith(".") || raw.contains("__MACOSX/")) continue;
                if (!isSafeZipPath(raw)) {
                    Log.w(TAG, "skip unsafe zip entry: " + raw);
                    continue;
                }

                entryCount[0]++;
                if (entryCount[0] > MAX_ZIP_ENTRIES) throw new IOException("zip has too many entries");

                String lower = base.toLowerCase(Locale.ROOT);
                if (lower.endsWith(".jqh") || lower.endsWith(".jgs") || lower.endsWith(".json")) {
                    byte[] data = readBounded(zin, MAX_CHESS_BYTES);
                    totalBytes[0] += data.length;
                    if (totalBytes[0] > MAX_ZIP_TOTAL_BYTES) throw new IOException("zip expanded too large");
                    if (data.length > 0) out.add(new NamedBytes(base, data));
                } else if (lower.endsWith(".zip")) {
                    if (depth >= MAX_ZIP_DEPTH) continue;
                    byte[] nested = readBounded(zin, MAX_ZIP_ENTRY_BYTES);
                    totalBytes[0] += nested.length;
                    if (totalBytes[0] > MAX_ZIP_TOTAL_BYTES) throw new IOException("zip expanded too large");
                    if (nested.length > 0) {
                        extractZipBytes(nested, base, depth + 1, out, entryCount, totalBytes);
                    }
                }
            } finally {
                try { zin.closeEntry(); } catch (Exception ignore) { }
            }
        }
    }

    private boolean isSafeZipPath(String path) {
        if (path.startsWith("/")) return false;
        if (path.matches("(?i)^[a-z]:.*")) return false;
        String[] parts = path.split("/");
        for (String part : parts) {
            if ("..".equals(part)) return false;
        }
        return true;
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
        applyImmersive();
    }

    @Override
    protected void onPause() {
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            try {
                webView.stopLoading();
                webView.removeJavascriptInterface("AndroidBridge");
                webView.loadUrl("about:blank");
                webView.destroy();
            } catch (Exception ignore) { }
            webView = null;
        }
        super.onDestroy();
    }
}
