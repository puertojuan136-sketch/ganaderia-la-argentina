// Estado en memoria + guardado en el equipo + cola de cambios para la nube + respaldos.
import * as db from './db.js';
import { hoy } from './fechas.js';

export const S = {
  animales: new Map(),
  eventos: new Map(),
  pajillas: new Map(),
  config: null,
  porAnimal: new Map(), // animalId -> eventos ordenados por fecha
  version: 0,           // cambia con cada modificación (para recalcular)
  local: {},            // ajustes propios de este equipo (no se sincronizan)
};

export const CONFIG_INICIAL = {
  id: 'general',
  nombre: 'Ganadería La Argentina',
  fincas: [
    { id: 'tocaria', nombre: 'Tocaría', maternidad: false },
    { id: 'cafeto', nombre: 'El Cafeto', maternidad: false },
    { id: 'pueblo', nombre: 'El Pueblo', maternidad: true },
  ],
  diasGestacion: 291,     // Brahman: 291 días (ABBA); estudios en Colombia 291-294
  diasAntesParto: 45,     // cuántos días antes del parto pasar la vaca a la finca de maternidad
  edadDesteteMeses: 8,
  brucelosisMin: 3,
  brucelosisMax: 8,
  aftosaMeses: 6,
  diasPalpar: 35,         // días después del servicio para palpar
  diasVaciaAlerta: 150,   // días abierta antes de alertar
  edadServicioMeses: 18,  // edad a la que una novilla pasa a "novilla de vientre"
};

export function uid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
}

const marca = () => new Date().toISOString();

function sellar(r) {
  r.id ||= uid();
  r.creado ||= marca();
  r.actualizado = marca();
  S.version++;
  return r;
}

const vivos = lista => new Map(lista.filter(r => !r.borrado).map(r => [r.id, r]));

/* ---------- avisos de cambios (para sincronizar y respaldar) ---------- */
const oyentes = new Set();
export const alCambiar = fn => oyentes.add(fn);
function avisar() { oyentes.forEach(fn => { try { fn(); } catch (e) { console.error(e); } }); }

/* ---------- cola de cambios por subir ---------- */
async function encolar(tienda, registros) {
  const lista = Array.isArray(registros) ? registros : [registros];
  await db.poner('cola', lista.map(r => ({ id: `${tienda}:${r.id}`, tienda, rid: r.id })));
  avisar();
}

/** Pone en la cola todo lo que hay en este equipo (al conectarlo a la nube por primera vez). */
export async function encolarTodo() {
  for (const t of db.DATOS) {
    const regs = await db.todos(t);
    if (regs.length) await db.poner('cola', regs.map(r => ({ id: `${t}:${r.id}`, tienda: t, rid: r.id })));
  }
  avisar();
}

/** Guarda registros que llegaron de la nube (no vuelven a la cola). */
export async function aplicarRemotos(tienda, lote) {
  await db.poner(tienda, lote);
}

/* ---------- ajustes de este equipo ---------- */
export const meta = (k, def = null) => (k in S.local ? S.local[k] : def);
export async function guardarMeta(k, v) {
  S.local[k] = v;
  await db.poner('meta', { id: k, v });
}

export async function cargar() {
  const [a, e, p, c, m] = await Promise.all([
    db.todos('animales'), db.todos('eventos'), db.todos('pajillas'), db.obtener('config', 'general'), db.todos('meta'),
  ]);
  S.animales = vivos(a);
  S.eventos = vivos(e);
  S.pajillas = vivos(p);
  S.config = { ...structuredClone(CONFIG_INICIAL), ...(c || {}) };
  S.local = Object.fromEntries(m.map(x => [x.id, x.v]));
  indexar();
}

export function indexar() {
  S.porAnimal = new Map();
  for (const ev of S.eventos.values()) {
    if (!S.porAnimal.has(ev.animalId)) S.porAnimal.set(ev.animalId, []);
    S.porAnimal.get(ev.animalId).push(ev);
  }
  for (const l of S.porAnimal.values()) {
    l.sort((x, y) => x.fecha.localeCompare(y.fecha) || (x.creado || '').localeCompare(y.creado || ''));
  }
  S.version++;
}

/* ---------- Animales ---------- */
export async function guardarAnimal(a) {
  sellar(a);
  S.animales.set(a.id, a);
  await db.poner('animales', a);
  await encolar('animales', a);
  return a;
}

export async function guardarAnimales(lista) {
  lista.forEach(a => { sellar(a); S.animales.set(a.id, a); });
  await db.poner('animales', lista);
  await encolar('animales', lista);
}

export async function borrarAnimal(id) {
  const a = S.animales.get(id);
  if (!a) return;
  const evs = [...S.eventos.values()].filter(e => e.animalId === id).map(e => sellar({ ...e, borrado: true }));
  evs.forEach(e => S.eventos.delete(e.id));
  await db.poner('eventos', evs);
  await encolar('eventos', evs);
  const fotos = (await db.todos('fotos'))
    .filter(f => f.animalId === id && !f.borrado)
    .map(f => sellar({ id: f.id, animalId: id, creado: f.creado, borrado: true }));
  await db.poner('fotos', fotos);
  await encolar('fotos', fotos);
  S.animales.delete(id);
  const t = sellar({ ...a, miniatura: null, borrado: true });
  await db.poner('animales', t);
  await encolar('animales', t);
  indexar();
}

/* ---------- Eventos (vacunas, partos, traslados...) ---------- */
export async function guardarEventos(lista) {
  lista.forEach(e => { sellar(e); S.eventos.set(e.id, e); });
  await db.poner('eventos', lista);
  await encolar('eventos', lista);
  indexar();
  return lista;
}

export const guardarEvento = async e => (await guardarEventos([e]))[0];

export async function borrarEvento(id) {
  const e = S.eventos.get(id);
  if (!e) return;
  S.eventos.delete(id);
  const t = sellar({ ...e, borrado: true });
  await db.poner('eventos', t);
  await encolar('eventos', t);
  indexar();
}

/* ---------- Pajillas (toros de IATF) ---------- */
export async function guardarPajilla(p) {
  sellar(p);
  S.pajillas.set(p.id, p);
  await db.poner('pajillas', p);
  await encolar('pajillas', p);
  return p;
}

export async function borrarPajilla(id) {
  const p = S.pajillas.get(id);
  if (!p) return;
  S.pajillas.delete(id);
  const t = sellar({ ...p, borrado: true });
  await db.poner('pajillas', t);
  await encolar('pajillas', t);
}

/* ---------- Configuración (compartida entre equipos) ---------- */
export async function guardarConfig(c) {
  c.id = 'general';
  sellar(c);
  S.config = c;
  await db.poner('config', c);
  await encolar('config', c);
}

/* ---------- Fotos ---------- */
async function cargarImagen(file) {
  if (globalThis.createImageBitmap) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* usar <img> */ }
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo leer la imagen'));
    img.src = URL.createObjectURL(file);
  });
}

function redimensionar(img, max, calidad, comoTexto) {
  const w = img.width, hgt = img.height;
  const k = Math.min(1, max / Math.max(w, hgt));
  const c = document.createElement('canvas');
  c.width = Math.round(w * k);
  c.height = Math.round(hgt * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  if (comoTexto) return Promise.resolve(c.toDataURL('image/jpeg', calidad));
  return new Promise(res => c.toBlob(res, 'image/jpeg', calidad));
}

export async function agregarFoto(animalId, file) {
  const img = await cargarImagen(file);
  const blob = await redimensionar(img, 1280, 0.78, false);
  const mini = await redimensionar(img, 240, 0.7, true);
  img.close?.();
  const f = sellar({ animalId, blob, mini, fecha: hoy() });
  await db.poner('fotos', f);
  await encolar('fotos', f);
  const a = S.animales.get(animalId);
  if (a) { a.fotoId = f.id; a.miniatura = mini; await guardarAnimal(a); }
  return f;
}

/** Fotos del animal. Las que llegaron de la nube sin la imagen grande traen solo la miniatura. */
export async function fotosDe(animalId) {
  return (await db.todos('fotos'))
    .filter(f => f.animalId === animalId && !f.borrado && (f.blob || f.mini))
    .sort((x, y) => (y.creado || '').localeCompare(x.creado || ''));
}

/** Guarda la imagen grande de una foto que se descargó de la nube. */
export async function ponerImagenFoto(id, blob) {
  const f = await db.obtener('fotos', id);
  if (f && !f.borrado) await db.poner('fotos', { ...f, blob });
}

export async function hacerPrincipal(foto) {
  const a = S.animales.get(foto.animalId);
  if (!a) return;
  a.fotoId = foto.id;
  a.miniatura = foto.mini;
  await guardarAnimal(a);
}

export async function borrarFoto(foto) {
  const t = sellar({ id: foto.id, animalId: foto.animalId, creado: foto.creado, borrado: true });
  await db.poner('fotos', t);
  await encolar('fotos', t);
  const a = S.animales.get(foto.animalId);
  if (a && a.fotoId === foto.id) {
    const resto = await fotosDe(a.id);
    a.fotoId = resto[0]?.id || null;
    a.miniatura = resto[0]?.mini || null;
    await guardarAnimal(a);
  }
}

/* ---------- Respaldo ---------- */
const FORMATO = 'ganaderia-la-argentina';

export function blobATexto(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

/**
 * modo 'completo': fotos con la imagen dentro del archivo.
 * modo 'metadatos': fotos sin la imagen (las imágenes se guardan aparte, como en la carpeta del computador).
 * modo 'sinFotos': sin fotos.
 */
export async function exportar(modo = 'completo') {
  const [animales, eventos, pajillas, fotos, config] = await Promise.all(db.DATOS.map(t => db.todos(t)));
  let fotosOut = [];
  if (modo === 'completo') {
    for (const f of fotos) {
      const { blob, ...resto } = f;
      fotosOut.push(blob ? { ...resto, datos: await blobATexto(blob) } : resto);
    }
  } else if (modo === 'metadatos') {
    fotosOut = fotos.map(({ blob, ...resto }) => resto);
  }
  return { formato: FORMATO, version: 1, exportado: marca(), modo, animales, eventos, pajillas, fotos: fotosOut, config };
}

/** Une un respaldo con lo que hay en este equipo: gana el registro modificado más recientemente. */
export async function importar(obj) {
  if (obj?.formato !== FORMATO) throw new Error('Este archivo no es un respaldo de esta app.');
  const res = { nuevos: 0, actualizados: 0, iguales: 0 };
  for (const t of db.DATOS) {
    const entrantes = Array.isArray(obj[t]) ? obj[t] : [];
    if (!entrantes.length) continue;
    const locales = new Map((await db.todos(t)).map(r => [r.id, r]));
    const lote = [];
    for (const r of entrantes) {
      if (!r || !r.id) continue;
      const l = locales.get(r.id);
      if (l && (l.actualizado || '') >= (r.actualizado || '')) {
        // mismo registro: si aquí falta la imagen de la foto y el respaldo la trae, se completa
        if (t === 'fotos' && !l.blob && (r.blob || r.datos)) {
          await db.poner('fotos', { ...l, blob: r.blob || await (await fetch(r.datos)).blob() });
        }
        res.iguales++;
        continue;
      }
      let rec = r;
      if (t === 'fotos' && r.datos) {
        const { datos, ...resto } = r;
        rec = { ...resto, blob: await (await fetch(datos)).blob() };
      } else if (t === 'fotos' && !r.blob && l?.blob) {
        rec = { ...r, blob: l.blob };
      }
      lote.push(rec);
      if (t !== 'config') l ? res.actualizados++ : res.nuevos++;
    }
    await db.poner(t, lote);
    if (lote.length) await encolar(t, lote);
  }
  await cargar();
  return res;
}

export async function borrarTodo() {
  await db.vaciar();
  await cargar();
}

export async function borrarEjemplo() {
  for (const a of [...S.animales.values()].filter(a => a.ejemplo)) await borrarAnimal(a.id);
  for (const p of [...S.pajillas.values()].filter(p => p.ejemplo)) await borrarPajilla(p.id);
}
