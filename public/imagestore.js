// Imágenes en alta definición guardadas en este dispositivo (IndexedDB): el historial solo guarda una miniatura, así que
// la imagen grande se guarda aparte con un id. Si el navegador no deja guardar, la imagen se ve igual mientras siga abierta.
const DB = 'qlever-images';
const STORE = 'hd';
let dbPromise;

function open() {
  dbPromise ??= new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

async function run(mode, action) {
  const db = await open();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, mode);
      const req = action(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result ?? true);
      tx.onerror = () => resolve(null);
      tx.onabort = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export const putHd = (id, dataUrl) => run('readwrite', (store) => store.put(dataUrl, id));
export const getHd = async (id) => (id ? run('readonly', (store) => store.get(id)) : null);
export const deleteHd = (id) => run('readwrite', (store) => store.delete(id));
