import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

/**
 * Backups without an account: the whole app state as one JSON file the person keeps
 * (iCloud Drive, Files, Google Drive, email...). Restore reads it back on any phone.
 * Shared by the studio's apps; each passes its own app id so files can't be mixed up.
 */
type BackupFile<T> = { app: string; version: 1; savedAt: string; data: T };

export const stamp = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Save a backup. Resolves true once the share sheet / download was offered. */
export async function saveBackup<T>(app: string, data: T): Promise<boolean> {
  const body = JSON.stringify({ app, version: 1, savedAt: new Date().toISOString(), data } satisfies BackupFile<T>);
  return saveFile(`${app.toLowerCase()}-backup-${stamp()}.json`, body, 'application/json', 'public.json', `${app} backup`);
}

/** Hand a text file to the person: share sheet on phones (Save to Files, email...), a download on desktops. */
export async function saveFile(name: string, body: string, mime: string, uti: string, title: string): Promise<boolean> {

  if (Platform.OS === 'web') {
    const blob = new Blob([body], { type: mime });
    const file = typeof window.File === 'function' ? new window.File([blob], name, { type: mime }) : null;
    // Phones: the share sheet has "Save to Files". Desktops: a normal download.
    if (file && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title });
        return true;
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') return false;
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return true;
  }

  const f = new File(Paths.cache, name);
  if (f.exists) f.delete();
  f.create();
  await f.write(body);
  if (!(await Sharing.isAvailableAsync())) return false;
  await Sharing.shareAsync(f.uri, { mimeType: mime, UTI: uti, dialogTitle: title });
  return true;
}

export type RestoreResult<T> = { ok: true; data: T; savedAt: string } | { ok: false; reason: 'cancelled' | 'wrong-app' | 'unreadable' };

/** Pick a backup file and read it. Doesn't change anything; the caller confirms and applies. */
export async function readBackup<T>(app: string): Promise<RestoreResult<T>> {
  const r = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'public.json', '*/*'], copyToCacheDirectory: true });
  if (r.canceled || !r.assets?.[0]) return { ok: false, reason: 'cancelled' };
  try {
    const a = r.assets[0];
    const text = Platform.OS === 'web' ? await (a.file ? a.file.text() : fetch(a.uri).then((x) => x.text())) : await new File(a.uri).text();
    const parsed = JSON.parse(text) as Partial<BackupFile<T>>;
    if (parsed.app !== app || parsed.version !== 1 || !parsed.data) return { ok: false, reason: 'wrong-app' };
    return { ok: true, data: parsed.data, savedAt: parsed.savedAt ?? '' };
  } catch {
    return { ok: false, reason: 'unreadable' };
  }
}

/** Let the person pick a text file (e.g. a CSV) and return its contents, or null if they cancel. */
export async function pickTextFile(types: string[]): Promise<string | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: [...types, '*/*'], copyToCacheDirectory: true });
  if (r.canceled || !r.assets?.[0]) return null;
  const a = r.assets[0];
  return Platform.OS === 'web' ? await (a.file ? a.file.text() : fetch(a.uri).then((x) => x.text())) : await new File(a.uri).text();
}
