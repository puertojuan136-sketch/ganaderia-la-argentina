// Respaldo automático en una carpeta del computador (Chrome o Edge en Windows).
// Si la carpeta elegida está dentro de Google Drive para computadoras, los respaldos
// suben solos a Google Drive.
//
// Estructura de la carpeta:
//   respaldo-AAAA-MM-DD.json   un archivo por día (se guardan los últimos 60)
//   fotos/<id>.jpg             las fotos, cada una una sola vez
import * as db from './db.js';
import { exportar, importar, meta, guardarMeta } from './datos.js';
import { hoy } from './fechas.js';

const DIAS_GUARDADOS = 60;

export const disponible = () => typeof window.showDirectoryPicker === 'function';

async function manija() {
  const m = await db.obtener('meta', 'carpetaRespaldo');
  return m?.v || null;
}

export async function estadoCarpeta() {
  if (!disponible()) return { disponible: false };
  const h = await manija();
  if (!h) return { disponible: true, conectada: false };
  let permiso = 'prompt';
  try { permiso = await h.queryPermission({ mode: 'readwrite' }); } catch { /* manija vencida */ }
  return { disponible: true, conectada: true, nombre: h.name, permiso, ultimo: meta('ultimoRespaldoCarpeta') };
}

/** Debe llamarse desde un toque del usuario. */
export async function elegirCarpeta() {
  const h = await window.showDirectoryPicker({ id: 'respaldos-ganaderia', mode: 'readwrite', startIn: 'documents' });
  await guardarMeta('carpetaRespaldo', h);
  await respaldarEnCarpeta();
  return h;
}

/** Debe llamarse desde un toque del usuario (Chrome pide confirmar el permiso al abrir de nuevo). */
export async function reactivar() {
  const h = await manija();
  if (!h) return false;
  const p = await h.requestPermission({ mode: 'readwrite' });
  if (p === 'granted') { await respaldarEnCarpeta(); return true; }
  return false;
}

async function existe(dir, nombre) {
  try { await dir.getFileHandle(nombre); return true; } catch { return false; }
}

async function escribir(dir, nombre, contenido) {
  const fh = await dir.getFileHandle(nombre, { create: true });
  const w = await fh.createWritable();
  await w.write(contenido);
  await w.close();
}

let ocupado = false;
/** Escribe el respaldo del día. Devuelve false si no hay carpeta o falta permiso. */
export async function respaldarEnCarpeta() {
  if (!disponible() || ocupado) return false;
  const h = await manija();
  if (!h || (await h.queryPermission({ mode: 'readwrite' })) !== 'granted') return false;
  ocupado = true;
  try {
    const datos = await exportar('metadatos');
    await escribir(h, `respaldo-${hoy()}.json`, JSON.stringify(datos));

    const dirFotos = await h.getDirectoryHandle('fotos', { create: true });
    for (const f of await db.todos('fotos')) {
      if (f.borrado || !f.blob) continue;
      const nombre = `${f.id}.jpg`;
      if (!(await existe(dirFotos, nombre))) await escribir(dirFotos, nombre, f.blob);
    }

    const respaldos = [];
    for await (const [nombre, entrada] of h.entries()) {
      if (entrada.kind === 'file' && /^respaldo-\d{4}-\d{2}-\d{2}\.json$/.test(nombre)) respaldos.push(nombre);
    }
    respaldos.sort();
    for (const viejo of respaldos.slice(0, Math.max(0, respaldos.length - DIAS_GUARDADOS))) await h.removeEntry(viejo);

    await guardarMeta('ultimoRespaldoCarpeta', new Date().toISOString());
    return true;
  } finally { ocupado = false; }
}

/** Restaura el respaldo más reciente de la carpeta (se une con lo que hay en este equipo). */
export async function restaurarDeCarpeta() {
  const h = await manija();
  if (!h || (await h.requestPermission({ mode: 'readwrite' })) !== 'granted') throw new Error('No hay permiso para leer la carpeta.');
  const respaldos = [];
  for await (const [nombre, entrada] of h.entries()) {
    if (entrada.kind === 'file' && /^respaldo-\d{4}-\d{2}-\d{2}\.json$/.test(nombre)) respaldos.push(nombre);
  }
  if (!respaldos.length) throw new Error('La carpeta no tiene respaldos.');
  respaldos.sort();
  const archivo = respaldos.at(-1);
  const obj = JSON.parse(await (await (await h.getFileHandle(archivo)).getFile()).text());
  let dirFotos = null;
  try { dirFotos = await h.getDirectoryHandle('fotos'); } catch { /* sin fotos */ }
  if (dirFotos && Array.isArray(obj.fotos)) {
    for (const f of obj.fotos) {
      if (f.borrado) continue;
      try { f.blob = await (await dirFotos.getFileHandle(`${f.id}.jpg`)).getFile(); } catch { /* falta la foto */ }
    }
  }
  const r = await importar(obj);
  return { ...r, archivo };
}

/* ---------- respaldar poco después de cada cambio ---------- */
let temporizador = null;
export function programar(segundos = 30) {
  if (!disponible() || meta('rol') !== 'principal') return;
  clearTimeout(temporizador);
  temporizador = setTimeout(() => respaldarEnCarpeta().catch(e => console.warn('Respaldo en carpeta:', e)), segundos * 1000);
}
