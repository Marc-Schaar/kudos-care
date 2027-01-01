import { isNativeApp } from '../../core/native/native';

export type FileShareResult = 'shared' | 'downloaded' | 'cancelled' | 'failed';

/** Öffnet das Teilen-Menü (iOS: „In Dateien sichern“), sonst lädt der Browser die Datei herunter. */
export async function shareFile(file: File): Promise<FileShareResult> {
  if (isNativeApp()) return shareFromApp(file);
  try {
    if (canShareFiles(file)) {
      await navigator.share({ files: [file], title: file.name });
      return 'shared';
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') return 'cancelled';
  }
  downloadFile(file);
  return 'downloaded';
}

/** Ohne Umweg in die Downloads. Die Store-App kennt das nicht, dort heißt es `shareFile()`. */
export function downloadFile(file: File): void {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** Ob sich diese Art Datei hier teilen lässt. Sonst heißt die Taste „speichern“. */
export const canShareFiles = (file: File): boolean =>
  isNativeApp() ||
  (typeof navigator.share === 'function' && !!navigator.canShare?.({ files: [file] }));

/**
 * In der Store-App kann die Webansicht unter Android weder Dateien teilen noch herunterladen. Dort
 * geht die Datei über den Zwischenspeicher der App ans Teilen-Menü des Telefons.
 */
async function shareFromApp(file: File): Promise<FileShareResult> {
  try {
    // Erst hier geladen: im Browser braucht das niemand.
    const [{ Directory, Filesystem }, { Share }] = await Promise.all([
      import('@capacitor/filesystem'),
      import('@capacitor/share'),
    ]);
    const { uri } = await Filesystem.writeFile({
      path: file.name,
      data: await base64(file),
      directory: Directory.Cache,
    });
    await Share.share({ title: file.name, files: [uri] });
    return 'shared';
  } catch (err) {
    return err instanceof Error && /cancel/i.test(err.message) ? 'cancelled' : 'failed';
  }
}

function base64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    // „data:image/jpeg;base64,…“: die Datei selbst steht hinter dem Komma.
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
