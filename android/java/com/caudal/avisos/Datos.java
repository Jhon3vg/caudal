package com.caudal.avisos;

import android.content.ContentValues;
import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Lo que la app guarda en el celular: configuración y la cola de avisos. Un aviso solo sale de la cola cuando Caudal lo recibió. */
final class Datos extends SQLiteOpenHelper {
    static final int PENDIENTE = 0, ENVIADO = 1, NO_ERA = 2, CODIGO = 3, SIN_VALOR = 4, RECHAZADO = 5;
    static final String SMS = "*sms";

    static final class Aviso { long id, recibido; String app, texto; int estado; }

    private static Datos una;
    private final SharedPreferences p;

    static synchronized Datos de(Context c) { if (una == null) una = new Datos(c.getApplicationContext()); return una; }

    private Datos(Context c) { super(c, "avisos.db", null, 1); p = c.getSharedPreferences("config", Context.MODE_PRIVATE); }

    @Override public void onCreate(SQLiteDatabase d) {
        d.execSQL("create table avisos (id integer primary key autoincrement, huella text unique not null, app text not null, texto text not null, recibido integer not null, estado integer not null)");
    }
    @Override public void onUpgrade(SQLiteDatabase d, int a, int b) {}

    String direccion() { return p.getString("direccion", ""); }
    String llave() { return p.getString("llave", ""); }
    boolean conectado() { return !direccion().isEmpty(); }
    void conectar(String dir, String llave) { p.edit().putString("direccion", dir).putString("llave", llave).putBoolean("llaveMala", false).apply(); }
    boolean llaveMala() { return p.getBoolean("llaveMala", false); }
    void llaveMala(boolean v) { p.edit().putBoolean("llaveMala", v).apply(); }

    /** Desde cuándo se lee cada app: los avisos anteriores a elegirla nunca se mandan. */
    Set<String> elegidas() { return new HashSet<String>(p.getStringSet("apps", new HashSet<String>())); }
    long desde(String app) { return p.getLong("desde." + app, Long.MAX_VALUE); }
    void elegir(String app, boolean si) {
        Set<String> s = elegidas();
        if (si) s.add(app); else s.remove(app);
        SharedPreferences.Editor e = p.edit().putStringSet("apps", s);
        if (si) e.putLong("desde." + app, System.currentTimeMillis()); else e.remove("desde." + app);
        e.apply();
    }

    /** true si es nuevo. La huella evita anotar dos veces el mismo aviso. */
    boolean agregar(String huella, String app, String texto, long recibido, int estado) {
        ContentValues v = new ContentValues();
        v.put("huella", huella); v.put("app", app); v.put("texto", texto); v.put("recibido", recibido); v.put("estado", estado);
        SQLiteDatabase d = getWritableDatabase();
        boolean nuevo = d.insertWithOnConflict("avisos", null, v, SQLiteDatabase.CONFLICT_IGNORE) != -1;
        if (nuevo) d.execSQL("delete from avisos where estado <> 0 and id not in (select id from avisos order by id desc limit 400)");
        return nuevo;
    }
    void marcar(long id, int estado) { ContentValues v = new ContentValues(); v.put("estado", estado); getWritableDatabase().update("avisos", v, "id=?", new String[] { String.valueOf(id) }); }
    List<Aviso> pendientes() { return leer("select id,app,texto,recibido,estado from avisos where estado=0 order by id"); }
    List<Aviso> ultimos(int n) { return leer("select id,app,texto,recibido,estado from avisos order by id desc limit " + n); }
    private List<Aviso> leer(String sql) {
        List<Aviso> r = new ArrayList<Aviso>();
        Cursor c = getReadableDatabase().rawQuery(sql, null);
        try { while (c.moveToNext()) { Aviso a = new Aviso(); a.id = c.getLong(0); a.app = c.getString(1); a.texto = c.getString(2); a.recibido = c.getLong(3); a.estado = c.getInt(4); r.add(a); } }
        finally { c.close(); }
        return r;
    }
}
