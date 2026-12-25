import { Platform } from 'react-native';

/**
 * Big attachments (recordings, full photos, files) stay on this device, in the browser's IndexedDB.
 * Notes only keep a key to them, so the synced account copy stays small.
 */
const DB = 'jotted-files';
const STORE = 'files';
const mem = new Map<string, Blob>();
const hasIdb = () => Platform.OS === 'web' && typeof indexedDB !== 'undefined';

let dbp: Promise<IDBDatabase> | null = null;
function db() {
  if (!dbp)
    dbp = new Promise((ok, fail) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => ok(r.result);
      r.onerror = () => fail(r.error);
    });
  return dbp;
}

function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return db().then(
    (d) =>
      new Promise<T>((ok, fail) => {
        const req = fn(d.transaction(STORE, mode).objectStore(STORE));
        req.onsuccess = () => ok(req.result);
        req.onerror = () => fail(req.error);
      })
  );
}

export async function putBlob(key: string, blob: Blob) {
  if (!hasIdb()) return void mem.set(key, blob);
  await run('readwrite', (s) => s.put(blob, key));
}

export async function getBlob(key: string): Promise<Blob | null> {
  if (!hasIdb()) return mem.get(key) ?? null;
  try {
    return ((await run('readonly', (s) => s.get(key))) as Blob | undefined) ?? null;
  } catch {
    return null;
  }
}

export async function delBlob(key: string) {
  if (!hasIdb()) return void mem.delete(key);
  await run('readwrite', (s) => s.delete(key)).catch(() => {});
}

export async function clearBlobs() {
  if (!hasIdb()) return void mem.clear();
  await run('readwrite', (s) => s.clear()).catch(() => {});
}

/** An object URL for a stored blob, cached for the session. */
const urls = new Map<string, string>();
export async function blobUrl(key: string) {
  const hit = urls.get(key);
  if (hit) return hit;
  const b = await getBlob(key);
  if (!b || typeof URL === 'undefined') return null;
  const u = URL.createObjectURL(b);
  urls.set(key, u);
  return u;
}

/** Store a picked file or a recording by its local address (the phone app copies the file instead). */
export async function putUri(key: string, uri: string) {
  const r = await fetch(uri);
  await putBlob(key, await r.blob());
}

export const hasFile = async (key: string) => !!(await getBlob(key));
