// Sincronización con la nube (Firebase Firestore).
// Cada equipo sigue guardando todo localmente y funciona sin internet.
// Cuando hay señal: sube los cambios de la cola y baja los cambios de los otros equipos.
// Si un mismo registro cambió en dos equipos, queda la versión modificada más recientemente.
import CONFIG_ARCHIVO from './nube-config.js';
let CONFIG = CONFIG_ARCHIVO;
import * as db from './db.js';
import { S, cargar, aplicarRemotos, encolarTodo, meta, guardarMeta, ponerImagenFoto, blobATexto } from './datos.js';

const VERSION_SDK = '10.14.1';
const COLECCIONES = ['config', 'pajillas', 'animales', 'eventos', 'fotos'];
const MAX_FOTO = 950000; // tamaño máximo de una imagen (en texto) por documento

export const estado = {
  configurada: !!CONFIG,
  usuario: null,        // { email, nombre }
  sincronizando: false,
  pendientes: 0,
  ultima: null,         // fecha de la última sincronización correcta
  error: null,
  enLinea: navigator.onLine,
};

const oyentes = new Set();
export const alCambiarEstado = fn => oyentes.add(fn);
function avisar() { oyentes.forEach(fn => { try { fn(estado); } catch (e) { console.error(e); } }); }

let alRecibir = () => {};
/** Función que la app llama cuando llegan datos nuevos de otro equipo (para redibujar). */
export const alRecibirDatos = fn => (alRecibir = fn);

let fb = null;
let cargando = null;

const base = () => ['ganaderias', CONFIG.ganaderia || 'la-argentina'];

async function cargarFirebase() {
  if (fb) return fb;
  if (!cargando) {
    cargando = (async () => {
      const url = m => `https://www.gstatic.com/firebasejs/${VERSION_SDK}/firebase-${m}.js`;
      const [A0, A, F] = await Promise.all([import(url('app')), import(url('auth')), import(url('firestore'))]);
      const app = A0.initializeApp(CONFIG);
      const auth = A.getAuth(app);
      const fs = F.getFirestore(app);
      await auth.authStateReady();
      const ponerUsuario = u => { estado.usuario = u ? { email: u.email, nombre: u.displayName || u.email } : null; };
      ponerUsuario(auth.currentUser);
      A.onAuthStateChanged(auth, u => { ponerUsuario(u); avisar(); });
      fb = { auth, fs, A, F };
      return fb;
    })();
    cargando.catch(() => { cargando = null; });
  }
  return cargando;
}

export async function contarPendientes() {
  estado.pendientes = await db.contar('cola');
  avisar();
  return estado.pendientes;
}

/** Arranque: si este equipo ya estaba conectado, carga Firebase y sincroniza. */
export async function iniciar() {
  estado.ultima = meta('ultimaSinc');
  await contarPendientes();
  if (!CONFIG) return;
  window.addEventListener('online', () => { estado.enLinea = true; avisar(); sincronizar(); });
  window.addEventListener('offline', () => { estado.enLinea = false; avisar(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sincronizar(); });
  setInterval(() => { if (document.visibilityState === 'visible') sincronizar(); }, 5 * 60 * 1000);
  if (meta('nubeConectada') && navigator.onLine) {
    try { await cargarFirebase(); avisar(); sincronizar(); } catch (e) { estado.error = 'No se pudo cargar la nube: ' + e.message; avisar(); }
  }
}

/** Precarga Firebase (para que el botón de conectar abra la ventana de Google sin demora). */
export async function preparar() {
  if (!CONFIG || !navigator.onLine) return false;
  try { await cargarFirebase(); avisar(); return true; } catch { return false; }
}

/** Debe llamarse desde un toque del usuario. */
export async function conectar() {
  if (!CONFIG) throw new Error('La nube todavía no está configurada.');
  if (!navigator.onLine) throw new Error('Se necesita internet para conectar.');
  const { auth, A } = await cargarFirebase();
  const proveedor = new A.GoogleAuthProvider();
  proveedor.setCustomParameters({ prompt: 'select_account' });
  await A.signInWithPopup(auth, proveedor);
  if (!meta('nubeConectada')) {
    await encolarTodo(); // lo que ya había en este equipo también se sube
    await guardarMeta('nubeConectada', true);
  }
  await sincronizar();
}

export async function desconectar() {
  if (!fb) return;
  await fb.A.signOut(fb.auth);
  await guardarMeta('nubeConectada', false);
  avisar();
}

const limpio = r => JSON.parse(JSON.stringify(r)); // Firestore no acepta valores "undefined"

async function subir() {
  const { fs, F } = fb;
  const cola = await db.todos('cola');
  for (let i = 0; i < cola.length; i += 300) {
    const parte = cola.slice(i, i + 300);
    const lote = F.writeBatch(fs);
    const fotos = [];
    for (const item of parte) {
      const rec = await db.obtener(item.tienda, item.rid);
      if (!rec) continue;
      if (item.tienda === 'fotos') {
        const { blob, ...metaFoto } = rec;
        lote.set(F.doc(fs, ...base(), 'fotos', rec.id), { ...limpio(metaFoto), srv: F.serverTimestamp() });
        fotos.push(rec);
      } else {
        lote.set(F.doc(fs, ...base(), item.tienda, rec.id), { ...limpio(rec), srv: F.serverTimestamp() });
      }
    }
    // Las imágenes grandes van una por una, en documentos aparte
    for (const f of fotos) {
      const ref = F.doc(fs, ...base(), 'fotosDatos', f.id);
      if (f.borrado) { await F.deleteDoc(ref); continue; }
      if (!f.blob) continue;
      const datos = await blobATexto(f.blob);
      if (datos.length <= MAX_FOTO) await F.setDoc(ref, { id: f.id, datos, actualizado: f.actualizado });
    }
    await lote.commit();
    await db.quitar('cola', parte.map(x => x.id));
  }
}

async function bajar() {
  const { fs, F } = fb;
  const marcas = { ...(meta('marcasNube') || {}) };
  let cambios = 0;
  for (const t of COLECCIONES) {
    const desde = marcas[t] || 0;
    const q = F.query(F.collection(fs, ...base(), t), F.where('srv', '>', F.Timestamp.fromMillis(desde)), F.orderBy('srv'));
    const snap = await F.getDocs(q);
    if (snap.empty) continue;
    const locales = new Map((await db.todos(t)).map(r => [r.id, r]));
    const lote = [];
    let max = desde;
    for (const d of snap.docs) {
      const r = d.data();
      max = Math.max(max, r.srv?.toMillis?.() || 0);
      delete r.srv;
      const l = locales.get(r.id);
      if (l && (l.actualizado || '') >= (r.actualizado || '')) continue;
      if (t === 'fotos' && l?.blob && !r.borrado) r.blob = l.blob;
      lote.push(r);
    }
    if (lote.length) { await aplicarRemotos(t, lote); cambios += lote.length; }
    marcas[t] = max;
  }
  await guardarMeta('marcasNube', marcas);
  return cambios;
}

/** En el computador principal se bajan todas las imágenes grandes; en los celulares, solo al abrirlas. */
async function bajarImagenesFaltantes() {
  const faltan = (await db.todos('fotos')).filter(f => !f.borrado && !f.blob);
  for (const f of faltan) await descargarFoto(f.id);
}

export async function descargarFoto(id) {
  if (!CONFIG || !navigator.onLine) return null;
  try {
    const { fs, F, auth } = await cargarFirebase();
    if (!auth.currentUser) return null;
    const snap = await F.getDoc(F.doc(fs, ...base(), 'fotosDatos', id));
    if (!snap.exists()) return null;
    const blob = await (await fetch(snap.data().datos)).blob();
    await ponerImagenFoto(id, blob);
    return blob;
  } catch (e) { console.warn('No se pudo bajar la foto', e); return null; }
}

let otraVez = false;
export async function sincronizar() {
  if (!CONFIG || !navigator.onLine) return;
  if (estado.sincronizando) { otraVez = true; return; }
  estado.sincronizando = true;
  estado.error = null;
  avisar();
  try {
    await cargarFirebase();
    if (!fb.auth.currentUser) return;
    await subir();
    const cambios = await bajar();
    estado.ultima = new Date().toISOString();
    await guardarMeta('ultimaSinc', estado.ultima);
    if (cambios) { await cargar(); alRecibir(cambios); }
    if (meta('rol') === 'principal') await bajarImagenesFaltantes();
  } catch (e) {
    console.error(e);
    estado.error = traducir(e);
  } finally {
    estado.sincronizando = false;
    await contarPendientes();
    if (otraVez) { otraVez = false; setTimeout(sincronizar, 1000); }
  }
}

function traducir(e) {
  const c = e?.code || '';
  if (c.includes('permission-denied')) return 'Esta cuenta de Google no tiene permiso. Pida que agreguen su correo en las reglas de Firebase.';
  if (c.includes('unavailable') || c.includes('network')) return 'Sin conexión con la nube. Se intentará de nuevo.';
  if (c.includes('popup-closed') || c.includes('cancelled-popup')) return 'Se cerró la ventana de Google antes de terminar.';
  if (c.includes('popup-blocked')) return 'El navegador bloqueó la ventana de Google. Permita ventanas emergentes e intente de nuevo.';
  if (c.includes('unauthorized-domain')) return 'Falta autorizar este sitio en Firebase (Authentication → Configuración → Dominios autorizados).';
  return e?.message || 'Error desconocido';
}
export { traducir };

/* ---------- sincronizar poco después de cada cambio ---------- */
let temporizador = null;
export function programar(segundos = 20) {
  if (!CONFIG || !meta('nubeConectada')) return;
  clearTimeout(temporizador);
  temporizador = setTimeout(sincronizar, segundos * 1000);
}

/** Solo para pruebas automáticas: usa una nube simulada en vez de Firebase. */
export function _usarNubeDePrueba(simulada) { CONFIG = { ganaderia: 'prueba' }; fb = simulada; estado.configurada = true; }

export const estaConectada = () => !!(CONFIG && meta('nubeConectada'));
export { S };
