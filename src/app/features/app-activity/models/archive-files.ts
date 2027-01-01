import { readZip, unpack } from '../../../shared/utils/read-zip';

/**
 * Findet in Archiven und losen Dateien alles, was eine Fahrt sein könnte. Garmin packt Archive in
 * Archive, Strava packt jede Datei einzeln (`.fit.gz`): beides kommt hier ausgepackt heraus.
 */
export interface ArchiveFile {
  name: string;
  size: number;
  read(): Promise<Blob>;
}

export interface ArchiveVisitor {
  stopped(): boolean;
  /** So viele mögliche Fahrten kommen dazu. */
  found(count: number): void;
  ride(file: ArchiveFile): Promise<void>;
  /** Die Tabelle, die Strava beilegt. */
  notes(file: Blob): Promise<void>;
  broken(): void;
}

const ZIP = /\.zip$/i;
const RIDE = /\.(fit|gpx|tcx)(\.gz)?$/i;
const NOTES = /(^|\/)activities\.csv$/i;
/** Was macOS und Windows nebenbei mit einpacken. */
const LITTER = /(^|\/)(__MACOSX\/|\.)/;
/** Ein Archiv im Archiv reicht für alle bekannten; tiefer wird es nur bei einer Falle. */
const MAX_DEPTH = 3;

export async function openArchive(sources: File[], visit: ArchiveVisitor): Promise<void> {
  const files = sources.map((file) => ({
    name: file.name,
    size: file.size,
    read: async (): Promise<Blob> => file,
  }));
  await walk(files, visit, 0);
}

async function walk(all: ArchiveFile[], visit: ArchiveVisitor, depth: number): Promise<void> {
  const files = all.filter((file) => !LITTER.test(file.name));
  const rides = files.filter((file) => RIDE.test(file.name));
  visit.found(rides.length);

  for (const file of files) {
    if (visit.stopped()) return;
    try {
      if (NOTES.test(file.name)) await visit.notes(await file.read());
      else if (ZIP.test(file.name) && depth < MAX_DEPTH) {
        await walk(await readZip(await file.read()), visit, depth + 1);
      } else if (RIDE.test(file.name)) await visit.ride(unpacked(file));
    } catch {
      visit.broken();
    }
  }
}

function unpacked(file: ArchiveFile): ArchiveFile {
  if (!/\.gz$/i.test(file.name)) return file;
  return { ...file, read: async () => unpack(await file.read()) };
}
