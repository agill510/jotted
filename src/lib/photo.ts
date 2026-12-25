import * as DocumentPicker from 'expo-document-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

export type PhotoSource = 'library' | 'camera' | 'files';

/** Shrink to a 400px square-ish JPEG data URI so it stores small on the phone (and in browser storage). */
async function shrink(uri: string, w?: number, h?: number) {
  const ctx = ImageManipulator.manipulate(uri, { maxWidth: 1600, maxHeight: 1600 });
  if (w && h && w !== h) {
    // Centre-crop to a square (the photo shows in a circle).
    const s = Math.min(w, h);
    const scale = Math.min(1, 1600 / Math.max(w, h));
    ctx.crop({ originX: ((w - s) / 2) * scale, originY: ((h - s) / 2) * scale, width: s * scale, height: s * scale });
  }
  ctx.resize({ width: 400, height: 400 });
  const img = await ctx.renderAsync();
  const out = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.75, base64: true });
  return out.base64 ? `data:image/jpeg;base64,${out.base64}` : out.uri;
}

/**
 * Pick a profile photo. Returns a data URI, or null if cancelled or refused.
 * On the web the library picker is a file input, so the phone itself offers Photo Library, Take Photo and Choose File.
 */
export async function pickPhoto(src: PhotoSource): Promise<string | null> {
  if (src === 'files') {
    const r = await DocumentPicker.getDocumentAsync({ type: 'image/*', copyToCacheDirectory: true });
    if (r.canceled || !r.assets?.[0]) return null;
    return shrink(r.assets[0].uri);
  }
  if (src === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return null;
  }
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.9 };
  const r = src === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (r.canceled || !r.assets?.[0]) return null;
  const a = r.assets[0];
  return shrink(a.uri, a.width, a.height);
}
