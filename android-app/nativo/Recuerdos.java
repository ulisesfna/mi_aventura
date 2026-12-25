package io.github.ulisesfna.miaventura;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import java.util.Calendar;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * «Tal día como hoy»: por la mañana, un aviso con lo que pasó ese mismo día otros años.
 *
 * La app manda { hora, minuto, lista: [{ dia: "2027-03-04", ver: "2025-03-04", texto }] } con los
 * días del próximo año que tienen recuerdos (ordenados). Aquí se programa solo el siguiente y, al
 * mostrarlo, el que venga después; así funciona con la app cerrada y sin internet.
 */
final class Recuerdos {

    static final String DISPARAR = "io.github.ulisesfna.miaventura.RECUERDO";
    static final String EXTRA_DIA = "mi-aventura:dia";
    private static final String CANAL = "aventura-recuerdos";
    private static final String PREFS = "recuerdos";
    private static final int ID = 3;

    /** La app se abrió tocando uno de estos avisos: día que hay que enseñar */
    static volatile String abrirDia = null;

    private Recuerdos() {}

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static PendingIntent pendiente(Context ctx) {
        Intent i = new Intent(ctx, RecordatorioReceiver.class).setAction(DISPARAR);
        return PendingIntent.getBroadcast(ctx, ID, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static JSONObject leer(Context ctx) {
        String s = prefs(ctx).getString("datos", null);
        if (s == null) return null;
        try {
            return new JSONObject(s);
        } catch (JSONException e) {
            return null;
        }
    }

    /** Hora (ms) a la que toca avisar un día «AAAA-MM-DD»; 0 si la fecha no vale */
    static long horaDe(String dia, int hora, int minuto) {
        try {
            Calendar c = Calendar.getInstance();
            c.clear();
            c.set(Integer.parseInt(dia.substring(0, 4)), Integer.parseInt(dia.substring(5, 7)) - 1,
                Integer.parseInt(dia.substring(8, 10)), hora, minuto, 0);
            return c.getTimeInMillis();
        } catch (RuntimeException e) {
            return 0;
        }
    }

    static String hoy() {
        Calendar c = Calendar.getInstance();
        return String.format(Locale.ROOT, "%04d-%02d-%02d", c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH));
    }

    /** Cambia la lista y la hora, o lo desactiva si datos == null. Devuelve cuándo será el próximo (0 si no hay) */
    static long programar(Context ctx, JSONObject datos) {
        SharedPreferences.Editor e = prefs(ctx).edit();
        if (datos == null) e.remove("datos");
        else e.putString("datos", datos.toString());
        e.apply();
        return ponerSiguiente(ctx, datos);
    }

    private static long ponerSiguiente(Context ctx, JSONObject datos) {
        ctx.getSystemService(AlarmManager.class).cancel(pendiente(ctx));
        JSONArray lista = datos == null ? null : datos.optJSONArray("lista");
        long ahora = System.currentTimeMillis();
        for (int i = 0; lista != null && i < lista.length(); i++) {
            JSONObject r = lista.optJSONObject(i);
            if (r == null) continue;
            long t = horaDe(r.optString("dia"), datos.optInt("hora", 10), datos.optInt("minuto", 0));
            if (t <= ahora) continue;
            prefs(ctx).edit().putString("prox", r.optString("dia")).putLong("proxAt", t).apply();
            Recordatorio.alarma(ctx, t, pendiente(ctx));
            return t;
        }
        prefs(ctx).edit().remove("prox").remove("proxAt").apply();
        return 0;
    }

    /** Ha llegado la hora: enseñar lo de hoy y dejar programado el siguiente */
    static void disparar(Context ctx) {
        JSONObject datos = leer(ctx);
        String prox = prefs(ctx).getString("prox", null);
        JSONArray lista = datos == null ? null : datos.optJSONArray("lista");
        // Solo si sigue siendo ese día (el móvil pudo estar apagado hasta mañana)
        if (lista != null && prox != null && prox.equals(hoy())) {
            for (int i = 0; i < lista.length(); i++) {
                JSONObject r = lista.optJSONObject(i);
                if (r == null || !prox.equals(r.optString("dia"))) continue;
                mostrar(ctx, r);
                break;
            }
        }
        ponerSiguiente(ctx, datos);
    }

    /** Tras reiniciar el móvil o actualizar la app, Android borra las alarmas */
    static void reprogramar(Context ctx) {
        long at = prefs(ctx).getLong("proxAt", 0);
        if (at > 0 && at <= System.currentTimeMillis()) disparar(ctx);
        else ponerSiguiente(ctx, leer(ctx));
    }

    static void mostrar(Context ctx, JSONObject r) {
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        NotificationChannel c = new NotificationChannel(CANAL, "Tal día como hoy", NotificationManager.IMPORTANCE_DEFAULT);
        c.setDescription("Recuerdos de este mismo día en otros años");
        nm.createNotificationChannel(c);
        String texto = r.optString("texto");
        Notification n = new Notification.Builder(ctx, CANAL)
            .setSmallIcon(Recordatorio.icono(ctx))
            .setColor(Recordatorio.COLOR)
            .setContentTitle("Tal día como hoy")
            .setContentText(texto.replace('\n', ' '))
            .setStyle(new Notification.BigTextStyle().bigText(texto))
            .setContentIntent(Recordatorio.abrirApp(ctx, 200, false, r.optString("ver")))
            .setAutoCancel(true)
            .build();
        nm.notify(ID, n);
    }
}
