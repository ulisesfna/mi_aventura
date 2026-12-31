# Mi aventura

Diario de recuerdos: los días que hiciste algo distinto, igual que en las notas del móvil pero más cómodo.

## Cómo se marcan los días

| Antes (notas)        | Ahora                                              |
|----------------------|----------------------------------------------------|
| **Negrita**          | Plan en negrita con una luna 🌙 → *hasta tarde*      |
| *Cursiva* (examen)   | Etiqueta rosa con birrete → *examen*                |
| *Cursiva* (viaje)    | Días agrupados en un bloque verde azulado → *viaje* (puedes ponerle nombre) |
| Resaltado            | Fondo de rotulador amarillo → *destacado*           |
| `+` entre planes     | Igual: escribe `plan + otro plan` y se separan solos |

Las marcas van por plan, como antes: en un mismo día puede haber un examen por la mañana y un plan hasta tarde por la noche.

## Con quién y dónde

Se escribe dentro del plan, igual que en las notas, y la app lo reconoce sola (también en todo lo que ya tenías apuntado):

- **`w/`** = con quién: `Cena w/ Pau, Emma y Marc`, `Paseo w/AlexMarcosEmma` (pegados también vale) o `w/ los primos`.
- **`at`** = dónde: `Barbacoa at Lau's` o `at casa de Lau` (en casa de Lau, y Lau cuenta como persona), `Concierto at Sala Apolo`.

En el diario aparece detrás del plan con un icono. Toca un nombre o un sitio para ver su **ficha**: cuántos días, desde cuándo, con quién más suele estar, dónde y todos esos recuerdos. En **Resumen** salen las personas y los sitios del año (o de siempre).

Al escribir, debajo del plan salen botones **Con quién** y **Dónde**, y luego los nombres que ya usas para no escribirlos distinto cada vez. Si una persona aparece con dos nombres (p. ej. «Emm» y «Emma»), en su ficha → **Cambiar el nombre o juntar** lo corrige en todos los días (con opción de deshacer).

## Si se cierra sin guardar

Lo que escribes en el editor se guarda solo como **borrador** en ese dispositivo. Si se cierra sin querer (la ✕, el botón atrás, un toque fuera o Android cerrando la app), aparece como «Sin guardar» junto a la marca de hoy, con **Seguir** o **Descartar**; también vuelve al abrir ese día. **Cancelar** sí lo descarta, con unos segundos para recuperarlo. Los borradores no se sincronizan ni van en la copia de seguridad.

## Tu año en imágenes

En **Resumen** → **Tu año en imágenes** (o **Todos los años en imágenes**) se crean unas láminas verticales, del tamaño de las historias, para **descargarlas** o **compartirlas**, sueltas o todas juntas. En la app de Android las descargadas van a la galería, al álbum «Mi aventura»; en la web, a Descargas. Una vez hechas se quedan guardadas en el dispositivo: mientras no cambie nada de lo que sale en ese resumen, se abren al momento sin volver a dibujarse. Con «Mostrar nombres de personas» apagado salen solo las iniciales y «Una casa» en vez de «Casa de Lau» (los nombres de los viajes y de los demás sitios sí salen). Se dibujan en el dispositivo; no se envía nada.

## Tal día como hoy (app de Android)

En ⋯ → «Tal día como hoy» puedes activar un aviso, a la hora que elijas (por defecto a las 10:00), los días en que otros años apuntaste algo: «Hace 2 años: Cena🍕 w/ Pau». Al tocarlo se abre ese día en el diario. Los días sin recuerdos no avisa.

## Usarla en el ordenador

Haz doble clic en `index.html` y ya funciona. Los recuerdos se guardan en ese navegador.

## Usarla en el móvil

La app tiene que estar en una web (https) para instalarla en el móvil:

1. Entra en <https://app.netlify.com/drop> y arrastra esta carpeta (o súbela a GitHub Pages).
2. Abre la dirección que te dé desde el móvil.
3. En iPhone: Compartir → «Añadir a pantalla de inicio». En Android: menú ⋮ → «Instalar aplicación».

Funciona sin conexión. La primera vez, importa tu `.docx` desde el menú ⋯ → «Desde un documento Word».

## Recordatorio

En ⋯ → «Recordatorio» puedes activar un aviso si pasa un tiempo sin apuntar nada. **Tú eliges cuántas horas** (de 12 a 720; botones rápidos de 24, 48, 60, 72, 96 h y 1 semana; por defecto 72 h). Se cuenta desde la última vez que guardaste algo: con 60 h, si apuntas el lunes a las 15:00, avisa el jueves a las 3:00… pero de madrugada no molesta, así que llega a las 8:00. Si sigues sin apuntar, se repite cada tantas horas. Nunca avisa entre la 1:00 y las 8:00, y al tocarlo se abre el editor de hoy.

Para que llegue con la app cerrada:

- Usa Chrome en Android e **instala la app** (menú ⋮ → «Instalar aplicación»). Chrome solo despierta en segundo plano a las apps instaladas.
- Chrome decide cuándo hacer la comprobación (un par de veces al día), así que el aviso puede llegar unas horas más tarde. Si el móvil tiene ahorro de batería agresivo, quita la restricción a Chrome.
- El permiso de notificaciones es común a todas tus apps de `github.io`.
- Si no llega, abre ⋯ → «Recordatorio» → «Diagnóstico»: dice qué falla (permiso, instalación, versión antigua o que Android no ha despertado a la app).

## Sincronización entre dispositivos (cifrada)

Usa **tu servidor de Cloudflare del Calendario** (no hay que tocar nada allí): guarda una «caja» con tus recuerdos **cifrados en tu dispositivo** con tu contraseña. El servidor solo ve datos ilegibles, y sin la contraseña nadie puede ni encontrar la caja.

- ⋯ → **Sincronización → Activar** → escribe tu contraseña (al menos 8 caracteres). La primera vez te pide repetirla para crear la caja; en los demás dispositivos, **la misma contraseña**.
- Puede ser la misma que la del Calendario o otra: aunque coincidan, son cajas distintas.
- Después va sola: al abrir la app, unos segundos después de cada cambio y cada 3 minutos.
- Si cambias cosas en dos dispositivos, se juntan día a día (gana la versión más reciente de cada día; lo borrado se borra en todos). Si editas **el mismo día** en dos sitios sin conexión, se queda la última versión de ese día. Si lo del otro dispositivo llega mientras tienes ese día abierto en el editor, al guardar se conservan los planes de los dos.
- Lo que apuntes en cualquier dispositivo cuenta para el recordatorio de los demás.
- ⚠️ **Apunta la contraseña en un sitio seguro.** Si la olvidas, lo del servidor no se puede abrir (lo de tus dispositivos sí se mantiene).

*Detalle técnico:* AES-256-GCM con clave derivada de la contraseña (PBKDF2-SHA256, 600 000 iteraciones), guardada en el dispositivo como no exportable; la contraseña no se guarda. Rutas `/sync/get` y `/sync/put` del `worker.js` del Calendario. La dirección del servidor se puede cambiar en ⋯ → Sincronización → Servidor.

## App de Android (APK)

Igual que el Calendario: GitHub fabrica la app sola cada vez que subes cambios y la deja en **Releases**. Dentro de la APK el recordatorio es una **alarma del propio móvil**: llega justo al cumplirse las horas que elijas aunque la app esté cerrada, sin depender de Chrome.

Enlace fijo de descarga: **`https://github.com/TU-USUARIO/TU-REPOSITORIO/releases/latest/download/MiAventura.apk`** (en la versión web también aparece en ⋯ → «App de Android»).

**Preparación (una sola vez)**

1. Sube a GitHub todo como siempre, **incluida la carpeta `android-app`**. No subas copias de seguridad (`mi-aventura-*.json`): el repositorio es público y contienen tus recuerdos.
2. **La llave de firma:** en el repositorio → **Settings → Secrets and variables → Actions → New repository secret** → *Name*: **`APK_KEYSTORE`** → *Secret*: pega el contenido de **`llave-apk/APK_KEYSTORE.txt`** (la misma llave del Calendario) → **Add secret**.
3. **El fabricante:** **Add file → Create new file** → nombre exacto **`.github/workflows/apk.yml`** → pega el contenido de **`android-app/apk.yml`** → **Commit changes**.
4. Pestaña **Actions**: «App Android (APK)» tarda ~5 minutos. Con ✅, el APK está en **Releases**. Si sale ❌, abre el paso en rojo y haz una captura.

**Pasar a la app (tus recuerdos no se mueven solos)**

1. En la versión web: ⋯ → **Descargar copia de seguridad**.
2. Descarga e instala `MiAventura.apk` (permite instalar desde Chrome; si Play Protect avisa → *Más detalles* → **Instalar de todas formas**).
3. Abre la app → **Restaurar copia** → elige el archivo del paso 1. (O, si ya usas la sincronización: ⋯ → **Sincronización → Activar** con tu contraseña y llegan solos.)
4. ⋯ → **Recordatorio**: actívalo, acepta las notificaciones y pulsa **Probar con la app cerrada** (cierra la app; al minuto llega el aviso). En Xiaomi, quita el ahorro de batería con el botón que aparece.
5. Desactiva el recordatorio en la versión web y desinstálala del móvil, para no apuntar en dos sitios ni recibir dos avisos.

**Actualizar:** sube los archivos cambiados a GitHub como siempre. En ~5 minutos GitHub publica la versión nueva (el APK, la app web `web.zip` y `version.json`) y la app se actualiza sola, sin pasar por el navegador (igual que el Calendario):

- **Casi siempre** (solo cambia la app web): al abrir la app descarga la versión nueva y se recarga con ella en unos segundos («Actualizando a la versión 1.N…»). No se instala nada. Si una versión descargada no llegara a arrancar, al volver a abrir la app se vuelve sola a la que trae el APK.
- **Si cambia la parte de Android** (`android-app/nativo`, `parchear.py`, `package.json`, `capacitor.config.json` o `apk.yml`): la app web se actualiza sola igualmente y lo nuevo de Android queda como **opcional**. Se avisa una vez y se instala cuando quieras desde ⋯ → **Versión → Descargar e instalar** (ahí Android sí pide confirmación).
- También a mano: ⋯ → **Versión → Buscar actualizaciones**.

Siempre se instala encima y **tus recuerdos se conservan**. Si cambias `android-app/apk.yml`, pégalo también en `.github/workflows/apk.yml` (es el que usa GitHub).

**Copias en la app:** ⋯ → **Guardar copia de seguridad en el móvil** la deja en `Documentos/Mi aventura`, sin preguntar nada. Se quedan las **2 últimas**: al hacer otra, se borra la más antigua. Siguen ahí aunque desinstales la app. Para recuperarlas: ⋯ → **Restaurar una copia de seguridad**. Si pierdes el móvil se pierden también, así que de vez en cuando usa **Enviar una copia a otro sitio** (Drive, correo…) o ten activada la sincronización.

## Copias de seguridad

Los recuerdos se guardan **solo en el dispositivo** donde los apuntas. Desde ⋯ → «Descargar copia de seguridad» obtienes un `.json` que puedes guardar en la nube o restaurar en otro dispositivo. El punto naranja del menú te avisa si llevas más de un mes sin hacer copia.

«Ver como texto» exporta todo en el formato de siempre (`*negrita*`, `_cursiva_`, `==resaltado==`, `[viaje: Nombre]`), y ese mismo texto se puede volver a importar.

## Atajos (ordenador)

- `N`: añadir recuerdo hoy
- `/`: buscar
- `Enter` en un plan: nuevo plan · `Ctrl+Enter`: guardar
