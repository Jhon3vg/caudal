package com.caudal.avisos;

import java.text.Normalizer;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Decide qué avisos se mandan a Caudal. Java puro, sin Android, para poder probarlo aparte (pruebas/Pruebas.java). */
final class Reglas {
    static final int ENVIAR = 0, SIN_VALOR = 1, CODIGO = 2, NO_ES_BANCO = 3;

    /** Nombres que identifican a un banco o billetera en un SMS o en la lista de apps. */
    private static final String BANCOS = "nequi|bancolombia|daviplata|davivienda|bbva|banco de bogota|falabella|colpatria|scotiabank|"
        + "banco popular|bancopopular|banco de occidente|bancodeoccidente|av villas|avvillas|itau|pibank|movii|dale!|caja social|banco agrario|"
        + "gnb sudameris|nubank|lulo|uala|rappipay|rappicard|rappicuenta|global66|mercado pago|littio|finandina|bancoomeva|coopcentral|"
        + "confiar|cotrafa|serfinanza|banco w|mibanco|bancamia|credibanco|redeban|tuya|coltefinanciera|jfk|bold";
    private static final Pattern P_BANCO = Pattern.compile("(?<![a-z0-9])(" + BANCOS + ")(?![a-z0-9])");
    private static final Pattern P_PAQUETE = Pattern.compile("nequi|bancolombia|davi(plata|vienda)|bbva|bancodebogota|bancobogota|falabella|colpatria|scotia|bancopopular|"
        + "occidente|avvillas|itau|pibank|movii|cajasocial|bancoagrario|nu\\.production|lulo|uala|global66|mercadopago|littio|finandina|bancoomeva|serfinanza|bancamia");
    private static final Pattern P_VALOR = Pattern.compile("\\$\\s*\\d|(?<![\\d.,])\\d{1,3}([.,]\\d{3})+(?!\\d)|(?<!\\d)\\d+\\s*(mil|pesos|cop)(?![a-z])|(?<![a-z])cop\\s*\\d");
    /** Código de un solo uso: la palabra y, cerca, de 4 a 8 cifras que no son los últimos dígitos de una cuenta. */
    private static final String CIFRAS = "(?<![\\d.,*$x])(?<!\\$ )\\d{4,8}(?![\\d]|[.,]\\d)";
    private static final Pattern P_CODIGO = Pattern.compile(
        "(codigo(?! qr)(?! de barras)|\\botp\\b|\\btoken\\b|clave dinamica|clave temporal|clave de un solo uso)[^\\n]{0,90}?" + CIFRAS
        + "|" + CIFRAS + "\\s+(es|como)\\s+(tu|su|el)\\s+(codigo|otp|token|clave)");
    /** Frases de un movimiento ya hecho: con una de estas no se toma por código. */
    private static final Pattern P_HECHO = Pattern.compile("(?<![a-z])(compraste|pagaste|transferiste|recibiste|retiraste|enviaste|consignaste|te envio|te enviaron|"
        + "realizaste|hiciste|te consignaron|te transfirieron|te pago|te abonaron)(?![a-z])");

    private Reglas() {}

    static String plano(String s) {
        if (s == null) return "";
        return Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("\\p{M}+", "").toLowerCase(Locale.ROOT).replace('\u00a0', ' ');
    }

    static boolean pareceBanco(String nombre, String paquete) {
        String n = plano(nombre).trim();
        return n.equals("nu") || n.equals("dale") || P_BANCO.matcher(n).find() || P_PAQUETE.matcher(plano(paquete)).find();
    }

    /** ¿Este SMS viene de un banco? Remitente con nombre de banco, o código corto o texto que lo nombra. Un contacto con nombre nunca. */
    static boolean smsDeBanco(String remitente, String texto) {
        String r = plano(remitente).trim(), t = plano(texto);
        if (P_BANCO.matcher(r).find() || r.equals("nu")) return true;
        String cifras = r.replaceAll("[\\s()+-]", "");
        if (!cifras.matches("\\d+")) return false;
        if (cifras.length() <= 6) return true;
        return P_BANCO.matcher(t).find();
    }

    static int decidir(boolean esSms, String titulo, String texto) {
        String todo = plano(titulo + "\n" + texto);
        if (esSms && !smsDeBanco(titulo, texto)) return NO_ES_BANCO;
        if (P_CODIGO.matcher(todo).find() && !P_HECHO.matcher(todo).find()) return CODIGO;
        return P_VALOR.matcher(todo).find() ? ENVIAR : SIN_VALOR;
    }

    /** Título y texto en una sola pieza, sin repetir el título si el texto ya empieza por él. */
    static String unir(String titulo, String texto) {
        String a = limpio(titulo), b = limpio(texto);
        String r = a.isEmpty() ? b : b.isEmpty() ? a : plano(b).startsWith(plano(a)) ? b : a + ": " + b;
        return r.length() > 1800 ? r.substring(0, 1800) : r;
    }
    private static String limpio(String s) { return s == null ? "" : s.replaceAll("[\\u200b-\\u200f\\u202a-\\u202e\\u2066-\\u2069]", "").replaceAll("\\s+", " ").trim(); }

    /** Dirección con llave copiada de Caudal: {dirección, llave} o null si no es válida. */
    static String[] direccion(String pegado) {
        Matcher m = Pattern.compile("^(https://[a-z0-9]{10,40}\\.supabase\\.co/functions/v1/atajo)\\?k=([A-Za-z0-9_-]{20,200})$").matcher(pegado == null ? "" : pegado.trim());
        return m.matches() ? new String[] { m.group(1), m.group(2) } : null;
    }
}
