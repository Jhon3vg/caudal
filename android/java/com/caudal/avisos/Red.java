package com.caudal.avisos;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** Habla con la función "atajo" de Caudal. La llave va en el cuerpo, no en la dirección. Java puro. */
final class Red {
    static final int ENVIADO = 0, NO_ERA = 1, REINTENTAR = 2, LLAVE_MALA = 3, RECHAZADO = 4;

    private Red() {}

    static int enviar(String direccion, String llave, String texto) {
        try {
            String[] resp = pedir(direccion, "{\"token\":" + json(llave) + ",\"n\":" + json(texto) + "}");
            int c = Integer.parseInt(resp[0]);
            if (c == 200) return !resp[1].contains("\"ok\":true") ? REINTENTAR : resp[1].contains("\"ignorado\":true") ? NO_ERA : ENVIADO;
            if (c == 401 || c == 403) return LLAVE_MALA;
            if (c == 400 || c == 413) return RECHAZADO;
            return REINTENTAR;
        } catch (IOException e) { return REINTENTAR; }
    }

    /** Prueba sin anotar nada: con la llave buena y sin aviso, la función responde 400; con una mala, 401. */
    static int probar(String direccion, String llave) {
        try {
            int c = Integer.parseInt(pedir(direccion, "{\"token\":" + json(llave) + "}")[0]);
            return c == 400 ? ENVIADO : c == 401 || c == 403 ? LLAVE_MALA : REINTENTAR;
        } catch (IOException e) { return REINTENTAR; }
    }

    private static String[] pedir(String direccion, String cuerpo) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(direccion).openConnection();
        try {
            c.setConnectTimeout(15000); c.setReadTimeout(60000);
            c.setInstanceFollowRedirects(false);
            c.setRequestMethod("POST"); c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json; charset=utf-8");
            byte[] b = cuerpo.getBytes("UTF-8");
            c.setFixedLengthStreamingMode(b.length);
            OutputStream o = c.getOutputStream(); o.write(b); o.close();
            int cod = c.getResponseCode();
            InputStream in = cod >= 400 ? c.getErrorStream() : c.getInputStream();
            ByteArrayOutputStream r = new ByteArrayOutputStream();
            if (in != null) { byte[] t = new byte[4096]; int n; while ((n = in.read(t)) > 0 && r.size() < 65536) r.write(t, 0, n); in.close(); }
            return new String[] { String.valueOf(cod), r.toString("UTF-8").replace(" ", "") };
        } finally { c.disconnect(); }
    }

    static String json(String s) {
        StringBuilder r = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            if (ch == '"' || ch == '\\') r.append('\\').append(ch);
            else if (ch < 32 || ch == 0x2028 || ch == 0x2029) r.append(String.format("\\u%04x", (int) ch));
            else r.append(ch);
        }
        return r.append('"').toString();
    }
}
