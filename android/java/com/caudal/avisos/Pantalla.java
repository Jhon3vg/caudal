package com.caudal.avisos;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.CompoundButton;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TreeMap;

/** La única pantalla: cuatro pasos y lo último que pasó. */
public final class Pantalla extends Activity {
    private static final int ROJO = 0xFFFC3A2D, BLANCO = 0xFFF6F3F3, GRIS = 0xFFA5A0A0, TARJETA = 0xFF1A1818, BOTON = 0xFF353131;
    private Datos d;
    private LinearLayout todo;
    private ScrollView marco;
    private final Handler reloj = new Handler();
    private final Runnable refresco = new Runnable() { public void run() { if (!firma().equals(pintado)) pintar(); reloj.postDelayed(this, 3000); } };
    private String pintado = "";

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        d = Datos.de(this);
        marco = new ScrollView(this);
        marco.setFitsSystemWindows(true);
        todo = new LinearLayout(this);
        todo.setOrientation(LinearLayout.VERTICAL);
        todo.setPadding(dp(18), dp(24), dp(18), dp(40));
        marco.addView(todo);
        setContentView(marco);
    }
    @Override protected void onResume() { super.onResume(); Lector.reconectar(this); if (d.conectado() && !d.pendientes().isEmpty()) Envio.ya(this); pintar(); reloj.postDelayed(refresco, 3000); }
    @Override protected void onPause() { reloj.removeCallbacks(refresco); super.onPause(); }

    private boolean bateriaLibre() { return ((PowerManager) getSystemService(POWER_SERVICE)).isIgnoringBatteryOptimizations(getPackageName()); }

    private String firma() {
        StringBuilder s = new StringBuilder().append(d.conectado()).append(d.llaveMala()).append(Lector.permitido(this)).append(Lector.conectado).append(bateriaLibre()).append(d.elegidas());
        for (Datos.Aviso a : d.ultimos(25)) s.append(a.id).append(':').append(a.estado).append(' ');
        return s.toString();
    }

    private void pintar() {
        pintado = firma();
        final int y = marco.getScrollY();
        todo.removeAllViews();
        boolean con = d.conectado() && !d.llaveMala(), per = Lector.permitido(this), apps = !d.elegidas().isEmpty();
        int cola = d.pendientes().size();

        texto(todo, "Caudal Avisos", 26, BLANCO, true, 0);
        texto(todo, "Lee los avisos de tus bancos y los deja en Por revisar de Caudal. Tú decides cuáles se registran.", 14, GRIS, false, 4);

        LinearLayout e = tarjeta();
        if (d.llaveMala()) { texto(e, "Caudal no reconoció la llave", 18, ROJO, true, 0); texto(e, "Copia otra vez la dirección en Caudal y pégala en el paso 1. Los avisos guardados se envían después.", 14, GRIS, false, 4); }
        else if (!con) { texto(e, "Falta conectar con Caudal", 18, ROJO, true, 0); texto(e, "Empieza por el paso 1.", 14, GRIS, false, 4); }
        else if (!per) { texto(e, "Falta el permiso", 18, ROJO, true, 0); texto(e, "Sigue con el paso 2.", 14, GRIS, false, 4); }
        else if (!apps) { texto(e, "Falta elegir tus bancos", 18, ROJO, true, 0); texto(e, "Sigue con el paso 3.", 14, GRIS, false, 4); }
        else if (!Lector.conectado) { texto(e, "Conectando con Android…", 18, BLANCO, true, 0); texto(e, "Si no cambia en un minuto, apaga y vuelve a encender el permiso del paso 2.", 14, GRIS, false, 4); }
        else { texto(e, "Todo listo", 18, BLANCO, true, 0); texto(e, "Puedes cerrar esta pantalla. Los avisos nuevos llegan solos.", 14, GRIS, false, 4); }
        if (cola > 0) texto(e, cola == 1 ? "1 aviso guardado, por enviar cuando haya internet." : cola + " avisos guardados, por enviar cuando haya internet.", 14, BLANCO, false, 8);

        LinearLayout c = tarjeta();
        paso(c, "1", "Conectar con Caudal", con);
        if (!con) texto(c, "En Caudal: Ajustes, Registro automático, Dirección con tu llave, Copiar. Luego vuelve aquí.", 14, GRIS, false, 6);
        boton(c, con ? "Cambiar dirección" : "Pegar dirección", !con, new View.OnClickListener() { public void onClick(View v) { pegar(); } });

        c = tarjeta();
        paso(c, "2", "Permiso para leer avisos", per);
        if (!per) texto(c, "Se abre la lista de Android: busca Caudal Avisos y enciéndelo.", 14, GRIS, false, 6);
        boton(c, per ? "Ver el permiso" : "Dar el permiso", con && !per, new View.OnClickListener() { public void onClick(View v) { abrir(new Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS")); } });

        c = tarjeta();
        paso(c, "3", "Tus bancos", apps);
        texto(c, "Solo se usan los avisos de lo que enciendas aquí. Los demás se ignoran y no se guardan.", 14, GRIS, false, 6);
        bancos(c);

        c = tarjeta();
        paso(c, "4", "Que Android no la cierre", bateriaLibre());
        if (!bateriaLibre()) texto(c, "En la lista elige Todas las apps, busca Caudal Avisos y marca No optimizar.", 14, GRIS, false, 6);
        boton(c, "Abrir batería", con && per && apps && !bateriaLibre(), new View.OnClickListener() { public void onClick(View v) { abrir(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)); } });

        c = tarjeta();
        texto(c, "Lo último que pasó", 18, BLANCO, true, 0);
        List<Datos.Aviso> u = d.ultimos(25);
        if (u.isEmpty()) texto(c, "Todavía no ha llegado ningún aviso de tus bancos.", 14, GRIS, false, 6);
        SimpleDateFormat f = new SimpleDateFormat("d MMM, h:mm a", new Locale("es", "CO"));
        for (final Datos.Aviso a : u) {
            boolean ojo = a.estado == Datos.RECHAZADO;
            texto(c, a.app + " · " + f.format(new Date(a.recibido)), 12, GRIS, false, 14);
            texto(c, a.texto, 14, BLANCO, false, 2).setMaxLines(3);
            texto(c, estado(a.estado), 13, ojo ? ROJO : a.estado == Datos.ENVIADO ? BLANCO : GRIS, a.estado == Datos.ENVIADO, 2);
            if (a.estado == Datos.SIN_VALOR || a.estado == Datos.NO_ERA || ojo)
                boton(c, "Enviar otra vez", false, new View.OnClickListener() { public void onClick(View v) { d.marcar(a.id, Datos.PENDIENTE); Envio.ya(Pantalla.this); pintar(); } });
        }
        marco.post(new Runnable() { public void run() { marco.scrollTo(0, y); } });
    }

    private static String estado(int e) {
        switch (e) {
            case Datos.PENDIENTE: return "Por enviar";
            case Datos.ENVIADO: return "Enviado a Por revisar";
            case Datos.NO_ERA: return "Caudal vio que no era un movimiento";
            case Datos.CODIGO: return "No se envió ni se guardó";
            case Datos.SIN_VALOR: return "No se envió: no trae un valor";
            default: return "Caudal no lo aceptó";
        }
    }

    private void bancos(LinearLayout c) {
        final Set<String> si = d.elegidas();
        interruptor(c, "SMS de mis bancos", Datos.SMS, si);
        PackageManager pm = getPackageManager();
        List<String[]> otras = new ArrayList<String[]>(), suyas = new ArrayList<String[]>();
        TreeMap<String, String> vistas = new TreeMap<String, String>();
        for (ResolveInfo r : pm.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)) {
            String p = r.activityInfo.packageName;
            if (p.equals(getPackageName()) || vistas.containsKey(p)) continue;
            String n = r.activityInfo.applicationInfo.loadLabel(pm).toString(); vistas.put(p, n);
            (si.contains(p) || Reglas.pareceBanco(n, p) ? suyas : otras).add(new String[] { n, p });
        }
        Comparator<String[]> abc = new Comparator<String[]>() { public int compare(String[] a, String[] b) { return Reglas.plano(a[0]).compareTo(Reglas.plano(b[0])); } };
        Collections.sort(suyas, abc); Collections.sort(otras, abc);
        for (String[] a : suyas) interruptor(c, a[0], a[1], si);
        final List<String[]> o = otras;
        boton(c, "Mi banco no aparece", false, new View.OnClickListener() { public void onClick(View v) {
            CharSequence[] n = new CharSequence[o.size()]; for (int i = 0; i < n.length; i++) n[i] = o.get(i)[0];
            new AlertDialog.Builder(Pantalla.this).setTitle("Elige la app de tu banco").setItems(n, new DialogInterface.OnClickListener() {
                public void onClick(DialogInterface x, int i) { d.elegir(o.get(i)[1], true); pintar(); } }).setNegativeButton("Cerrar", null).show();
        } });
    }

    private void interruptor(LinearLayout c, String nombre, final String clave, Set<String> si) {
        Switch s = new Switch(this);
        s.setText(nombre); s.setTextColor(BLANCO); s.setTextSize(16); s.setMinHeight(dp(52)); s.setChecked(si.contains(clave));
        s.setOnCheckedChangeListener(new CompoundButton.OnCheckedChangeListener() { public void onCheckedChanged(CompoundButton b, boolean v) { d.elegir(clave, v); pintar(); } });
        c.addView(s, new LinearLayout.LayoutParams(-1, -2));
    }

    private void pegar() {
        ClipData k = ((ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE)).getPrimaryClip();
        CharSequence t = k == null || k.getItemCount() == 0 ? null : k.getItemAt(0).coerceToText(this);
        final String[] x = Reglas.direccion(t == null ? "" : t.toString());
        if (x == null) { aviso("Eso no es la dirección de Caudal. Cópiala en Ajustes, Registro automático, y vuelve."); return; }
        aviso("Probando la conexión…");
        new Thread(new Runnable() { public void run() {
            final int r = Red.probar(x[0], x[1]);
            runOnUiThread(new Runnable() { public void run() {
                if (isDestroyed()) return;
                if (r == Red.LLAVE_MALA) { aviso("Caudal no reconoció esa llave. Cópiala de nuevo."); return; }
                if (r != Red.ENVIADO) { aviso("No se pudo comprobar. Revisa el internet e intenta otra vez."); return; }
                d.conectar(x[0], x[1]); aviso("Conectado con Caudal"); Envio.ya(Pantalla.this); pintar();
            } });
        } }).start();
    }

    private void abrir(Intent i) { try { startActivity(i); } catch (RuntimeException e) { try { startActivity(new Intent(Settings.ACTION_SETTINGS)); } catch (RuntimeException x) { aviso("Ábrelo desde los ajustes del celular."); } } }
    private void aviso(String s) { Toast.makeText(this, s, Toast.LENGTH_LONG).show(); }
    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }
    private GradientDrawable fondo(int color, int radio) { GradientDrawable g = new GradientDrawable(); g.setColor(color); g.setCornerRadius(dp(radio)); return g; }

    private LinearLayout tarjeta() {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL); c.setPadding(dp(18), dp(16), dp(18), dp(18)); c.setBackground(fondo(TARJETA, 26));
        LinearLayout.LayoutParams l = new LinearLayout.LayoutParams(-1, -2); l.topMargin = dp(14); todo.addView(c, l);
        return c;
    }
    private TextView texto(ViewGroup c, String s, int sp, int color, boolean fuerte, int arriba) {
        TextView t = new TextView(this);
        t.setText(s); t.setTextSize(sp); t.setTextColor(color); if (fuerte) t.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        LinearLayout.LayoutParams l = new LinearLayout.LayoutParams(-1, -2); l.topMargin = dp(arriba); c.addView(t, l);
        return t;
    }
    private void paso(LinearLayout c, String n, String titulo, boolean listo) {
        LinearLayout f = new LinearLayout(this); f.setGravity(Gravity.CENTER_VERTICAL);
        TextView t = new TextView(this); t.setText(titulo); t.setTextSize(18); t.setTextColor(BLANCO); t.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        TextView m = new TextView(this); m.setText(listo ? "Listo" : "Paso " + n); m.setTextSize(13); m.setTextColor(listo ? BLANCO : GRIS);
        f.addView(t, new LinearLayout.LayoutParams(0, -2, 1)); f.addView(m); c.addView(f);
    }
    private void boton(LinearLayout c, String s, boolean principal, View.OnClickListener al) {
        Button b = new Button(this);
        b.setText(s); b.setAllCaps(false); b.setTextSize(15); b.setTextColor(principal ? 0xFF120A09 : BLANCO); b.setBackground(fondo(principal ? ROJO : BOTON, 24)); b.setStateListAnimator(null); b.setOnClickListener(al);
        LinearLayout.LayoutParams l = new LinearLayout.LayoutParams(-1, dp(48)); l.topMargin = dp(12); c.addView(b, l);
    }
}
