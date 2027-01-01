package br.cortatudo.app;

import android.Manifest;
import android.app.Activity;
import android.content.*;
import android.content.pm.*;
import android.database.Cursor;
import android.net.Uri;
import android.os.*;
import android.provider.*;
import android.webkit.*;
import java.io.*;
import java.security.cert.CertificateFactory;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

public class Main extends Activity {
    static volatile boolean visivel;
    private WebView w; private final Handler ui = new Handler(Looper.getMainLooper()); private final ExecutorService ex = Executors.newCachedThreadPool(), leve = Executors.newSingleThreadExecutor();
    private int escolha; private Intent pendente; private boolean iniciado; private static boolean limpo;
    private static Atualiza at; private static JSONObject nova; private static long visto; private static boolean baixando; private boolean emUso;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); Motor.pastas(this); w = new WebView(this); w.setBackgroundColor(0xff0c1512); setContentView(w);
        WebSettings s = w.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setMediaPlaybackRequiresUserGesture(false); s.setTextZoom(100);
        s.setAllowFileAccess(true); s.setAllowFileAccessFromFileURLs(true); /* só a página embutida é carregada; ela lê os vídeos do próprio app */
        w.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
            /* uma atualização que não termina de abrir é descartada e volta a versão do APK */
            @Override public void onPageFinished(WebView v, String u) { if (emUso) v.evaluateJavascript("!!window.ctOk", r -> { if (!"true".equals(r) && w != null) { at.descarta(); abre(); } }); }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { recreate(); return true; }
        });
        w.addJavascriptInterface(this, "Android"); Tarefas.ouvinte = j -> evento("job", j.toString());
        if (!limpo) { limpo = true; if (Tarefas.todas.isEmpty()) { Motor.apaga(Motor.tmp); Motor.tmp.mkdirs(); } }
        if (at == null) try {
            PackageInfo p = getPackageManager().getPackageInfo(getPackageName(), PackageManager.GET_SIGNATURES);
            at = new Atualiza(new File(getFilesDir(), "web"), p.versionCode, CertificateFactory.getInstance("X.509").generateCertificate(new ByteArrayInputStream(p.signatures[0].toByteArray())).getPublicKey()); at.limpa(); File[] l = velhos(); if (l != null) for (File f : l) f.delete();
        } catch (Exception e) { at = null; }
        Instala.aviso = m -> evento("instala", JSONObject.quote(m)); pendente = getIntent(); abre();
        ex.execute(() -> { try { Motor.prepara(); Motor.diaria(); Motor.reserva(); } catch (Exception e) { evento("motor", JSONObject.quote(String.valueOf(e.getMessage()))); } });
    }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); pendente = i; if (iniciado) compartilhado(); }
    @Override protected void onStart() { super.onStart(); visivel = true; if (at != null && System.currentTimeMillis() - visto > 3600000L) { visto = System.currentTimeMillis(); ex.execute(() -> { try { procura(); retoma(); } catch (Exception e) { visto = 0; } }); } }
    @Override protected void onResume() { super.onResume(); retoma(); }
    @Override protected void onStop() { visivel = false; super.onStop(); }
    @Override protected void onDestroy() { Tarefas.ouvinte = null; Instala.aviso = null; if (w != null) { w.destroy(); w = null; } super.onDestroy(); }
    @Override public void onBackPressed() { if (iniciado) evento("back", "null"); else super.onBackPressed(); }

    /* ---------- atualização ---------- */
    /** APKs baixados que já foram instalados. */
    private File[] velhos() { return getCacheDir().listFiles((d, n) -> n.matches("app-\\d{1,9}\\.apk(\\.parte)?") && Integer.parseInt(n.replaceAll("\\D", "")) <= at.apk); }
    private void abre() { iniciado = false; File f = at == null ? null : at.pagina(); emUso = f != null; w.loadUrl(f == null ? "file:///android_asset/index.html" : Uri.fromFile(f).toString()); }
    private JSONObject procura() throws Exception {
        synchronized (at) { Atualiza.Nova n = at.procura(Atualiza.BASE); if (n != null) nova = new JSONObject().put("v", n.v).put("apk", n.apk).put("nome", n.nome).put("nota", n.nota).put("sha", n.sha); }
        if (nova != null) evento("nova", nova.toString()); return nova;
    }
    private boolean podeInstalar() { return Build.VERSION.SDK_INT < 26 || getPackageManager().canRequestPackageInstalls(); }
    /** Volta da tela de permissão. Alguns Androids fecham o app ao liberar, por isso o pedido fica guardado. */
    private void retoma() {
        if (nova == null || !nova.optBoolean("apk") || System.currentTimeMillis() - Motor.prefs().getLong("querApk", 0) > 600000L) return;
        Motor.prefs().edit().remove("querApk").apply();
        if (!podeInstalar()) { evento("instala", "\"\""); return; }
        ex.execute(() -> { try { instala(); } catch (Exception e) { evento("instala", JSONObject.quote(String.valueOf(e.getMessage()))); } });
    }
    private void instala() throws Exception {
        JSONObject n = nova; if (n == null || !n.getBoolean("apk")) throw new IOException("Nada para instalar.");
        if (Tarefas.ocupado()) throw new IOException("Espere os downloads e exportações terminarem.");
        synchronized (Main.class) { if (baixando) return; baixando = true; }
        try {
            File f = new File(getCacheDir(), "app-" + n.getInt("v") + ".apk"); String sha = n.getString("sha"); final long[] u = {0};
            if (!f.exists() || !sha.equals(Motor.sha(f))) { f.delete(); Motor.baixa(Atualiza.BASE + "corta-tudo.apk?" + n.getInt("v"), f, x -> { long t = SystemClock.elapsedRealtime(); if (t - u[0] > 250) { u[0] = t; evento("baixando", String.valueOf(x)); } }, null); }
            if (!sha.equals(Motor.sha(f))) { f.delete(); throw new IOException("O arquivo veio incompleto. Tente de novo em alguns minutos."); }
            evento("baixando", "1"); if (Tarefas.ocupado()) throw new IOException("Espere os downloads e exportações terminarem."); Instala.instala(this, f);
        } finally { baixando = false; }
    }

    private void js(String s) { ui.post(() -> { if (w != null) w.evaluateJavascript(s, null); }); }
    private void evento(String n, String j) { js("window.__ev&&__ev('" + n + "'," + j + ")"); }
    private void volta(int id, Object v) { js("__cb(" + id + ",true," + (v == null ? "null" : v instanceof String ? JSONObject.quote((String) v) : v.toString()) + ")"); }
    private void falha(int id, Throwable e) { String m = e.getMessage(); js("__cb(" + id + ",false," + JSONObject.quote(m == null ? e.getClass().getSimpleName() : m) + ")"); }

    @JavascriptInterface public void call(final int id, final String m, final String a) {
        /* gravações do projeto vão em ordem; o resto roda em paralelo */
        (m.endsWith("Project") || m.equals("projects") ? leve : ex).execute(() -> { try { Object r = faz(id, m, new JSONObject(a)); if (r != ESPERA) volta(id, r); } catch (Throwable e) { falha(id, e); } });
    }
    private static final Object ESPERA = new Object();

    private Object faz(final int id, String m, final JSONObject a) throws Exception {
        switch (m) {
            case "init": return new JSONObject().put("tmp", Motor.tmp.getPath()).put("media", Motor.media.getPath()).put("fonts", Motor.fontes.getPath());
            case "boot": iniciado = true; ui.post(this::compartilhado); if (nova != null) evento("nova", nova.toString()); return null;
            case "procura": { if (at == null) throw new IOException("Não deu para conferir a assinatura do app."); JSONObject n = procura(); visto = System.currentTimeMillis(); return n; }
            case "reinicia": ui.post(() -> { if (nova != null && !nova.optBoolean("apk")) nova = null; if (w != null) abre(); }); return null;
            case "instala":
                if (podeInstalar()) instala();
                else ui.post(() -> { Motor.prefs().edit().putLong("querApk", System.currentTimeMillis()).commit(); try { startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()))); } catch (ActivityNotFoundException e) { Motor.prefs().edit().remove("querApk").apply(); evento("instala", JSONObject.quote("Libere “instalar apps desconhecidos” para o Corta Tudo nos ajustes do Android.")); } });
                return null;
            case "aquece": Motor.reserva(); return null;
            case "info": {
                Motor.Saida s = Motor.roda("yt", Arrays.asList("-J", "--flat-playlist", "--no-playlist", "-I", "1:300", "--no-warnings", "--", a.getString("url")), null, null);
                if (s.code != 0 || s.out.trim().isEmpty()) throw new IOException(Tarefas.erroYt(s.err)); JSONObject j = new JSONObject(s.out);
                /* o download reaproveita esta busca; se o link vencer, o yt-dlp busca de novo sozinho */
                if (!j.has("entries")) { File f = new File(Motor.tmp, "info-" + (a.getString("url").contains("instagram.com") ? "instagram.com-" : "") + id + "-" + System.currentTimeMillis() + ".json"); Motor.escreve(f, s.out); j.put("_arq", f.getPath()); } return j;
            }
            case "run": { List<String> l = new ArrayList<>(); JSONArray x = a.getJSONArray("args"); for (int i = 0; i < x.length(); i++) l.add(x.getString(i)); String b = a.getString("bin"); if (!b.equals("ff") && !b.equals("probe")) throw new IOException(b); Motor.Saida s = Motor.roda(b, l, null, null); return new JSONObject().put("code", s.code).put("out", s.out).put("err", s.err); }
            case "job": ui.post(this::permissoes); Tarefas.nova(this, a); return null;
            case "jobs": { JSONArray l = new JSONArray(); synchronized (Tarefas.todas) { for (Tarefas.T t : Tarefas.todas.values()) l.put(t.json()); } return l; }
            case "cancel": Tarefas.cancela(a.getString("id")); return null;
            case "ack": Tarefas.todas.remove(a.getString("id")); return null;
            case "mkdir": Motor.seguro(a.getString("path")).mkdirs(); return null;
            case "del": Motor.apaga(Motor.seguro(a.getString("path"))); return null;
            case "read": return Motor.le(Motor.seguro(a.getString("path")));
            case "ls": { JSONArray l = new JSONArray(); File[] f = Motor.seguro(a.getString("path")).listFiles(); if (f != null) for (File x : f) if (x.isFile()) l.put(new JSONObject().put("path", x.getPath()).put("size", x.length())); return l; }
            case "url": { File f = Motor.seguro(a.getString("path")); if (!f.exists()) throw new FileNotFoundException("Arquivo não encontrado."); return Uri.fromFile(f).toString(); }
            case "projects": { JSONArray l = new JSONArray(); File[] f = Motor.proj.listFiles(); if (f != null) for (File x : f) if (x.getName().endsWith(".json")) try { l.put(new JSONObject(Motor.le(x))); } catch (Exception e) { } return l; }
            case "saveProject": Motor.escreve(projeto(a.getString("id")), a.toString()); return null;
            case "delProject": { projeto(a.getString("id")).delete(); JSONArray p = a.getJSONArray("paths"); for (int i = 0; i < p.length(); i++) { File f = Motor.seguro(p.getString(i)); f.delete(); new File(f.getPath() + ".previa.mp4").delete(); if (!f.getParentFile().getCanonicalFile().equals(Motor.media.getCanonicalFile())) f.getParentFile().delete(); } return null; }
            case "saveText": { File f = new File(Motor.tmp, "texto-" + id); Motor.escreve(f, a.getString("text")); try { return Tarefas.salva(this, f, a.getString("name").replaceAll("[\\\\/:*?\"<>|]+", " "), "texto", null); } finally { f.delete(); } }
            case "status": { JSONArray l = new JSONArray(); for (String n : new String[]{"tiny", "base", "small", "turbo"}) { File f = Motor.modelo(n); if (f.exists()) l.put(new JSONObject().put("name", n).put("size", f.length())); } return new JSONObject().put("yt", Motor.versaoYt()).put("ig", Motor.cookies.exists()).put("models", l); }
            case "delModel": Motor.modelo(a.getString("name")).delete(); return null;
            case "update": return Motor.atualizaYt();
            case "login": ui.post(() -> startActivity(new Intent(this, Login.class))); return null;
            case "logout": ui.post(Login::sai); return null;
            case "exit": ui.post(() -> moveTaskToBack(true)); return null;
            case "clip": ui.post(() -> { ClipData c = ((ClipboardManager) getSystemService(CLIPBOARD_SERVICE)).getPrimaryClip(); CharSequence t = c != null && c.getItemCount() > 0 ? c.getItemAt(0).coerceToText(this) : null; volta(id, t == null ? "" : t.toString()); }); return ESPERA;
            case "open": case "share": {
                Uri u = Uri.parse(a.getString("uri")); if (!"content".equals(u.getScheme())) throw new IOException("Abra pela Galeria."); boolean abre = m.equals("open");
                Intent i = new Intent(abre ? Intent.ACTION_VIEW : Intent.ACTION_SEND).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION); if (abre) i.setDataAndType(u, a.getString("mime")); else { i.setType(a.getString("mime")).putExtra(Intent.EXTRA_STREAM, u); i.setClipData(ClipData.newRawUri("", u)); }
                ui.post(() -> { try { startActivity(abre ? i : Intent.createChooser(i, null)); volta(id, null); } catch (ActivityNotFoundException e) { falha(id, new IOException("Nenhum app abre esse arquivo.")); } }); return ESPERA;
            }
            case "pick": ui.post(() -> {
                if (escolha != 0) volta(escolha, new JSONArray()); escolha = id; String[] t = a.optString("accept", "video/*").split(",");
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(t.length > 1 ? "*/*" : t[0]).putExtra(Intent.EXTRA_ALLOW_MULTIPLE, a.optBoolean("multi")); if (t.length > 1) i.putExtra(Intent.EXTRA_MIME_TYPES, t);
                try { startActivityForResult(i, 1); } catch (ActivityNotFoundException e) { escolha = 0; falha(id, e); }
            }); return ESPERA;
            default: throw new IOException(m);
        }
    }
    private File projeto(String id) throws IOException { if (!id.matches("[a-z0-9]{1,20}")) throw new IOException("id"); return new File(Motor.proj, id + ".json"); }

    @Override protected void onActivityResult(int q, int r, Intent d) {
        if (q != 1 || escolha == 0) return; final int id = escolha; escolha = 0; final List<Uri> l = new ArrayList<>();
        if (r == RESULT_OK && d != null) { if (d.getClipData() != null) for (int i = 0; i < d.getClipData().getItemCount(); i++) l.add(d.getClipData().getItemAt(i).getUri()); else if (d.getData() != null) l.add(d.getData()); }
        ex.execute(() -> { try { JSONArray o = new JSONArray(); for (Uri u : l) o.put(importa(u)); volta(id, o); } catch (Exception e) { falha(id, e); } });
    }
    private JSONObject importa(Uri u) throws Exception {
        String n = "video.mp4"; long tam = 0; try (Cursor c = getContentResolver().query(u, null, null, null, null)) { if (c != null && c.moveToFirst()) { int k = c.getColumnIndex(OpenableColumns.DISPLAY_NAME), z = c.getColumnIndex(OpenableColumns.SIZE); if (k >= 0 && c.getString(k) != null) n = c.getString(k); if (z >= 0) tam = c.getLong(z); } }
        if (tam > 0 && Motor.media.getUsableSpace() < tam + 100000000L) throw new IOException("Falta espaço no aparelho para copiar “" + n + "”.");
        int p = n.lastIndexOf('.'); String e = p > 0 ? n.substring(p + 1).toLowerCase(Locale.ROOT) : ""; if (!e.matches("[a-z0-9]{2,4}")) { e = MimeTypeMap.getSingleton().getExtensionFromMimeType(getContentResolver().getType(u)); if (e == null) e = "mp4"; }
        File f = new File(Motor.media, UUID.randomUUID().toString().substring(0, 8) + "." + e);
        try (InputStream i = getContentResolver().openInputStream(u); OutputStream o = new FileOutputStream(f)) { if (i == null) throw new IOException("Não deu para abrir o arquivo."); Motor.copia(i, o, null); } catch (IOException x) { f.delete(); throw x; }
        return new JSONObject().put("path", f.getPath()).put("name", n);
    }
    private void compartilhado() {
        Intent i = pendente; pendente = null; if (i == null || !Intent.ACTION_SEND.equals(i.getAction()) || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        final Uri u = i.getParcelableExtra(Intent.EXTRA_STREAM); String t = i.getStringExtra(Intent.EXTRA_TEXT);
        if (u != null && "content".equals(u.getScheme())) ex.execute(() -> { try { evento("share", importa(u).toString()); } catch (Exception e) { evento("motor", JSONObject.quote(String.valueOf(e.getMessage()))); } });
        else if (t != null) try { evento("share", new JSONObject().put("text", t).toString()); } catch (JSONException e) { }
    }
    private void permissoes() {
        String p = Build.VERSION.SDK_INT >= 33 ? Manifest.permission.POST_NOTIFICATIONS : Build.VERSION.SDK_INT < 29 ? Manifest.permission.WRITE_EXTERNAL_STORAGE : null;
        if (p != null && checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED && !Motor.prefs().getBoolean("ped" + p.length(), false)) { if (Build.VERSION.SDK_INT >= 33) Motor.prefs().edit().putBoolean("ped" + p.length(), true).apply(); requestPermissions(new String[]{p}, 2); }
    }
}
