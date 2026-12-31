package br.cortatudo.app;

import android.app.Activity;
import android.os.Bundle;
import android.view.ViewGroup;
import android.webkit.*;
import android.widget.Toast;
import java.io.File;

/** Página oficial do Instagram. O app só guarda os cookies da sessão, no próprio aparelho. */
public class Login extends Activity {
    private boolean fim;
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); WebView w = new WebView(this); w.setLayoutParams(new ViewGroup.LayoutParams(-1, -1)); setContentView(w);
        w.getSettings().setJavaScriptEnabled(true); w.getSettings().setDomStorageEnabled(true); w.getSettings().setAllowFileAccess(false);
        w.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !"https".equals(r.getUrl().getScheme()); }
            @Override public void onPageFinished(WebView v, String u) { if (!fim && guarda()) { fim = true; Toast.makeText(Login.this, "Instagram conectado.", Toast.LENGTH_SHORT).show(); finish(); } }
        });
        w.loadUrl("https://www.instagram.com/accounts/login/");
    }
    private boolean guarda() {
        String c = CookieManager.getInstance().getCookie("https://www.instagram.com/"); if (c == null || !c.contains("sessionid=")) return false;
        StringBuilder s = new StringBuilder("# Netscape HTTP Cookie File\n"); long v = System.currentTimeMillis() / 1000 + 31536000;
        for (String p : c.split(";\\s*")) { int i = p.indexOf('='); if (i > 0) s.append(".instagram.com\tTRUE\t/\tTRUE\t").append(v).append('\t').append(p, 0, i).append('\t').append(p.substring(i + 1)).append('\n'); }
        try { Motor.pastas(this); Motor.escreve(Motor.cookies, s.toString()); CookieManager.getInstance().flush(); return true; } catch (Exception e) { return false; }
    }
    static void sai() { new File(Motor.cookies.getPath()).delete(); CookieManager.getInstance().removeAllCookies(null); CookieManager.getInstance().flush(); }
}
