import { Capacitor } from '@capacitor/core';

const KNOWN = /\.(fit|gpx|tcx)$/i;

/** Adressen, unter denen iOS (`file:`) und Android (`content:`) eine geöffnete Datei reichen. */
export const isFileUrl = (url: string): boolean => /^(file|content):/i.test(url);

/**
 * Holt eine Datei, die jemand in einer anderen App mit Kudos Care geöffnet hat. Android nennt in der
 * Adresse oft nur eine Nummer, dann bekommt sie einen Namen nach ihrem Inhalt.
 */
export async function readOpenedFile(url: string): Promise<File> {
  const response = await fetch(Capacitor.convertFileSrc(url));
  if (!response.ok) throw new Error(`${response.status}`);
  const content = await response.blob();
  const name = decodeURIComponent(url).split('/').pop() ?? '';
  const file = new File([content], KNOWN.test(name) ? name : await nameByContent(content));
  void forgetCopy(url);
  return file;
}

async function nameByContent(content: Blob): Promise<string> {
  const head = new TextDecoder('latin1').decode(await content.slice(0, 2048).arrayBuffer());
  if (head.slice(8, 12) === '.FIT') return 'fahrt.fit';
  return /<trainingcenterdatabase/i.test(head) ? 'fahrt.tcx' : 'fahrt.gpx';
}

/** iOS legt für die App eine Kopie an und räumt sie nicht selbst weg. */
async function forgetCopy(url: string): Promise<void> {
  if (!/\/Inbox\//.test(url)) return;
  try {
    const { Filesystem } = await import('@capacitor/filesystem');
    await Filesystem.deleteFile({ path: url });
  } catch {
    // Bleibt sie liegen, kostet das nur Platz.
  }
}
