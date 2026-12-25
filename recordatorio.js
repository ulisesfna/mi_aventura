/* Mi aventura · recordatorio
 * Compartido entre la página y el service worker (que no puede leer localStorage):
 * guarda en IndexedDB cuándo apuntaste algo por última vez y decide si toca avisar.
 */
self.MiAventuraRecordatorio = (() => {
  'use strict';

  const TAG = 'mi-aventura-recordatorio';
  const DB = 'mi-aventura';
  const STORE = 'kv';
  const KEY = 'recordatorio';
  const HOURS = 72; // por defecto: 3 días
  const MIN_H = 12;
  const MAX_H = 720;
  const HOUR_MS = 36e5;
  const QUIET = [1, 8]; // de madrugada (de 1:00 a 8:00) no avisa

  let dbp = null;
  const open = () => dbp || (dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { dbp = null; reject(req.error); };
  }));
  const run = async (mode, fn) => {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
    });
  };

  async function load() {
    try { return (await run('readonly', (s) => s.get(KEY))) || {}; } catch (e) { return {}; }
  }
  async function update(patch) {
    // Leer y escribir en la misma transacción: dos cambios a la vez (página y service worker, o
    // guardar y sincronizar) no se pisan
    let next;
    await run('readwrite', (s) => {
      const get = s.get(KEY);
      get.onsuccess = () => { next = { ...(get.result || {}), ...patch }; s.put(next, KEY); };
      return get;
    });
    return next;
  }

  // Cada cuántas horas sin apuntar nada se avisa (lo eliges en el menú)
  const hoursOf = (s) => {
    const h = Math.round(+s.horas);
    return h >= MIN_H && h <= MAX_H ? h : HOURS;
  };

  // De madrugada no se avisa: lo que caiga entre la 1:00 y las 8:00 pasa a las 8:00
  const asleep = (h) => h >= QUIET[0] && h < QUIET[1];
  function awake(t) {
    const d = new Date(t);
    if (!asleep(d.getHours())) return t;
    d.setHours(QUIET[1], 0, 0, 0);
    return d.getTime();
  }

  // Primer aviso después de `after`: se cumplen las horas desde lo último que apuntaste
  // (y se repite cada tantas horas mientras sigas sin apuntar nada). La app de Android
  // (Recordatorio.java) calcula lo mismo para encadenar los avisos con la app cerrada.
  function nextAfter(s, after) {
    if (!s.enabled || !s.lastActivity) return 0;
    const step = hoursOf(s) * HOUR_MS;
    let k = Math.max(1, Math.floor((after - s.lastActivity) / step));
    let t = awake(s.lastActivity + k * step);
    while (t <= after) t = awake(s.lastActivity + ++k * step);
    return t;
  }
  const nextAt = (s, now = Date.now()) => nextAfter(s, now);

  // Web: devuelve las horas sin apuntar nada si toca avisar ahora; 0 si no.
  function due(s, now = Date.now()) {
    if (!s.enabled || !s.lastActivity) return 0;
    if (asleep(new Date(now).getHours())) return 0;
    const from = s.lastNotified > s.lastActivity ? s.lastNotified : s.lastActivity;
    if (now < nextAfter(s, from)) return 0;
    return Math.max(1, Math.floor((now - s.lastActivity) / HOUR_MS));
  }

  // «72 horas (3 días)», «60 horas»: para los textos del menú
  const describe = (h) => (h % 24 ? `${h} horas` : `${h} horas (${h === 24 ? '1 día' : `${h / 24} días`})`);
  // Texto del aviso según las horas que han pasado de verdad
  function text(idle) {
    const d = Math.floor(idle / 24);
    const span = idle < 48 ? `${idle} horas` : idle % 24 ? `más de ${d} días` : `${d} días`;
    return `Llevas ${span} sin apuntar nada. ¿Ha pasado algo que merezca quedarse?`;
  }

  return { TAG, HOURS, MIN_H, MAX_H, QUIET, load, update, due, text, describe, hoursOf, nextAt };
})();
