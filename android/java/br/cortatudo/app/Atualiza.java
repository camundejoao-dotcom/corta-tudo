package br.cortatudo.app;

import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.*;
import java.util.Properties;
import java.util.zip.*;

/** Atualização pela branch "download". Só aceita o que estiver assinado com a mesma chave do APK. Java puro, testável fora do Android. */
final class Atualiza {
    static final String BASE = "https://raw.githubusercontent.com/camundejoao-dotcom/corta-tudo/download/";
    static final class Nova { int v; boolean apk; String nome, nota, sha; }
    final File dir; final int apk; final PublicKey chave;

    Atualiza(File dir, int apk, PublicKey chave) { this.dir = dir; this.apk = apk; this.chave = chave; }

    /** Páginas mais novas que as do APK que já foram baixadas; 0 se não houver. */
    synchronized int versao() {
        int m = 0; String[] l = dir.list(); if (l != null) for (String n : l) if (n.matches("\\d{1,9}")) m = Math.max(m, Integer.parseInt(n)); return m > apk ? m : 0;
    }
    synchronized File pagina() { int v = versao(); return v == 0 ? null : new File(dir, v + "/index.html"); }
    /** Tira uma versão com defeito e lembra dela, para não baixar de novo. */
    synchronized void descarta() { int v = versao(); if (v == 0) return; apaga(new File(dir, String.valueOf(v))); try { new File(dir, v + ".ruim").createNewFile(); } catch (IOException e) { } }

    /** null = nada novo. Páginas novas já voltam baixadas; quando a parte Android mudou, volta apk = true e o APK é baixado só depois do toque. */
    Nova procura(String base) throws Exception {
        Properties p = new Properties(); p.load(new InputStreamReader(new ByteArrayInputStream(busca(base + "atualizacao.txt?" + System.currentTimeMillis() / 60000, 20000)), "UTF-8"));
        int v = Integer.parseInt(p.getProperty("versao")), min = Integer.parseInt(p.getProperty("apk")); String nome = p.getProperty("nome"), nota = p.getProperty("nota", ""), web = p.getProperty("web"), sa = p.getProperty("shaapk");
        Signature s = Signature.getInstance("SHA256withRSA"); s.initVerify(chave); s.update((v + "\n" + min + "\n" + nome + "\n" + nota + "\n" + web + "\n" + sa).getBytes("UTF-8"));
        if (!s.verify(hex(p.getProperty("assinatura")))) throw new SecurityException("assinatura");
        Nova n = new Nova(); n.v = v; n.nome = nome; n.nota = nota; n.sha = sa;
        if (v <= Math.max(apk, versao()) || new File(dir, v + ".ruim").exists() && min <= apk) return null;
        if (min > apk) { n.apk = true; return n; }
        byte[] z = busca(base + "web-" + v + ".zip", 30000000);
        if (!MessageDigest.isEqual(MessageDigest.getInstance("SHA-256").digest(z), hex(web))) throw new SecurityException("sha256");
        synchronized (this) {
            File t = new File(dir, "novo"), f = new File(dir, String.valueOf(v)); apaga(t); t.mkdirs(); String raiz = t.getCanonicalPath() + "/";
            try (ZipInputStream i = new ZipInputStream(new ByteArrayInputStream(z))) {
                ZipEntry e; while ((e = i.getNextEntry()) != null) {
                    File x = new File(t, e.getName()); if (!x.getCanonicalPath().startsWith(raiz)) throw new IOException("zip"); if (e.isDirectory()) { x.mkdirs(); continue; }
                    x.getParentFile().mkdirs(); try (FileOutputStream o = new FileOutputStream(x)) { byte[] b = new byte[65536]; int r; while ((r = i.read(b)) > 0) o.write(b, 0, r); o.getFD().sync(); }
                }
            }
            if (!new File(t, "index.html").exists() || !t.renameTo(f)) throw new IOException("gravar");
        }
        return n;
    }
    /** Apaga páginas velhas. Só ao abrir o app: a versão em uso não pode sumir debaixo da tela. */
    synchronized void limpa() { int v = versao(); File[] l = dir.listFiles(); if (l != null) for (File f : l) if (f.isDirectory() && !f.getName().equals(String.valueOf(v))) apaga(f); }

    static byte[] busca(String u, int max) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection(); c.setConnectTimeout(15000); c.setReadTimeout(30000); c.setUseCaches(false);
        try {
            if (c.getResponseCode() != 200) throw new IOException("O servidor respondeu " + c.getResponseCode() + ".");
            try (InputStream i = c.getInputStream()) { ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[65536]; int r; while ((r = i.read(b)) > 0) { o.write(b, 0, r); if (o.size() > max) throw new IOException("grande demais"); } return o.toByteArray(); }
        } finally { c.disconnect(); }
    }
    static byte[] hex(String s) { byte[] r = new byte[s.length() / 2]; for (int i = 0; i < r.length; i++) r[i] = (byte) Integer.parseInt(s.substring(2 * i, 2 * i + 2), 16); return r; }
    private static void apaga(File f) { File[] l = f.listFiles(); if (l != null) for (File x : l) apaga(x); f.delete(); }
}
