package br.cortatudo.app;

import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import java.io.*;
import java.util.concurrent.*;

/** Resolve os desafios em JavaScript do YouTube no motor do WebView: cerca de 1 s, contra 40 s ou mais no QuickJS.
 *  A página é vazia e isolada: sem rede, sem arquivos e sem acesso às funções do aplicativo. */
final class Js {
    private static final Handler ui = new Handler(Looper.getMainLooper());
    private static final String PAGINA = "<script>try{var w=new Worker(URL.createObjectURL(new Blob(['self.console={log:function(x){postMessage(String(x))}};\\n',J.codigo()])));w.onmessage=function(e){J.fim(e.data)};w.onerror=function(){J.fim('')}}catch(e){J.fim('')}</script>";

    /** O ct.py escreve o programa em f e espera f.r; sem resposta útil, ele mesmo usa o QuickJS. */
    static void atende(File f) {
        new Thread(() -> {
            String r = ""; try { if (f.getCanonicalPath().startsWith(Motor.tmp.getCanonicalPath() + "/")) r = resolve(Motor.le(f)); } catch (Throwable e) { }
            try { Motor.escreve(new File(f.getPath() + ".r"), r); } catch (IOException e) { }
        }).start();
    }
    private static String resolve(final String codigo) throws Exception {
        final BlockingQueue<String> q = new ArrayBlockingQueue<>(1); final WebView[] v = new WebView[1];
        ui.post(() -> {
            try {
                WebView w = v[0] = new WebView(Motor.app); WebSettings s = w.getSettings(); s.setJavaScriptEnabled(true); s.setBlockNetworkLoads(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false);
                w.addJavascriptInterface(new Object() { @JavascriptInterface public String codigo() { return codigo; } @JavascriptInterface public void fim(String r) { q.offer(r == null ? "" : r); } }, "J");
                w.loadDataWithBaseURL(null, PAGINA, "text/html", "utf-8", null);
            } catch (Throwable e) { q.offer(""); }
        });
        try { String r = q.poll(60, TimeUnit.SECONDS); return r == null ? "" : r; } finally { ui.post(() -> { if (v[0] != null) v[0].destroy(); }); }
    }
}
