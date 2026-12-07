// Acceso a IndexedDB: la base de datos que vive dentro del celular (no necesita internet).
const NOMBRE = 'ganaderia-la-argentina';
const VERSION = 1;
export const TIENDAS = ['animales', 'eventos', 'pajillas', 'fotos', 'config'];

let conexion = null;

function abrir() {
  if (!conexion) {
    conexion = new Promise((resolve, reject) => {
      const req = indexedDB.open(NOMBRE, VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const t of TIENDAS) {
          if (!db.objectStoreNames.contains(t)) db.createObjectStore(t, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('Cierre las otras ventanas de la app y vuelva a abrirla.'));
    });
  }
  return conexion;
}

function pedir(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function todos(tienda) {
  const db = await abrir();
  return pedir(db.transaction(tienda).objectStore(tienda).getAll());
}

export async function obtener(tienda, id) {
  const db = await abrir();
  return pedir(db.transaction(tienda).objectStore(tienda).get(id));
}

export async function poner(tienda, registros) {
  const lista = Array.isArray(registros) ? registros : [registros];
  if (!lista.length) return;
  const db = await abrir();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(tienda, 'readwrite');
    const os = tx.objectStore(tienda);
    for (const r of lista) os.put(r);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('No se pudo guardar (¿memoria llena?)'));
  });
}

export async function vaciar(tiendas = TIENDAS) {
  const db = await abrir();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(tiendas, 'readwrite');
    for (const t of tiendas) tx.objectStore(t).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
