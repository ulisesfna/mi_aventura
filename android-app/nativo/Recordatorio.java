package io.github.ulisesfna.miaventura;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.drawable.Icon;
import android.os.Build;
import java.util.Calendar;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Recordatorio con las alarmas del propio móvil: llega a su hora aunque la app esté cerrada,
 * sin internet ni servidor.
 *
 * La app manda { at (ms), desde (ms: lo último que apuntaste), cadaHoras, titulo } cada vez que
 * apuntas algo. A esa hora se muestra el aviso y, si sigues sin apuntar nada, se repite cada
 * `cadaHoras` horas contadas desde `desde`; lo que caiga entre la 1:00 y las 8:00 pasa a las 8:00
 * (igual que nextAfter() en recordatorio.js). Los avisos de una versión antigua de la app
 * ({ dias, cadaDias, plantilla }) siguen funcionando como antes.
 * Se guarda en SharedPreferences para volver a programarlo tras reiniciar el móvil.
 */
final class Recordatorio {

    static final String DISPARAR = "io.github.ulisesfna.miaventura.RECORDAR";
    static final String EXTRA_NUEVO = "mi-aventura:nuevo";
    static final String CANAL = "aventura-recordatorio";
    static final int ID = 1;
    static final int ID_PRUEBA = 2;

    private static final String PREFS = "recordatorio";
    static final int COLOR = 0xFFD35A35;

    /** La app se abrió desde el aviso: al arrancar, ir directamente al editor de hoy */
    static volatile boolean abrirNuevo = false;

    private Recordatorio() {}

    static void crearCanal(Context ctx) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationChannel c = new NotificationChannel(CANAL, "Recordatorio", NotificationManager.IMPORTANCE_DEFAULT);
        c.setDescription("Aviso cuando pasan varios días sin apuntar nada");
        ctx.getSystemService(NotificationManager.class).createNotificationChannel(c);
    }

    // ---------------- Guardado ----------------

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static JSONObject leer(Context ctx) {
        String s = prefs(ctx).getString("aviso", null);
        if (s == null) return null;
        try {
            return new JSONObject(s);
        } catch (JSONException e) {
            return null;
        }
    }

    private static void guardar(Context ctx, JSONObject a) {
        SharedPreferences.Editor e = prefs(ctx).edit();
        if (a == null) e.remove("aviso");
        else e.putString("aviso", a.toString());
        e.apply();
    }

    /** Hora del próximo aviso (0 si no hay) */
    static long siguiente(Context ctx) {
        JSONObject a = leer(ctx);
        return a == null ? 0 : a.optLong("at");
    }

    // ---------------- Programar ----------------

    private static PendingIntent pendiente(Context ctx, int codigo, JSONObject a) {
        Intent i = new Intent(ctx, RecordatorioReceiver.class)
            .setAction(DISPARAR)
            .putExtra("aviso", a == null ? "{}" : a.toString());
        return PendingIntent.getBroadcast(ctx, codigo, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static boolean exactasPermitidas(Context ctx) {
        if (Build.VERSION.SDK_INT < 31) return true;
        return ctx.getSystemService(AlarmManager.class).canScheduleExactAlarms();
    }

    private static void poner(Context ctx, int codigo, JSONObject a) {
        alarma(ctx, a.optLong("at"), pendiente(ctx, codigo, a));
    }

    /** Alarma exacta si Android lo permite; si no, aproximada */
    static void alarma(Context ctx, long cuando, PendingIntent pi) {
        AlarmManager am = ctx.getSystemService(AlarmManager.class);
        try {
            if (exactasPermitidas(ctx)) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, cuando, pi);
            else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, cuando, pi);
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, cuando, pi);
        }
    }

    /** Sustituye el recordatorio programado por uno nuevo, o lo quita si a == null */
    static void programar(Context ctx, JSONObject a) {
        ctx.getSystemService(AlarmManager.class).cancel(pendiente(ctx, ID, null));
        guardar(ctx, a);
        if (a != null && a.optLong("at") > System.currentTimeMillis()) poner(ctx, ID, a);
    }

    /** Tras reiniciar el móvil o actualizar la app, Android borra las alarmas: volver a ponerla */
    static void reprogramar(Context ctx) {
        crearCanal(ctx);
        JSONObject a = leer(ctx);
        if (a == null) return;
        if (a.optLong("at") <= System.currentTimeMillis()) {
            // El móvil estaba apagado a la hora del aviso: avisar ya y seguir la cadena
            disparar(ctx, a);
        } else {
            poner(ctx, ID, a);
        }
    }

    private static final int DORMIDO = 1;    // no se avisa entre la 1:00 y las 8:00
    private static final int DESPIERTO = 8;
    private static final long HORA = 3600000L;

    /** Lo que caiga de madrugada pasa a las 8:00 */
    static long despierto(long t) {
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(t);
        int h = c.get(Calendar.HOUR_OF_DAY);
        if (h < DORMIDO || h >= DESPIERTO) return t;
        c.set(Calendar.HOUR_OF_DAY, DESPIERTO);
        c.set(Calendar.MINUTE, 0);
        c.set(Calendar.SECOND, 0);
        c.set(Calendar.MILLISECOND, 0);
        return c.getTimeInMillis();
    }

    /** Siguiente aviso después de `despues`: cada `horas` horas desde `desde` */
    static long siguienteTras(long desde, int horas, long despues) {
        long paso = horas * HORA;
        long k = Math.max(1, (despues - desde) / paso);
        long t = despierto(desde + k * paso);
        while (t <= despues) t = despierto(desde + (++k) * paso);
        return t;
    }

    /** Ha llegado la hora: avisar y dejar programado el siguiente por si sigues sin apuntar nada */
    static void disparar(Context ctx, JSONObject a) {
        mostrar(ctx, ID, a.optString("titulo", "Mi aventura"), texto(a));
        if (a.has("desde")) {
            int horas = Math.max(12, a.optInt("cadaHoras", 72));
            JSONObject sig = copia(a);
            try {
                sig.put("at", siguienteTras(a.optLong("desde"), horas, Math.max(a.optLong("at"), System.currentTimeMillis())));
            } catch (JSONException ignored) {}
            guardar(ctx, sig);
            poner(ctx, ID, sig);
            return;
        }
        int cada = Math.max(1, a.optInt("cadaDias", 3));
        int dias = a.optInt("dias", cada);
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(a.optLong("at"));
        long ahora = System.currentTimeMillis();
        do {
            c.add(Calendar.DAY_OF_MONTH, cada);
            dias += cada;
        } while (c.getTimeInMillis() <= ahora);
        JSONObject sig = copia(a);
        try {
            sig.put("at", c.getTimeInMillis());
            sig.put("dias", dias);
        } catch (JSONException ignored) {}
        guardar(ctx, sig);
        poner(ctx, ID, sig);
    }

    static String texto(JSONObject a) {
        if (a.has("desde")) {
            // Las horas que han pasado de verdad (igual que text() en recordatorio.js)
            long h = Math.max(1, (a.optLong("at") - a.optLong("desde")) / HORA);
            long d = h / 24;
            String tiempo = h < 48 ? h + " horas" : (h % 24 != 0 ? "más de " + d + " días" : d + " días");
            return "Llevas " + tiempo + " sin apuntar nada. ¿Ha pasado algo que merezca quedarse?";
        }
        String p = a.optString("plantilla", "Llevas %d días sin apuntar nada.");
        return p.replace("%d", String.valueOf(a.optInt("dias", 3)));
    }

    private static JSONObject copia(JSONObject a) {
        try {
            return new JSONObject(a.toString());
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    // ---------------- Mostrar ----------------

    static int icono(Context ctx) {
        int r = ctx.getResources().getIdentifier("ic_stat_aventura", "drawable", ctx.getPackageName());
        return r != 0 ? r : android.R.drawable.ic_popup_reminder;
    }

    /** Abre la app; con `nuevo`, directamente en el editor de hoy */
    static PendingIntent abrirApp(Context ctx, int codigo, boolean nuevo) {
        return abrirApp(ctx, codigo, nuevo, null);
    }

    /** Con `dia`, enseña ese día en el diario (ver Recuerdos.java) */
    static PendingIntent abrirApp(Context ctx, int codigo, boolean nuevo, String dia) {
        Intent i = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
        if (i == null) i = new Intent(ctx, MainActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED);
        if (nuevo) i.putExtra(EXTRA_NUEVO, true);
        if (dia != null) i.putExtra(Recuerdos.EXTRA_DIA, dia);
        return PendingIntent.getActivity(ctx, codigo, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent abrirApp(Context ctx, int codigo) {
        return abrirApp(ctx, codigo, true);
    }

    static void mostrar(Context ctx, int id, String titulo, String texto) {
        crearCanal(ctx);
        Notification n = new Notification.Builder(ctx, CANAL)
            .setSmallIcon(icono(ctx))
            .setColor(COLOR)
            .setContentTitle(titulo)
            .setContentText(texto)
            .setStyle(new Notification.BigTextStyle().bigText(texto))
            .setCategory(Notification.CATEGORY_REMINDER)
            .setShowWhen(true)
            .setContentIntent(abrirApp(ctx, id))
            .setAutoCancel(true)
            .addAction(new Notification.Action.Builder((Icon) null, "Apuntar ahora", abrirApp(ctx, 100 + id)).build())
            .build();
        ctx.getSystemService(NotificationManager.class).notify(id, n);
    }

    /** Quita el aviso de la barra (al apuntar algo ya no tiene sentido) */
    static void descartar(Context ctx) {
        ctx.getSystemService(NotificationManager.class).cancel(ID);
    }

    /** Aviso de prueba: ahora mismo (segundos = 0) o dentro de unos segundos, para probarlo con la app cerrada */
    static void probar(Context ctx, int segundos, String titulo, String texto) {
        if (segundos <= 0) {
            mostrar(ctx, ID_PRUEBA, titulo, texto);
            return;
        }
        JSONObject a = new JSONObject();
        try {
            a.put("prueba", true);
            a.put("at", System.currentTimeMillis() + segundos * 1000L);
            a.put("titulo", titulo);
            a.put("texto", texto);
        } catch (JSONException ignored) {}
        poner(ctx, ID_PRUEBA, a);
    }
}
