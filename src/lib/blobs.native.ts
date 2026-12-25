import { Directory, File, Paths } from 'expo-file-system';

/**
 * Big attachments (recordings, full photos, files) on the phone: real files in the app's documents folder,
 * so they survive restarts. Notes only keep a key to them, so the synced account copy stays small.
 * Same functions as the web version (blobs.ts), which uses IndexedDB.
 */
const dir = () => {
  const d = new Directory(Paths.document, 'jotted-files');
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return d;
};
const fileFor = (key: string) => new File(dir(), key.replace(/[^\w.-]/g, '_'));

/** Copy a local file (from the picker, camera or recorder) into storage. */
export async function putUri(key: string, uri: string) {
  const dest = fileFor(key);
  if (dest.exists) dest.delete();
  new File(uri).copy(dest);
}

/** Save raw bytes (only used if a caller has a Blob). */
export async function putBlob(key: string, blob: Blob) {
  const bytes = new Uint8Array(await new Response(blob).arrayBuffer());
  const dest = fileFor(key);
  if (dest.exists) dest.delete();
  dest.create();
  dest.write(bytes);
}

export async function getBlob(_key: string): Promise<Blob | null> {
  return null;
}

export const hasFile = async (key: string) => fileFor(key).exists;

export async function delBlob(key: string) {
  try {
    const f = fileFor(key);
    if (f.exists) f.delete();
  } catch {}
}

export async function clearBlobs() {
  try {
    const d = new Directory(Paths.document, 'jotted-files');
    if (d.exists) d.delete();
  } catch {}
}

/** A file:// address for a stored file, or null if it isn't on this phone. */
export async function blobUrl(key: string) {
  const f = fileFor(key);
  return f.exists ? f.uri : null;
}
