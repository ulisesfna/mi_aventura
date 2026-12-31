package io.github.ulisesfna.miaventura;

import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import java.io.IOException;
import java.io.OutputStream;

/**
 * Guarda imágenes en la galería, en el álbum «Mi aventura» (Imágenes/Mi aventura).
 * Desde Android 10 no hace falta ningún permiso para guardar archivos propios.
 */
final class Galeria {

    static final String CARPETA = Environment.DIRECTORY_PICTURES + "/Mi aventura/";

    private Galeria() {}

    static boolean disponible() {
        return Build.VERSION.SDK_INT >= 29;
    }

    /** Si ya se había guardado una con el mismo nombre, la sustituye en vez de dejar «nombre (1)» */
    static void guardar(Context ctx, String nombre, byte[] png) throws IOException {
        ContentResolver cr = ctx.getContentResolver();
        Uri anterior = buscar(cr, nombre);
        if (anterior != null) {
            try {
                escribir(cr, anterior, png);
                return;
            } catch (IOException | RuntimeException e) {
                // Borrada o cambiada desde fuera: se guarda como nueva
            }
        }
        ContentValues v = new ContentValues();
        v.put(MediaStore.Images.Media.DISPLAY_NAME, nombre);
        v.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
        v.put(MediaStore.Images.Media.RELATIVE_PATH, CARPETA);
        v.put(MediaStore.Images.Media.IS_PENDING, 1); // no sale en la galería hasta estar entera
        Uri uri = cr.insert(MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), v);
        if (uri == null) throw new IOException("Android no ha dejado crear la imagen");
        try {
            escribir(cr, uri, png);
            ContentValues lista = new ContentValues();
            lista.put(MediaStore.Images.Media.IS_PENDING, 0);
            cr.update(uri, lista, null, null);
        } catch (IOException | RuntimeException e) {
            cr.delete(uri, null, null);
            throw e;
        }
    }

    private static Uri buscar(ContentResolver cr, String nombre) {
        Uri col = MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
        String donde = MediaStore.Images.Media.DISPLAY_NAME + "=? AND " + MediaStore.Images.Media.RELATIVE_PATH + "=?";
        try (Cursor c = cr.query(col, new String[] { MediaStore.Images.Media._ID }, donde, new String[] { nombre, CARPETA }, null)) {
            return c != null && c.moveToFirst() ? ContentUris.withAppendedId(col, c.getLong(0)) : null;
        } catch (RuntimeException e) {
            return null;
        }
    }

    private static void escribir(ContentResolver cr, Uri uri, byte[] png) throws IOException {
        try (OutputStream o = cr.openOutputStream(uri, "wt")) {
            if (o == null) throw new IOException("Android no ha dejado escribir la imagen");
            o.write(png);
        }
    }
}
