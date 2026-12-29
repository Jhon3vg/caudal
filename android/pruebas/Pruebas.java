package com.caudal.avisos;

import com.sun.net.httpserver.*;
import java.io.*;
import java.net.InetSocketAddress;

/** Pruebas sin celular: qué se manda, qué no, y cómo responde el envío. Las corre compilar.sh. */
public final class Pruebas {
    static int mal, n;
    static void es(String q, Object a, Object b) { n++; if (!a.equals(b)) { mal++; System.out.println("FALLA " + q + ": " + a + " y debía ser " + b); } }
    static void d(boolean sms, String t, String x, int r) { es(t + " | " + x, Reglas.decidir(sms, t, x), r); }

    public static void main(String[] z) throws Exception {
        int SI = Reglas.ENVIAR, SV = Reglas.SIN_VALOR, CO = Reglas.CODIGO, NB = Reglas.NO_ES_BANCO;
        d(false, "Bancolombia", "Compraste $25.900,00 en EXITO CALLE 80 con tu T.Deb *1234, el 28/12/2026 a las 14:33.", SI);
        d(false, "Bancolombia", "Pagaste $ 20.000 por código QR desde tu cuenta *1234 a TIENDA DON JOSE", SI);
        d(false, "Bancolombia", "Compraste $25.900 en comercio con código 45678 el 28/12/2026", SI);
        d(false, "Nequi", "¡Listo! LAURA te envió 20.000", SI);
        d(false, "Nequi", "Te llegó plata: $ 150.000 de Mamá", SI);
        d(false, "Nu", "Compra aprobada por $12.345 en RAPPI", SI);
        d(false, "Daviplata", "Pasaste 50 mil a 3001234567", SI);
        d(false, "Lulo bank", "Recibiste 1,200,000 COP", SI);
        d(false, "Nequi", "Tu clave dinámica es 482913", CO);
        d(false, "Bancolombia", "123456 es tu código de seguridad. No lo compartas.", CO);
        d(false, "BBVA", "Código para aprobar la compra por $50.000 en AMAZON: 918273", CO);
        d(false, "BBVA", "Usa el OTP 5521 para confirmar tu transferencia de $80.000", CO);
        d(false, "Nequi", "Nunca compartas tu clave. Dudas al 6013078060", SV);
        d(false, "Nequi", "Mira las novedades que tenemos para ti", SV);
        d(true, "85540", "Bancolombia: Transferiste $50,000 desde tu cuenta *1234 a la cuenta *5678. 28/12/2026 09:10", SI);
        d(true, "Davivienda", "Compra por $30.000 en D1", SI);
        d(true, "+57 300 123 4567", "Nequi: recibiste $10.000 de JUAN", SI);
        d(true, "+57 300 123 4567", "Me debes $10.000, porfa", NB);
        d(true, "Mamá", "Mijo le consigné $50.000 a Bancolombia", NB);
        d(true, "Tuyam", "te presto $5.000", NB);
        es("nu", Reglas.pareceBanco("Nu", "com.nu.production"), true);
        es("nequi", Reglas.pareceBanco("Nequi Colombia", "com.nequi.MobileApp"), true);
        es("bogota", Reglas.pareceBanco("Banco de Bogotá", "x"), true);
        es("whatsapp", Reglas.pareceBanco("WhatsApp", "com.whatsapp"), false);
        es("menu", Reglas.pareceBanco("Menú", "com.menu"), false);
        es("unir", Reglas.unir("Nequi", "Nequi: recibiste  $5.000"), "Nequi: recibiste $5.000");
        es("unir2", Reglas.unir("Nu", "Compra $5.000"), "Nu: Compra $5.000");
        String llave = "abcdef0123456789abcdef01", dir = "https://nsjhlribblnlasdqywgt.supabase.co/functions/v1/atajo";
        es("dir", Reglas.direccion(" " + dir + "?k=" + llave + "\n")[1], llave);
        for (String m : new String[] { "", llave, dir, dir.replace("https", "http") + "?k=" + llave, "https://otro.com/functions/v1/atajo?k=" + llave, "https://x.supabase.co.malo.com/functions/v1/atajo?k=" + llave, dir.replace("atajo", "respaldo") + "?k=" + llave })
            es("dir mala " + m, Reglas.direccion(m) == null, true);

        final String[] cuerpo = { "" }; final Object[] resp = { 200, "" };
        HttpServer s = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        s.createContext("/", new HttpHandler() { public void handle(HttpExchange x) throws IOException {
            ByteArrayOutputStream o = new ByteArrayOutputStream(); int c; while ((c = x.getRequestBody().read()) >= 0) o.write(c);
            cuerpo[0] = o.toString("UTF-8"); byte[] b = ((String) resp[1]).getBytes("UTF-8"); x.sendResponseHeaders((Integer) resp[0], b.length); x.getResponseBody().write(b); x.close(); } });
        s.start(); String u = "http://127.0.0.1:" + s.getAddress().getPort() + "/";
        Object[][] casos = { { 200, "{\"ok\":true,\"mensaje\":\"Anotado\"}", Red.ENVIADO }, { 200, "{\"ok\": true,\"ignorado\": true}", Red.NO_ERA }, { 401, "{}", Red.LLAVE_MALA },
            { 400, "{}", Red.RECHAZADO }, { 500, "{}", Red.REINTENTAR }, { 503, "", Red.REINTENTAR }, { 429, "{}", Red.REINTENTAR }, { 200, "<html>portal wifi</html>", Red.REINTENTAR }, { 302, "", Red.REINTENTAR } };
        for (Object[] c : casos) { resp[0] = c[0]; resp[1] = c[1]; es("envio " + c[0] + c[1], Red.enviar(u, llave, "Compra \"D1\" ñ\n$5.000 \\ 🛒"), c[2]); }
        es("cuerpo", cuerpo[0], "{\"token\":\"" + llave + "\",\"n\":\"Compra \\\"D1\\\" ñ\\u000a$5.000 \\\\ 🛒\"}");
        resp[0] = 400; resp[1] = "{}"; es("probar buena", Red.probar(u, llave), Red.ENVIADO);
        es("probar no manda aviso", cuerpo[0].contains("\"n\""), false);
        resp[0] = 401; es("probar mala", Red.probar(u, llave), Red.LLAVE_MALA);
        s.stop(0); es("sin red", Red.enviar(u, llave, "x"), Red.REINTENTAR);
        System.out.println(n + " comprobaciones, " + mal + " fallas"); if (mal > 0) System.exit(1);
    }
}
