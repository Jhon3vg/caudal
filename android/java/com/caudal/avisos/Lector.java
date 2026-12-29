package com.caudal.avisos;

import android.app.Notification;
import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.os.Parcelable;
import android.provider.Settings;
import android.provider.Telephony;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Android le entrega aquí las notificaciones. Lo que no es de una app elegida se ignora al instante: no se lee, no se guarda y no se manda. */
public final class Lector extends NotificationListenerService {
    static volatile boolean conectado;
    private static final ExecutorService HILO = Executors.newSingleThreadExecutor();

    static boolean permitido(Context c) {
        String s = Settings.Secure.getString(c.getContentResolver(), "enabled_notification_listeners");
        if (s == null) return false;
        for (String x : s.split(":")) { ComponentName n = ComponentName.unflattenFromString(x); if (n != null && n.getPackageName().equals(c.getPackageName())) return true; }
        return false;
    }

    /** Algunos celulares sueltan el lector al cerrar la app: esto le pide a Android que lo vuelva a conectar. */
    static void reconectar(Context c) {
        if (conectado || !permitido(c)) return;
        ComponentName yo = new ComponentName(c, Lector.class);
        try { NotificationListenerService.class.getMethod("requestRebind", ComponentName.class).invoke(null, yo); }
        catch (Exception e) {
            PackageManager pm = c.getPackageManager();
            pm.setComponentEnabledSetting(yo, PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
            pm.setComponentEnabledSetting(yo, PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP);
        }
    }

    @Override public void onListenerConnected() {
        conectado = true;
        /* lo que llegó mientras el lector estaba suelto y sigue en la barra; la huella evita repetir */
        try { StatusBarNotification[] v = getActiveNotifications(); if (v != null) for (StatusBarNotification n : v) recibir(n); } catch (RuntimeException e) { /* se sigue con las nuevas */ }
        Envio.ya(this);
    }
    /* desde Android 7; el android.jar con el que se compila es anterior y no la trae */
    public void onListenerDisconnected() { conectado = false; }
    @Override public void onDestroy() { conectado = false; super.onDestroy(); }
    @Override public void onNotificationPosted(StatusBarNotification n) { recibir(n); }

    private void recibir(final StatusBarNotification n) {
        if (n == null || n.getNotification() == null) return;
        final Datos d = Datos.de(this);
        final String paquete = n.getPackageName();
        boolean elegida = d.elegidas().contains(paquete);
        final boolean sms = !elegida && d.elegidas().contains(Datos.SMS) && paquete.equals(Telephony.Sms.getDefaultSmsPackage(this));
        if (!elegida && !sms) return;
        HILO.execute(new Runnable() { public void run() {
            try { if (leer(d, n, paquete, sms)) Envio.ya(Lector.this); } catch (RuntimeException e) { /* un aviso raro nunca tumba el lector */ }
        } });
    }

    private boolean leer(Datos d, StatusBarNotification n, String paquete, boolean sms) {
        Notification x = n.getNotification();
        if ((x.flags & (Notification.FLAG_GROUP_SUMMARY | Notification.FLAG_ONGOING_EVENT)) != 0) return false;
        Bundle e = x.extras; if (e == null) return false;
        long desde = d.desde(sms ? Datos.SMS : paquete);
        String titulo = texto(e, Notification.EXTRA_TITLE), app = sms ? "SMS" : nombre(paquete);
        boolean algo = false;
        Parcelable[] ms = e.getParcelableArray("android.messages");
        if (ms != null && ms.length > 0) { /* las apps de mensajes juntan varios SMS en una sola notificación */
            for (Parcelable q : ms) {
                if (!(q instanceof Bundle)) continue;
                Bundle m = (Bundle) q;
                long t = m.getLong("time");
                CharSequence de = m.getCharSequence("sender"), tx = m.getCharSequence("text");
                if (tx != null && t >= desde) algo |= guardar(d, sms, paquete, app, de == null || de.length() == 0 ? titulo : de.toString(), tx.toString(), t);
            }
            return algo;
        }
        if (n.getPostTime() < desde) return false;
        String corto = texto(e, Notification.EXTRA_TEXT), largo = texto(e, Notification.EXTRA_BIG_TEXT);
        return guardar(d, sms, paquete, app, titulo, largo.length() > corto.length() ? largo : corto, x.when > 0 ? x.when : n.getPostTime());
    }

    private static boolean guardar(Datos d, boolean sms, String paquete, String app, String titulo, String texto, long cuando) {
        String todo = Reglas.unir(titulo, texto); if (todo.isEmpty()) return false;
        int r = Reglas.decidir(sms, titulo, texto);
        if (r == Reglas.NO_ES_BANCO) return false;
        long ahora = System.currentTimeMillis(), recibido = cuando > ahora || cuando < ahora - 30L * 86400000 ? ahora : cuando;
        String huella = huella(paquete + "|" + cuando + "|" + todo);
        /* de un código de seguridad no se guarda ni el texto */
        if (r == Reglas.CODIGO) { d.agregar(huella, app, "Código de seguridad", recibido, Datos.CODIGO); return false; }
        return d.agregar(huella, app, todo, recibido, r == Reglas.ENVIAR ? Datos.PENDIENTE : Datos.SIN_VALOR) && r == Reglas.ENVIAR;
    }

    private static String huella(String s) {
        try {
            StringBuilder r = new StringBuilder();
            for (byte b : java.security.MessageDigest.getInstance("SHA-256").digest(s.getBytes("UTF-8"))) r.append(String.format("%02x", b));
            return r.toString();
        } catch (Exception e) { return s; }
    }
    private static String texto(Bundle e, String k) { CharSequence c = e.getCharSequence(k); return c == null ? "" : c.toString(); }
    private String nombre(String paquete) {
        try { PackageManager pm = getPackageManager(); return pm.getApplicationLabel(pm.getApplicationInfo(paquete, 0)).toString(); }
        catch (PackageManager.NameNotFoundException e) { return paquete; }
    }
}
