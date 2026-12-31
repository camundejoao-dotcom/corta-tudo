package br.cortatudo.app;

import android.app.*;
import android.content.*;
import android.content.pm.PackageInstaller;
import android.os.Build;
import java.io.*;

/** Instala o APK novo por cima do atual, sem sair do app. O Android pode pedir uma confirmação. */
public class Instala extends BroadcastReceiver {
    interface Aviso { void diz(String erro); }
    static volatile Aviso aviso;

    static void instala(Context c, File f) throws IOException {
        PackageInstaller pi = c.getPackageManager().getPackageInstaller(); PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        p.setAppPackageName(c.getPackageName()); p.setSize(f.length()); if (Build.VERSION.SDK_INT >= 31) p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        for (PackageInstaller.SessionInfo s : pi.getMySessions()) try { pi.abandonSession(s.getSessionId()); } catch (RuntimeException e) { }
        int id = pi.createSession(p); boolean foi = false;
        try (PackageInstaller.Session s = pi.openSession(id)) {
            try (InputStream i = new FileInputStream(f); OutputStream o = s.openWrite("app", 0, f.length())) { Motor.copia(i, o, null); s.fsync(o); }
            s.commit(PendingIntent.getBroadcast(c, id, new Intent(c, Instala.class).setAction("ct.instala"), PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0)).getIntentSender()); foi = true;
        } finally { if (!foi) pi.abandonSession(id); }
    }

    @Override public void onReceive(Context c, Intent i) {
        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(i.getAction())) { pronto(c); return; }
        if (!"ct.instala".equals(i.getAction())) return;
        int s = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE); Aviso a = aviso;
        if (s == PackageInstaller.STATUS_PENDING_USER_ACTION) { Intent x = i.getParcelableExtra(Intent.EXTRA_INTENT); if (x != null) c.startActivity(x.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
        else if (s != PackageInstaller.STATUS_SUCCESS && a != null) a.diz(s == PackageInstaller.STATUS_FAILURE_ABORTED ? "" : s == PackageInstaller.STATUS_FAILURE_STORAGE ? "Falta espaço no aparelho." : "O Android recusou a instalação.");
    }
    /** O Android fecha o app ao trocar a versão e não deixa reabrir sozinho; o aviso reabre com um toque. */
    private static void pronto(Context c) {
        NotificationManager n = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE); Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) { n.createNotificationChannel(new NotificationChannel("at", "Atualizações", NotificationManager.IMPORTANCE_HIGH)); b = new Notification.Builder(c, "at"); } else b = new Notification.Builder(c);
        n.notify(77, b.setSmallIcon(R.drawable.aviso).setContentTitle("Corta Tudo atualizado").setContentText("Toque para abrir.").setAutoCancel(true).setContentIntent(PendingIntent.getActivity(c, 77, new Intent(c, Main.class), PendingIntent.FLAG_IMMUTABLE)).build());
    }
}
