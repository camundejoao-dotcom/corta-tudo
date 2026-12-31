package br.cortatudo.app;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.*;
import android.provider.MediaStore;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.*;
import org.json.*;

/** Fila de downloads, legendas e exportações. Roda em primeiro plano para o Android não interromper. */
public class Tarefas extends Service {
    static final class T {
        String id, title, state = "fila", label = "", err; JSONObject meta; JSONArray steps, files = new JSONArray(); volatile double p; final Motor.Controle ctl = new Motor.Controle();
        JSONObject json() { try { return new JSONObject().put("id", id).put("title", title).put("state", state).put("label", label).put("p", p).put("err", err).put("meta", meta).put("files", files); } catch (JSONException e) { return new JSONObject(); } }
    }
    interface Ouvinte { void muda(JSONObject j); }
    static final Map<String, T> todas = Collections.synchronizedMap(new LinkedHashMap<>());
    static volatile Ouvinte ouvinte;
    private static final ExecutorService fila = Executors.newSingleThreadExecutor();
    private static int ativas; private static Tarefas eu;
    private static final Object trava = new Object();

    static void nova(Context c, JSONObject a) throws JSONException {
        final T t = new T(); t.id = a.getString("id"); t.title = a.optString("title"); t.meta = a.optJSONObject("meta"); t.steps = a.getJSONArray("steps");
        final Context app = c.getApplicationContext(); todas.put(t.id, t); synchronized (trava) { ativas++; } avisa(t);
        try { Intent i = new Intent(app, Tarefas.class); if (Build.VERSION.SDK_INT >= 26) app.startForegroundService(i); else app.startService(i); } catch (RuntimeException e) { /* sem serviço a tarefa ainda roda com o app aberto */ }
        fila.execute(() -> { PowerManager.WakeLock w = ((PowerManager) app.getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ct:t"); w.acquire(4 * 3600000L); try { roda(app, t); } finally { if (w.isHeld()) w.release(); synchronized (trava) { if (--ativas == 0 && eu != null) eu.fim(t); } } });
    }
    static boolean ocupado() { synchronized (trava) { return ativas > 0; } }
    static void cancela(String id) { T t = todas.get(id); if (t != null) t.ctl.cancela(); }
    private static void avisa(T t) { Ouvinte o = ouvinte; if (o != null) o.muda(t.json()); }

    private static final Pattern TEMPO = Pattern.compile("time=(\\d+):(\\d+):([\\d.]+)"), PCT = Pattern.compile("\\[download\\]\\s+([\\d.]+)%"), WH = Pattern.compile("progress =\\s*(\\d+)%");
    private static List<String> lista(JSONArray a) throws JSONException { List<String> l = new ArrayList<>(); for (int i = 0; i < a.length(); i++) l.add(a.getString(i)); return l; }

    private static void roda(Context c, final T t) {
        double soma = 0, feito = 0; for (int i = 0; i < t.steps.length(); i++) soma += t.steps.optJSONObject(i).optDouble("w", 0); if (soma <= 0) soma = 1;
        t.state = "run"; final double tot = soma;
        try {
            for (int i = 0; i < t.steps.length(); i++) {
                if (t.ctl.off) throw new InterruptedException();
                final JSONObject s = t.steps.getJSONObject(i); final double w = s.optDouble("w", 0), b0 = feito, dur = s.optDouble("dur", 0); if (s.has("label")) t.label = s.getString("label");
                final long[] ult = {0}; final Motor.Progresso pr = x -> { t.p = Math.max(t.p, Math.min(1, (b0 + w * Math.max(0, Math.min(1, x))) / tot)); long n = SystemClock.elapsedRealtime(); if (n - ult[0] > 300) { ult[0] = n; avisa(t); Tarefas e = eu; if (e != null) e.mostra(t); } }; pr.p(0);
                passo(c, t, s, pr, dur); feito += w;
            }
            t.state = "ok"; t.p = 1;
        } catch (InterruptedException | InterruptedIOException e) { t.state = "cancelado"; }
        catch (Throwable e) { t.state = t.ctl.off ? "cancelado" : "erro"; t.err = e.getMessage() == null ? e.toString() : e.getMessage(); }
        if (!t.state.equals("ok") && t.meta != null && t.meta.has("dir")) try { Motor.apaga(Motor.seguro(t.meta.getString("dir"))); } catch (Exception e) { }
        t.steps = new JSONArray(); avisa(t);
    }

    private static void passo(Context c, T t, JSONObject s, final Motor.Progresso pr, final double dur) throws Exception {
        String b = s.getString("bin");
        if (b.equals("arq")) Motor.escreve(Motor.seguro(s.getString("path")), s.getString("text"));
        else if (b.equals("ff") || b.equals("yt")) {
            final int[] fase = {-1}; final double[] ant = {101};
            Motor.Linha l = x -> {
                Matcher m = TEMPO.matcher(x); if (m.find()) { if (dur > 0) pr.p((Integer.parseInt(m.group(1)) * 3600 + Integer.parseInt(m.group(2)) * 60 + Double.parseDouble(m.group(3))) / dur); return; }
                m = PCT.matcher(x); if (m.find()) { double v = Double.parseDouble(m.group(1)); if (v < ant[0] - 40) fase[0]++; ant[0] = v; pr.p(fase[0] <= 0 ? v / 100 * .8 : .8 + v / 100 * .15); }
            };
            Motor.Saida o = Motor.roda(b, lista(s.getJSONArray("args")), l, t.ctl);
            if (o.code != 0 && s.optJSONArray("alt") != null) o = Motor.roda(b, lista(s.getJSONArray("alt")), l, t.ctl);
            if (o.code != 0) throw new IOException(fim(b.equals("yt") ? erroYt(o.err) : o.err));
        } else if (b.equals("modelo")) {
            File f = Motor.modelo(s.getString("model")); if (!f.exists()) Motor.baixa("https://huggingface.co/ggerganov/whisper.cpp/resolve/main/" + f.getName(), f, pr, t.ctl);
        } else if (b.equals("wh")) {
            List<String> a = new ArrayList<>(Arrays.asList("-m", Motor.modelo(s.getString("model")).getPath(), "-f", Motor.seguro(s.getString("wav")).getPath(), "-l", s.optString("lang", "auto"), "-oj", "-of", Motor.seguro(s.getString("out")).getPath(), "-ml", "1", "-sow", "-pp", "-sns", "-t", String.valueOf(Math.max(2, Math.min(4, Runtime.getRuntime().availableProcessors() / 2))), "--vad", "-vm", new File(Motor.base, "usr/silero.bin").getPath(), "-vp", "120"));
            if (s.optBoolean("translate")) a.add("-tr"); if (!s.optString("prompt").isEmpty()) a.addAll(Arrays.asList("--prompt", s.getString("prompt")));
            Motor.Saida o = Motor.roda("wh", a, x -> { Matcher m = WH.matcher(x); if (m.find()) pr.p(Integer.parseInt(m.group(1)) / 100.0); }, t.ctl);
            if (o.code != 0) throw new IOException(o.code == 137 || o.code == 9 ? "Faltou memória. Use um modelo menor." : fim(o.err));
            if (!new File(s.getString("out") + ".json").exists()) Motor.escreve(new File(s.getString("out") + ".json"), "{\"transcription\":[]}");
        } else if (b.equals("save")) {
            File f = Motor.seguro(s.getString("from")), dir = f.isDirectory() ? f : f.getParentFile();
            if (f.isDirectory()) { File m = null; File[] l = f.listFiles(); if (l != null) for (File x : l) if (x.isFile() && (m == null || x.length() > m.length())) m = x; f = m; }
            if (f == null || !f.exists()) throw new IOException("O arquivo final não apareceu.");
            t.files.put(salva(c, f, s.optString("name", f.getName()), s.getString("kind"), t.ctl)); if (s.optBoolean("limpa")) Motor.apaga(dir);
        } else throw new IOException("passo " + b);
    }
    private static String fim(String s) { s = s == null ? "" : s.trim(); return s.length() > 900 ? s.substring(s.length() - 900) : s; }
    static String erroYt(String s) { StringBuilder b = new StringBuilder(); boolean ff = s.contains("ffmpeg exited"); for (String l : s.split("\n")) if (l.contains("ERROR") || ff && (l.startsWith("[ct]") || l.contains("Server returned") || l.contains("Error opening input:") || l.contains("Conversion failed") || l.contains("No space left"))) b.append(l.trim()).append('\n'); return b.length() > 0 ? b.toString() : s; }

    static String mime(String n) { switch (n.substring(n.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT)) { case "mp4": return "video/mp4"; case "mkv": return "video/x-matroska"; case "webm": return "video/webm"; case "mov": return "video/quicktime"; case "mp3": return "audio/mpeg"; case "m4a": return "audio/mp4"; case "opus": case "ogg": return "audio/ogg"; case "wav": return "audio/x-wav"; case "srt": return "application/x-subrip"; default: return "application/octet-stream"; } }
    static JSONObject salva(Context c, File f, String nome, String tipo, Motor.Controle ctl) throws Exception {
        boolean au = tipo.equals("audio"), tx = tipo.equals("texto"); String pasta = (tx ? Environment.DIRECTORY_DOWNLOADS : au ? Environment.DIRECTORY_MUSIC : Environment.DIRECTORY_MOVIES), m = mime(nome); Uri u;
        if (Build.VERSION.SDK_INT >= 29) {
            ContentResolver r = c.getContentResolver(); ContentValues v = new ContentValues(); v.put(MediaStore.MediaColumns.DISPLAY_NAME, nome); v.put(MediaStore.MediaColumns.MIME_TYPE, m); v.put(MediaStore.MediaColumns.RELATIVE_PATH, pasta + "/Corta Tudo"); v.put(MediaStore.MediaColumns.IS_PENDING, 1);
            u = r.insert(tx ? MediaStore.Downloads.EXTERNAL_CONTENT_URI : au ? MediaStore.Audio.Media.EXTERNAL_CONTENT_URI : MediaStore.Video.Media.EXTERNAL_CONTENT_URI, v); if (u == null) throw new IOException("A Galeria não aceitou o arquivo.");
            try (InputStream i = new FileInputStream(f); OutputStream o = r.openOutputStream(u)) { Motor.copia(i, o, ctl); } catch (IOException e) { r.delete(u, null, null); throw e; }
            v.clear(); v.put(MediaStore.MediaColumns.IS_PENDING, 0); r.update(u, v, null, null);
        } else {
            File d = new File(Environment.getExternalStoragePublicDirectory(pasta), "Corta Tudo"); d.mkdirs(); int k = nome.lastIndexOf('.'); File o = new File(d, nome); for (int n = 1; o.exists(); n++) o = new File(d, nome.substring(0, k) + " (" + n + ")" + nome.substring(k));
            try (InputStream i = new FileInputStream(f); OutputStream s = new FileOutputStream(o)) { Motor.copia(i, s, ctl); } catch (FileNotFoundException e) { throw new IOException("Permita o acesso ao armazenamento e tente de novo."); }
            final Uri[] g = new Uri[1]; final CountDownLatch l = new CountDownLatch(1); MediaScannerConnection.scanFile(c, new String[]{o.getPath()}, new String[]{m}, (p, x) -> { g[0] = x; l.countDown(); }); l.await(10, TimeUnit.SECONDS); u = g[0];
        }
        return new JSONObject().put("uri", u == null ? "" : u.toString()).put("name", nome).put("size", f.length()).put("mime", m);
    }

    /* ---------- aviso na barra ---------- */
    private NotificationManager nm;
    private Notification.Builder aviso(String canal) { Intent i = new Intent(this, Main.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER); Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, canal) : new Notification.Builder(this); return b.setSmallIcon(R.drawable.aviso).setColor(0xfff0512d).setContentIntent(PendingIntent.getActivity(this, 0, i, PendingIntent.FLAG_IMMUTABLE)); }
    @Override public void onCreate() { super.onCreate(); nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE); if (Build.VERSION.SDK_INT >= 26) { nm.createNotificationChannel(new NotificationChannel("a", "Em andamento", NotificationManager.IMPORTANCE_LOW)); nm.createNotificationChannel(new NotificationChannel("f", "Terminou", NotificationManager.IMPORTANCE_DEFAULT)); } }
    @Override public int onStartCommand(Intent i, int f, int id) {
        Notification n = aviso("a").setContentTitle("Trabalhando…").setOngoing(true).build();
        try { if (Build.VERSION.SDK_INT >= 29) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC); else startForeground(1, n); } catch (RuntimeException e) { }
        synchronized (trava) { eu = this; if (ativas == 0) { stopForeground(true); stopSelf(); eu = null; } } return START_NOT_STICKY;
    }
    private void mostra(T t) { nm.notify(1, aviso("a").setContentTitle(t.title).setContentText(t.label).setProgress(100, (int) (t.p * 100), false).setOngoing(true).setOnlyAlertOnce(true).build()); }
    private void fim(T t) { if (!Main.visivel && !t.state.equals("cancelado")) nm.notify(2, aviso("f").setContentTitle(t.state.equals("ok") ? "Pronto" : "Não deu certo").setContentText(t.title).setAutoCancel(true).build()); stopForeground(true); stopSelf(); eu = null; }
    @Override public IBinder onBind(Intent i) { return null; }
}
