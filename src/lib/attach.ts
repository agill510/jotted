import * as DocumentPicker from 'expo-document-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Linking, Platform } from 'react-native';

import * as Sharing from 'expo-sharing';

import { blobUrl, hasFile, putBlob, putUri } from './blobs';
import { uid } from './dates';
import type { Attachment } from './types';

type Img = Extract<Attachment, { kind: 'image' }>;
type File_ = Extract<Attachment, { kind: 'file' }>;

/** Biggest file kept on the phone. */
export const MAX_FILE = 25 * 1024 * 1024;

async function jpeg(uri: string, max: number, q: number, base64 = true) {
  const ctx = ImageManipulator.manipulate(uri, { maxWidth: max, maxHeight: max });
  const img = await ctx.renderAsync();
  const out = await img.saveAsync({ format: SaveFormat.JPEG, compress: q, base64 });
  return { uri: out.base64 ? `data:image/jpeg;base64,${out.base64}` : out.uri, w: out.width, h: out.height };
}

/** One photo: a small thumbnail kept in the note, the full one (2048px) kept on this device. */
async function makeImage(uri: string): Promise<Img> {
  // The phone keeps the full photo as a file; the web keeps it as a data address it can turn into a blob.
  const full = await jpeg(uri, 2048, 0.85, Platform.OS === 'web');
  // Sharp enough for a half-width grid cell on a 3x screen; the full photo stays on the device.
  const thumb = await jpeg(full.uri, 520, 0.72);
  const key = 'img-' + uid();
  await putUri(key, full.uri);
  return { id: uid(), kind: 'image', createdAt: Date.now(), thumb: thumb.uri, blob: key, w: full.w, h: full.h };
}

/** Photos from the library or camera. On the web this is the phone's own picker (library, camera, files). */
export async function pickImages(camera = false): Promise<Img[]> {
  if (camera) {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return [];
  }
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsMultipleSelection: !camera, selectionLimit: 10, quality: 0.9 };
  const r = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (r.canceled || !r.assets?.length) return [];
  const out: Img[] = [];
  for (const a of r.assets) {
    try {
      out.push(await makeImage(a.uri));
    } catch {}
  }
  return out;
}

/** Any files (PDFs, docs, anything). Returns the attachments plus how many were too big. */
export async function pickFiles(): Promise<{ files: File_[]; tooBig: number }> {
  const r = await DocumentPicker.getDocumentAsync({ type: '*/*', multiple: true, copyToCacheDirectory: true });
  if (r.canceled || !r.assets?.length) return { files: [], tooBig: 0 };
  const files: File_[] = [];
  let tooBig = 0;
  for (const a of r.assets) {
    const size = a.size ?? a.file?.size ?? 0;
    if (size > MAX_FILE) {
      tooBig++;
      continue;
    }
    const key = 'file-' + uid();
    try {
      if (a.file) await putBlob(key, a.file);
      else await putUri(key, a.uri);
      files.push({ id: uid(), kind: 'file', createdAt: Date.now(), name: a.name, size, mime: a.mimeType ?? 'application/octet-stream', blob: key });
    } catch {}
  }
  return { files, tooBig };
}

/** "japan-guide.com/e/e5200.html" -> "https://japan-guide.com/e/e5200.html"; null if it isn't a link. */
export function normalizeUrl(raw: string) {
  const t = raw.trim();
  if (!t || /\s/.test(t)) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : 'https://' + t;
  try {
    const u = new URL(withScheme);
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** "https://www.japan-guide.com/e/e5200.html" -> { host: "japan-guide.com", path: "/e/e5200.html" } */
export function linkParts(url: string) {
  try {
    const u = new URL(url);
    return { host: u.hostname.replace(/^www\./, ''), path: (u.pathname + u.search).replace(/\/$/, '') };
  } catch {
    return { host: url, path: '' };
  }
}

/** A readable name from the address, used until a title is typed: "/best-ryokans-in-hakone" -> "Best ryokans in hakone". */
export function linkTitle(url: string) {
  const { host, path } = linkParts(url);
  const last = decodeURIComponent(path.split('/').filter(Boolean).pop() ?? '')
    .replace(/\.(html?|php|aspx?)$/i, '')
    .replace(/[-_+]+/g, ' ')
    .trim();
  if (!last || /^[\d\s]+$/.test(last) || last.length < 4) return host;
  return last.charAt(0).toUpperCase() + last.slice(1);
}

export const fileSize = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`);

/** "Report.final.pdf" -> "PDF" */
export const fileExt = (name: string) => (name.includes('.') ? name.split('.').pop()!.slice(0, 4).toUpperCase() : 'FILE');

/** Open a stored file in a new tab (PDFs and images preview; other types download). */
export async function openFile(a: File_ | Img) {
  const key = a.blob;
  if (!key) return false;
  const url = await blobUrl(key);
  if (!url) return false;
  if (Platform.OS === 'web') {
    const name = a.kind === 'file' ? a.name : 'photo.jpg';
    const viewable = a.kind === 'image' || /pdf|image|text|audio|video/.test(a.mime);
    const el = document.createElement('a');
    el.href = url;
    if (viewable) el.target = '_blank';
    else el.download = name;
    el.rel = 'noopener';
    document.body.appendChild(el);
    el.click();
    el.remove();
    return true;
  }
  // The phone opens the file in the share sheet, which previews it and offers Open in, Save to Files and so on.
  if (await Sharing.isAvailableAsync().catch(() => false)) {
    return Sharing.shareAsync(url, { mimeType: a.kind === 'file' ? a.mime : 'image/jpeg', dialogTitle: a.kind === 'file' ? a.name : 'Photo' }).then(() => true, () => false);
  }
  return Linking.openURL(url).then(() => true, () => false);
}

export const hasBlob = async (key?: string) => !!key && (await hasFile(key));
