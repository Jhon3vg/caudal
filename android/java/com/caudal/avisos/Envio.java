package com.caudal.avisos;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Manda la cola a Caudal. Si no hay internet, Android la vuelve a llamar cuando regrese, incluso después de reiniciar. */
public final class Envio extends JobService {
    private static final int TAREA = 7;
    private static final ExecutorService HILO = Executors.newSingleThreadExecutor();

    /** Intenta de una vez; lo que quede se programa para cuando haya red. */
    static void ya(final Context c) {
        final Context app = c.getApplicationContext();
        programar(app);
        HILO.execute(new Runnable() { public void run() { if (vaciar(app)) programar(app); else ((JobScheduler) app.getSystemService(JOB_SCHEDULER_SERVICE)).cancel(TAREA); } });
    }

    static void programar(Context c) {
        JobScheduler js = (JobScheduler) c.getSystemService(JOB_SCHEDULER_SERVICE);
        for (JobInfo j : js.getAllPendingJobs()) if (j.getId() == TAREA) return;
        js.schedule(new JobInfo.Builder(TAREA, new ComponentName(c, Envio.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true)
            .setMinimumLatency(20000).setBackoffCriteria(60000, JobInfo.BACKOFF_POLICY_EXPONENTIAL).build());
    }

    /** true si queda algo que se deba reintentar. Corre siempre en HILO, de a uno. */
    private static boolean vaciar(Context c) {
        Datos d = Datos.de(c);
        if (!d.conectado() || d.llaveMala()) return false;
        List<Datos.Aviso> cola = d.pendientes();
        for (Datos.Aviso a : cola) {
            int r = Red.enviar(d.direccion(), d.llave(), conFecha(a, System.currentTimeMillis()));
            if (r == Red.LLAVE_MALA) { d.llaveMala(true); return false; }
            if (r == Red.REINTENTAR) return true;
            d.marcar(a.id, r == Red.ENVIADO ? Datos.ENVIADO : r == Red.NO_ERA ? Datos.NO_ERA : Datos.RECHAZADO);
        }
        return !d.pendientes().isEmpty();
    }

    /** Lo que se manda tarde lleva cuándo llegó, para que no quede con la fecha del envío. */
    static String conFecha(Datos.Aviso a, long ahora) {
        if (ahora - a.recibido < 10 * 60000L) return a.texto;
        return a.texto + " (Aviso del " + new SimpleDateFormat("dd/MM/yyyy HH:mm", Locale.ROOT).format(new Date(a.recibido)) + ")";
    }

    @Override public boolean onStartJob(final JobParameters p) {
        HILO.execute(new Runnable() { public void run() { jobFinished(p, vaciar(Envio.this)); } });
        return true;
    }
    @Override public boolean onStopJob(JobParameters p) { return true; }
}
