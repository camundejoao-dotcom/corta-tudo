package br.cortatudo.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.system.Os;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import java.util.zip.*;

/** Prepara e executa os programas embutidos: Python + yt-dlp, FFmpeg e whisper.cpp. */
final class Motor {
    interface Linha { void le(String s); }
    static final class Saida { int code; String out = "", err = ""; }
    /** Permite cancelar o processo que estiver rodando. */
    static final class Controle {
        volatile boolean off; volatile Process p;
        void cancela() { off = true; Process x = p; if (x != null) mata(x); }
    }

    static File base, bin, lib, tmp, media, proj, modelos, fontes, cookies;
    private static File ytdlp;
    static Context app;
    private static boolean pronto;

    static void pastas(Context c) {
        if (app != null) return;
        app = c.getApplicationContext();
        base = new File(app.getNoBackupFilesDir(), "motor"); lib = new File(app.getApplicationInfo().nativeLibraryDir); bin = new File(base, "bin");
        tmp = new File(app.getCacheDir(), "t"); media = new File(app.getFilesDir(), "m"); proj = new File(app.getFilesDir(), "proj"); modelos = new File(app.getFilesDir(), "modelos"); fontes = new File(base, "fontes");
        cookies = new File(app.getNoBackupFilesDir(), "ig.txt"); ytdlp = new File(base, "yt-dlp");
        for (File f : new File[]{base, bin, tmp, media, proj, modelos, fontes}) f.mkdirs();
    }

    static SharedPreferences prefs() { return app.getSharedPreferences("ct", Context.MODE_PRIVATE); }

    /** Só descompacta na primeira vez ou depois de atualizar o aplicativo. */
    static synchronized void prepara() throws IOException {
        if (pronto) return;
        long v = 0; try { v = app.getPackageManager().getPackageInfo(app.getPackageName(), 0).lastUpdateTime; } catch (Exception e) { }
        File ok = new File(base, "ok");
        if (!ok.exists() || !String.valueOf(v).equals(le(ok))) {
            ok.delete(); apaga(new File(base, "usr")); apaga(fontes); fontes.mkdirs();
            try (ZipInputStream z = new ZipInputStream(new BufferedInputStream(app.getAssets().open("motor.zip"), 1 << 16))) {
                String raiz = base.getCanonicalPath() + "/"; ZipEntry e;
                while ((e = z.getNextEntry()) != null) {
                    File f = new File(base, e.getName()); if (!f.getCanonicalPath().startsWith(raiz)) throw new IOException("zip");
                    if (e.isDirectory()) f.mkdirs(); else { f.getParentFile().mkdirs(); try (OutputStream o = new FileOutputStream(f)) { copia(z, o, null); } }
                }
            }
            try (InputStream i = app.getAssets().open("ct.py"); OutputStream o = new FileOutputStream(new File(base, "ct.py"))) { copia(i, o, null); }
            for (String n : app.getAssets().list("fonts")) try (InputStream i = app.getAssets().open("fonts/" + n); OutputStream o = new FileOutputStream(new File(fontes, n))) { copia(i, o, null); }
            escreve(new File(base, "fonts.conf"), "<?xml version=\"1.0\"?><!DOCTYPE fontconfig SYSTEM \"fonts.dtd\"><fontconfig><dir>" + fontes + "</dir><dir>/system/fonts</dir><cachedir>" + new File(app.getCacheDir(), "fc") + "</cachedir></fontconfig>");
            prefs().edit().remove("ytv").apply(); escreve(ok, String.valueOf(v));
        }
        String[][] l = {{"ffmpeg", "libffmpeg.so"}, {"ffprobe", "libffprobe.so"}, {"qjs", "libqjs.so"}};
        for (String[] x : l) { File f = new File(bin, x[0]); f.delete(); try { Os.symlink(new File(lib, x[1]).getPath(), f.getPath()); } catch (Exception e) { throw new IOException(e); } }
        pronto = true;
    }

    private static String[] comando(String b, List<String> args) {
        List<String> c = new ArrayList<>();
        if (b.equals("ff")) c.add(new File(lib, "libffmpeg.so").getPath());
        else if (b.equals("probe")) c.add(new File(lib, "libffprobe.so").getPath());
        else if (b.equals("wh")) c.add(new File(lib, novo() ? "libwhisper82.so" : "libwhisper.so").getPath());
        else {
            c.add(new File(lib, "libpython.so").getPath()); c.add(new File(base, "ct.py").getPath()); if (args.contains("--ct-prepara")) { c.addAll(args); return c.toArray(new String[0]); }
            c.addAll(Arrays.asList("--cache-dir", new File(base, "yc").getPath(), "--js-runtimes", "quickjs:" + new File(bin, "qjs"), "--ffmpeg-location", bin.getPath()));
            String url = args.isEmpty() ? "" : args.get(args.size() - 1);
            if (url.contains("instagram.com") && cookies.exists()) c.addAll(Arrays.asList("--cookies", cookies.getPath()));
        }
        c.addAll(args); return c.toArray(new String[0]);
    }
    /** Processadores com dotprod e fp16 usam a versão rápida do Whisper. */
    private static boolean novo() { try { String s = le(new File("/proc/cpuinfo")); return s.contains("asimddp") && s.contains("asimdhp"); } catch (IOException e) { return false; } }

    static Saida roda(String b, List<String> args, final Linha linha, Controle ctl) throws IOException, InterruptedException {
        prepara();
        if (ctl != null && ctl.off) throw new InterruptedException();
        Process r = b.equals("yt") && !args.contains("--ct-prepara") ? pega() : null; final Process p;
        if (r != null) { p = r; OutputStream o = p.getOutputStream(); String[] c = comando(b, args); o.write((new org.json.JSONArray(Arrays.asList(c).subList(2, c.length)) + "\n").getBytes(StandardCharsets.UTF_8)); o.flush(); }
        else p = abre(comando(b, args));
        if (ctl != null) { ctl.p = p; if (ctl.off) mata(p); }
        p.getOutputStream().close();
        final StringBuilder err = new StringBuilder(); final boolean limita = linha != null;
        Thread t = new Thread(() -> leitura(p.getErrorStream(), err, linha, true)); t.start();
        StringBuilder out = new StringBuilder(); leitura(p.getInputStream(), out, linha, limita);
        t.join(); Saida s = new Saida(); s.code = p.waitFor(); s.out = out.toString(); s.err = err.toString();
        if (ctl != null) { ctl.p = null; if (ctl.off) throw new InterruptedException(); }
        return s;
    }

    /* ---------- yt-dlp já aberto, à espera do link: abrir o Python e carregar tudo custa segundos no celular ---------- */
    private static Process reserva; private static String reservaK;
    private static String chaveYt() { return ytdlp.lastModified() + "." + ytdlp.length(); }
    private static boolean vivo(Process p) { try { p.exitValue(); return false; } catch (IllegalThreadStateException e) { return true; } }
    static synchronized void reserva() {
        try {
            prepara(); if (reserva != null && vivo(reserva) && chaveYt().equals(reservaK)) return;
            if (reserva != null) reserva.destroy(); reserva = null; String k = chaveYt();
            reserva = abre(new String[]{new File(lib, "libpython.so").getPath(), new File(base, "ct.py").getPath(), "--ct-espera"}); reservaK = k;
        } catch (Exception e) { reserva = null; }
    }
    private static synchronized Process pega() { Process p = reserva; reserva = null; if (p == null) return null; if (vivo(p) && chaveYt().equals(reservaK)) return p; p.destroy(); return null; }

    private static Process abre(String[] cmd) throws IOException {
        ProcessBuilder pb = new ProcessBuilder(cmd); Map<String, String> e = pb.environment();
        String usr = new File(base, "usr").getPath();
        e.put("LD_LIBRARY_PATH", usr + "/lib"); e.put("PYTHONHOME", usr); e.put("SSL_CERT_FILE", usr + "/etc/tls/cert.pem"); e.put("HOME", base.getPath()); e.put("TMPDIR", tmp.getPath());
        e.put("PATH", bin + ":" + System.getenv("PATH")); e.put("FONTCONFIG_FILE", base + "/fonts.conf"); e.put("PYTHONIOENCODING", "utf-8"); e.put("CT_ZIP", ytdlp.getPath());
        e.put("CT_JS", "1"); tmp.mkdirs(); pb.directory(tmp); return pb.start();
    }
    private static void leitura(InputStream i, StringBuilder b, Linha l, boolean limita) {
        try (Reader r = new BufferedReader(new InputStreamReader(i, StandardCharsets.UTF_8), 1 << 14)) {
            StringBuilder ln = new StringBuilder(); int c;
            while ((c = r.read()) != -1) {
                b.append((char) c);
                if (limita && b.length() > 400000) b.delete(2000, 200000);
                if (c == '\n' || c == '\r') { if (ln.length() > 8 && ln.charAt(0) == '[' && ln.indexOf("[ct-js] ") == 0) { Js.atende(new File(ln.substring(8))); b.setLength(Math.max(0, b.length() - ln.length() - 1)); } else if (l != null && ln.length() > 0) l.le(ln.toString()); ln.setLength(0); } else ln.append((char) c);
            }
        } catch (IOException e) { /* o processo foi encerrado */ }
    }

    /** Encerra o processo e os filhos dele (o yt-dlp abre o FFmpeg). */
    static void mata(Process p) {
        try {
            java.util.regex.Matcher m = java.util.regex.Pattern.compile("pid=(\\d+)").matcher(p.toString());
            if (m.find()) filhos(Integer.parseInt(m.group(1)));
        } catch (Exception e) { }
        p.destroy();
    }
    private static void filhos(int pai) {
        File[] l = new File("/proc").listFiles(); if (l == null) return;
        for (File f : l) if (f.getName().matches("\\d+")) try {
            String s = le(new File(f, "stat")); String[] a = s.substring(s.lastIndexOf(')') + 2).split(" ");
            if (Integer.parseInt(a[1]) == pai) { int id = Integer.parseInt(f.getName()); filhos(id); android.os.Process.killProcess(id); }
        } catch (Exception e) { }
    }

    /* ---------- downloads diretos ---------- */
    static final Map<String, String> MODELOS = new HashMap<>();
    static { MODELOS.put("tiny", "ggml-tiny-q5_1.bin"); MODELOS.put("base", "ggml-base-q5_1.bin"); MODELOS.put("small", "ggml-small-q5_1.bin"); MODELOS.put("turbo", "ggml-large-v3-turbo-q5_0.bin"); }
    static File modelo(String n) { String f = MODELOS.get(n); if (f == null) throw new IllegalArgumentException("modelo"); return new File(modelos, f); }

    interface Progresso { void p(double x); }
    /** Baixa com retomada; só troca o nome quando o tamanho bate. */
    static void baixa(String url, File dest, Progresso pr, Controle ctl) throws IOException, InterruptedException {
        File part = new File(dest.getPath() + ".parte"); IOException ult = null;
        for (int n = 0; n < 4; n++) {
            try {
                long tem = part.length(); HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                c.setConnectTimeout(20000); c.setReadTimeout(30000); if (tem > 0) c.setRequestProperty("Range", "bytes=" + tem + "-");
                int k = c.getResponseCode(); if (k == 416) { part.delete(); continue; }
                if (k != 200 && k != 206) throw new IOException("O servidor respondeu " + k + ".");
                if (k == 200) tem = 0; String cl = c.getHeaderField("Content-Length"); long tot = cl == null ? -1 : tem + Long.parseLong(cl);
                if (tot > 0 && dest.getParentFile().getUsableSpace() < tot - tem + 50000000L) throw new FileNotFoundException("Falta espaço no aparelho.");
                try (InputStream i = c.getInputStream(); OutputStream o = new FileOutputStream(part, k == 206)) {
                    byte[] b = new byte[1 << 16]; int r; long f = tem;
                    while ((r = i.read(b)) > 0) { if (ctl != null && ctl.off) throw new InterruptedException(); o.write(b, 0, r); f += r; if (pr != null && tot > 0) pr.p((double) f / tot); }
                }
                if (tot > 0 && part.length() != tot) throw new IOException("O download parou no meio.");
                if (!part.renameTo(dest)) throw new IOException("Não deu para guardar o arquivo."); return;
            } catch (FileNotFoundException e) { throw e; } catch (IOException e) { ult = e; Thread.sleep(1500L * (n + 1)); }
        }
        throw ult;
    }

    static String versaoYt() {
        String v = prefs().getString("ytv", null); if (v != null) return v;
        try { v = roda("yt", Collections.singletonList("--version"), null, null).out.trim(); if (!v.isEmpty()) prefs().edit().putString("ytv", v).apply(); return v; } catch (Exception e) { return "?"; }
    }
    /** Busca o yt-dlp oficial mais novo e confere o SHA-256 publicado junto. */
    static String atualizaYt() throws Exception { synchronized (travaYt) { return atualiza(); } }
    private static final Object travaYt = new Object(); /* separada da de prepara(): atualizar não pode segurar uma busca */
    /** Deixa o yt-dlp compilado para a primeira busca não esperar por isso. */
    static void aquece() throws Exception { synchronized (travaYt) { String k = ytdlp.lastModified() + "." + new File(base, "ok").lastModified(); if (!k.equals(prefs().getString("quente", "")) && roda("yt", Collections.singletonList("--ct-prepara"), null, null).code == 0) prefs().edit().putString("quente", k).apply(); } versaoYt(); }
    private static String atualiza() throws Exception {
        prepara(); String u = "https://github.com/yt-dlp/yt-dlp/releases/latest/download/"; File n = new File(base, "novo"), s = new File(base, "somas"); n.delete(); s.delete();
        baixa(u + "SHA2-256SUMS", s, null, null); String soma = null; for (String l : le(s).split("\n")) if (l.trim().endsWith(" yt-dlp")) soma = l.trim().split("\\s+")[0]; s.delete();
        if (soma == null) throw new IOException("Não achei a conferência do arquivo.");
        if (!soma.equals(sha(ytdlp))) { baixa(u + "yt-dlp", n, null, null); if (!soma.equals(sha(n))) { n.delete(); throw new IOException("O arquivo veio corrompido."); } if (!n.renameTo(ytdlp)) throw new IOException("Não deu para trocar o motor."); prefs().edit().remove("ytv").apply(); }
        prefs().edit().putLong("ytd", System.currentTimeMillis()).apply(); return versaoYt();
    }
    static void diaria() throws Exception { aquece(); if (System.currentTimeMillis() - prefs().getLong("ytd", 0) > 86400000L) try { atualizaYt(); aquece(); } catch (Exception e) { } }

    /* ---------- arquivos ---------- */
    static String sha(File f) throws Exception { MessageDigest d = MessageDigest.getInstance("SHA-256"); try (InputStream i = new FileInputStream(f)) { byte[] b = new byte[1 << 16]; int r; while ((r = i.read(b)) > 0) d.update(b, 0, r); } StringBuilder s = new StringBuilder(); for (byte x : d.digest()) s.append(String.format("%02x", x)); return s.toString(); }
    static String le(File f) throws IOException { try (InputStream i = new FileInputStream(f)) { ByteArrayOutputStream o = new ByteArrayOutputStream(); copia(i, o, null); return o.toString("UTF-8"); } }
    static void escreve(File f, String s) throws IOException { f.getParentFile().mkdirs(); File t = new File(f.getPath() + "~"); try (OutputStream o = new FileOutputStream(t)) { o.write(s.getBytes(StandardCharsets.UTF_8)); } if (!t.renameTo(f)) throw new IOException("Não deu para gravar."); }
    static void copia(InputStream i, OutputStream o, Controle c) throws IOException { byte[] b = new byte[1 << 16]; int r; while ((r = i.read(b)) > 0) { if (c != null && c.off) throw new InterruptedIOException(); o.write(b, 0, r); } }
    static void apaga(File f) { File[] l = f.listFiles(); if (l != null) for (File x : l) apaga(x); f.delete(); }
    /** A página só mexe nas pastas do próprio aplicativo. */
    static File seguro(String p) throws IOException { File f = new File(p).getCanonicalFile(); for (File r : new File[]{tmp, media, proj}) if (f.getPath().startsWith(r.getCanonicalPath() + "/")) return f; throw new IOException("Caminho não permitido."); }
}
