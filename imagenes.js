/* Mi aventura · tu año en imágenes
 * Dibuja el resumen de un año (o de todos) en láminas de 1080×1920, el tamaño de las historias.
 * Todo se hace en el dispositivo: no se envía nada a ningún sitio.
 * Los datos ya vienen calculados desde renderResumen() (app.js).
 */
window.MiAventuraImagenes = (() => {
  'use strict';

  const W = 1080;
  const H = 1920;
  const M = 92; // margen
  const SERIF = "Fraunces, Georgia, 'Times New Roman', serif";
  const SANS = "'Emoji Color', system-ui, -apple-system, 'Segoe UI', Roboto, Arial, 'Noto Color Emoji', sans-serif";
  const C = {
    papel: '#FBF7F0', tinta: '#221D17', gris: '#8A7F72', linea: '#E9E1D4', acento: '#D35A35', crema: '#FFF3DA',
    has: '#E2A57E', late: '#4B4DB3', star: '#FFD23F', trip: '#0E8A84', exam: '#B4306A',
  };
  const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  function lienzo(fondo) {
    const el = document.createElement('canvas');
    el.width = W;
    el.height = H;
    const c = el.getContext('2d');
    c.fillStyle = fondo;
    c.fillRect(0, 0, W, H);
    c.textBaseline = 'alphabetic';
    return c;
  }

  // Texto que se encoge (y, si no basta, se corta con «…») para caber en `max`
  function texto(c, s, x, y, { px = 40, peso = 400, tipo = SANS, color = C.tinta, align = 'left', max = W - 2 * M, min = 0.6, alfa = 1 } = {}) {
    s = String(s);
    let t = px;
    const pon = () => { c.font = `${peso} ${t}px ${tipo}`; };
    pon();
    while (c.measureText(s).width > max && t > px * min) { t -= Math.max(1, px * 0.03); pon(); }
    if (c.measureText(s).width > max) {
      const seg = [...s];
      while (seg.length && c.measureText(seg.join('').trimEnd() + '…').width > max) seg.pop();
      s = seg.join('').trimEnd() + '…';
    }
    c.fillStyle = color;
    c.globalAlpha = alfa;
    c.textAlign = align;
    c.fillText(s, x, y);
    c.globalAlpha = 1;
    return c.measureText(s).width;
  }

  function caja(c, x, y, w, h, r, color) {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
    c.fill();
  }
  function disco(c, x, y, r, color) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }

  // Marca de la app (el atardecer) y el año, abajo en cada lámina
  function pie(c, s, color) {
    const x = M;
    const y = H - 128;
    const t = 56;
    c.save();
    c.beginPath();
    c.roundRect(x, y, t, t, 17);
    c.clip();
    const g = c.createLinearGradient(0, y, 0, y + t);
    g.addColorStop(0, '#F7B267');
    g.addColorStop(1, '#D35A35');
    c.fillStyle = g;
    c.fillRect(x, y, t, t);
    disco(c, x + t / 2, y + t * 0.63, t * 0.24, C.crema);
    c.fillStyle = '#1F6F78';
    c.fillRect(x, y + t * 0.63, t, t);
    c.restore();
    texto(c, 'Mi aventura', x + t + 20, y + 40, { px: 34, peso: 600, tipo: SERIF, color });
    texto(c, s.global ? 'Todos los años' : s.year, W - M, y + 40, { px: 34, peso: 600, tipo: SERIF, color, align: 'right', alfa: 0.75 });
  }

  function titulo(c, arriba, abajo, color, suave) {
    texto(c, arriba, M, 200, { px: 34, peso: 700, color: suave });
    texto(c, abajo, M, 312, { px: 104, peso: 700, tipo: SERIF, color });
  }

  /* ---------- láminas ---------- */

  function portada(s) {
    const c = lienzo('#D35A35');
    const mar = 1180;
    let g = c.createLinearGradient(0, 0, 0, mar);
    g.addColorStop(0, '#F9C27E');
    g.addColorStop(0.55, '#EE8E55');
    g.addColorStop(1, '#CF4F2E');
    c.fillStyle = g;
    c.fillRect(0, 0, W, mar);
    // Sol poniéndose, con su halo
    g = c.createRadialGradient(W / 2, mar, 200, W / 2, mar, 760);
    g.addColorStop(0, 'rgba(255,243,218,.55)');
    g.addColorStop(1, 'rgba(255,243,218,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, W, mar);
    disco(c, W / 2, mar, 300, C.crema);
    g = c.createLinearGradient(0, mar, 0, H);
    g.addColorStop(0, '#23808A');
    g.addColorStop(1, '#0F444B');
    c.fillStyle = g;
    c.fillRect(0, mar, W, H - mar);
    [[520, 0.5], [400, 0.36], [270, 0.24], [150, 0.15]].forEach(([w, a], i) => caja(c, (W - w) / 2, mar + 34 + i * 40, w, 13, 7, `rgba(255,243,218,${a})`));

    texto(c, 'MI AVENTURA', W / 2, 270, { px: 38, peso: 700, color: '#7A2A12', align: 'center' });
    if (s.global) {
      texto(c, 'Todos', W / 2, 490, { px: 230, peso: 700, tipo: SERIF, color: '#fff', align: 'center' });
      texto(c, 'mis años', W / 2, 690, { px: 200, peso: 700, tipo: SERIF, color: '#fff', align: 'center' });
    } else texto(c, s.year, W / 2, 620, { px: 380, peso: 700, tipo: SERIF, color: '#fff', align: 'center' });

    texto(c, plural(s.n, 'día', 'días'), W / 2, 1530, { px: 168, peso: 700, tipo: SERIF, color: C.crema, align: 'center' });
    texto(c, 'con algo que contar', W / 2, 1606, { px: 48, color: C.crema, align: 'center' });
    texto(c, `el ${s.pct} % de los días${s.desde ? ` desde ${s.desde}` : s.actual ? ' hasta hoy' : ''}`, W / 2, 1680, { px: 38, color: C.crema, align: 'center', alfa: 0.75 });
    pie(c, s, C.crema);
    return c;
  }

  // Un año: los doce meses, cada día con su color
  function calendario(s) {
    const c = lienzo(C.papel);
    titulo(c, 'DÍA A DÍA', 'Mi año', C.tinta, C.acento);
    const cols = 3;
    const sep = 48;
    const ancho = (W - 2 * M - sep * (cols - 1)) / cols;
    const paso = ancho / 7;
    const alto = 296;
    for (let m = 0; m < 12; m++) {
      const x0 = M + (m % cols) * (ancho + sep);
      const y0 = 420 + Math.floor(m / cols) * alto;
      texto(c, MESES[m], x0, y0, { px: 34, peso: 600, tipo: SERIF });
      const dias = new Date(Date.UTC(s.year, m + 1, 0)).getUTCDate();
      const hueco = (new Date(Date.UTC(s.year, m, 1)).getUTCDay() + 6) % 7;
      for (let d = 0; d < dias; d++) {
        const i = d + hueco;
        const cat = s.dias.get(`${s.year}-${String(m + 1).padStart(2, '0')}-${String(d + 1).padStart(2, '0')}`);
        caja(c, x0 + (i % 7) * paso + 2, y0 + 20 + Math.floor(i / 7) * paso + 2, paso - 5, paso - 5, 9, cat ? C[cat] : '#F0E8DB');
      }
    }
    const hay = new Set(s.dias.values());
    const ley = [['has', 'Algo especial'], ['late', 'Hasta tarde'], ['star', 'Destacado'], ['trip', 'Viaje'], ['exam', 'Examen']].filter(([k]) => hay.has(k));
    let x = M;
    let y = 1642;
    for (const [k, t] of ley) {
      c.font = `500 32px ${SANS}`;
      const w = 34 + 14 + c.measureText(t).width + 36;
      if (x + w - 36 > W - M) { x = M; y += 54; }
      caja(c, x, y - 27, 32, 32, 9, C[k]);
      texto(c, t, x + 46, y, { px: 32, peso: 500 });
      x += w;
    }
    pie(c, s, C.tinta);
    return c;
  }

  // Barras horizontales de los años (solo en el resumen global)
  function anios(s) {
    const c = lienzo(C.papel);
    titulo(c, 'AÑO A AÑO', 'Cómo ha ido', C.tinta, C.acento);
    const L = s.anios.slice(-12);
    const max = Math.max(...L.map((a) => a.d), 1);
    const paso = Math.min(190, 1230 / L.length);
    const y0 = 430 + (1230 - paso * L.length) / 2;
    const alto = Math.min(90, paso * 0.6);
    L.forEach((a, i) => {
      const y = y0 + i * paso;
      const w = Math.max(10, (a.d / max) * 610);
      texto(c, a.y, M, y + alto / 2 + 17, { px: 48, peso: 600, tipo: SERIF });
      caja(c, M + 150, y, w, alto, 18, a.d ? C.has : C.linea);
      if (a.l) caja(c, M + 150, y, Math.max(18, (a.l / max) * 610), alto, 18, C.late);
      texto(c, a.d, M + 150 + w + 20, y + alto / 2 + 14, { px: 40, peso: 700 });
    });
    caja(c, M, 1702, 32, 32, 9, C.late);
    texto(c, 'hasta tarde', M + 46, 1729, { px: 32, peso: 500 });
    pie(c, s, C.tinta);
    return c;
  }

  function noches(s) {
    const c = lienzo('#15163D');
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0F1030');
    g.addColorStop(1, '#3B3D9A');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    // Estrellas: siempre en el mismo sitio
    let r = 41;
    const azar = () => (r = (r * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 110; i++) {
      const [x, y, t, a] = [azar() * W, azar() * 780, 1.2 + azar() * 2.6, 0.2 + azar() * 0.6];
      if (x < 760 && ((y > 150 && y < 220) || (y > 560 && y < 670))) continue; // sin tapar los textos
      disco(c, x, y, t, `rgba(255,255,255,${a})`);
    }
    // Luna creciente
    const luna = document.createElement('canvas');
    luna.width = luna.height = 280;
    const l = luna.getContext('2d');
    disco(l, 140, 140, 130, C.crema);
    l.globalCompositeOperation = 'destination-out';
    disco(l, 196, 106, 116, '#000');
    c.drawImage(luna, W - M - 262, 150);

    const suave = '#B9BBFF';
    if (s.noches) {
      texto(c, 'HASTA TARDE', M, 200, { px: 34, peso: 700, color: suave });
      texto(c, s.noches, M, 560, { px: 330, peso: 700, tipo: SERIF, color: '#fff' });
      texto(c, s.noches === 1 ? 'noche hasta tarde' : 'noches hasta tarde', M, 640, { px: 56, color: '#FFD98A' });
    } else {
      texto(c, 'MES A MES', M, 200, { px: 34, peso: 700, color: suave });
      texto(c, s.mes.nombre, M, 520, { px: 150, peso: 700, tipo: SERIF, color: '#fff' });
      texto(c, `el mes más movido`, M, 600, { px: 52, color: '#fff' });
    }
    // Meses
    const max = Math.max(...s.meses.map((m) => m.d), 1);
    const paso = (W - 2 * M) / 12;
    const base = 1290;
    s.meses.forEach((m, i) => {
      const h = (m.d / max) * 430;
      const x = M + i * paso + 7;
      if (h) caja(c, x, base - h, paso - 14, h, 14, 'rgba(255,255,255,.22)');
      if (m.l) caja(c, x, base - (m.l / max) * 430, paso - 14, (m.l / max) * 430, 14, '#FFD98A');
      texto(c, MESES[i][0], x + (paso - 14) / 2, base + 52, { px: 32, peso: 600, color: suave, align: 'center' });
      if (m.d) texto(c, m.d, x + (paso - 14) / 2, base - h - 16, { px: 28, peso: 600, color: '#fff', align: 'center' });
    });
    const filas = [[s.global ? 'Tu mes' : 'Mes más movido', `${s.mes.nombre} · ${plural(s.mes.d, 'día', 'días')}`]];
    if (s.racha > 1) filas.push(['Racha más larga', `${s.racha} días seguidos`]);
    if (s.diaSemana) filas.push(['Tu día', s.diaSemana]);
    filas.forEach(([a, b], i) => {
      const y = 1475 + i * 84;
      texto(c, a, M, y, { px: 38, color: suave });
      texto(c, b, W - M, y, { px: 42, peso: 600, color: '#fff', align: 'right', max: 540 });
    });
    pie(c, s, '#fff');
    return c;
  }

  function personas(s, nombres) {
    const c = lienzo('#F8DFD2');
    titulo(c, 'CON QUIÉN', nombres ? 'Los de siempre' : 'Mi gente', '#5A2413', C.acento);
    const L = s.personas.slice(0, 6);
    const paso = Math.min(200, 1180 / L.length);
    const y0 = 440 + (1180 - paso * L.length) / 2;
    const max = L[0].n;
    L.forEach((p, i) => {
      const y = y0 + i * paso + paso / 2;
      const rad = i ? 58 : 68;
      disco(c, M + 68, y, rad, `hsl(${p.h} 65% 45%)`);
      texto(c, p.ini, M + 68, y + 19, { px: 54, peso: 700, color: '#fff', align: 'center', max: 96 });
      const x = M + 176;
      const ancho = W - M - x;
      texto(c, nombres ? p.name : `N.º ${i + 1}`, x, y - 12, { px: 54, peso: 600, tipo: SERIF, color: '#3F1A0E', max: ancho - 200 });
      texto(c, plural(p.n, 'día', 'días'), W - M, y - 12, { px: 38, peso: 600, color: '#8A4630', align: 'right' });
      caja(c, x, y + 16, ancho, 18, 9, 'rgba(211,90,53,.18)');
      caja(c, x, y + 16, Math.max(18, (p.n / max) * ancho), 18, 9, `hsl(${p.h} 65% 45%)`);
    });
    texto(c, `${plural(s.nPersonas, 'persona', 'personas')} en total${s.nuevas ? ` · ${s.nuevas} ${s.nuevas === 1 ? 'nueva' : 'nuevas'}` : ''}`, M, 1712, { px: 38, color: '#8A4630' });
    pie(c, s, '#5A2413');
    return c;
  }

  function sitios(s, nombres) {
    const c = lienzo('#0C5753');
    const g = c.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#0E8A84');
    g.addColorStop(1, '#073B3C');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    const suave = '#A6E3DC';
    const viajes = s.viajes.slice(0, s.sitios.length ? 5 : 8);
    const lugares = s.sitios.slice(0, viajes.length ? Math.max(4, 8 - viajes.length) : 8);
    titulo(c, 'POR DÓNDE', viajes.length ? plural(s.viajes.length, 'viaje', 'viajes') : plural(s.nSitios, 'sitio', 'sitios'), '#fff', suave);
    let y = 440;
    const paso = Math.min(140, 1150 / (viajes.length + lugares.length + (viajes.length && lugares.length ? 1 : 0)));
    for (const v of viajes) {
      caja(c, M, y, W - 2 * M, paso - 18, 28, 'rgba(255,255,255,.13)');
      const m = y + (paso - 18) / 2;
      texto(c, v.name, M + 34, m + 16, { px: 46, peso: 600, tipo: SERIF, color: '#fff', max: 430 });
      texto(c, v.cuando, W - M - 34, m + 13, { px: 34, color: suave, align: 'right', max: 380 });
      y += paso;
    }
    if (viajes.length && lugares.length) {
      texto(c, 'Y MUCHO POR AQUÍ', M, y + paso * 0.62, { px: 32, peso: 700, color: suave });
      y += paso * 0.85;
    }
    let casas = 0;
    lugares.forEach((l) => {
      const nombre = nombres || !l.home ? l.name : `Una casa${casas++ ? ` (${casas})` : ''}`;
      texto(c, nombre, M, y + paso * 0.6, { px: 46, peso: 600, tipo: SERIF, color: '#fff', max: 640 });
      texto(c, plural(l.n, 'día', 'días'), W - M, y + paso * 0.6, { px: 36, color: suave, align: 'right' });
      caja(c, M, y + paso - 10, W - 2 * M, 2, 1, 'rgba(255,255,255,.18)');
      y += paso;
    });
    pie(c, s, '#fff');
    return c;
  }

  function emojis(s) {
    const c = lienzo('#FFD86B');
    titulo(c, 'EN EMOJIS', s.clasicos.length ? 'Lo de siempre' : 'Mis emojis', '#3B2F00', '#8A6400');
    const L = s.emojis.slice(0, 9);
    let y = 400;
    if (L.length) {
      const filas = Math.ceil(L.length / 3);
      const paso = 230;
      L.forEach((e, i) => {
        const f = Math.floor(i / 3);
        const enFila = Math.min(3, L.length - f * 3);
        const x = W / 2 + ((i % 3) - (enFila - 1) / 2) * 300;
        const t = i === 0 ? 168 : 138 - i * 5;
        texto(c, e.e, x, y + f * paso + 150, { px: t, align: 'center', max: 280 });
        texto(c, `×${e.n}`, x, y + f * paso + 202, { px: 34, peso: 700, color: '#6B5000', align: 'center' });
      });
      y += filas * paso + 70;
    }
    const K = s.clasicos.slice(0, Math.min(6, Math.floor((1700 - y) / 88)));
    K.forEach((k, i) => {
      const yy = y + i * 88;
      texto(c, k.t, M, yy + 46, { px: 46, peso: 600, tipo: SERIF, color: '#3B2F00', max: 720 });
      texto(c, `×${k.n}`, W - M, yy + 46, { px: 44, peso: 700, color: '#8A4A00', align: 'right' });
      caja(c, M, yy + 70, W - 2 * M, 2, 1, 'rgba(59,47,0,.16)');
    });
    pie(c, s, '#3B2F00');
    return c;
  }

  // Láminas de un resumen, en lienzos. Las que no tienen datos no salen.
  async function dibujar(s, nombres) {
    // Las fuentes tienen que estar cargadas antes de pintar; sin conexión se usa la del sistema
    let completo = false;
    const letra = Promise.all([document.fonts.load(`700 100px ${SERIF}`, 'Año'), document.fonts.load(`600 50px ${SERIF}`, 'Año')])
      .then((r) => { completo = r.every((f) => f.length); }, () => {});
    const emoji = document.fonts.load("50px 'Emoji Color'", '🎉').catch(() => {});
    await Promise.race([Promise.all([letra, emoji]), new Promise((r) => setTimeout(r, 2500))]);
    const bien = completo; // tal como se va a pintar
    const out = [['portada', portada(s)], s.global ? ['anios', anios(s)] : ['calendario', calendario(s)], ['noches', noches(s)]];
    if (s.personas.length) out.push(['personas', personas(s, nombres)]);
    if (s.viajes.length || s.sitios.length) out.push(['sitios', sitios(s, nombres)]);
    if (s.emojis.length || s.clasicos.length) out.push(['emojis', emojis(s)]);
    return { completo: bien, laminas: out.map(([id, c]) => ({ id, canvas: c.canvas })) };
  }

  /* ---------- láminas guardadas ----------
   * Se guardan en este dispositivo (IndexedDB) junto a los datos con los que se dibujaron. Mientras
   * esos datos sean los mismos se reutilizan; si cambia algo del resumen, se vuelven a dibujar.
   * Una entrada por año (o «todo») y por con/sin nombres; las que hace más que no se abren se borran.
   */
  const DISENO = 1; // súbelo al cambiar el dibujo de las láminas, para que no salgan las antiguas
  const INDICE = 'laminas'; // { clave: última vez que se abrió }
  const MAX = 12; // conjuntos guardados (unos 5 MB cada uno)

  function almacen(modo, fn) {
    return new Promise((ok, mal) => {
      const req = indexedDB.open('mi-aventura', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('kv');
      req.onerror = () => mal(req.error);
      req.onsuccess = () => {
        const db = req.result;
        const fin = (f, v) => { db.close(); f(v); };
        const tx = db.transaction('kv', modo);
        const r = {};
        tx.oncomplete = () => fin(ok, r.valor);
        tx.onabort = () => fin(mal, tx.error);
        fn(tx.objectStore('kv'), r);
      };
    });
  }
  const leer = (clave) => almacen('readonly', (kv, r) => {
    const q = kv.get(clave);
    q.onsuccess = () => { r.valor = q.result; };
  });
  // Apunta que se ha abierto, guarda las láminas si se dan y borra las que sobren
  const anotar = (clave, valor) => almacen('readwrite', (kv) => {
    if (valor) kv.put(valor, clave);
    const q = kv.get(INDICE);
    q.onsuccess = () => {
      const uso = { ...q.result, [clave]: Date.now() };
      for (const k of Object.keys(uso).sort((a, b) => uso[b] - uso[a]).slice(MAX)) { kv.delete(k); delete uso[k]; }
      kv.put(uso, INDICE);
    };
  });

  // Devuelve { laminas: [{ id, blob }], guardadas }: guardadas = ya estaban hechas.
  // `alDibujar` avisa si hay que hacerlas (tarda un poco).
  async function crear(s, { nombres = true, alDibujar } = {}) {
    if (!s.personas.length && !s.sitios.length) nombres = true; // saldrían iguales
    const clave = `${INDICE}:${s.global ? 'todo' : s.year}:${nombres ? 'nombres' : 'iniciales'}`;
    const datos = JSON.stringify([DISENO, { ...s, dias: [...s.dias] }]);
    const antes = await leer(clave).catch(() => null);
    if (antes?.datos === datos) {
      anotar(clave).catch(() => {});
      return { laminas: antes.laminas, guardadas: true };
    }
    alDibujar?.();
    const { completo, laminas } = await dibujar(s, nombres);
    const out = await Promise.all(laminas.map(({ id, canvas }) => new Promise((ok, mal) => {
      canvas.toBlob((blob) => (blob ? ok({ id, blob }) : mal(new Error('Sin memoria'))), 'image/png');
    })));
    // Si la letra del título no ha cargado (sin conexión) no se guardan: la próxima vez saldrán bien
    if (completo) await anotar(clave, { datos, laminas: out }).catch(() => {});
    return { laminas: out, guardadas: false };
  }

  return { crear };
})();
