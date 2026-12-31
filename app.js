/* Mi aventura · app */
(function () {
  'use strict';

  const KEY = 'mi-aventura:data';
  const PREFS_KEY = 'mi-aventura:prefs';
  const DRAFTS_KEY = 'mi-aventura:borradores';
  const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const WD = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  const WD_LONG = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const DEFAULT_EMOJIS = ['🍻', '🍕', '🎉', '🥳', '🎬', '🍿', '🏖️', '⚽', '🎂', '🎁', '🚗', '🛫', '🎶', '🕺🏻', '🪩', '🗣️', '😭', '😂', '🍣', '☕'];
  const EMOJI_RE = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
  const EMOJI_STRIP = /[\p{Extended_Pictographic}\p{Regional_Indicator}\u200d\ufe0f\u{1F3FB}-\u{1F3FF}\u{E0020}-\u{E007F}]/gu;

  /* ---------- utilidades ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const pad = (n) => String(n).padStart(2, '0');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = (id, cls = '') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
  const parts = (iso) => [+iso.slice(0, 4), +iso.slice(5, 7), +iso.slice(8, 10)];
  const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  const dayNum = (s) => { const [y, m, d] = parts(s); return Date.UTC(y, m - 1, d) / 864e5; };
  const weekday = (s) => { const [y, m, d] = parts(s); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
  const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const addDays = (s, n) => {
    const [y, m, d] = parts(s);
    const t = new Date(Date.UTC(y, m - 1, d + n));
    return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
  };
  const todayISO = () => { const d = new Date(); return iso(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
  const fmtLong = (s) => { const [y, m, d] = parts(s); return `${WD_LONG[weekday(s)]}, ${d} de ${MONTHS[m - 1].toLowerCase()} de ${y}`; };
  const fmtShort = (s) => { const [, m, d] = parts(s); return `${d} ${MONTHS_SHORT[m - 1]}`; };
  const norm = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  /* ---------- app de Android (APK hecha con Capacitor) ----------
   * Dentro de la APK existe window.Capacitor: el recordatorio lo programa el propio móvil
   * (plugin «Recordatorio», ver android-app/nativo) y las copias se guardan con «Compartir».
   * En el navegador NATIVE es false y todo funciona como siempre.
   */
  const Cap = window.Capacitor;
  const NATIVE = !!Cap?.isNativePlatform?.() && typeof Cap.registerPlugin === 'function';
  const Nativo = NATIVE ? {
    aviso: Cap.registerPlugin('Recordatorio'),
    app: Cap.registerPlugin('App'),
    fs: Cap.registerPlugin('Filesystem'),
    share: Cap.registerPlugin('Share'),
  } : null;
  const APK_NAME = 'MiAventura.apk';

  /* ---------- datos ---------- */
  // Quita los días que no se pueden mostrar (fecha imposible, planes sin texto): uno solo dejaba la
  // app en blanco. Devuelve cuántos ha tocado.
  function cleanDays(days) {
    let n = 0;
    for (const [k, e] of Object.entries(days)) {
      const ok = /^\d{4}-\d{2}-\d{2}$/.test(k) && addDays(k, 0) === k && Array.isArray(e?.plans);
      const plans = ok ? e.plans.filter((p) => typeof p?.t === 'string' && p.t.trim()) : [];
      if (ok && plans.length && plans.length === e.plans.length) continue;
      n++;
      if (plans.length) days[k] = { ...e, plans }; else delete days[k];
    }
    return n;
  }
  function load() {
    const raw = localStorage.getItem(KEY);
    let d = null;
    try { d = JSON.parse(raw || 'null'); } catch (e) { /* datos dañados */ }
    const ok = !!d?.days && typeof d.days === 'object';
    // Si algo estaba dañado, se guarda aparte tal cual antes de seguir (para poder rescatarlo)
    if (raw && (!ok || cleanDays(d.days))) {
      try { localStorage.setItem(KEY + ':danado', raw); } catch (e) { /* sin sitio */ }
    }
    return ok ? d : { app: 'mi-aventura', version: 1, days: {} };
  }
  function loadPrefs() {
    try { return JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') || {}; } catch (e) { return {}; }
  }
  let data = load();
  let prefs = loadPrefs();
  data.deleted ||= {};

  // Para sincronizar: cada día lleva `u` (cuándo cambió por última vez) y los borrados quedan
  // anotados en data.deleted. Se calcula al guardar comparando con lo último guardado, así
  // cualquier cambio (editor, mover, importar, deshacer…) queda registrado sin tocar cada sitio.
  const dayCanon = (e) => (e ? JSON.stringify({ p: e.plans, t: e.trip || null }) : '');
  const snapshot = () => new Map(Object.entries(data.days).map(([k, e]) => [k, { c: dayCanon(e), u: e.u }]));
  let lastSaved = snapshot();

  function stampChanges() {
    const now = Date.now();
    const next = new Map();
    let changed = false;
    for (const [k, e] of Object.entries(data.days)) {
      const prev = lastSaved.get(k);
      const c = dayCanon(e);
      if (prev && prev.c === c) {
        if (!e.u && prev.u) e.u = prev.u; // mismo contenido reconstruido: conserva su fecha
      } else {
        e.u = now;
        delete data.deleted[k];
        changed = true;
      }
      next.set(k, { c, u: e.u });
    }
    for (const k of lastSaved.keys()) {
      if (!data.days[k]) { data.deleted[k] = now; changed = true; }
    }
    const limit = now - 120 * 864e5;
    for (const [k, t] of Object.entries(data.deleted)) if (t < limit) delete data.deleted[k];
    lastSaved = next;
    return changed;
  }

  // Cálculos sobre todo el historial (claves ordenadas, personas, viajes…): se hacen una vez y se
  // guardan hasta el siguiente cambio en los datos
  let cache = {};
  const memo = (name, f) => (name in cache ? cache[name] : (cache[name] = f()));

  function persist() {
    cache = {};
    scheduleMemoriesSoon();
    try { localStorage.setItem(KEY, JSON.stringify(data)); }
    catch (e) { toast('No se ha podido guardar en este dispositivo'); }
  }
  function save() {
    const changed = stampChanges();
    persist();
    if (changed) window.MiAventuraSync?.changed();
  }
  function savePrefs() {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (e) { /* sin preferencias */ }
  }

  // Otra pestaña ha guardado: usar sus datos (si no, lo próximo que se guardara aquí los borraría)
  window.addEventListener('storage', (ev) => {
    if (ev.key !== KEY || !ev.newValue) return;
    data = load();
    data.deleted ||= {};
    cache = {};
    lastSaved = snapshot();
    render();
  });

  const allKeys = () => memo('keys', () => Object.keys(data.days).sort()); // compartida: no modificarla
  const yearKeys = (y) => allKeys().filter((k) => k.startsWith(y + '-'));
  const isLate = (e) => e.plans.some((p) => p.late);
  const hasFlag = (e, f) => (f === 'trip' ? !!e.trip : e.plans.some((p) => p[f]));
  const category = (e) => (e.trip ? 'trip' : hasFlag(e, 'exam') ? 'exam' : hasFlag(e, 'star') ? 'star' : isLate(e) ? 'late' : 'has');
  const entryText = (e) => e.plans.map((p) => p.t).join(' + ');

  const tripInfo = () => memo('trips', findTrips);
  function findTrips() {
    const keys = allKeys().filter((k) => data.days[k].trip);
    const info = {};
    let run = [];
    const close = () => {
      if (!run.length) return;
      const name = run.map((k) => (typeof data.days[k].trip === 'string' ? data.days[k].trip : '')).find(Boolean) || '';
      const r = { start: run[0], end: run[run.length - 1], len: run.length, name };
      run.forEach((k) => { info[k] = r; });
      run = [];
    };
    for (const k of keys) {
      if (run.length && dayNum(k) - dayNum(run[run.length - 1]) !== 1) close();
      run.push(k);
    }
    close();
    return info;
  }

  function yearRange() {
    const cy = new Date().getFullYear();
    const ys = allKeys().map((k) => +k.slice(0, 4));
    return [Math.min(cy, ...ys), Math.max(cy, ...ys)];
  }

  /* ---------- estado de la interfaz ---------- */
  let view = 'diario';
  let year = new Date().getFullYear();
  let query = '';
  const filters = new Set();
  let peekDate = null;
  let global = false; // Resumen de todos los años
  let who = null; // ficha abierta: 'p:clave' (persona) o 'l:clave' (sitio)

  /* ---------- piezas de HTML ---------- */
  function highlight(text, q) {
    if (!q) return esc(text);
    let n = '';
    const map = [];
    for (let i = 0; i < text.length; i++) {
      for (const ch of norm(text[i])) { n += ch; map.push(i); }
    }
    let out = '';
    let last = 0;
    let at = n.indexOf(q);
    while (at !== -1) {
      const s = map[at];
      const e = map[at + q.length - 1] + 1;
      if (s >= last) {
        out += esc(text.slice(last, s)) + '<mark>' + esc(text.slice(s, e)) + '</mark>';
        last = e;
      }
      at = n.indexOf(q, at + q.length);
    }
    return out + esc(text.slice(last));
  }

  // Símbolos que por defecto se dibujan como texto (☺, ✝, ❤…): se les añade el selector
  // invisible U+FE0F, que pide la versión en color del emoji
  const colorEmoji = (s) => s.replace(/\p{Extended_Pictographic}(?![︎️\u{1F3FB}-\u{1F3FF}])/gu,
    (c) => (/\p{Emoji_Presentation}/u.test(c) ? c : c + '️'));

  /* ---------- con quién y dónde ----------
   * Se escribe dentro del propio plan, como en las notas:
   *   «Cena w/ Pau, Emma y Marc»  «Paseo w/AlexMarcosEmma»  «Barbacoa at Lau's»  «Concierto at Sala Apolo»
   * Lo que se guarda sigue siendo el texto (así cuenta todo el historial, la exportación no cambia
   * y la sincronización tampoco); aquí solo se interpreta para mostrarlo, buscarlo y contarlo.
   *  - w/ …   personas. Nombres pegados (AlexMarcos) o separados por «,», «&», «y».
   *           Varias palabras con mayúscula seguidas (Ana María) son una sola persona.
   *           Algo en minúscula tras un separador («los primos») cuenta como un grupo.
   *  - at …   sitio. «at Lau's» o «at casa de Lau» = en casa de Lau (y Lau cuenta como persona).
   */
  const W_RE = /(?<![\p{L}\p{N}])w\/(?!o(?:\s|$))\s*/iu;
  const AT_RE = /(?<![\p{L}\p{N}'’])(?:at\s+|@\s*)(?=\p{L})/iu;
  const W_CTX = /(?<![\p{L}\p{N}])w\/(?!o(?:\s|$))\s*/giu;
  const AT_CTX = /(?<![\p{L}\p{N}'’])(?:at\s+|@)/giu;
  const NAME_CH = /[\p{L}\p{M}'’.\-\s,&/]/u;
  const LETTER_END = /[\p{L}\p{M}]$/u;
  const personKey = (s) => norm(s).replace(/[^\p{L}\p{N}]+/gu, '');
  const mkPerson = (name, s, e) => ({ name, key: personKey(name), s, e });

  function readPeople(raw, base, out) {
    const toks = [...raw.matchAll(/[\p{L}\p{M}][\p{L}\p{M}'’.\-]*[\p{L}\p{M}]|[\p{L}\p{M}]|[,&/]/gu)];
    let end = 0;
    let run = null; // nombre en curso (puede tener varias palabras con mayúscula)
    let group = null; // grupo en minúscula: «los primos»
    let afterSep = true;
    const flush = () => {
      for (const r of [run, group]) {
        if (r && personKey(r.name)) { out.push(mkPerson(r.name, base + r.s, base + r.e)); end = r.e; }
      }
      run = group = null;
    };
    for (const x of toks) {
      const w = x[0];
      const s = x.index;
      const e = s + w.length;
      if (/^[,&/]$/.test(w) || /^(?:y|Y|and|i|e)$/.test(w)) { flush(); afterSep = true; continue; }
      if (group) { group.name = raw.slice(group.s, e); group.e = e; continue; }
      if (/^\p{Lu}/u.test(w)) {
        const caps = w === w.toUpperCase() ? [] : [...w.matchAll(/\p{Lu}[^\p{Lu}]*/gu)];
        if (caps.length > 1) { // AlexMarcosEmma: varias personas pegadas
          flush();
          for (const c of caps) {
            const cs = s + c.index;
            out.push(mkPerson(c[0], base + cs, base + cs + c[0].length));
            end = cs + c[0].length;
          }
        } else if (run) { run.name = raw.slice(run.s, e); run.e = e; } // Ana María
        else run = { name: w, s, e };
        afterSep = false;
        continue;
      }
      if (afterSep && !run) { group = { name: w, s, e }; afterSep = false; continue; }
      break; // «w/ Pau en la playa»: lo que sigue vuelve al texto del plan
    }
    flush();
    return end;
  }

  const PARTICLE = /^(?:de|del|dels|la|el|les|los|las|l['’]|d['’])$/i;
  function readPlace(raw, base, res) {
    const toks = [...raw.matchAll(/[\p{L}\p{M}][\p{L}\p{M}'’.\-]*[\p{L}\p{M}]|[\p{L}\p{M}]|[,&/]/gu)];
    if (!toks.length || /^[,&/]$/.test(toks[0][0])) return 0;
    const lower = !/^\p{Lu}/u.test(toks[0][0]);
    const s0 = toks[0].index;
    let e0 = s0;
    for (const x of toks) {
      const w = x[0];
      if (/^[,&/]$/.test(w) || (x !== toks[0] && /^(?:y|and|i)$/.test(w))) break;
      if (lower || /^\p{Lu}/u.test(w)) { e0 = x.index + w.length; continue; }
      if (PARTICLE.test(w)) continue; // «Sala de Fiestas»: solo cuenta si sigue otra palabra
      break;
    }
    const label = raw.slice(s0, e0);
    let host = null;
    let hs = s0;
    let mm = label.match(/^(.+?)['’]s$/u);
    if (mm) host = mm[1];
    else if ((mm = label.match(/^(?:casa|ca)\s+(?:de\s+(?:la\s+|el\s+)?|d['’]|la\s+|el\s+|en\s+|l['’])?(?=\p{L})/iu))) {
      host = label.slice(mm[0].length);
      hs = s0 + mm[0].length;
    }
    if (host && personKey(host)) {
      const p = mkPerson(host, base + hs, base + hs + host.length);
      res.place = { home: true, label: host, key: 'h:' + p.key, host: p, s: base + s0, e: base + e0 };
    } else {
      if (!personKey(label)) return 0;
      res.place = { home: false, label, key: 'x:' + personKey(label), s: base + s0, e: base + e0 };
    }
    return e0;
  }

  // Junta dos trozos de texto respetando si había espacio (los emojis suelen ir pegados)
  function joinText(a, b) {
    if (!b.trim()) return a;
    if (!a.trim()) return b.trim();
    const glue = /^\s/.test(b) || !/^[\p{Extended_Pictographic}\p{Regional_Indicator})\].,!?]/u.test(b.trim()) ? ' ' : '';
    return a.replace(/\s+$/, '') + glue + b.trim();
  }

  function parseMeta(t) {
    const res = { title: t, people: [], place: null };
    const marks = [];
    for (const [kind, re] of [['w', W_RE], ['at', AT_RE]]) {
      const x = re.exec(t);
      if (x) marks.push({ kind, ms: x.index, me: x.index + x[0].length });
    }
    if (!marks.length) return res;
    marks.sort((a, b) => a.ms - b.ms);
    let title = t.slice(0, marks[0].ms);
    marks.forEach((mk, i) => {
      const end = i + 1 < marks.length ? marks[i + 1].ms : t.length;
      const seg = t.slice(mk.me, end);
      let stop = 0;
      while (stop < seg.length && NAME_CH.test(seg[stop])) stop++;
      const used = mk.kind === 'w' ? readPeople(seg.slice(0, stop), mk.me, res.people) : readPlace(seg.slice(0, stop), mk.me, res);
      if (!used) { title = joinText(title, t.slice(mk.ms, end)); return; }
      title = joinText(title, seg.slice(used).replace(/^[\s,&/]+/, (m) => (/\s/.test(m) ? ' ' : '')));
    });
    res.title = title.replace(/\s+/g, ' ').trim();
    return res;
  }

  const metaCache = new Map();
  function meta(t) {
    let m = metaCache.get(t);
    if (!m) {
      if (metaCache.size > 8000) metaCache.clear();
      m = parseMeta(t);
      metaCache.set(t, m);
    }
    return m;
  }

  // ¿Este plan es de la persona o sitio de la ficha?
  function matchWho(m, w) {
    const k = w.slice(2);
    if (w[0] === 'p') return m.people.some((x) => x.key === k) || m.place?.host?.key === k;
    return m.place?.key === k;
  }

  // Personas y sitios de unos días, con su nombre más usado y en qué días aparecen
  function buildIndex(keys) {
    const people = new Map();
    const places = new Map();
    const bump = (map, key, name, k, extra) => {
      let r = map.get(key);
      if (!r) { r = { key, spell: new Map(), days: new Set(), first: k, last: k, ...extra }; map.set(key, r); }
      r.spell.set(name, (r.spell.get(name) || 0) + 1);
      r.days.add(k);
      if (k < r.first) r.first = k;
      if (k > r.last) r.last = k;
      return r;
    };
    for (const k of keys) {
      for (const p of data.days[k].plans) {
        const m = meta(p.t);
        for (const x of m.people) bump(people, x.key, x.name, k);
        if (!m.place) continue;
        bump(places, m.place.key, m.place.label, k, { home: m.place.home });
        if (m.place.home) (bump(people, m.place.host.key, m.place.host.name, k).hosted ||= new Set()).add(k);
      }
    }
    const fin = (r) => Object.assign(r, { name: [...r.spell].sort((a, b) => b[1] - a[1])[0][0], n: r.days.size });
    const sort = (a, b) => b.n - a.n || (a.last < b.last ? 1 : -1);
    return { people: [...people.values()].map(fin).sort(sort), places: [...places.values()].map(fin).sort(sort) };
  }

  const fullIndex = () => memo('index', () => buildIndex(allKeys()));

  const hue = (key) => { let h = 7; for (const c of key) h = (h * 31 + c.codePointAt(0)) % 360; return h; };
  function initials(name) {
    const ws = name.split(/\s+/).filter(Boolean);
    return (ws.length > 1 && /^\p{Lu}/u.test(ws[1]) ? ws[0][0] + ws[1][0] : [...name][0] || '?').toUpperCase();
  }
  const avatarHTML = (name, key, cls = '') => `<span class="av ${cls}" style="--h:${hue(key)}" aria-hidden="true">${esc(initials(name))}</span>`;
  const placeIcoHTML = (home, cls = '') => `<span class="av av-place ${cls}" aria-hidden="true">${icon(home ? 'home' : 'pin')}</span>`;
  const listJoin = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1]);

  function metaHTML(m, q) {
    let h = '';
    // El icono va pegado al primer nombre para que no se quede solo al final de una línea
    if (m.people.length) {
      const names = m.people.map((x, i) => `<span class="pp" data-who="p:${esc(x.key)}">${i ? '' : icon('people', 'pm-i')}${highlight(x.name, q)}</span>`);
      h += `<span class="pm">${listJoin(names)}</span>`;
    }
    if (m.place) {
      const pl = m.place;
      h += `<span class="pm" title="${esc(pl.home ? `En casa de ${pl.label}` : pl.label)}"><span class="pp" data-who="l:${esc(pl.key)}">${icon(pl.home ? 'home' : 'pin', 'pm-i')}${highlight(pl.label, q)}</span></span>`;
    }
    return h;
  }

  function planHTML(p, q) {
    const cls = ['plan'];
    if (p.late) cls.push('late');
    if (p.star) cls.push('star');
    if (p.exam) cls.push('exam');
    const m = meta(p.t);
    return `<span class="${cls.join(' ')}">${p.exam ? icon('cap', 'mk') : ''}${highlight(colorEmoji(m.title), q)}${p.late ? icon('moon', 'mk') : ''}${metaHTML(m, q)}</span>`;
  }
  const plansHTML = (e, q) => e.plans.map((p) => planHTML(p, q)).join('<span class="sep">+</span>');

  function dayHTML(k, e, opts = {}) {
    const [, , d] = parts(k);
    const wd = weekday(k);
    const t = todayISO();
    const cls = ['day'];
    if (k > t) cls.push('future');
    if (k === t) cls.push('is-today');
    if (wd === 0 || wd === 6) cls.push('weekend');
    if (opts.tripMark && e.trip) cls.push('trip-mark');
    return `<article class="${cls.join(' ')}" data-date="${k}" tabindex="0" role="button" aria-label="${esc(fmtLong(k))}">
      <div class="d-date"><span class="d-num">${d}</span><span class="d-wd">${WD[wd]}</span></div>
      <div class="d-plans">${opts.tripMark && e.trip ? icon('plane', 'trip-ico') : ''}${plansHTML(e, opts.q)}</div>
    </article>`;
  }

  function tripHeadHTML(r) {
    const range = r.start === r.end ? fmtShort(r.start) : `${fmtShort(r.start)} – ${fmtShort(r.end)}`;
    return `<div class="trip-head">${icon('plane')}<strong>${esc(r.name || 'Viaje')}</strong><span>${range} · ${plural(r.len, 'día', 'días')}</span></div>`;
  }

  /* ---------- Diario ---------- */
  function renderDiario() {
    const root = $('#view-diario');
    searchRun++; // si quedaba una búsqueda a medio pintar, ya no hace falta
    if (query || filters.size || who) { renderSearch(root); return; }
    const t = todayISO();
    const [ty, tm] = parts(t);
    const keys = yearKeys(year);
    let html = onThisDayHTML();
    if (!keys.length) {
      root.innerHTML = html + draftsHTML() + emptyHTML();
      return;
    }
    const trips = tripInfo();
    const byMonth = new Map();
    for (const k of keys) {
      const m = +k.slice(5, 7);
      if (!byMonth.has(m)) byMonth.set(m, []);
      byMonth.get(m).push(k);
    }
    let placed = year !== ty;
    const todayMark = () => {
      placed = true;
      const has = !!data.days[t];
      return `<div class="today-mark" id="today-mark"><span class="tm-line"></span><span class="tm-label">Hoy · ${fmtShort(t)}</span>${has ? '' : `<button class="tm-add" data-add="${t}">${icon('plus')}¿Algo que contar?</button>`}<span class="tm-line"></span></div>${draftsHTML()}`;
    };
    for (const [m, list] of byMonth) {
      if (!placed && m > tm) html += todayMark();
      const late = list.filter((k) => isLate(data.days[k])).length;
      html += `<section class="month" id="m-${year}-${pad(m)}" data-month="${m}">
        <header class="month-head"><h2>${MONTHS[m - 1]}</h2><p>${plural(list.length, 'día', 'días')}${late ? ` · ${icon('moon', 'mh-ico')}${late}` : ''}</p></header>`;
      let i = 0;
      while (i < list.length) {
        const k = list[i];
        if (!placed && k >= t) html += todayMark();
        const r = trips[k];
        if (r) {
          html += `<div class="trip-group">${tripHeadHTML(r)}`;
          while (i < list.length && trips[list[i]] === r) {
            if (!placed && list[i] >= t) html += todayMark();
            html += dayHTML(list[i], data.days[list[i]]);
            i++;
          }
          html += '</div>';
        } else {
          html += dayHTML(k, data.days[k]);
          i++;
        }
      }
      html += '</section>';
    }
    if (!placed) html += todayMark();
    root.innerHTML = html;
  }

  // Lo que se quedó a medias en el editor, junto a la marca de hoy
  function draftsHTML() {
    return Object.entries(readDrafts()).map(([key, st]) => `<div class="draft-card">
      <p class="eyebrow">Sin guardar · ${fmtShort(st.day)}${st.day.slice(0, 4) === todayISO().slice(0, 4) ? '' : ' ' + st.day.slice(0, 4)}</p>
      <p class="draft-text">${esc(draftText(st))}</p>
      <div class="draft-actions"><button class="btn btn-ghost" data-draft-drop="${key}">Descartar</button><button class="btn btn-primary" data-draft="${key}">Seguir</button></div>
    </div>`).join('');
  }

  function onThisDayHTML() {
    const t = todayISO();
    if (year !== +t.slice(0, 4)) return '';
    const md = t.slice(5);
    const hits = allKeys().filter((k) => k.slice(5) === md && k < t).reverse();
    if (!hits.length) return '';
    return `<div class="otd"><p class="eyebrow">${icon('sparkle')}Tal día como hoy</p>${hits.map((k) => {
      const ago = year - +k.slice(0, 4);
      return `<button class="otd-item" data-reveal="${k}"><span class="otd-year">${k.slice(0, 4)} · hace ${plural(ago, 'año', 'años')}</span><span class="otd-text">${plansHTML(data.days[k])}</span></button>`;
    }).join('')}</div>`;
  }

  function emptyHTML() {
    const first = !allKeys().length;
    return `<div class="empty">
      <div class="empty-art" aria-hidden="true"><span></span><span></span><span></span></div>
      <h2>${first ? 'Tu aventura empieza aquí' : `Aún no hay recuerdos en ${year}`}</h2>
      <p>${!first ? 'Los días que hagas algo distinto aparecerán aquí.'
        : NATIVE ? '¿Vienes de la versión web? Allí, en ⋯ → «Descargar copia de seguridad», guarda tus recuerdos; aquí, restaura ese archivo.'
        : 'Apunta los días que se salen de lo normal. Si ya los tienes en las notas del móvil o en un .docx, tráelos de golpe.'}</p>
      <div class="empty-actions">
        ${first && NATIVE ? `<button class="btn btn-primary" data-action="import-json">Restaurar copia</button><button class="btn btn-ghost" data-action="import-docx">Importar .docx</button>` : ''}
        ${first && !NATIVE ? `<button class="btn btn-primary" data-action="import-docx">Importar mi .docx</button><button class="btn btn-ghost" data-action="import-paste">Pegar desde notas</button>` : ''}
        <button class="btn ${first ? 'btn-ghost' : 'btn-primary'}" data-add="${year === new Date().getFullYear() ? todayISO() : iso(year, 1, 1)}">Añadir recuerdo</button>
      </div>
    </div>`;
  }

  let searchRun = 0;
  function renderSearch(root) {
    const q = norm(query.trim());
    const hits = allKeys().filter((k) => {
      const e = data.days[k];
      for (const f of filters) if (!hasFlag(e, f)) return false;
      if (who && !e.plans.some((p) => matchWho(meta(p.t), who))) return false;
      return !q || norm(entryText(e)).includes(q) || (typeof e.trip === 'string' && norm(e.trip).includes(q));
    }).reverse();
    const card = who ? whoCardHTML(who) : '';
    if (!hits.length) {
      root.innerHTML = card + `<div class="empty small"><h2>Nada por aquí</h2><p>Prueba con otra palabra o quita algún filtro.</p></div>`;
      return;
    }
    // Mes a mes, a partir de `i`, hasta juntar unos `min` días. Los primeros salen al momento y el
    // resto en trozos, para que escribir en el buscador vaya fluido con muchos años de historial
    let i = 0;
    const chunk = (min) => {
      let html = '';
      const end = i + min;
      while (i < hits.length && i < end) {
        const g = hits[i].slice(0, 7);
        html += `<section class="month"><header class="month-head"><h2>${MONTHS[+g.slice(5) - 1]} <span class="mh-year">${g.slice(0, 4)}</span></h2></header>`;
        for (; i < hits.length && hits[i].startsWith(g); i++) html += dayHTML(hits[i], data.days[hits[i]], { q, tripMark: true });
        html += '</section>';
      }
      return html;
    };
    root.innerHTML = card + (who && !q && !filters.size ? '' : `<p class="result-count">${plural(hits.length, 'día encontrado', 'días encontrados')}</p>`) + chunk(80);
    const run = searchRun;
    const more = () => {
      if (run !== searchRun || i >= hits.length) return;
      root.insertAdjacentHTML('beforeend', chunk(200));
      setTimeout(more, 0);
    };
    setTimeout(more, 60);
  }

  /* ---------- ficha de una persona o un sitio ---------- */
  function whoEntry(w, idx = fullIndex()) {
    const k = w.slice(2);
    return (w[0] === 'p' ? idx.people : idx.places).find((r) => r.key === k) || null;
  }
  const placeName = (r) => (r.home ? `Casa de ${r.name}` : r.name);
  function whoName(w) {
    const r = whoEntry(w);
    return !r ? '…' : w[0] === 'p' ? r.name : placeName(r);
  }
  const withYear = (k) => `${fmtShort(k)} ${k.slice(0, 4)}`;

  function whoCardHTML(w) {
    const idx = fullIndex();
    const r = whoEntry(w, idx);
    if (!r) return `<div class="card who-card"><p class="muted">Ya no aparece en ningún recuerdo.</p></div>`;
    const isP = w[0] === 'p';
    const pBy = new Map(idx.people.map((x) => [x.key, x]));
    const lBy = new Map(idx.places.map((x) => [x.key, x]));
    const t = todayISO();
    const days = [...r.days].sort();
    const co = new Map();
    const at = new Map();
    const emo = new Map();
    const years = new Map();
    let nights = 0;
    let stars = 0;
    const count = (map, k, by) => map.set(k, (map.get(k) || 0) + by);
    for (const k of days) {
      const ps = data.days[k].plans.filter((p) => matchWho(meta(p.t), w));
      const late = ps.some((p) => p.late);
      if (late) nights++;
      if (ps.some((p) => p.star)) stars++;
      const y = years.get(k.slice(0, 4)) || { d: 0, l: 0 };
      y.d++;
      if (late) y.l++;
      years.set(k.slice(0, 4), y);
      const seen = new Set();
      for (const p of ps) {
        const m = meta(p.t);
        for (const x of [...m.people, ...(m.place?.home ? [m.place.host] : [])]) {
          if ((isP && x.key === r.key) || seen.has('p' + x.key)) continue;
          seen.add('p' + x.key);
          count(co, x.key, 1);
        }
        if (isP && m.place && !seen.has('l' + m.place.key)) { seen.add('l' + m.place.key); count(at, m.place.key, 1); }
        for (const g of emojisOf(p.t)) count(emo, g.replace(/\ufe0f/g, ''), 1);
      }
    }
    const top = (map, n) => [...map].sort((a, b) => b[1] - a[1]).slice(0, n);
    const upcoming = days.filter((k) => k > t).length;
    const lastPast = [...days].reverse().find((k) => k <= t);
    const title = isP ? r.name : placeName(r);
    const ico = isP ? avatarHTML(r.name, r.key, 'av-l') : placeIcoHTML(r.home, 'av-l');
    let yearBars = '';
    if (years.size > 1) {
      const ys = [...years.keys()].map(Number);
      const items = [];
      for (let y = Math.min(...ys); y <= Math.max(...ys); y++) {
        const v = years.get(String(y)) || { d: 0, l: 0 };
        items.push({ label: years.size > 6 ? `’${String(y).slice(2)}` : y, d: v.d, l: v.l, title: `${y}: ${plural(v.d, 'día', 'días')}` });
      }
      yearBars = `<div class="who-sec who-years"><p class="eyebrow">Año a año</p>${barsHTML(items)}</div>`;
    }
    const coList = top(co, 10).filter(([k]) => pBy.has(k));
    const atList = top(at, 8).filter(([k]) => lBy.has(k));
    const emos = top(emo, 12);
    const others = [...r.spell.keys()].filter((s) => s !== r.name);
    const canRename = isP || !r.home;
    const choices = (isP ? idx.people : idx.places.filter((x) => !x.home)).filter((x) => x.key !== r.key);
    return `<div class="card who-card">
      <div class="who-head">${ico}<div>
        <h2>${esc(title)}</h2>
        <p>${plural(r.n, isP ? 'día juntos' : 'día', isP ? 'días juntos' : 'días')} · desde el ${withYear(r.first)}${lastPast && lastPast !== r.first ? ` · último: ${withYear(lastPast)}` : ''}</p>
      </div></div>
      <div class="who-stats">
        ${nights ? `<span>${icon('moon')}${plural(nights, 'noche', 'noches')} hasta tarde</span>` : ''}
        ${stars ? `<span>${icon('star')}${plural(stars, 'destacado', 'destacados')}</span>` : ''}
        ${isP && r.hosted ? `<span>${icon('home')}${plural(r.hosted.size, 'vez', 'veces')} en su casa</span>` : ''}
        ${upcoming ? `<span>${icon('today')}${upcoming} por venir</span>` : ''}
      </div>
      ${!isP && r.home && pBy.has(r.key.slice(2)) ? `<div class="who-sec"><div class="who-links"><button class="who-link" data-who="p:${esc(r.key.slice(2))}">${avatarHTML(r.name, r.key.slice(2), 'av-s')}Ver a ${esc(r.name)}</button></div></div>` : ''}
      ${coList.length ? `<div class="who-sec"><p class="eyebrow">${isP ? 'Suele estar con' : 'Con quién'}</p><div class="who-links">${coList.map(([k, n]) => `<button class="who-link" data-who="p:${esc(k)}">${avatarHTML(pBy.get(k).name, k, 'av-s')}${esc(pBy.get(k).name)}<small>${n}</small></button>`).join('')}</div></div>` : ''}
      ${atList.length ? `<div class="who-sec"><p class="eyebrow">Dónde</p><div class="who-links">${atList.map(([k, n]) => `<button class="who-link" data-who="l:${esc(k)}">${placeIcoHTML(lBy.get(k).home, 'av-s')}${esc(placeName(lBy.get(k)))}<small>${n}</small></button>`).join('')}</div></div>` : ''}
      ${yearBars}
      ${emos.length ? `<p class="who-emo">${emos.map(([e]) => colorEmoji(e)).join(' ')}</p>` : ''}
      ${canRename ? `<details class="who-edit">
        <summary>Cambiar el nombre o juntar con ${isP ? 'otra persona' : 'otro sitio'}</summary>
        <form class="who-rename" data-rename="${esc(w)}" autocomplete="off">
          <input name="to" value="${esc(r.name)}" list="who-list" maxlength="40" aria-label="Nombre nuevo" required>
          <button class="btn btn-primary" type="submit">Cambiar</button>
        </form>
        <p class="who-note" data-default="${esc(`Se cambia en ${plural(r.n, 'día', 'días')}${others.length ? ` (también donde pone ${listJoin(others.map((s) => `«${s}»`))})` : ''}. Si escribes el nombre de ${isP ? 'otra persona' : 'otro sitio'}, se juntan.`)}"></p>
        <datalist id="who-list">${choices.slice(0, 300).map((x) => `<option value="${esc(x.name)}">`).join('')}</datalist>
      </details>` : ''}
    </div>`;
  }

  // Cambia el nombre en el texto de todos los planes donde aparece (y así se junta con otro si coincide)
  function renameWho(w, to) {
    to = to.replace(/\s+/g, ' ').trim();
    if (!personKey(to) || /[+()@]|w\//i.test(to) || EMOJI_RE.test(to)) { toast('Escribe solo el nombre'); return; }
    const isP = w[0] === 'p';
    const key = w.slice(2);
    // El nombre nuevo tiene que volver a leerse como una sola persona (o sitio); con «Ana y Pau» o
    // «Sala 2» el texto cambiaría pero la ficha se perdería
    const probe = meta(`${isP ? 'w/' : 'at'} ${to}`);
    if (isP ? probe.people.length !== 1 || probe.people[0].key !== personKey(to) : probe.place?.key !== 'x:' + personKey(to)) {
      toast(isP ? 'Escribe un solo nombre, sin números (p. ej. Ana María)' : 'Escribe el nombre de un sitio, sin números ni comas');
      return;
    }
    const before = new Map();
    for (const k of allKeys()) {
      const e = data.days[k];
      let touched = false;
      const plans = e.plans.map((p) => {
        const m = meta(p.t);
        const spans = isP
          ? [...m.people.filter((x) => x.key === key), ...(m.place?.host?.key === key ? [m.place.host] : [])]
          : m.place && !m.place.home && m.place.key === key ? [m.place] : [];
        if (!spans.length) return p;
        let t = p.t;
        for (const x of spans.sort((a, b) => b.s - a.s)) {
          let ins = to;
          // Dentro de «AlexMarcos» un nombre con espacios o en minúscula necesita comas para no mezclarse
          if (isP && (/\s/.test(to) || !/^\p{Lu}/u.test(to) || to === to.toUpperCase())) {
            if (LETTER_END.test(t.slice(0, x.s))) ins = ', ' + ins;
            if (/^[\p{L}\p{M}]/u.test(t.slice(x.e)) && !/^['’]s/.test(t.slice(x.e))) ins += ', ';
          }
          t = t.slice(0, x.s) + ins + t.slice(x.e);
        }
        touched = true;
        return { ...p, t };
      });
      if (touched) { before.set(k, e); data.days[k] = { ...e, plans }; }
    }
    if (!before.size) return;
    save();
    const prevWho = w;
    who = (isP ? 'p:' : 'l:x:') + personKey(to);
    render();
    window.scrollTo({ top: 0 });
    toast(`Cambiado en ${plural(before.size, 'día', 'días')}`, 'Deshacer', () => {
      for (const [k, e] of before) data.days[k] = e;
      save();
      who = prevWho;
      render();
    });
  }

  document.addEventListener('submit', (ev) => {
    const f = ev.target.closest('.who-rename');
    if (!f) return;
    ev.preventDefault();
    renameWho(f.dataset.rename, f.elements.to.value);
  });
  document.addEventListener('input', (ev) => {
    const f = ev.target.closest('.who-rename');
    if (!f) return;
    const w = f.dataset.rename;
    const k = personKey(ev.target.value);
    const idx = fullIndex();
    const other = k && k !== w.slice(w[0] === 'p' ? 2 : 4)
      ? (w[0] === 'p' ? idx.people : idx.places).find((x) => x.key === (w[0] === 'p' ? k : 'x:' + k)) : null;
    const note = f.parentNode.querySelector('.who-note');
    note.textContent = other ? `Se juntará con «${other.name}» (${plural(other.n, 'día', 'días')}).` : note.dataset.default;
    note.classList.toggle('merge', !!other);
  });
  document.addEventListener('toggle', (ev) => {
    const n = ev.target.classList?.contains('who-edit') && ev.target.querySelector('.who-note');
    if (n && !n.textContent) n.textContent = n.dataset.default;
  }, true);

  function setWho(w) {
    who = w;
    if (w) {
      query = '';
      $('#search').value = '';
      $('#searchbar').hidden = false;
      $('#search-toggle').setAttribute('aria-expanded', 'true');
      view = 'diario';
    }
    // Al quitar la ficha sin nada más buscado, se vuelve al diario normal
    if (!w && !query && !filters.size) { toggleSearch(false); return; }
    render();
    window.scrollTo({ top: 0 });
  }

  function renderMonths() {
    const nav = $('#months');
    const counts = new Array(13).fill(0);
    for (const k of yearKeys(year)) counts[+k.slice(5, 7)]++;
    nav.innerHTML = MONTHS_SHORT.map((m, i) => `<button class="mchip" data-jump="${i + 1}" ${counts[i + 1] ? '' : 'disabled'}>${m}</button>`).join('');
  }

  function spy() {
    if (view !== 'diario' || query || filters.size || who) { $('#today-btn').hidden = true; return; }
    const head = $('.topbar').getBoundingClientRect().height;
    let current = null;
    for (const s of $$('#view-diario .month[data-month]')) {
      if (s.getBoundingClientRect().top - head <= 24) current = s.dataset.month;
    }
    if (!current) current = $('#view-diario .month[data-month]')?.dataset.month;
    for (const b of $$('#months .mchip')) {
      const on = b.dataset.jump === current;
      if (on && !b.classList.contains('active')) {
        b.classList.add('active');
        const nav = $('#months');
        // Sin animación: en Chrome un scroll suave aquí cancela el scroll suave de la página
        nav.scrollLeft = b.offsetLeft - nav.clientWidth / 2 + b.clientWidth / 2;
      } else if (!on) b.classList.remove('active');
    }
    const mark = $('#today-mark');
    let show = false;
    if (mark) {
      const r = mark.getBoundingClientRect();
      show = r.bottom < head || r.top > window.innerHeight;
    }
    $('#today-btn').hidden = !show;
  }

  /* ---------- Año ---------- */
  function yearGridHTML(y, compact) {
    const t = todayISO();
    let html = `<div class="ycal${compact ? ' compact' : ''}">`;
    for (let m = 1; m <= 12; m++) {
      const dim = daysInMonth(y, m);
      const offset = (weekday(iso(y, m, 1)) + 6) % 7;
      let count = 0;
      let cells = '<span></span>'.repeat(offset);
      for (let d = 1; d <= dim; d++) {
        const k = iso(y, m, d);
        const e = data.days[k];
        const cls = ['yg-c'];
        if (e) { cls.push('c-' + category(e)); if (k <= t) count++; }
        if (k === t) cls.push('today');
        if (k > t) cls.push('fut');
        if (k === peekDate && !compact) cls.push('sel');
        const tip = `${d} ${MONTHS_SHORT[m - 1]}${e ? ' · ' + entryText(e) : ''}`;
        cells += `<button class="${cls.join(' ')}" data-cell="${k}" title="${esc(tip)}" aria-label="${esc(tip)}">${compact ? '' : d}</button>`;
      }
      html += `<div class="mcal">
        <h4><span>${compact ? MONTHS_SHORT[m - 1] : MONTHS[m - 1]}</span>${count ? `<small>${count}</small>` : ''}</h4>
        ${compact ? '' : `<div class="mcal-wd">${[...'LMXJVSD'].map((c) => `<span>${c}</span>`).join('')}</div>`}
        <div class="mcal-grid">${cells}</div>
      </div>`;
    }
    return html + '</div>';
  }

  const legendHTML = () => `<div class="legend">
    <span><i class="lg c-has"></i>Algo especial</span>
    <span><i class="lg c-late"></i>Hasta tarde</span>
    <span><i class="lg c-star"></i>Destacado</span>
    <span><i class="lg c-trip"></i>Viaje</span>
    <span><i class="lg c-exam"></i>Examen</span>
  </div>`;

  function renderAnio() {
    const root = $('#view-anio');
    const keys = yearKeys(year);
    const t = todayISO();
    const cy = +t.slice(0, 4);
    const elapsed = year < cy ? (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 366 : 365) : year === cy ? dayNum(t) - dayNum(iso(year, 1, 1)) + 1 : 0;
    const past = keys.filter((k) => k <= t).length;
    const upcoming = keys.length - past;
    root.innerHTML = `<div class="page-head">
        <h2 class="display">${year}</h2>
        <p>${elapsed ? `${plural(past, 'día', 'días')} con algo que contar de ${elapsed}${year === cy ? ' hasta hoy' : ''}` : 'Un año por estrenar'}${upcoming ? ` · ${plural(upcoming, 'plan', 'planes')} por venir` : ''}</p>
      </div>
      <div class="card yg-card">${yearGridHTML(year, false)}${legendHTML()}</div>
      <div id="peek" class="peek">${peekHTML()}</div>`;
  }

  function peekHTML() {
    if (!peekDate || !peekDate.startsWith(year + '-')) {
      return `<p class="peek-hint">Toca un día para verlo. Los huecos vacíos también: puedes añadir un recuerdo olvidado.</p>`;
    }
    const e = data.days[peekDate];
    return `<div class="card peek-card">
      <p class="eyebrow">${esc(fmtLong(peekDate))}</p>
      ${e ? `<div class="peek-plans">${e.trip ? `<span class="peek-trip">${icon('plane')}${esc(typeof e.trip === 'string' ? e.trip : 'Viaje')}</span>` : ''}${plansHTML(e)}</div>` : '<p class="muted">Nada apuntado este día.</p>'}
      <div class="peek-actions">
        ${e ? `<button class="btn btn-ghost" data-reveal="${peekDate}">Ver en el diario</button><button class="btn btn-primary" data-edit="${peekDate}">Editar</button>` : `<button class="btn btn-primary" data-add="${peekDate}">${icon('plus')}Añadir recuerdo</button>`}
      </div>
    </div>`;
  }

  /* ---------- Resumen ---------- */
  const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('es', { granularity: 'grapheme' }) : null;
  const graphemes = (s) => (segmenter ? [...segmenter.segment(s)].map((g) => g.segment) : [...s]);
  // Emojis de un plan (se recuerdan junto a lo demás que se lee del texto)
  function emojisOf(t) {
    const m = meta(t);
    return (m.emojis ||= EMOJI_RE.test(t) ? graphemes(t).filter((g) => EMOJI_RE.test(g)) : []);
  }

  function emojiCounts(keys) {
    const counts = new Map();
    for (const k of keys) {
      for (const p of data.days[k].plans) {
        for (const g of emojisOf(p.t)) {
          const key = g.replace(/\ufe0f/g, '');
          const c = counts.get(key) || { e: g, n: 0 };
          c.n++;
          counts.set(key, c);
        }
      }
    }
    return [...counts.values()].sort((a, b) => b.n - a.n);
  }

  function classics(keys) {
    const counts = new Map();
    for (const k of keys) {
      const seen = new Set();
      for (const p of data.days[k].plans) {
        if (p.exam) continue;
        let t = meta(p.t).title.replace(/\([^)]*\)/g, ' ').replace(EMOJI_STRIP, ' ');
        t = t.split(/\s(?:c\/|a\/|con\s|en\s)/i)[0];
        t = t.replace(/\s+\d+\s*$/, '').replace(/\s+/g, ' ').trim();
        if (t.length < 3) continue;
        const key = norm(t);
        if (seen.has(key)) continue;
        seen.add(key);
        const c = counts.get(key) || { t, n: 0 };
        c.n++;
        counts.set(key, c);
      }
    }
    return [...counts.values()].filter((c) => c.n >= 2).sort((a, b) => b.n - a.n);
  }

  // Barras verticales con la parte «hasta tarde» dentro
  function barsHTML(items) {
    const max = Math.max(...items.map((b) => b.d), 1);
    return `<div class="bars" style="grid-template-columns:repeat(${items.length},minmax(0,1fr))">${items.map((b) => `<div class="bar ${b.dim ? 'dim' : ''}" title="${esc(b.title)}">
        <span class="bar-v">${b.d || ''}</span>
        <div class="bar-track"><div class="bar-fill" style="height:${(b.d / max) * 100}%"><div class="bar-late" style="height:${b.d ? (b.l / b.d) * 100 : 0}%"></div></div></div>
        <span class="bar-l">${b.label}</span></div>`).join('')}</div>`;
  }

  let shotData = null; // datos del último resumen pintado, para «Tu año en imágenes»

  // Resumen de un año, o de todos (global = true; se llega pasando del último año en el selector)
  function renderResumen() {
    const root = $('#view-resumen');
    const t = todayISO();
    const keys = (global ? allKeys() : yearKeys(year)).filter((k) => k <= t);
    const title = global ? 'Toda tu aventura' : year;
    if (!keys.length) {
      root.innerHTML = `<div class="page-head"><h2 class="display">${title}</h2></div><div class="empty small"><h2>Sin datos todavía</h2><p>Cuando apuntes recuerdos${global ? '' : ` de ${year}`} verás aquí su resumen.</p></div>`;
      return;
    }
    const cy = +t.slice(0, 4);
    const withYear = (k) => (global ? `${fmtShort(k)} ${k.slice(0, 4)}` : fmtShort(k));
    const totalDays = global ? dayNum(t) - dayNum(keys[0]) + 1
      : year < cy ? dayNum(iso(year + 1, 1, 1)) - dayNum(iso(year, 1, 1)) : dayNum(t) - dayNum(iso(year, 1, 1)) + 1;
    const E = keys.map((k) => data.days[k]);
    const lateDays = E.filter(isLate).length;
    const exams = E.reduce((n, e) => n + e.plans.filter((p) => p.exam).length, 0);
    const stars = E.reduce((n, e) => n + e.plans.filter((p) => p.star).length, 0);
    const trips = tripInfo();
    const tripKeys = keys.filter((k) => data.days[k].trip);
    const tripRuns = [...new Set(tripKeys.map((k) => trips[k]))];

    // racha más larga
    let best = { len: 0 };
    let run = [keys[0]];
    for (let i = 1; i <= keys.length; i++) {
      if (i < keys.length && dayNum(keys[i]) - dayNum(keys[i - 1]) === 1) { run.push(keys[i]); continue; }
      if (run.length > best.len) best = { len: run.length, start: run[0], end: run[run.length - 1] };
      run = [keys[i]];
    }

    const months = Array.from({ length: 12 }, () => ({ d: 0, l: 0 }));
    const wds = new Array(7).fill(0);
    const years = new Map();
    const monthOfYear = new Map(); // «2026-07» → días (para el récord del mes más movido)
    for (const k of keys) {
      const m = +k.slice(5, 7) - 1;
      const late = isLate(data.days[k]);
      months[m].d++;
      if (late) months[m].l++;
      wds[(weekday(k) + 6) % 7]++;
      const y = years.get(k.slice(0, 4)) || { d: 0, l: 0 };
      y.d++;
      if (late) y.l++;
      years.set(k.slice(0, 4), y);
      monthOfYear.set(k.slice(0, 7), (monthOfYear.get(k.slice(0, 7)) || 0) + 1);
    }
    const maxW = Math.max(...wds, 1);
    const busiest = months.reduce((b, m, i) => (m.d > months[b].d ? i : b), 0);
    const emojis = emojiCounts(keys).slice(0, global ? 30 : 24);
    const maxE = emojis[0]?.n || 1;
    const top = classics(keys).slice(0, global ? 14 : 10);
    const lastMonth = global || year < cy ? 12 : +t.slice(5, 7);

    // Con quién y dónde
    const idx = buildIndex(keys);
    const ppl = idx.people.slice(0, global ? 15 : 10);
    const plc = idx.places.slice(0, global ? 12 : 8);
    let newPeople = 0;
    if (!global && allKeys()[0] < `${year}-01-01`) {
      const firstSeen = new Map(fullIndex().people.map((r) => [r.key, r.first]));
      newPeople = idx.people.filter((r) => firstSeen.get(r.key).startsWith(year + '-')).length;
    }
    const homes = idx.places.filter((r) => r.home).length;
    const rowHTML = (w, ico, name, n, max, h) => `<li><button data-who="${esc(w)}">${ico}<span class="ppl-n">${esc(name)}</span><span class="ppl-bar"><i style="width:${(n / max) * 100}%${h == null ? '' : `;--h:${h}`}"></i></span><b>${n}</b></button></li>`;
    const peopleHTML = !ppl.length && !plc.length ? '' : `<div class="grid2${ppl.length && plc.length ? '' : ' single'}">
      ${ppl.length ? `<div class="card">
        <h3>Con quién</h3>
        <ul class="ppl">${ppl.map((r) => rowHTML('p:' + r.key, avatarHTML(r.name, r.key), r.name, r.n, ppl[0].n, hue(r.key))).join('')}</ul>
        <p class="foot">${plural(idx.people.length, 'persona', 'personas')}${newPeople ? ` · <strong>${newPeople} ${newPeople === 1 ? 'nueva' : 'nuevas'}</strong> este año` : ''}</p>
      </div>` : ''}
      ${plc.length ? `<div class="card">
        <h3>Dónde</h3>
        <ul class="ppl ppl-place">${plc.map((r) => rowHTML('l:' + r.key, placeIcoHTML(r.home), placeName(r), r.n, plc[0].n)).join('')}</ul>
        <p class="foot">${plural(idx.places.length, 'sitio', 'sitios')}${homes ? `, ${homes} de ${homes === 1 ? 'ellos una casa' : 'ellos casas'}` : ''}</p>
      </div>` : ''}
    </div>`;

    // Global: año a año (también los años sin nada apuntado entre medias)
    let yearBars = [];
    let records = [];
    if (global) {
      for (let y = +keys[0].slice(0, 4); y <= cy; y++) {
        const v = years.get(String(y)) || { d: 0, l: 0 };
        yearBars.push({ label: years.size > 6 ? `’${String(y).slice(2)}` : y, d: v.d, l: v.l, title: `${y}: ${plural(v.d, 'día', 'días')}, ${v.l} hasta tarde` });
      }
      const bestYear = [...years].sort((a, b) => b[1].d - a[1].d)[0];
      const bestMonth = [...monthOfYear].sort((a, b) => b[1] - a[1])[0];
      const fullest = keys.reduce((b, k) => (data.days[k].plans.length > data.days[b].plans.length ? k : b), keys[0]);
      records = [
        ['Año más movido', `${bestYear[0]} · ${plural(bestYear[1].d, 'día', 'días')}`],
        ['Mes más movido', `${MONTHS[+bestMonth[0].slice(5) - 1]} ${bestMonth[0].slice(0, 4)} · ${plural(bestMonth[1], 'día', 'días')}`],
        ['Día más intenso', `${withYear(fullest)} · ${plural(data.days[fullest].plans.length, 'plan', 'planes')}`],
        ['Primer recuerdo', withYear(keys[0])],
      ];
    }

    // Lo mismo, para las imágenes (imagenes.js)
    const span = (r) => (r.len > 1 ? `${fmtShort(r.start)} – ${fmtShort(r.end)}` : fmtShort(r.start));
    const wdTop = wds.indexOf(Math.max(...wds));
    shotData = {
      global, year, actual: year === cy, n: keys.length, pct: Math.round((keys.length / totalDays) * 100), desde: global ? keys[0].slice(0, 4) : '',
      dias: new Map(global ? [] : keys.map((k) => [k, category(data.days[k])])),
      anios: yearBars.map((b) => ({ y: b.title.slice(0, 4), d: b.d, l: b.l })),
      noches: lateDays, meses: months, mes: { nombre: MONTHS[busiest], d: months[busiest].d }, racha: best.len,
      diaSemana: ['Los lunes', 'Los martes', 'Los miércoles', 'Los jueves', 'Los viernes', 'Los sábados', 'Los domingos'][wdTop],
      personas: ppl.map((r) => ({ name: r.name, n: r.n, h: hue(r.key), ini: initials(r.name) })), nPersonas: idx.people.length, nuevas: newPeople,
      sitios: plc.map((r) => ({ name: placeName(r), home: r.home, n: r.n })), nSitios: idx.places.length,
      viajes: (global ? [...tripRuns].sort((a, b) => b.len - a.len) : tripRuns)
        .map((r) => ({ name: r.name || 'Viaje', cuando: global ? `${r.end.slice(0, 4)} · ${plural(r.len, 'día', 'días')}` : span(r) })),
      emojis: emojis.map((e) => ({ e: colorEmoji(e.e), n: e.n })), clasicos: top,
    };

    root.innerHTML = `
      <div class="page-head">
        <h2 class="display${global ? ' display-global' : ''}">${title}</h2>
        <p><strong>${plural(keys.length, 'día', 'días')}</strong> con algo que contar · ${Math.round((keys.length / totalDays) * 100)}% de los días${global ? ` desde el ${withYear(keys[0])}` : year === cy ? ' hasta hoy' : ''}</p>
        ${window.MiAventuraImagenes ? `<button class="btn btn-ghost shots-open" data-action="images">${icon('image')}${global ? 'Todos los años' : 'Tu año'} en imágenes</button>` : ''}
      </div>
      <div class="stats">
        <div class="stat s-late">${icon('moon')}<b>${lateDays}</b><span>${lateDays === 1 ? 'noche' : 'noches'} hasta tarde</span></div>
        <div class="stat s-star">${icon('star')}<b>${stars}</b><span>${stars === 1 ? 'plan destacado' : 'planes destacados'}</span></div>
        <div class="stat s-trip">${icon('plane')}<b>${tripRuns.length}</b><span>${tripRuns.length === 1 ? 'viaje' : 'viajes'} · ${plural(tripKeys.length, 'día', 'días')}</span></div>
        <div class="stat s-exam">${icon('cap')}<b>${exams}</b><span>${exams === 1 ? 'examen' : 'exámenes'}</span></div>
      </div>
      <div class="grid2">
        <div class="card">
          ${global ? `<h3>Año a año</h3>${barsHTML(yearBars)}
          <p class="foot"><i class="lg c-late"></i> parte hasta tarde</p>` : `<h3>Mes a mes</h3>
          ${barsHTML(months.map((m, i) => ({ label: MONTHS_SHORT[i].slice(0, 1).toUpperCase(), d: m.d, l: m.l, dim: i >= lastMonth, title: `${MONTHS[i]}: ${plural(m.d, 'día', 'días')}, ${m.l} hasta tarde` })))}
          <p class="foot"><i class="lg c-late"></i> parte hasta tarde · Mes más movido: <strong>${MONTHS[busiest]}</strong></p>`}
        </div>
        <div class="card">
          <h3>Por día de la semana</h3>
          <div class="hbars">${['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'].map((n, i) => `<div class="hbar"><span>${n}</span><div class="hbar-track"><div style="width:${(wds[i] / maxW) * 100}%"></div></div><b>${wds[i]}</b></div>`).join('')}</div>
          ${best.len > 1 ? `<p class="foot">Racha más larga: <strong>${best.len} días seguidos</strong> (${withYear(best.start)} – ${withYear(best.end)})</p>` : ''}
        </div>
      </div>
      ${global ? `<div class="grid2">
        <div class="card">
          <h3>Por meses <span class="h3-note">todos los años</span></h3>
          ${barsHTML(months.map((m, i) => ({ label: MONTHS_SHORT[i].slice(0, 1).toUpperCase(), d: m.d, l: m.l, title: `${MONTHS[i]}: ${plural(m.d, 'día', 'días')} en total` })))}
          <p class="foot">Tu mes: <strong>${MONTHS[busiest]}</strong></p>
        </div>
        <div class="card">
          <h3>Récords</h3>
          <dl class="records">${records.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
        </div>
      </div>` : ''}
      ${peopleHTML}
      ${top.length ? `<div class="card">
        <h3>${global ? 'Los clásicos de siempre' : 'Los clásicos del año'}</h3>
        <ol class="classics">${top.map((c) => `<li><span>${esc(c.t)}</span><b>×${c.n}</b></li>`).join('')}</ol>
      </div>` : ''}
      ${emojis.length ? `<div class="card">
        <h3>Tus emojis</h3>
        <div class="emoji-cloud">${emojis.map((e) => `<span style="--s:${0.9 + (e.n / maxE) * 1.3}"><em>${colorEmoji(e.e)}</em><small>${e.n}</small></span>`).join('')}</div>
      </div>` : ''}
      ${tripRuns.length ? `<div class="card">
        <h3>Viajes</h3>
        <ul class="trip-list">${tripRuns.map((r) => `<li><button data-reveal="${r.start}">${icon('plane')}<strong>${esc(r.name || 'Viaje')}</strong><span>${fmtShort(r.start)}${r.len > 1 ? ' – ' + fmtShort(r.end) : ''}${global ? ' ' + r.end.slice(0, 4) : ''} · ${plural(r.len, 'día', 'días')}</span></button></li>`).join('')}</ul>
      </div>` : ''}`;
  }

  /* ---------- panel lateral (escritorio) ---------- */
  const wide = matchMedia('(min-width: 1100px)'); // igual que en styles.css: en el móvil no se ve
  wide.addEventListener?.('change', () => renderAside());
  function renderAside() {
    const aside = $('#aside');
    if (view !== 'diario' || !wide.matches) { aside.innerHTML = ''; return; }
    const keys = yearKeys(year).filter((k) => k <= todayISO());
    aside.innerHTML = `<div class="card">
      <p class="eyebrow">${year} de un vistazo</p>
      ${yearGridHTML(year, true)}
      ${legendHTML()}
      <p class="foot">${plural(keys.length, 'día', 'días')} · ${icon('moon', 'mh-ico')}${keys.filter((k) => isLate(data.days[k])).length} noches</p>
    </div>`;
  }

  /* ---------- render general ---------- */
  function render() {
    const [minY, maxY] = yearRange();
    year = Math.min(Math.max(year, minY), maxY);
    // El resumen global solo existe en «Resumen»: es la posición siguiente al último año
    if (view !== 'resumen') global = false;
    $('#year-label').textContent = global ? 'Todo' : year;
    $('.year-switch').classList.toggle('is-global', global);
    $('#year-prev').disabled = !global && year <= minY;
    $('#year-next').disabled = global || (year >= maxY && view !== 'resumen');
    $('#year-next').setAttribute('aria-label', view === 'resumen' && year >= maxY ? 'Resumen de todos los años' : 'Año siguiente');
    for (const v of ['diario', 'anio', 'resumen']) $('#view-' + v).hidden = view !== v;
    for (const b of $$('.tab')) b.setAttribute('aria-current', b.dataset.view === view ? 'page' : 'false');
    const searching = !!(query || filters.size || who);
    const wc = $('#who-chip');
    wc.hidden = !who;
    if (who) wc.innerHTML = `${icon(who[0] === 'p' ? 'people' : who[2] === 'h' ? 'home' : 'pin')}${esc(whoName(who))}${icon('close', 'chip-x')}`;
    document.body.classList.toggle('searching', searching);
    $('#months').hidden = view !== 'diario' || searching;
    $('.year-switch').classList.toggle('muted-switch', view === 'diario' && searching);
    if (view === 'diario') { renderDiario(); renderMonths(); }
    if (view === 'anio') renderAnio();
    if (view === 'resumen') renderResumen();
    renderAside();
    updateBackupInfo();
    requestAnimationFrame(spy);
  }

  function setView(v) {
    view = v;
    render();
    window.scrollTo({ top: 0 });
    if (v === 'diario') scrollToToday(false);
  }

  function scrollToToday(smooth) {
    const mark = $('#today-mark');
    if (mark) mark.scrollIntoView({ block: 'center', behavior: smooth ? 'smooth' : 'auto' });
    else if (year === new Date().getFullYear()) window.scrollTo({ top: document.body.scrollHeight });
  }

  function revealDay(k) {
    query = '';
    who = null;
    filters.clear();
    $('#search').value = '';
    $$('#filters .chip').forEach((c) => c.classList.remove('on'));
    year = +k.slice(0, 4);
    view = 'diario';
    render();
    const el = $(`#view-diario .day[data-date="${k}"]`);
    if (el) {
      el.scrollIntoView({ block: 'center' });
      el.classList.remove('flash');
      void el.offsetWidth;
      el.classList.add('flash');
    }
  }

  /* ---------- editor ----------
   * El editor muestra un día cada vez:
   *  - #plan-saved: lo ya apuntado ese día. Pertenece a ese día y se queda en él.
   *  - #plan-list:  lo que estás escribiendo. Aún no tiene día: se guarda en el que esté elegido.
   * Al cambiar la fecha se pasa a ese otro día; los cambios hechos en los días ya visitados
   * se conservan (en `drafts`) y se guardan todos juntos al pulsar Guardar.
   */
  const editor = $('#editor');
  const savedList = $('#plan-saved');
  const planList = $('#plan-list');
  const dateInput = $('#editor-date');
  const tripToggle = $('#trip-toggle');
  const tripName = $('#trip-name');
  let editing = null; // { day, drafts: Map(fecha → { rows, trip, tripName }), base: Map(fecha → lo guardado al abrirla) }
  let lastInput = null;

  function updateDateLabel() {
    const k = editing.day;
    const has = savedList.children.length > 0;
    $('#editor-date-label').textContent = fmtLong(k);
    $('#editor-kind').textContent = data.days[k] ? 'Editar recuerdo' : 'Nuevo recuerdo';
    $('#saved-label').textContent = `Ya apuntado el ${fmtShort(k)}`;
    $('#saved-label').hidden = !has;
    $('#new-label').hidden = !has;
    $('#editor-delete').hidden = !data.days[k];
    $('#move-open').hidden = !has;
    if (!has) $('#move-box').hidden = true;
  }

  function syncRow(row) {
    const input = $('.plan-input', row);
    for (const b of $$('.tg[data-flag]', row)) input.classList.toggle('f-' + b.dataset.flag, b.getAttribute('aria-pressed') === 'true');
  }

  function addPlanRow(p, after) {
    const row = makeRow(p);
    if (after) after.after(row); else planList.append(row);
    return $('.plan-input', row);
  }

  function makeRow(p) {
    const row = document.createElement('div');
    row.className = 'plan-row';
    row.innerHTML = `<input class="plan-input" type="text" placeholder="¿Qué pasó? Separa planes con +" enterkeyhint="next" aria-label="Plan" autocapitalize="sentences">
      <div class="plan-tools">
        <button type="button" class="tg tg-late" data-flag="late" aria-pressed="false" title="Acabó pasadas las 00:00">${icon('moon')}<span class="l-long">Hasta tarde</span><span class="l-short">Noche</span></button>
        <button type="button" class="tg tg-star" data-flag="star" aria-pressed="false" title="Plan esperado, relevante o con mucho impacto">${icon('star')}<span>Destacado</span></button>
        <button type="button" class="tg tg-exam" data-flag="exam" aria-pressed="false" title="Examen final o recuperación">${icon('cap')}<span>Examen</span></button>
        <button type="button" class="tg tg-del" aria-label="Quitar este plan">${icon('trash')}</button>
      </div>`;
    const input = $('.plan-input', row);
    input.value = p.t || '';
    for (const f of ['late', 'star', 'exam']) $(`.tg[data-flag="${f}"]`, row).setAttribute('aria-pressed', p[f] ? 'true' : 'false');
    syncRow(row);
    return row;
  }

  function collectPlans(rows) {
    const plans = [];
    for (const row of rows) {
      const flags = {};
      for (const b of $$('.tg[data-flag]', row)) if (b.getAttribute('aria-pressed') === 'true') flags[b.dataset.flag] = true;
      for (const piece of $('.plan-input', row).value.split('+')) {
        const t = piece.replace(/\s+/g, ' ').trim();
        if (t) plans.push({ t, ...flags });
      }
    }
    return plans;
  }

  function renderEmojiBar() {
    const used = memo('emojis', () => emojiCounts(allKeys())).slice(0, 28).map((e) => e.e);
    const list = used.length >= 8 ? used : [...new Set([...used, ...DEFAULT_EMOJIS])].slice(0, 24);
    $('#emoji-bar').innerHTML = list.map((e) => colorEmoji(e)).map((e) => `<button type="button" class="emo" data-emoji="${esc(e)}">${e}</button>`).join('');
  }

  // Guarda en borrador el estado del día que se está mostrando
  function stashDay() {
    editing.drafts.set(editing.day, { rows: [...savedList.children], trip: tripToggle.checked, tripName: tripName.value });
  }

  // Recuerda cómo estaba el día al abrirlo, para notar si cambia desde fuera mientras se edita
  const markBase = (k) => {
    if (!editing.base.has(k)) editing.base.set(k, data.days[k] ? JSON.parse(JSON.stringify(data.days[k])) : null);
  };

  // Muestra otro día: su borrador si ya se visitó, o lo que tiene guardado
  function loadDay(k) {
    editing.day = k;
    markBase(k);
    const d = editing.drafts.get(k);
    const e = data.days[k];
    if (d) {
      savedList.replaceChildren(...d.rows);
      tripToggle.checked = d.trip;
      tripName.value = d.tripName;
    } else {
      savedList.replaceChildren(...(e ? e.plans : []).map(makeRow));
      tripToggle.checked = !!e?.trip;
      tripName.value = typeof e?.trip === 'string' ? e.trip : '';
    }
    tripName.hidden = !tripToggle.checked;
    if (!planList.children.length) addPlanRow({ t: '' });
    updateDateLabel();
  }

  // Borrador de un día: el que ya exista o uno nuevo a partir de lo guardado
  function draftOf(k) {
    if (!editing.drafts.has(k)) {
      markBase(k);
      const e = data.days[k];
      editing.drafts.set(k, { rows: (e ? e.plans : []).map(makeRow), trip: !!e?.trip, tripName: typeof e?.trip === 'string' ? e.trip : '' });
    }
    return editing.drafts.get(k);
  }

  // «Mover día»: pasa todo lo apuntado (planes y viaje) del día mostrado a otro día.
  // Se ve al momento en el editor y se confirma con Guardar, como cualquier otro cambio.
  function moveDay(to) {
    const from = editing.day;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(to) || to === from) return;
    stashDay();
    const src = editing.drafts.get(from);
    const dst = draftOf(to);
    dst.rows.push(...src.rows);
    if (src.trip) { dst.trip = true; dst.tripName = dst.tripName || src.tripName; }
    editing.drafts.set(from, { rows: [], trip: false, tripName: '' });
    editing.moves.push([from, to]);
    dateInput.value = to;
    loadDay(to);
    $('#move-box').hidden = true;
    $('#move-done').textContent = `Movido desde el ${fmtShort(editing.moves[0][0])}. Pulsa Guardar para confirmarlo.`;
    $('#move-done').hidden = false;
  }

  $('#move-open').addEventListener('click', () => {
    $('#move-from').textContent = fmtShort(editing.day);
    $('#move-date').value = editing.day;
    $('#move-note').hidden = true;
    $('#move-box').hidden = false;
  });
  $('#move-cancel').addEventListener('click', () => { $('#move-box').hidden = true; });
  $('#move-date').addEventListener('input', () => {
    const k = $('#move-date').value;
    const busy = k && k !== editing.day && (editing.drafts.has(k) ? editing.drafts.get(k).rows.length : data.days[k]);
    $('#move-note').textContent = busy ? `El ${fmtShort(k)} ya tiene planes: se juntarán con los que muevas.` : '';
    $('#move-note').hidden = !busy;
  });
  $('#move-go').addEventListener('click', () => moveDay($('#move-date').value));

  /* --- borradores ---
   * Lo que hay en el editor se guarda solo (en este dispositivo) mientras escribes. Si se cierra sin
   * querer, o Android cierra la app, no se pierde: sigue ahí al volver a abrir ese día y también
   * aparece junto a la marca de hoy. { día en que se abrió el editor → estado }
   */
  function readDrafts() {
    try {
      const d = JSON.parse(localStorage.getItem(DRAFTS_KEY) || '{}') || {};
      return Object.fromEntries(Object.entries(d).filter(([, s]) => s?.day && Array.isArray(s.days) && Array.isArray(s.news)));
    } catch (e) { return {}; }
  }
  // Devuelve si ha cambiado algo
  function writeDraft(key, st) {
    const all = readDrafts();
    if (!st && !all[key]) return false;
    if (st) all[key] = st; else delete all[key];
    try {
      if (Object.keys(all).length) localStorage.setItem(DRAFTS_KEY, JSON.stringify(all)); else localStorage.removeItem(DRAFTS_KEY);
    } catch (e) { /* sin sitio: el editor sigue funcionando */ }
    return true;
  }
  const rowData = (row) => {
    const p = { t: $('.plan-input', row).value };
    for (const f of ['late', 'star', 'exam']) if ($(`.tg[data-flag="${f}"]`, row).getAttribute('aria-pressed') === 'true') p[f] = true;
    return p;
  };
  const planData = (p) => ({ t: p.t, ...(p.late && { late: true }), ...(p.star && { star: true }), ...(p.exam && { exam: true }) });
  const draftText = (st) => [...st.news, ...st.days.flatMap(([, d]) => d.rows)].map((p) => p.t.trim()).filter(Boolean).join(' + ') || 'Planes quitados';

  // Lo que hay ahora en el editor, o null si no hay nada distinto de lo guardado
  function editorState() {
    const filled = (rows) => rows.map(rowData).filter((p) => p.t.trim());
    const days = new Map(editing.drafts);
    days.set(editing.day, { rows: [...savedList.children], trip: tripToggle.checked, tripName: tripName.value });
    const out = [...days].map(([k, d]) => [k, { rows: filled(d.rows), trip: d.trip, tripName: d.trip ? d.tripName : '' }]);
    const news = filled([...planList.children]);
    const changed = out.some(([k, d]) => {
      const b = editing.base.get(k);
      if (!b) return d.rows.length > 0;
      return JSON.stringify([d.rows, d.trip, d.tripName.trim()]) !== JSON.stringify([b.plans.map(planData), !!b.trip, typeof b.trip === 'string' ? b.trip : '']);
    });
    return news.length || changed ? { day: editing.day, at: Date.now(), days: out, base: [...editing.base], news, moves: editing.moves } : null;
  }

  let draftTimer = null;
  function saveDraft() {
    clearTimeout(draftTimer);
    if (editor.open && editing && !editing.done) writeDraft(editing.key, editorState());
  }
  for (const type of ['input', 'change', 'click']) {
    editor.addEventListener(type, () => { clearTimeout(draftTimer); draftTimer = setTimeout(saveDraft, 300); });
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveDraft(); });
  window.addEventListener('pagehide', saveDraft);

  editor.addEventListener('close', () => {
    // El aviso de cierre llega con retraso: puede haberse abierto ya otra vez
    if (editor.open || !editing || editing.done) return;
    clearTimeout(draftTimer);
    editing.done = true;
    const { key, cancelled } = editing;
    const st = editorState();
    const had = writeDraft(key, cancelled ? null : st);
    if (had && view === 'diario') render();
    if (!st) return;
    // «Cancelar» lo descarta (con vuelta atrás); cerrar de cualquier otro modo lo deja a medias
    if (cancelled) toast('Cambios descartados', 'Recuperar', () => { writeDraft(key, st); openEditor(key); }, 8000);
    else toast('Sin guardar: queda como borrador', 'Seguir', () => openEditor(key), 6000);
  });

  $('#draft-fresh').addEventListener('click', () => {
    const { key } = editing;
    writeDraft(key, null);
    fillEditor(key);
  });

  function dropDraft(key) {
    const st = readDrafts()[key];
    writeDraft(key, null);
    render();
    if (st) toast('Borrador descartado', 'Deshacer', () => { writeDraft(key, st); render(); });
  }

  // Prepara el editor para un día, con su borrador si lo hay
  function fillEditor(k) {
    const st = readDrafts()[k];
    editing = { key: k, day: k, drafts: new Map(), base: new Map(), moves: [] };
    planList.replaceChildren();
    if (st) {
      for (const [d, x] of st.days) editing.drafts.set(d, { rows: x.rows.map(makeRow), trip: !!x.trip, tripName: x.tripName || '' });
      editing.base = new Map(st.base);
      editing.moves = st.moves || [];
      for (const p of st.news) addPlanRow(p);
    }
    const day = st ? st.day : k;
    assistIdx = null;
    assist.hidden = true;
    $('#move-box').hidden = true;
    $('#move-done').hidden = true;
    $('#draft-note').hidden = !st;
    if (st) $('#draft-note-text').textContent = `Recuperado lo que no guardaste (${ago(st.at)}).`;
    dateInput.value = day;
    loadDay(day);
    return !!st;
  }

  function openEditor(k, opts = {}) {
    const recovered = fillEditor(k);
    renderEmojiBar();
    editor.showModal();
    const focusNew = !data.days[k] || opts.newPlan || recovered;
    lastInput = focusNew ? $('.plan-input', planList) : $$('.plan-input', savedList).pop();
    if (focusNew && !matchMedia('(pointer: coarse)').matches) lastInput.focus();
  }

  // El nombre vale para todo el viaje. Los días que cambia quedan en `before`, para poder deshacer
  function propagateTripName(k, name, before) {
    for (const dir of [-1, 1]) {
      for (let c = addDays(k, dir); data.days[c]?.trip; c = addDays(c, dir)) {
        if (data.days[c].trip === name) continue;
        if (!before.has(c)) before.set(c, data.days[c]);
        data.days[c] = { ...data.days[c], trip: name };
      }
    }
  }

  // Mientras el editor estaba abierto ha llegado otra versión de ese día (otro dispositivo u otra
  // pestaña): si aquí no se tocó, vale la que ha llegado; si se tocó, se conservan también los
  // planes nuevos que traía. Sin esto, guardar borraba lo apuntado en el otro dispositivo.
  function mergeArrived(base, cur, plans, trip) {
    const untouched = base ? dayCanon({ plans, trip }) === dayCanon(base) : !plans.length && !trip;
    if (untouched) return { plans: cur ? [...cur.plans] : [], trip: cur?.trip || null };
    const known = new Set([...(base?.plans || []), ...plans].map((p) => p.t));
    return { plans: [...plans, ...(cur?.plans || []).filter((p) => !known.has(p.t))], trip: trip || (!base?.trip && cur?.trip) || null };
  }

  // Guarda cada día visitado por separado; lo nuevo va al día elegido al final
  function saveEditor() {
    if (!dateInput.value) { dateInput.focus(); return; }
    stashDay();
    const removed = [];
    const before = new Map([...editing.drafts.keys()].map((k) => [k, data.days[k]]));
    let wrote = 0;
    for (const [k, d] of editing.drafts) {
      let plans = collectPlans(d.rows);
      let trip = d.trip ? (d.tripName.trim() || true) : null;
      const prev = data.days[k];
      const base = editing.base.get(k);
      if (dayCanon(prev) !== dayCanon(base)) ({ plans, trip } = mergeArrived(base, prev, plans, trip));
      if (k === editing.day) plans = plans.concat(collectPlans([...planList.children]));
      if (!plans.length) {
        if (prev) { removed.push(k); delete data.days[k]; }
        continue;
      }
      const entry = { plans };
      if (trip) entry.trip = trip;
      if (dayCanon(entry) === dayCanon(prev)) continue;
      data.days[k] = entry;
      wrote++;
      if (trip && (typeof trip === 'string' || typeof prev?.trip === 'string')) propagateTripName(k, trip, before);
    }
    const hadDraft = writeDraft(editing.key, null);
    editing.done = true;
    editor.close();
    if (!wrote && !removed.length) { if (hadDraft) render(); return; }
    save();
    if (wrote) touchActivity();
    revealDay(editing.day);
    // Deshacer devuelve todos los días tocados a como estaban
    const undo = () => {
      for (const [k, e] of before) { if (e) data.days[k] = e; else delete data.days[k]; }
      save();
      revealDay(editing.moves[0]?.[0] || removed[0] || editing.day);
    };
    const moved = editing.moves.length && !data.days[editing.moves[0][0]];
    if (moved) toast(`Día movido al ${fmtShort(editing.day)}`, 'Deshacer', undo);
    else if (removed.length) toast(removed.length === 1 ? `Vaciado el ${fmtShort(removed[0])}` : `Vaciados ${removed.length} días`, 'Deshacer', undo);
    else toast('Guardado');
  }

  function deleteDay(k) {
    const prev = data.days[k];
    if (!prev) return;
    delete data.days[k];
    save();
    render();
    toast(`Eliminado el ${fmtShort(k)}`, 'Deshacer', () => { data.days[k] = prev; save(); revealDay(k); });
  }

  // Quita una fila solo del día en el que está y deja siempre un hueco para escribir
  function removeRow(row) {
    const all = $$('.plan-row', editor);
    const near = all[all.indexOf(row) - 1] || all[all.indexOf(row) + 1];
    row.remove();
    if (!planList.children.length) addPlanRow({ t: '' });
    updateDateLabel();
    return near?.isConnected ? $('.plan-input', near) : $('.plan-input', planList);
  }

  for (const list of [savedList, planList]) {
    list.addEventListener('click', (ev) => {
      const tg = ev.target.closest('.tg');
      if (!tg) return;
      const row = tg.closest('.plan-row');
      if (tg.classList.contains('tg-del')) { lastInput = removeRow(row); return; }
      tg.setAttribute('aria-pressed', tg.getAttribute('aria-pressed') === 'true' ? 'false' : 'true');
      syncRow(row);
    });
    list.addEventListener('focusin', (ev) => { if (ev.target.classList.contains('plan-input')) lastInput = ev.target; });
    list.addEventListener('keydown', (ev) => {
      const input = ev.target;
      if (!input.classList.contains('plan-input')) return;
      if (ev.key === 'Enter' && !ev.isComposing) {
        ev.preventDefault();
        if (ev.ctrlKey || ev.metaKey) { saveEditor(); return; }
        const row = makeRow({ t: '' });
        input.closest('.plan-row').after(row);
        $('.plan-input', row).focus();
      } else if (ev.key === 'Backspace' && !input.value && $$('.plan-row', editor).length > 1) {
        ev.preventDefault();
        const pi = removeRow(input.closest('.plan-row'));
        pi.focus();
        pi.setSelectionRange(pi.value.length, pi.value.length);
      }
    });
  }
  $('#add-plan').addEventListener('click', () => {
    addPlanRow({ t: '' }).focus();
  });
  $('#emoji-bar').addEventListener('pointerdown', (ev) => { if (ev.target.closest('.emo')) ev.preventDefault(); });
  $('#emoji-bar').addEventListener('click', (ev) => {
    const b = ev.target.closest('.emo');
    if (!b) return;
    const input = lastInput && lastInput.isConnected ? lastInput : $$('.plan-input', planList).pop() || addPlanRow({ t: '' });
    const s = input.selectionStart ?? input.value.length;
    const e = input.selectionEnd ?? input.value.length;
    input.value = input.value.slice(0, s) + b.dataset.emoji + input.value.slice(e);
    const pos = s + b.dataset.emoji.length;
    input.focus();
    input.setSelectionRange(pos, pos);
  });
  /* Ayuda para «w/» y «at» mientras escribes: debajo del plan salen botones para añadir con quién
   * y dónde y, una vez puesto, las personas y sitios que ya usas (los más frecuentes primero). */
  const assist = document.createElement('div');
  assist.className = 'assist';
  assist.hidden = true;
  let assistIdx = null;

  function caretContext(input) {
    const v = input.value;
    const pos = input.selectionEnd ?? v.length;
    const from = v.lastIndexOf('+', pos - 1) + 1;
    const to = v.indexOf('+', pos);
    const whole = v.slice(from, to === -1 ? v.length : to);
    const piece = v.slice(from, pos);
    const has = { w: !!whole.match(W_CTX), at: !!whole.match(AT_CTX) };
    let mk = null;
    for (const [kind, re] of [['w', W_CTX], ['at', AT_CTX]]) {
      for (const x of piece.matchAll(re)) if (!mk || x.index > mk.i) mk = { kind, i: x.index, end: x.index + x[0].length };
    }
    const seg = mk ? piece.slice(mk.end) : '';
    if (!mk || [...seg].some((c) => !NAME_CH.test(c))) return { kind: null, has, pos };
    if (mk.kind === 'at') return { kind: 'at', partial: seg.replace(/^\s+/, ''), has, pos };
    let partial = seg.match(/[\p{L}\p{M}'’.\-]*$/u)[0];
    const camel = partial.match(/\p{Lu}[^\p{Lu}]*$/u);
    if (camel && camel.index > 0) partial = camel[0];
    const done = [];
    readPeople(seg.slice(0, seg.length - partial.length), 0, done);
    return { kind: 'w', partial, exclude: new Set(done.map((x) => x.key)), has, pos };
  }

  function renderAssist(input) {
    const row = input.closest('.plan-row');
    if (!row) return;
    if (assist.parentNode !== row) $('.plan-tools', row).before(assist);
    assistIdx ||= fullIndex();
    const c = caretContext(input);
    const q = norm(c.partial || '');
    let html = '';
    if (c.kind === 'w') {
      // Lo que se está escribiendo se completa; si ya es un nombre conocido, se ofrece añadir a otros
      const pk = personKey(c.partial);
      const exact = !!pk && assistIdx.people.some((r) => r.key === pk);
      const free = assistIdx.people.filter((r) => !c.exclude.has(r.key) && r.key !== pk);
      const comp = q ? free.filter((r) => norm(r.name).startsWith(q) || r.key.startsWith(pk)) : [];
      const add = !q || exact ? free.filter((r) => !comp.includes(r)) : [];
      const chip = (r, mode) => `<button type="button" class="as-chip" data-mode="${mode}" data-name="${esc(r.name)}">${avatarHTML(r.name, r.key, 'av-s')}${mode === 'add' && (exact || c.exclude.size) ? '+ ' : ''}${esc(r.name)}</button>`;
      html = [...comp.map((r) => chip(r, 'complete')), ...add.map((r) => chip(r, 'add'))].slice(0, 12).join('');
      if (!html && !q) html = '<span class="as-hint">¿Con quién? «Pau, Emma» o «PauEmma»</span>';
    } else if (c.kind === 'at') {
      html = assistIdx.places.filter((r) => !q || norm(r.name).startsWith(q) || (r.home && norm('casa de ' + r.name).startsWith(q)))
        .slice(0, 12).map((r) => `<button type="button" class="as-chip" data-mode="complete" data-name="${esc(r.home ? r.name + "'s" : r.name)}">${placeIcoHTML(r.home, 'av-s')}${esc(placeName(r))}</button>`).join('');
      if (!html && !q) html = '<span class="as-hint">Un sitio, o «Lau\'s» para decir en casa de Lau</span>';
    }
    // Botones para añadir lo que falte (con quién / dónde), siempre a la vista al principio
    if (input.value.trim()) {
      let add = '';
      if (!c.has.w && c.kind !== 'w') add += `<button type="button" class="as-chip as-add" data-ins="w/ ">${icon('people')}Con quién</button>`;
      if (!c.has.at && c.kind !== 'at') add += `<button type="button" class="as-chip as-add" data-ins="at ">${icon('pin')}Dónde</button>`;
      html = add + html;
    }
    assist.innerHTML = html;
    assist.hidden = !html;
  }

  assist.addEventListener('pointerdown', (ev) => { if (ev.target.closest('button')) ev.preventDefault(); });
  assist.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    const input = b && $('.plan-input', assist.closest('.plan-row'));
    if (!input) return;
    const v = input.value;
    const pos = input.selectionEnd ?? v.length;
    let s = pos;
    let ins;
    if (b.dataset.ins) {
      ins = (s > 0 && !/\s$/.test(v.slice(0, s)) ? ' ' : '') + b.dataset.ins;
    } else if (b.dataset.mode === 'complete') {
      s = pos - (caretContext(input).partial || '').length;
      ins = b.dataset.name;
    } else {
      // Otro nombre después de uno ya puesto: separado con coma
      ins = b.dataset.name;
      if (LETTER_END.test(v.slice(0, s).trimEnd())) {
        s = v.slice(0, s).trimEnd().length;
        ins = ', ' + ins;
      }
    }
    input.value = v.slice(0, s) + ins + v.slice(pos);
    const p = s + ins.length;
    input.focus();
    input.setSelectionRange(p, p);
    renderAssist(input);
  });
  for (const list of [savedList, planList]) {
    const onInput = (ev) => { if (ev.target.classList?.contains('plan-input')) renderAssist(ev.target); };
    list.addEventListener('input', onInput);
    list.addEventListener('focusin', onInput);
    list.addEventListener('click', onInput);
    list.addEventListener('keyup', (ev) => { if (/^(Arrow|Home|End)/.test(ev.key)) onInput(ev); });
    list.addEventListener('focusout', (ev) => {
      if (!ev.target.classList?.contains('plan-input') || assist.contains(ev.relatedTarget)) return;
      setTimeout(() => { if (!document.activeElement?.classList.contains('plan-input')) assist.hidden = true; }, 120);
    });
  }

  // Cambiar la fecha = pasar a ese día (no mover lo apuntado en el día anterior)
  dateInput.addEventListener('change', () => {
    const k = dateInput.value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || k === editing.day) return;
    stashDay();
    loadDay(k);
  });
  tripToggle.addEventListener('change', () => {
    tripName.hidden = !tripToggle.checked;
    if (tripToggle.checked && !tripName.value) {
      const prev = data.days[addDays(dateInput.value, -1)];
      if (typeof prev?.trip === 'string') tripName.value = prev.trip;
    }
  });
  $('#editor-form').addEventListener('submit', (ev) => { ev.preventDefault(); saveEditor(); });
  $('#editor-delete').addEventListener('click', () => {
    const k = editing.day;
    editing.done = true;
    writeDraft(editing.key, null);
    editor.close();
    deleteDay(k);
  });

  /* ---------- toast ---------- */
  let toastTimer = null;
  function toast(msg, actionLabel, action, ms) {
    const el = $('#toast');
    // Con una ventana abierta el aviso va dentro de ella: si no, quedaba tapado y no se veía
    const host = $$('dialog[open]').pop() || document.body;
    if (el.parentNode !== host) host.append(el);
    el.innerHTML = `<span>${esc(msg)}</span>${actionLabel ? `<button>${esc(actionLabel)}</button>` : ''}`;
    el.hidden = false;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    if (actionLabel) $('button', el).onclick = () => { el.hidden = true; action(); };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, ms || (actionLabel ? 6000 : 2600));
  }

  /* ---------- importar ---------- */
  const importer = $('#importer');
  let pending = null;
  let pasted = null;

  function openImport(kind) {
    $('#menu').close();
    pending = null;
    pasted = null;
    $('#import-docx-box').hidden = kind !== 'docx';
    $('#import-paste-box').hidden = kind !== 'paste';
    $('#import-json-box').hidden = kind !== 'json';
    $('#import-year').closest('label').hidden = kind === 'json';
    $('#import-step-source').hidden = false;
    $('#import-step-preview').hidden = true;
    $('#import-title').textContent = { docx: 'Desde un .docx', paste: 'Pegar desde notas', json: 'Restaurar copia' }[kind];
    $('#import-year').value = new Date().getFullYear();
    importError('');
    $('#paste-area').textContent = '';
    $('#docx-input').value = '';
    $('#json-input').value = '';
    $('#local-backups').innerHTML = '';
    importer.showModal();
    if (kind === 'json') renderLocalBackups();
  }

  // Copias que hay en el móvil, para restaurarlas sin buscar el archivo
  async function renderLocalBackups() {
    const list = await localBackups();
    if (!list.length) return;
    $('#local-backups').innerHTML = `<p class="hint">En ${esc(list[0].place.label)}:</p>${list.map((b, i) => `<button type="button" class="menu-item" data-backup="${i}"><strong>Copia del ${backupWhen(b.name)}</strong><span>${i ? 'La anterior' : 'La más reciente'}</span></button>`).join('')}<p class="hint">O un archivo de otro sitio:</p>`;
    for (const el of $$('[data-backup]')) el.addEventListener('click', async () => {
      try { previewBackup(await readBackup(list[el.dataset.backup])); } catch (e) { importError('No se ha podido leer esa copia.'); }
    });
  }
  function previewBackup(text) {
    const obj = JSON.parse(text);
    if (!obj || typeof obj.days !== 'object') throw new Error();
    const days = { ...obj.days };
    cleanDays(days);
    showPreview({ days, skipped: [] });
  }

  function showPreview(result) {
    pending = result;
    const keys = Object.keys(result.days).sort();
    const vals = keys.map((k) => result.days[k]);
    const years = [...new Set(keys.map((k) => k.slice(0, 4)))];
    const conflicts = keys.filter((k) => data.days[k]).length;
    const late = vals.filter(isLate).length;
    const exams = vals.reduce((n, e) => n + e.plans.filter((p) => p.exam).length, 0);
    const stars = vals.reduce((n, e) => n + e.plans.filter((p) => p.star).length, 0);
    const trips = vals.filter((e) => e.trip).length;
    $('#import-summary').innerHTML = keys.length
      ? `<p class="big">${plural(keys.length, 'día', 'días')} <span>de ${years.join(', ')}</span></p>
         <ul class="pills">
           <li>${icon('moon')}${late} hasta tarde</li>
           <li>${icon('cap')}${exams} exámenes</li>
           <li>${icon('plane')}${trips} días de viaje</li>
           ${stars ? `<li>${icon('star')}${stars} destacados</li>` : ''}
         </ul>
         ${result.skipped?.length ? `<details class="skipped"><summary>${plural(result.skipped.length, 'línea no reconocida', 'líneas no reconocidas')} (se ignoran)</summary><ul>${result.skipped.slice(0, 30).map((s) => `<li>${esc(s)}</li>`).join('')}</ul></details>` : ''}`
      : `<p class="big">No he encontrado días</p><p class="hint">Cada línea debe empezar con la fecha, por ejemplo «7 Febrero - Coso Blanco🎉». Si falta el año, ponlo en una línea sola (p. ej. «2025») o indícalo abajo.</p>`;
    $('#import-sample').innerHTML = keys.map((k) => `<div class="sample-row"><span class="sample-date">${fmtShort(k)} ${k.slice(0, 4)}</span>${dayHTML(k, result.days[k], { tripMark: true })}</div>`).join('');
    $('#import-conflict').hidden = !conflicts;
    if (conflicts) $('#import-conflict legend').textContent = `${plural(conflicts, 'día ya existe', 'días ya existen')} en la app`;
    $('#import-go').disabled = !keys.length;
    $('#import-step-source').hidden = true;
    $('#import-step-preview').hidden = false;
  }

  function importError(msg) {
    const el = $('#import-error');
    el.textContent = msg;
    el.hidden = !msg;
  }

  function importYear() {
    const y = +$('#import-year').value;
    return y >= 1900 && y <= 2200 ? y : new Date().getFullYear();
  }

  $('#docx-input').addEventListener('change', async (ev) => {
    const f = ev.target.files[0];
    if (!f) return;
    try {
      const paras = await Importer.docxToParagraphs(await f.arrayBuffer());
      showPreview(Importer.analyse(paras, importYear()));
    } catch (err) {
      importError(/^(El archivo|Este navegador|Compresión|No se encontró)/.test(err.message) ? err.message : 'No se ha podido leer el archivo.');
    }
  });
  $('#paste-area').addEventListener('paste', (ev) => {
    const html = ev.clipboardData.getData('text/html');
    const text = ev.clipboardData.getData('text/plain');
    if (!html && !text) return;
    ev.preventDefault();
    pasted = { html, text };
    ev.currentTarget.textContent = text || ev.currentTarget.textContent;
  });
  $('#paste-area').addEventListener('input', () => { pasted = null; });
  $('#paste-go').addEventListener('click', () => {
    const html = pasted?.html;
    const paras = html ? Importer.htmlToParagraphs(html) : Importer.textToParagraphs(pasted?.text || $('#paste-area').innerText);
    showPreview(Importer.analyse(paras, importYear(), { marks: !html }));
  });
  $('#json-input').addEventListener('change', async (ev) => {
    const f = ev.target.files[0];
    if (!f) return;
    try {
      previewBackup(await f.text());
    } catch (err) {
      importError('Ese archivo no es una copia de Mi aventura.');
    }
  });
  $('#import-back').addEventListener('click', () => {
    $('#import-step-source').hidden = false;
    $('#import-step-preview').hidden = true;
  });
  $('#import-go').addEventListener('click', () => {
    if (!pending) return;
    const keep = $('input[name="conflict"]:checked').value === 'keep';
    let n = 0;
    for (const [k, e] of Object.entries(pending.days)) {
      if (keep && data.days[k]) continue;
      data.days[k] = e;
      n++;
    }
    save();
    if (n) touchActivity();
    importer.close();
    const ys = Object.keys(pending.days).map((k) => +k.slice(0, 4));
    const cy = new Date().getFullYear();
    year = ys.includes(cy) ? cy : Math.max(...ys);
    view = 'diario';
    render();
    scrollToToday(false);
    toast(`${plural(n, 'día importado', 'días importados')}`);
  });

  /* ---------- exportar ---------- */
  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  // Guarda un archivo. En la app de Android no hay descargas: se escribe en la caché y se abre el
  // menú «Compartir» (Drive, Archivos, correo…). Devuelve false si se cancela.
  async function saveFile(name, text, type) {
    if (NATIVE) {
      try {
        const { uri } = await Nativo.fs.writeFile({ path: name, data: text, directory: 'CACHE', encoding: 'utf8' });
        await Nativo.share.share({ title: name, files: [uri], dialogTitle: 'Guardar en…' });
        return true;
      } catch (err) {
        if (/cancel/i.test(err?.message || '')) return false;
        throw err;
      }
    }
    const file = new File([text], name, { type });
    try {
      if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: name });
      } else download(file, name);
    } catch (err) {
      if (err?.name === 'AbortError') return false;
      download(file, name);
    }
    return true;
  }

  /* --- copias en el propio móvil (app de Android, igual que Cuentas Claras) ---
   * Van a Documentos/Mi aventura: se ven con cualquier explorador de archivos y no se borran al
   * desinstalar. Desde Android 11 no hace falta permiso (la app solo ve los archivos que creó ella);
   * si ahí no se puede, van a la carpeta propia de la app.
   */
  const BACKUPS_KEPT = 2;
  // Fecha y hora en el nombre: ordenadas por nombre quedan por antigüedad
  const BACKUP_NAME = /^mi-aventura-copia-(\d{4}-\d\d-\d\d)_(\d\d)-(\d\d)-(\d\d)\.json$/;
  const BACKUP_PLACES = [
    { directory: 'DOCUMENTS', folder: 'Mi aventura', label: 'Documentos/Mi aventura', survives: true },
    { directory: 'EXTERNAL', folder: 'Copias', label: 'la carpeta de la app', survives: false },
  ];
  const backupAt = (place, name) => ({ path: `${place.folder}/${name}`, directory: place.directory });

  // De la más nueva a la más antigua: [{ name, place, size }]. Cualquier otro archivo se ignora
  async function localBackups() {
    if (!NATIVE) return [];
    const found = [];
    for (const place of BACKUP_PLACES) {
      const r = await Nativo.fs.readdir({ path: place.folder, directory: place.directory }).catch(() => null); // aún no hay carpeta
      for (const f of r?.files || []) if (f.type !== 'directory' && BACKUP_NAME.test(f.name)) found.push({ name: f.name, place, size: f.size });
    }
    return found.sort((a, b) => (a.name < b.name ? 1 : -1));
  }
  const readBackup = async (b) => (await Nativo.fs.readFile({ ...backupAt(b.place, b.name), encoding: 'utf8' })).data;
  const backupWhen = (name) => {
    const [, d, h, m] = BACKUP_NAME.exec(name);
    return `${+d.slice(8)} ${fmtShort(d).split(' ')[1]} ${d.slice(0, 4)}, ${h}:${m}`;
  };

  // Guarda una copia, comprueba que se lee igual y solo entonces borra las que sobran
  async function saveLocalBackup(body) {
    const d = new Date();
    const name = `mi-aventura-copia-${todayISO()}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}.json`;
    let error = null;
    for (const place of BACKUP_PLACES) {
      try {
        await Nativo.fs.writeFile({ ...backupAt(place, name), data: body, encoding: 'utf8', recursive: true });
        if ((await readBackup({ place, name })) !== body) throw new Error('La copia no se ha escrito bien');
      } catch (e) {
        error = e;
        await Nativo.fs.deleteFile(backupAt(place, name)).catch(() => {}); // a medias no sirve y ocuparía el sitio de una buena
        continue;
      }
      const others = (await localBackups()).filter((b) => b.name !== name);
      for (const old of others.slice(BACKUPS_KEPT - 1)) await Nativo.fs.deleteFile(backupAt(old.place, old.name)).catch(() => {});
      return place;
    }
    throw error;
  }

  const backupBody = () => JSON.stringify({ app: 'mi-aventura', version: 1, exported: new Date().toISOString(), days: data.days }, null, 1);
  function markBackup() {
    prefs.lastBackup = Date.now();
    savePrefs();
    updateBackupInfo();
  }
  let backingUp = false;
  // Copia de seguridad: en la app de Android, en el propio móvil; en la web, a Descargas
  async function exportJSON() {
    // Sin nada apuntado no se hace: una copia vacía echaría a una buena
    if (!allKeys().length) { toast('Aún no hay nada que guardar'); return; }
    if (backingUp) return;
    backingUp = true;
    try {
      if (NATIVE) {
        const place = await saveLocalBackup(backupBody());
        markBackup();
        toast(`Copia guardada en ${place.label}`, null, null, 4000);
      } else {
        download(new Blob([backupBody()], { type: 'application/json' }), `mi-aventura-${todayISO()}.json`);
        markBackup();
        toast('Copia descargada');
      }
    } catch (err) {
      if (NATIVE) toast('No se ha podido guardar en el móvil', 'Enviarla', sendBackup, 10000);
      else toast('No se ha podido guardar la copia');
    } finally { backingUp = false; }
  }
  // Enviarla fuera del móvil (Drive, correo…) con el menú «Compartir»
  async function sendBackup() {
    try {
      if (!(await saveFile(`mi-aventura-${todayISO()}.json`, backupBody(), 'application/json'))) return;
      markBackup();
      toast('Copia enviada');
    } catch (err) { toast('No se ha podido enviar la copia'); }
  }

  function toText() {
    const out = [];
    let y = null;
    for (const k of allKeys()) {
      const [ky, m, d] = parts(k);
      if (ky !== y) { if (y) out.push(''); out.push(String(ky)); y = ky; }
      const e = data.days[k];
      const plans = e.plans.map((p) => {
        let t = p.t;
        if (p.exam) t = `_${t}_`;
        if (p.late) t = `*${t}*`;
        if (p.star) t = `==${t}==`;
        return t;
      }).join(' + ');
      const trip = e.trip ? ` [viaje${typeof e.trip === 'string' ? ': ' + e.trip : ''}]` : '';
      out.push(`${d} ${MONTHS[m - 1]} - ${plans}${trip}`);
    }
    return out.join('\n');
  }

  function updateBackupInfo() {
    const n = allKeys().length;
    const last = prefs.lastBackup;
    const days = last ? Math.floor((Date.now() - last) / 864e5) : null;
    // Con la sincronización al día ya hay copia en el servidor: no hace falta insistir
    const synced = window.MiAventuraSync?.getStatus();
    const safe = synced?.enabled && synced.lastSync && Date.now() - synced.lastSync < 7 * 864e5;
    $('#backup-dot').hidden = safe || !(n >= 5 && (days === null || days > 30));
    $('#backup-info').textContent = last
      ? `Última copia: ${days === 0 ? 'hoy' : days === 1 ? 'ayer' : `hace ${days} días`}.`
      : 'Tus recuerdos se guardan solo en este dispositivo. Haz copias de vez en cuando.';
    if (NATIVE) {
      $('#backup-title').textContent = 'Guardar copia de seguridad en el móvil';
      $('#backup-info').textContent += ` En Documentos/Mi aventura; se quedan las ${BACKUPS_KEPT} últimas.`;
      $('#backup-send').hidden = false;
    }
  }

  /* ---------- recordatorio ---------- */
  const APP_VERSION = 'v16'; // mantener igual que VERSION en sw.js
  const R = window.MiAventuraRecordatorio;
  const REMINDER_MSG = {
    off: 'Te llegará una notificación si pasan esas horas sin que apuntes nada (nunca entre la 1:00 y las 8:00).',
    ok: 'Activado. Android lo comprueba en segundo plano un par de veces al día, así que puede llegar unas horas tarde. Nunca avisa entre la 1:00 y las 8:00.',
    install: 'Casi listo: para que avise con la app cerrada, instálala desde Chrome (menú ⋮ → «Instalar aplicación») y ábrela desde su icono.',
    unsupported: 'Este navegador no puede avisar con la app cerrada. Funciona en Chrome para Android con la app instalada.',
    blocked: 'Las notificaciones están bloqueadas para este sitio. Permítelas en los ajustes de Chrome (el permiso es común a tus apps de github.io).',
  };

  function getReg() {
    if (NATIVE || !('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return Promise.resolve(null);
    return Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), 4000))]);
  }

  async function registerPeriodic(reg) {
    if (!reg || !('periodicSync' in reg)) return 'unsupported';
    try {
      const p = await navigator.permissions.query({ name: 'periodic-background-sync' });
      if (p.state !== 'granted') return 'install';
    } catch (e) { /* sin API de permisos: se intenta igualmente */ }
    try {
      await reg.periodicSync.register(R.TAG, { minInterval: 12 * 3600e3 });
      return 'ok';
    } catch (e) {
      return 'install';
    }
  }

  // Cada vez que apuntas algo: reinicia la cuenta y quita el aviso si estaba en pantalla
  async function touchActivity() {
    try {
      await R.update({ lastActivity: Date.now() });
      if (NATIVE) {
        Nativo.aviso.descartar().catch(() => {});
        await scheduleNative();
        return;
      }
      const reg = await getReg();
      (await reg?.getNotifications({ tag: R.TAG }))?.forEach((n) => n.close());
    } catch (e) { /* sin IndexedDB no hay recordatorio */ }
  }

  /* --- recordatorio en la app de Android: una alarma del propio móvil --- */
  const fmtWhen = (t) => {
    const d = new Date(t);
    return `${WD_LONG[d.getDay()]} ${d.getDate()} de ${MONTHS[d.getMonth()].toLowerCase()} a las ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  // Programa (o quita) el aviso según la última vez que apuntaste algo
  async function scheduleNative() {
    if (!NATIVE) return null;
    const s = await R.load();
    const at = R.nextAt(s);
    const h = R.hoursOf(s);
    try {
      // desde + cadaHoras: la app nativa encadena los siguientes avisos con la misma cuenta.
      // dias, cadaDias y plantilla solo los usa una app nativa antigua.
      // El medio milisegundo es a propósito: las APK hasta la v12 leían estas horas con getDouble,
      // que en Capacitor devuelve 0 si el número es entero y grande, y no programaban nada.
      return await Nativo.aviso.programar(at
        ? {
          at: at + .5, desde: s.lastActivity + .5, cadaHoras: h, titulo: 'Mi aventura',
          dias: Math.max(1, Math.round((at - s.lastActivity) / 864e5)), cadaDias: Math.max(1, Math.round(h / 24)),
          plantilla: 'Llevas %d días sin apuntar nada. ¿Ha pasado algo que merezca quedarse?',
        }
        : { at: 0 });
    } catch (e) {
      return null;
    }
  }

  // Permiso de notificaciones (Android 13+ lo pregunta; antes, o si se denegó, abre los ajustes)
  async function nativePermission() {
    const st = await Nativo.aviso.estado().catch(() => null);
    if (st?.notificaciones) return true;
    if ((st?.android ?? 33) >= 33) {
      const r = await Nativo.aviso.requestPermissions({ permissions: ['avisos'] }).catch(() => null);
      if (r?.avisos === 'granted') return true;
    }
    await Nativo.aviso.abrirAjustes({ tipo: 'avisos' });
    return false;
  }

  async function renderReminderNative(msg) {
    const s = await R.load();
    const st = await Nativo.aviso.estado().catch(() => null);
    $('#reminder-toggle').checked = !!s.enabled;
    $('#reminder-test').hidden = !s.enabled;
    $('#reminder-test-later').hidden = !s.enabled;
    renderHours(s);
    let text = msg;
    if (!text) {
      if (!s.enabled) text = REMINDER_MSG.off;
      else if (!st?.notificaciones) text = 'Falta el permiso de notificaciones: pulsa «Permitir notificaciones».';
      else if (st.siguiente) text = `Activado. Si no apuntas nada antes, te avisaré el ${fmtWhen(st.siguiente)}.`;
      else text = 'Está activado, pero el móvil no ha programado el aviso. Desactívalo y vuelve a activarlo; si sigue igual, busca actualizaciones más abajo.';
    }
    $('#reminder-status').textContent = text;
    const fixes = [];
    if (s.enabled && st) {
      if (!st.notificaciones) fixes.push(['avisos', 'Permitir notificaciones']);
      if (!st.exactas) fixes.push(['exactas', 'Permitir alarmas exactas']);
      if (!st.bateria) fixes.push(['bateria', 'Quitar el ahorro de batería']);
    }
    $('#reminder-fix').innerHTML = fixes.map(([t, l]) => `<button type="button" class="btn btn-ghost" data-fix="${t}">${l}</button>`).join('');
  }

  $('#reminder-fix').addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-fix]');
    if (!b) return;
    if (b.dataset.fix === 'avisos') {
      if (await nativePermission()) { await scheduleNative(); renderReminder(); }
    } else {
      Nativo.aviso.abrirAjustes({ tipo: b.dataset.fix });
    }
  });

  // Cada cuántas horas sin apuntar nada: campo libre (12–720) y botones rápidos
  function renderHours(s) {
    const h = R.hoursOf(s);
    if (document.activeElement !== $('#reminder-hours')) $('#reminder-hours').value = h;
    for (const b of $$('#reminder-presets button')) b.classList.toggle('on', +b.dataset.h === h);
  }
  async function setHours(v) {
    const h = Math.round(+v);
    if (!(h >= R.MIN_H && h <= R.MAX_H)) {
      toast(`Elige entre ${R.MIN_H} y ${R.MAX_H} horas`);
      renderHours(await R.load());
      return;
    }
    // lastNotified a 0: con el nuevo plazo se vuelve a contar desde lo último que apuntaste
    await R.update({ horas: h, lastNotified: 0 });
    if (NATIVE) await scheduleNative();
    renderReminder();
  }
  $('#reminder-hours').addEventListener('change', (ev) => setHours(ev.target.value));
  $('#reminder-hours').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); ev.target.blur(); } });
  $('#reminder-presets').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-h]');
    if (b) { $('#reminder-hours').value = b.dataset.h; setHours(b.dataset.h); }
  });

  $('#reminder-test-later').addEventListener('click', async () => {
    await Nativo.aviso.probar({ segundos: 60, titulo: 'Mi aventura', texto: 'Prueba con la app cerrada: el recordatorio funciona.' });
    $('#reminder-status').textContent = 'Cierra la app (o bloquea el móvil): el aviso de prueba llegará en 1 minuto.';
  });

  async function renderDiagnosticsNative() {
    const s = await R.load();
    const st = await Nativo.aviso.estado().catch(() => ({}));
    const info = await fetch('apk-version.json').then((r) => r.json()).catch(() => ({}));
    const rows = [
      ['Notificaciones', st.notificaciones ? 'permitidas' : 'bloqueadas', !!st.notificaciones],
      ['Alarmas exactas', st.exactas ? 'permitidas' : 'no permitidas', !!st.exactas],
      ['Ahorro de batería', st.bateria ? 'sin restricciones' : 'puede retrasar el aviso', st.bateria ? true : null],
      ['Próximo aviso', st.siguiente ? fmtStamp(st.siguiente) : 'ninguno', s.enabled ? !!st.siguiente : null],
      ['Última vez que apuntaste', fmtStamp(s.lastActivity), null],
      ['Versión de la app', info.build ? `1.${info.build} (${info.date})` : '—', null],
      ['Móvil', `${st.fabricante || '?'} · Android API ${st.android || '?'}`, null],
    ];
    $('#reminder-diag').innerHTML = rows.map(([k, v, ok]) => `<dt>${esc(k)}</dt><dd class="${ok === true ? 'ok' : ok === false ? 'bad' : ''}">${esc(v)}</dd>`).join('');
  }

  async function renderReminder(override) {
    if (NATIVE) return renderReminderNative(override && REMINDER_MSG[override]);
    const s = await R.load();
    $('#reminder-toggle').checked = !!s.enabled;
    $('#reminder-test').hidden = !s.enabled;
    renderHours(s);
    let state = override || 'off';
    if (!override && s.enabled) {
      state = !('Notification' in window) ? 'unsupported'
        : Notification.permission !== 'granted' ? 'blocked'
        : await registerPeriodic(await getReg());
    }
    $('#reminder-status').textContent = REMINDER_MSG[state];
  }

  $('#reminder-toggle').addEventListener('change', async (ev) => {
    if (NATIVE) {
      const s = await R.load();
      await R.update(ev.target.checked
        ? { enabled: true, lastActivity: s.lastActivity || Date.now() }
        : { enabled: false });
      if (ev.target.checked) await nativePermission();
      await scheduleNative();
      renderReminder();
      return;
    }
    if (!ev.target.checked) {
      await R.update({ enabled: false });
      try { await (await getReg())?.periodicSync?.unregister(R.TAG); } catch (e) { /* nada que quitar */ }
      renderReminder();
      return;
    }
    if (!('Notification' in window) || !(await getReg())) {
      ev.target.checked = false;
      renderReminder('unsupported');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') {
      await R.update({ enabled: false });
      renderReminder('blocked');
      return;
    }
    const s = await R.load();
    await R.update({ enabled: true, lastActivity: s.lastActivity || Date.now(), lastNotified: 0 });
    renderReminder();
  });

  // Pide al service worker que muestre el aviso de prueba y explica qué ha pasado
  function askWorker(reg) {
    return new Promise((resolve) => {
      const done = (r) => { navigator.serviceWorker.removeEventListener('message', onMsg); clearTimeout(t); resolve(r); };
      const onMsg = (ev) => { if (ev.data?.type === 'mi-aventura:probado') done(ev.data); };
      const t = setTimeout(() => done(null), 4000);
      navigator.serviceWorker.addEventListener('message', onMsg);
      reg.active.postMessage({ type: 'mi-aventura:probar' });
    });
  }

  $('#reminder-test').addEventListener('click', async () => {
    const out = $('#reminder-status');
    if (NATIVE) {
      await Nativo.aviso.probar({ segundos: 0, titulo: 'Mi aventura', texto: `Prueba: así te avisaré cuando pasen ${R.describe(R.hoursOf(await R.load()))} sin apuntar nada.` });
      out.textContent = 'Aviso enviado. Si no lo ves, abre «Diagnóstico» y revisa lo que salga en rojo.';
      renderDiagnostics();
      return;
    }
    if (!('Notification' in window) || Notification.permission !== 'granted') { renderReminder(); return; }
    const reg = await getReg();
    if (!reg?.active) { out.textContent = 'La parte de la app que envía avisos no está activa. Cierra la app del todo y vuelve a abrirla.'; return; }
    out.textContent = 'Enviando aviso de prueba…';
    const r = await askWorker(reg);
    if (r?.ok) {
      out.textContent = 'Aviso enviado. Si no lo ves, Android lo está bloqueando: Ajustes → Aplicaciones → Mi aventura (o Chrome) → Notificaciones.';
    } else if (r) {
      out.textContent = `El aviso ha fallado: ${r.error}`;
    } else {
      // Sin respuesta: el móvil sigue con un service worker antiguo. Se fuerza la actualización
      // y el aviso de prueba se muestra directamente desde la página.
      reg.update().catch(() => {});
      try {
        await reg.showNotification('Mi aventura', { body: `Prueba: así te avisaré cuando pasen ${R.describe(R.hoursOf(await R.load()))} sin apuntar nada.`, tag: R.TAG, icon: 'icons/icon-192.png' });
        out.textContent = 'El móvil tenía una versión antigua de la app en segundo plano (por eso no avisaba). Ya se está actualizando: cierra la app del todo y vuelve a abrirla.';
      } catch (e) {
        out.textContent = `El aviso ha fallado: ${e.message || e}`;
      }
    }
    renderDiagnostics();
  });

  // Estado detallado, para saber qué falla si el aviso no llega
  const fmtStamp = (t) => {
    if (!t) return 'nunca';
    const d = new Date(t);
    return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  async function renderDiagnostics() {
    if (NATIVE) return renderDiagnosticsNative();
    const box = $('#reminder-diag');
    const s = await R.load();
    const reg = await getReg();
    const rows = [];
    const perm = 'Notification' in window ? Notification.permission : 'unsupported';
    rows.push(['Notificaciones', { granted: 'permitidas', denied: 'bloqueadas', default: 'sin decidir', unsupported: 'no disponibles' }[perm], perm === 'granted']);
    const installed = matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: minimal-ui)').matches;
    rows.push(['Abierta como app instalada', installed ? 'sí' : 'no, estás en el navegador', installed]);
    let bg = ['no disponible en este navegador', false];
    if (reg && 'periodicSync' in reg) {
      let p = 'prompt';
      try { p = (await navigator.permissions.query({ name: 'periodic-background-sync' })).state; } catch (e) { /* sin API */ }
      const tags = await reg.periodicSync.getTags().catch(() => []);
      bg = tags.includes(R.TAG) ? ['programada', true] : p === 'granted' ? ['permitida pero sin programar', false] : ['Chrome no la permite (¿app sin instalar?)', false];
    }
    rows.push(['Comprobación en segundo plano', ...bg]);
    const ver = (await caches.keys().catch(() => [])).filter((k) => k.startsWith('mi-aventura-'));
    const okVer = ver.includes('mi-aventura-' + APP_VERSION);
    rows.push(['Versión en segundo plano', ver.length ? `${ver.join(', ').replace(/mi-aventura-/g, '')}${okVer ? '' : ` (debería ser ${APP_VERSION})`}` : 'ninguna', okVer]);
    rows.push(['Última vez que apuntaste', fmtStamp(s.lastActivity), null]);
    rows.push(['Última vez que Android la despertó', s.lastCheck ? `${fmtStamp(s.lastCheck)} · ${s.checks} en total` : 'nunca (desde esta versión)', s.lastCheck ? true : null]);
    rows.push(['Último aviso enviado', fmtStamp(s.lastNotified), null]);
    box.innerHTML = rows.map(([k, v, ok]) => `<dt>${esc(k)}</dt><dd class="${ok === true ? 'ok' : ok === false ? 'bad' : ''}">${esc(v)}</dd>`).join('');
  }
  $('#reminder-diag-wrap').addEventListener('toggle', (ev) => { if (ev.target.open) renderDiagnostics(); });

  /* ---------- «Tal día como hoy» por la mañana (app de Android, ver Recuerdos.java) ----------
   * Se manda al móvil la lista de días del próximo año en los que hay algo de otros años; él avisa
   * solo, con la app cerrada. Se renueva al abrir la app y cuando cambia algo.
   */
  const MEM_TIME = '10:00';
  function memoriesList() {
    const byDay = new Map();
    for (const k of allKeys()) {
      const md = k.slice(5);
      if (!byDay.has(md)) byDay.set(md, []);
      byDay.get(md).push(k);
    }
    const t = todayISO();
    const out = [];
    for (let i = 0; i < 366; i++) {
      const dia = addDays(t, i);
      const hits = (byDay.get(dia.slice(5)) || []).filter((k) => k.slice(0, 4) < dia.slice(0, 4)).reverse();
      if (!hits.length) continue;
      const texto = hits.slice(0, 5).map((k) => {
        const e = data.days[k];
        return `Hace ${plural(+dia.slice(0, 4) - +k.slice(0, 4), 'año', 'años')}: ${typeof e.trip === 'string' ? e.trip + ' · ' : ''}${[...entryText(e)].slice(0, 200).join('')}`;
      }).join('\n');
      out.push({ dia, ver: hits[0], texto });
    }
    return out;
  }

  // Devuelve { siguiente } o null si la app instalada todavía no sabe hacerlo
  async function scheduleMemories() {
    if (!NATIVE) return null;
    const [hora, minuto] = (prefs.memories?.time || MEM_TIME).split(':').map(Number);
    try {
      return await Nativo.aviso.programarRecuerdos(prefs.memories?.on ? { lista: memoriesList(), hora, minuto } : {});
    } catch (e) {
      return null;
    }
  }
  let memTimer = null;
  function scheduleMemoriesSoon() {
    if (!NATIVE || !prefs.memories?.on) return;
    clearTimeout(memTimer);
    memTimer = setTimeout(scheduleMemories, 1000);
  }

  async function renderMemories() {
    if (!NATIVE) return;
    const on = !!prefs.memories?.on;
    $('#memories-group').hidden = false;
    $('#memories-toggle').checked = on;
    $('#memories-time').value = prefs.memories?.time || MEM_TIME;
    $('#memories-time-row').hidden = !on;
    $('#memories-test').hidden = !on;
    const out = $('#memories-status');
    if (!on) { out.textContent = 'Los días en que otros años hiciste algo, te lo recordaré por la mañana.'; return; }
    const r = await scheduleMemories();
    const st = await Nativo.aviso.estado().catch(() => null);
    out.textContent = !r ? 'Para esto hay que instalar la última versión de la app: pulsa «Buscar actualizaciones» más abajo.'
      : st && !st.notificaciones ? 'Falta el permiso de notificaciones: actívalo en los ajustes de Android.'
      : r.siguiente ? `Activado. El próximo, el ${fmtWhen(r.siguiente)}.`
      : 'Activado. Aún no tienes recuerdos de otros años; empezará cuando los haya.';
  }
  function setMemories(patch) {
    prefs.memories = { on: false, time: MEM_TIME, ...prefs.memories, ...patch };
    savePrefs();
  }
  $('#memories-toggle').addEventListener('change', async (ev) => {
    setMemories({ on: ev.target.checked });
    if (ev.target.checked) await nativePermission(); else await scheduleMemories();
    renderMemories();
  });
  $('#memories-time').addEventListener('change', (ev) => {
    if (/^\d\d:\d\d$/.test(ev.target.value)) setMemories({ time: ev.target.value });
    renderMemories();
  });
  $('#memories-test').addEventListener('click', async () => {
    const r = memoriesList()[0];
    const last = allKeys().filter((k) => k <= todayISO()).pop();
    if (!r && !last) { toast('Todavía no hay ningún recuerdo'); return; }
    try {
      await Nativo.aviso.probarRecuerdo(r || { ver: last, texto: `Prueba, con lo último que apuntaste: ${entryText(data.days[last])}` });
      toast('Aviso enviado');
    } catch (e) { toast('Primero instala la última versión de la app'); }
  });

  // Tocado uno de esos avisos: enseñar ese día (lo que hubiera en el editor queda como borrador)
  function showMemory(day) {
    if (!data.days[day]) return;
    const st = editor.open && editorState();
    if (editor.open) { saveDraft(); editing.done = true; }
    $$('dialog[open]').forEach((d) => d.close());
    $('#searchbar').hidden = true;
    revealDay(day);
    if (st) { const { key } = editing; toast('Sin guardar: queda como borrador', 'Seguir', () => openEditor(key), 6000); }
  }

  /* ---------- tu año en imágenes (ver imagenes.js) ---------- */
  let shots = []; // [{ name, blob, url }]
  let shotsRun = 0;
  function clearShots() {
    shotsRun++;
    shots.forEach((s) => URL.revokeObjectURL(s.url));
    shots = [];
    $('#shots').innerHTML = '';
  }
  async function drawShots() {
    clearShots();
    const run = shotsRun;
    const box = $('#shots');
    const share = canShareFiles();
    const names = $('#shots-names').checked;
    $('#shots-share').hidden = !share;
    $('#shots-share').disabled = $('#shots-save').disabled = true;
    try {
      // Si ya se hicieron y no ha cambiado nada de ese resumen, salen las guardadas al momento
      const { laminas } = await window.MiAventuraImagenes.crear(shotData, {
        nombres: names,
        alDibujar: () => { if (run === shotsRun) box.innerHTML = '<p class="hint">Preparando las imágenes…</p>'; },
      });
      if (run !== shotsRun) return;
      const base = `mi-aventura-${shotData.global ? 'todo' : shotData.year}`;
      shots = laminas.map(({ id, blob }, i) => ({ name: `${base}-${i + 1}-${id}${names ? '' : '-sin-nombres'}.png`, blob, url: URL.createObjectURL(blob) }));
      box.innerHTML = shots.map((s, i) => `<figure><img src="${s.url}" alt="Imagen ${i + 1} de ${shots.length}" width="1080" height="1920">
        <div class="shot-actions"><button type="button" class="btn btn-ghost" data-shot-save="${i}">${icon('download')}Descargar</button>${share ? `<button type="button" class="btn btn-ghost" data-shot-share="${i}" aria-label="Compartir esta imagen" title="Compartir">${icon('share')}</button>` : ''}</div></figure>`).join('');
      $('#shots-save').textContent = `Descargar las ${shots.length}`;
      $('#shots-share').textContent = `Compartir las ${shots.length}`;
      $('#shots-share').disabled = $('#shots-save').disabled = false;
    } catch (e) {
      if (run === shotsRun) box.innerHTML = '<p class="hint">No se han podido crear las imágenes.</p>';
    }
  }
  function openShots() {
    if (!shotData || !window.MiAventuraImagenes) return;
    $('#shots-title').textContent = shotData.global ? 'Todos tus años en imágenes' : `Tu ${shotData.year} en imágenes`;
    $('#shots-names-row').hidden = !shotData.personas.length;
    $('#images').showModal();
    drawShots();
  }
  const canShareFiles = () => NATIVE || (matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files: [new File([''], 'a.png', { type: 'image/png' })] }));
  const toBase64 = (blob) => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result.split(',')[1]);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
  async function shareShots(list) {
    try {
      if (NATIVE) {
        const files = [];
        for (const s of list) files.push((await Nativo.fs.writeFile({ path: s.name, data: await toBase64(s.blob), directory: 'CACHE' })).uri);
        await Nativo.share.share({ files, dialogTitle: 'Compartir en…' });
      } else await navigator.share({ files: list.map((s) => new File([s.blob], s.name, { type: 'image/png' })) });
    } catch (e) {
      if (e?.name !== 'AbortError' && !/cancel/i.test(e?.message || '')) toast('No se han podido compartir las imágenes');
    }
  }
  // Guardar en el dispositivo: en la app de Android, a la galería (Galeria.java); en la web, a Descargas
  async function saveShots(list, btn) {
    btn.disabled = true;
    try {
      if (NATIVE) for (const s of list) await Nativo.aviso.guardarImagen({ nombre: s.name, datos: await toBase64(s.blob) });
      else for (const [i, s] of list.entries()) {
        if (i) await new Promise((r) => setTimeout(r, 300)); // seguidas, el navegador se salta alguna
        download(s.blob, s.name);
      }
      const n = list.length;
      toast(NATIVE ? `${n === 1 ? 'Guardada' : `Guardadas las ${n}`} en la galería, en «Mi aventura»` : n === 1 ? 'Imagen descargada' : `${n} imágenes descargadas`);
    } catch (e) {
      const old = e?.code === 'UNIMPLEMENTED' ? 'Primero instala la última versión de la app' : e?.code === 'ANTIGUO' ? 'Tu Android no lo permite: usa «Compartir»' : '';
      toast(old || 'No se han podido guardar las imágenes');
    }
    btn.disabled = false;
  }
  $('#shots').addEventListener('click', (ev) => {
    const save = ev.target.closest('[data-shot-save]');
    const share = ev.target.closest('[data-shot-share]');
    if (save) saveShots([shots[save.dataset.shotSave]], save);
    else if (share) shareShots([shots[share.dataset.shotShare]]);
  });
  $('#shots-save').addEventListener('click', (ev) => saveShots(shots, ev.currentTarget));
  $('#shots-share').addEventListener('click', () => shareShots(shots));
  $('#shots-names').addEventListener('change', drawShots);
  $('#images').addEventListener('close', () => { if (!$('#images').open) clearShots(); });

  /* ---------- tema ---------- */
  function applyTheme() {
    const t = prefs.theme || 'auto';
    if (t === 'auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = t;
    for (const b of $$('#theme-seg button')) b.classList.toggle('on', b.dataset.themeOpt === t);
  }

  /* ---------- eventos globales ---------- */
  document.addEventListener('click', (ev) => {
    const t = ev.target;
    const close = t.closest('[data-close]');
    if (close) {
      if (close.id === 'editor-cancel' && editing) editing.cancelled = true;
      close.closest('dialog').close();
      return;
    }
    const dr = t.closest('[data-draft]');
    if (dr) { openEditor(dr.dataset.draft); return; }
    const drop = t.closest('[data-draft-drop]');
    if (drop) { dropDraft(drop.dataset.draftDrop); return; }
    const tab = t.closest('.tab');
    if (tab) { setView(tab.dataset.view); return; }
    const act = t.closest('[data-action]');
    if (act) { runAction(act.dataset.action); return; }
    const wb = t.closest('[data-who]');
    if (wb && !wb.closest('dialog')) { setWho(wb.dataset.who); return; }
    const add = t.closest('[data-add]');
    if (add) { openEditor(add.dataset.add); return; }
    const edit = t.closest('[data-edit]');
    if (edit) { openEditor(edit.dataset.edit); return; }
    const rev = t.closest('[data-reveal]');
    if (rev) { revealDay(rev.dataset.reveal); return; }
    const cell = t.closest('[data-cell]');
    if (cell) {
      const k = cell.dataset.cell;
      if (cell.closest('#aside')) { data.days[k] ? revealDay(k) : openEditor(k); return; }
      peekDate = k;
      $$('#view-anio .yg-c.sel').forEach((c) => c.classList.remove('sel'));
      cell.classList.add('sel');
      $('#peek').innerHTML = peekHTML();
      if (matchMedia('(max-width: 720px)').matches) $('#peek').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      return;
    }
    const jump = t.closest('[data-jump]');
    if (jump) {
      const sec = $(`#m-${year}-${pad(jump.dataset.jump)}`);
      if (sec) {
        const head = $('.topbar').getBoundingClientRect().height;
        window.scrollTo({ top: sec.getBoundingClientRect().top + window.scrollY - head + 1, behavior: 'smooth' });
      }
      return;
    }
    const day = t.closest('.day[data-date]');
    if (day && day.closest('main')) { openEditor(day.dataset.date); return; }
    const opt = t.closest('[data-theme-opt]');
    if (opt) { prefs.theme = opt.dataset.themeOpt; savePrefs(); applyTheme(); }
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && ev.target.matches?.('.day[data-date]')) openEditor(ev.target.dataset.date);
    if (document.querySelector('dialog[open]') || ev.target.matches?.('input, textarea, [contenteditable]')) return;
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.key === 'n' || ev.key === 'N') { ev.preventDefault(); openToday(); }
    if (ev.key === '/') { ev.preventDefault(); toggleSearch(true); }
  });

  // Cerrar diálogos al pulsar fuera
  for (const d of $$('dialog')) {
    d.addEventListener('click', (ev) => {
      if (ev.target !== d) return;
      const r = d.getBoundingClientRect();
      if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) d.close();
    });
    // El aviso que estuviera dentro sigue a la vista al cerrar la ventana
    d.addEventListener('close', () => { const el = $('#toast'); if (d.contains(el)) document.body.append(el); });
  }

  function runAction(a) {
    if (a === 'import-docx') openImport('docx');
    else if (a === 'import-paste') openImport('paste');
    else if (a === 'import-json') openImport('json');
    else if (a === 'export-json') exportJSON();
    else if (a === 'send-json') sendBackup();
    else if (a === 'images') openShots();
    else if (a === 'export-text') {
      $('#menu').close();
      $('#text-out').value = toText();
      $('#textview').showModal();
    }
  }

  function openToday() {
    const t = todayISO();
    openEditor(t, { newPlan: !!data.days[t] });
  }

  function toggleSearch(force) {
    const bar = $('#searchbar');
    const open = force ?? bar.hidden;
    bar.hidden = !open;
    $('#search-toggle').setAttribute('aria-expanded', String(open));
    if (open) {
      if (view !== 'diario') { view = 'diario'; }
      $('#search').focus();
    } else {
      query = '';
      who = null;
      filters.clear();
      $('#search').value = '';
      $$('#filters .chip').forEach((c) => c.classList.remove('on'));
    }
    render();
    if (!open) scrollToToday(false);
  }

  $('#fab').addEventListener('click', openToday);
  $('#today-btn').addEventListener('click', () => scrollToToday(true));
  $('#menu-btn').addEventListener('click', () => { renderSync(); renderReminder(); renderMemories(); renderVersion(); $('#menu').showModal(); });
  $('#search-toggle').addEventListener('click', () => toggleSearch());
  $('#search').addEventListener('input', (ev) => {
    query = ev.target.value;
    render();
    window.scrollTo({ top: 0 });
  });
  $('#search').addEventListener('keydown', (ev) => { if (ev.key === 'Escape') toggleSearch(false); });
  $('#filters').addEventListener('click', (ev) => {
    const c = ev.target.closest('.chip');
    if (!c) return;
    if (c.id === 'who-chip') { setWho(null); return; }
    const f = c.dataset.filter;
    if (filters.has(f)) filters.delete(f); else filters.add(f);
    c.classList.toggle('on', filters.has(f));
    render();
    window.scrollTo({ top: 0 });
  });
  $('#year-prev').addEventListener('click', () => {
    if (global) global = false; else year--;
    peekDate = null;
    render();
    window.scrollTo({ top: 0 });
  });
  $('#year-next').addEventListener('click', () => {
    if (view === 'resumen' && year >= yearRange()[1]) global = true;
    else year++;
    peekDate = null;
    render();
    window.scrollTo({ top: 0 });
    if (view === 'diario') scrollToToday(false);
  });
  $('#text-copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('#text-out').value); toast('Copiado'); }
    catch (e) { $('#text-out').select(); document.execCommand('copy'); toast('Copiado'); }
  });
  $('#text-download').addEventListener('click', () => {
    saveFile(`mi-aventura-${todayISO()}.txt`, $('#text-out').value, 'text/plain;charset=utf-8')
      .catch(() => toast('No se ha podido guardar el archivo'));
  });

  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; spy(); });
  }, { passive: true });

  // Altura de la cabecera para las cabeceras de mes pegajosas
  const setHead = () => document.documentElement.style.setProperty('--head-h', $('.topbar').getBoundingClientRect().height + 'px');
  if (window.ResizeObserver) new ResizeObserver(setHead).observe($('.topbar'));
  setHead();

  // Si la app queda abierta y cambia el día
  let lastToday = todayISO();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && todayISO() !== lastToday) { lastToday = todayISO(); render(); }
  });

  /* ---------- sincronización (ver sync.js) ---------- */
  const Sync = window.MiAventuraSync;

  // Llega una versión fusionada de otro dispositivo
  function applyRemote(merged) {
    cleanDays(merged.days);
    data.days = merged.days;
    data.deleted = merged.deleted;
    lastSaved = snapshot();
    persist();
    render();
    // Lo último apuntado en cualquier dispositivo cuenta para el recordatorio
    const last = Math.max(0, ...Object.values(data.days).map((e) => e.u || 0));
    R.load().then(async (s) => {
      if (last > (s.lastActivity || 0)) {
        await R.update({ lastActivity: last });
        if (NATIVE) scheduleNative();
      }
    }).catch(() => {});
  }

  // Ventana de la contraseña. Devuelve la contraseña escrita, o null si se cancela.
  function askPass({ mode, error }) {
    const dlg = $('#sync-pass');
    const input = $('#sync-pass-input');
    const err = $('#sync-pass-error');
    const nueva = mode === 'confirm-new';
    $('#sync-pass-title').textContent = nueva ? 'Repite la contraseña' : 'Tu contraseña de sincronización';
    $('#sync-pass-help').textContent = nueva
      ? 'No hay ningún dispositivo con esa contraseña, así que se creará tu copia cifrada. Repítela para evitar erratas y apúntala en un sitio seguro: si la olvidas, nadie puede recuperar lo guardado en el servidor (lo de tus dispositivos sí se mantiene).'
      : 'Escribe la contraseña de sincronización. Si es la primera vez, invéntala (al menos 8 caracteres); en tus otros dispositivos, usa la misma.';
    input.value = '';
    input.type = 'password';
    $('#sync-pass-show').checked = false;
    err.textContent = error || '';
    err.hidden = !error;
    return new Promise((resolve) => {
      const form = $('#sync-pass-form');
      const cancels = $$('[data-close]', dlg);
      // Se responde una sola vez: al continuar, al cancelar o al cerrarse la ventana de otro modo
      const finish = (value) => {
        form.removeEventListener('submit', onSubmit);
        dlg.removeEventListener('close', onClose);
        cancels.forEach((b) => b.removeEventListener('click', onCancel));
        if (dlg.open) dlg.close();
        resolve(value);
      };
      const onSubmit = (ev) => {
        ev.preventDefault();
        if (!nueva && input.value.length < 8) {
          err.textContent = 'Usa al menos 8 caracteres.';
          err.hidden = false;
          return;
        }
        finish(input.value);
      };
      const onCancel = () => finish(null);
      const onClose = () => finish(null);
      form.addEventListener('submit', onSubmit);
      dlg.addEventListener('close', onClose);
      cancels.forEach((b) => b.addEventListener('click', onCancel));
      dlg.showModal();
      input.focus();
    });
  }
  $('#sync-pass-show').addEventListener('change', (ev) => { $('#sync-pass-input').type = ev.target.checked ? 'text' : 'password'; });

  const ago = (t) => {
    const min = Math.round((Date.now() - t) / 60000);
    if (min < 1) return 'ahora mismo';
    if (min < 60) return `hace ${min} min`;
    const h = Math.round(min / 60);
    if (h < 24) return `hace ${h} h`;
    return `el ${fmtStamp(t)}`;
  };

  function renderSync() {
    const st = Sync.getStatus();
    const el = $('#sync-state');
    const [cls, text] = !st.enabled && st.state !== 'syncing' ? ['', 'Desactivada: tus recuerdos solo están en este dispositivo.']
      : st.state === 'syncing' ? ['busy', 'Sincronizando…']
      : st.state === 'needs-pass' ? ['bad', `Hace falta la contraseña: ${st.error}`]
      : st.state === 'error' ? ['bad', `${st.error} Se reintentará sola.`]
      : ['ok', `Sincronizado ${st.lastSync ? ago(st.lastSync) : ''}${st.pending ? ' · cambios pendientes' : ''}`];
    el.className = 'sync-state ' + cls;
    el.textContent = text;
    $('#sync-connect').hidden = st.enabled && st.state !== 'needs-pass';
    $('#sync-connect').textContent = st.state === 'needs-pass' ? 'Escribir la contraseña' : 'Activar sincronización';
    $('#sync-now').hidden = !st.enabled || st.state === 'needs-pass';
    $('#sync-off').hidden = !st.enabled;
    $('#sync-server').value = st.server;
    updateBackupInfo();
  }

  $('#sync-connect').addEventListener('click', async () => {
    try {
      if (Sync.getStatus().state === 'needs-pass') await Sync.disconnect();
      await Sync.connect(askPass);
      toast('Sincronización activada');
    } catch (e) {
      if (e.message !== 'Conexión cancelada') toast(e.message);
    }
    renderSync();
  });
  $('#sync-now').addEventListener('click', () => Sync.syncNow());
  $('#sync-off').addEventListener('click', async () => {
    await Sync.disconnect();
    toast('Este dispositivo ya no se sincroniza (tus recuerdos siguen aquí)');
  });
  $('#sync-server-save').addEventListener('click', () => {
    Sync.setServer($('#sync-server').value);
    renderSync();
    toast('Dirección del servidor guardada');
  });

  /* ---------- app de Android: arranque ---------- */

  // Botón «atrás» de Android: cierra lo que haya abierto antes de salir de la app
  function closeTop() {
    const open = $$('dialog[open]');
    if (open.length) { open[open.length - 1].close(); return true; }
    if (!$('#searchbar').hidden) { toggleSearch(false); return true; }
    if (view !== 'diario') { setView('diario'); return true; }
    return false;
  }

  /* --- versiones nuevas (mismo sistema que Mi calendario) ---
   * Cada vez que se suben cambios, GitHub publica el APK, la app web (web.zip) y version.json.
   * · La web nueva se descarga sola y se usa en lugar de la del APK, sin instalar nada (ver
   *   android-app/nativo/Actualizar.java). También si ha cambiado la parte nativa: por eso la web
   *   tiene que funcionar siempre con los APK anteriores (desde el 1.10) y, si le falta algo nativo,
   *   avisar solo al usarlo.
   * · El APK nuevo queda como opcional: se dice una vez y se instala cuando se quiera desde el menú.
   * · Si una web descargada no llegó a arrancar, no se vuelve a aplicar sola.
   * · Un APK anterior a este sistema solo puede abrir el enlace de descarga (como antes).
   */
  const UPD_KEY = 'mi-aventura:apk-update';
  const apkUrl = (info) => `https://github.com/${info.repo}/releases/latest/download/${APK_NAME}`;
  const startedAt = Date.now();
  let buildInfo = null;

  // { build: APK instalado, web: versión de la web en uso, nativo, date, self: se actualiza desde dentro }
  async function getBuildInfo() {
    if (!NATIVE) return null;
    if (!buildInfo) {
      const file = await fetch('apk-version.json').then((r) => r.json()).catch(() => ({}));
      const v = await Nativo.aviso.version().catch(() => null); // los APK anteriores no lo tienen
      buildInfo = { ...file, web: file.build, ...(v ? { build: v.build, web: v.web, nativo: v.nativo, self: true } : {}) };
    }
    return buildInfo;
  }

  // { at: última comprobación, probada: última web aplicada, apk: { version, url, nativo } pendiente, dicho: su huella si ya se avisó }
  const readUpd = () => { try { return JSON.parse(localStorage.getItem(UPD_KEY)) || {}; } catch (e) { return {}; } };
  const saveUpd = (patch) => { try { localStorage.setItem(UPD_KEY, JSON.stringify({ ...readUpd(), ...patch })); } catch (e) { /* sin guardar */ } };
  const saveCheck = () => saveUpd({ at: Date.now() });
  const newApk = (info) => { const { apk } = readUpd(); return info?.self && apk?.url && apk.nativo !== info.nativo ? apk : null; };

  // ¿Hay versión nueva? null o { version, kind: 'web' | 'apk' | 'link', … }
  async function checkUpdate() {
    const info = await getBuildInfo();
    if (!info) return null;
    if (info.self) {
      const rel = await Nativo.aviso.buscarVersion();
      saveUpd({ at: Date.now(), apk: rel.nativo !== info.nativo && rel.build > info.build ? { version: rel.build, url: rel.apk, nativo: rel.nativo } : null });
      if (!(rel.build > Math.max(info.web || 0, info.build || 0))) return null;
      if (!rel.web) return { version: rel.build, kind: 'apk', url: rel.apk };
      return { version: rel.build, kind: 'web', rel, fallida: readUpd().probada === rel.build };
    }
    if (!info.repo) return null;
    const r = await fetch(`https://api.github.com/repos/${info.repo}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) throw new Error(`GitHub respondió ${r.status}`);
    const j = await r.json();
    saveCheck();
    const latest = parseInt(String(j.tag_name || '').replace(/\D/g, ''), 10);
    if (!(latest > info.build)) return null;
    return { version: latest, kind: 'link', url: apkUrl(info) };
  }

  // Web: la descarga y, con `now`, recarga la app con ella (si no, se usará al volver a abrirla)
  async function applyUpdate(u, now = false) {
    if (u.kind === 'web') {
      // El APK solo acepta una web hecha para su misma parte nativa: se le da la suya (ver arriba)
      await Nativo.aviso.bajarWeb({ build: u.rel.build, web: u.rel.web, nativo: (await getBuildInfo()).nativo });
      if (now) await useWeb(u);
      return;
    }
    if (u.kind === 'apk') return installApk(u.url);
    location.href = u.url;
  }

  // Recarga la app con la web descargada. Se apunta antes, para saber después si no llegó a arrancar
  function useWeb(u) {
    saveUpd({ probada: u.version });
    return Nativo.aviso.aplicarWeb({ build: u.version });
  }

  // Aviso que se va actualizando (progreso de la descarga) sin volver a animarse
  function progressToast(msg, ms) {
    const el = $('#toast');
    if (el.hidden || $('button', el)) { toast(msg, null, null, ms); return; }
    $('span', el).textContent = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, ms);
  }

  // Descarga el APK desde la app (con el progreso) y abre el instalador de Android
  async function installApk(url) {
    progressToast('Descargando la actualización… 0 %', 600000);
    const h = await Nativo.aviso.addListener('descarga', ({ pct }) => progressToast(`Descargando la actualización… ${pct} %`, 600000)).catch(() => null);
    try {
      await Nativo.aviso.instalarApk({ url });
      progressToast('Instalando… (cuando acabe, ábrela desde la notificación)', 10000);
    } catch (e) {
      $('#toast').hidden = true;
      throw e;
    } finally {
      h?.remove?.();
    }
  }

  // Al abrir la app (siempre) y al volver a ella (como mucho cada 10 min): buscar y descargar la versión nueva
  let updating = false;
  let shownAt = startedAt; // cuándo se ha entrado en la app
  let touchedAt = 0;
  for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, () => { touchedAt = Date.now(); }, { capture: true, passive: true });
  async function autoUpdate(opening) {
    if (updating) return;
    const since = Date.now() - (readUpd().at || 0);
    if (since >= 0 && since < (opening ? 60e3 : 10 * 60e3)) return;
    updating = true;
    try { await autoUpdateNow(); } finally { updating = false; }
  }

  async function autoUpdateNow() {
    const u = await checkUpdate();
    if (!u) {
      // Solo queda la parte de Android, que es opcional: decirlo una vez y dejarla en el menú
      const apk = newApk(await getBuildInfo());
      if (apk && readUpd().dicho !== apk.nativo && !$('dialog[open]')) {
        saveUpd({ dicho: apk.nativo });
        toast('Hay novedades para Android. Puedes instalarlas cuando quieras en ⋯ → Versión', null, null, 7000);
      }
      return;
    }
    if (u.fallida) return; // ya se probó y no arrancó: solo a mano, desde el menú
    const fail = (e) => toast(e?.message || String(e), null, null, 10000);
    if (u.kind !== 'web') {
      toast(`Hay una versión nueva de la app (1.${u.version})`, 'Actualizar', () => applyUpdate(u).catch(fail), 30000);
      return;
    }
    await applyUpdate(u); // descargada: si no se aplica ahora, se usará al volver a abrir la app
    const isBusy = () => !!$('dialog[open]') || document.activeElement?.matches?.('input, textarea, select, [contenteditable]') || document.visibilityState !== 'visible';
    const offer = () => toast(`Versión 1.${u.version} descargada`, 'Aplicar ahora', () => useWeb(u).catch(fail), 15000);
    // Se acaba de entrar (al abrirla, o al volver sin haber tocado nada aún) y no hay nada a medias:
    // recargar ya con la versión nueva, sin preguntar
    const fresh = Date.now() - startedAt < 30000 || (Date.now() - shownAt < 30000 && touchedAt < shownAt);
    if (fresh && !isBusy()) {
      toast(`Actualizando a la versión 1.${u.version}…`, null, null, 3000);
      // Si justo ahora te has puesto a escribir, no recargar: se perdería lo escrito
      setTimeout(() => { if (isBusy()) offer(); else useWeb(u).catch(fail); }, 1200);
    } else offer();
  }

  async function renderVersion() {
    $('#update-get').hidden = true;
    $('#update-hint').hidden = true;
    if (!NATIVE) {
      $('#update-state').textContent = `Versión ${APP_VERSION.slice(1)} (web)`;
      return;
    }
    const b = await getBuildInfo();
    const v = b?.web || b?.build;
    // Si la app web se actualizó sola, también la versión del APK instalado
    const apk = b?.self && b.web && b.web !== b.build ? ` · app instalada: 1.${b.build}` : '';
    $('#update-state').textContent = v ? `Versión 1.${v}${b.date ? ` (${b.date})` : ''}${apk}` : 'App de Android';
    if (b?.self) {
      $('#update-hint').textContent = 'Las novedades se ponen solas al abrir la app, sin instalar nada.';
      $('#update-hint').hidden = false;
      offerApk(newApk(b));
    }
  }

  // La parte de Android nueva, para instalarla cuando se quiera
  function offerApk(apk) {
    $('#update-get').hidden = !apk;
    if (!apk) return;
    $('#update-hint').textContent = 'La app está al día. Hay además novedades de la parte de Android (avisos, galería…): son opcionales y sí hay que instalarlas.';
    $('#update-get').onclick = () => installApk(apk.url).catch((e) => { $('#update-state').textContent = e?.message || String(e); });
  }

  $('#update-check').addEventListener('click', async () => {
    const out = $('#update-state');
    out.textContent = 'Buscando…';
    try {
      if (NATIVE) {
        const b = await getBuildInfo();
        const u = await checkUpdate();
        if (!u) {
          out.textContent = `Tienes la última versión (1.${b?.web || b?.build}).`;
          offerApk(newApk(b));
        } else if (u.kind === 'web') {
          out.textContent = `Actualizando a la versión 1.${u.version}…`;
          await applyUpdate(u, true);
        } else {
          out.textContent = `Hay una versión nueva: 1.${u.version}.`;
          $('#update-get').hidden = false;
          $('#update-get').onclick = () => applyUpdate(u).catch((e) => { out.textContent = e?.message || String(e); });
        }
        return;
      }
      // Web: el service worker comprueba si sw.js ha cambiado; si sí, se instala y se recarga la página
      const reg = await getReg();
      if (!reg) { location.reload(); return; }
      await reg.update();
      const w = reg.installing || reg.waiting;
      if (!w) { out.textContent = `Tienes la última versión (${APP_VERSION.slice(1)}).`; return; }
      out.textContent = 'Hay una versión nueva. Actualizando…';
      await new Promise((res) => {
        w.addEventListener('statechange', () => { if (w.state === 'activated') res(); });
        setTimeout(res, 8000);
      });
      location.reload();
    } catch (e) {
      out.textContent = 'No se ha podido comprobar. Revisa la conexión a internet.';
    }
  });

  function startNative() {
    // La app ha arrancado: si esta versión web es una descargada, se queda (si no llegara aquí,
    // la próxima vez que se abra la app se volvería sola a la versión que trae el APK)
    Nativo.aviso.webOk().catch(() => {});
    document.documentElement.classList.add('native');
    scheduleNative();
    if (prefs.memories?.on) scheduleMemories();
    // Abierta tocando el recordatorio: al editor de hoy (en frío lo guarda MainActivity; en caliente llega un evento)
    Nativo.aviso.addListener('abrirNuevo', () => { if (!editor.open) openToday(); });
    Nativo.aviso.addListener('abrirDia', ({ dia }) => showMemory(dia));
    Nativo.aviso.consumirAbrirNuevo().then((r) => {
      if (r?.dia) showMemory(r.dia);
      else if (r?.nuevo && !editor.open) openToday();
    }).catch(() => {});
    Nativo.app.addListener('backButton', () => { if (!closeTop()) Nativo.app.minimizeApp(); });
    Nativo.app.addListener('resume', () => {
      scheduleNative();
      scheduleMemoriesSoon();
      if ($('#menu').open) { renderReminder(); renderMemories(); if ($('#reminder-diag-wrap').open) renderDiagnostics(); }
      if (todayISO() !== lastToday) { lastToday = todayISO(); render(); }
    });
    // Versiones nuevas: al abrir y al volver a la app (como mucho cada 30 min)
    Nativo.aviso.addListener('instalacion', ({ error }) => error && toast(error, null, null, 10000));
    setTimeout(() => autoUpdate(true).catch(() => {}), 1500);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      shownAt = Date.now();
      autoUpdate().catch(() => {});
    });
  }

  // En la web servida desde GitHub Pages: enlace para descargar la app de Android
  (function apkLink() {
    const m = location.hostname.match(/^([\w-]+)\.github\.io$/);
    const repo = location.pathname.split('/').filter(Boolean)[0];
    if (NATIVE || !m || !repo) return;
    $('#apk-link').href = `https://github.com/${m[1]}/${repo}/releases/latest/download/${APK_NAME}`;
    $('#apk-group').hidden = false;
  })();

  /* ---------- arranque ---------- */
  applyTheme();
  history.scrollRestoration = 'manual'; // al recargarse, también se abre por hoy
  render();
  scrollToToday(false);
  Sync.onStatus(renderSync);
  Sync.init({ getLocal: () => ({ days: data.days, deleted: data.deleted }), applyRemote });

  if (NATIVE) {
    startNative();
  } else if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
    // Mensajes de nuestro service worker; los de otras apps del dominio se ignoran
    navigator.serviceWorker.addEventListener('message', (ev) => {
      if (ev.data?.type === 'mi-aventura:nuevo' && !editor.open) openToday();
    });
    // Mantener vivo el chequeo en segundo plano (p. ej. tras instalar la app)
    R.load().then(async (s) => { if (s.enabled) registerPeriodic(await getReg()); });
  }
  // Abierta desde el aviso: directamente al editor de hoy
  if (location.hash === '#nuevo') {
    history.replaceState(null, '', location.pathname + location.search);
    openToday();
  }
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
})();
