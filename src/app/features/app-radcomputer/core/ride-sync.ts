import { Injectable, inject, signal } from '@angular/core';

import { RideOutbox, UploadError } from '../../../shared/services/ride-outbox/ride-outbox';
import { KeptRide } from '../../../shared/services/ride-outbox/ride-store';
import { RideCreated, StravaService } from '../../../shared/services/strava-service/strava-service';
import { effectivePositions } from './positions';
import { PositionMark, RideRecorder } from './ride-recorder';
import { SettingsStore } from './settings-store';
import { RideProfileKey } from './ride-profiles';
import { store } from './storage';
import { RideSportType } from './strava';
import { buildTcx, tcxFileName } from './tcx';

export type ShareResult = 'shared' | 'downloaded' | 'cancelled' | 'empty';

/**
 * Was aus dem Speichern wurde: im Konto, oder fürs Erste nur auf diesem Gerät (`kept`), weil
 * niemand angemeldet ist oder das Netz fehlt.
 */
export type SaveResult =
  | { kind: 'saved'; ride: RideCreated }
  | { kind: 'kept'; id: string; why: 'guest' | 'offline' };

/** Die UUID der laufenden Fahrt, an ihrem Startzeitpunkt festgemacht. */
const RIDE_ID_KEY = 'radcomputer.rideId';

/**
 * Eingaben auf der Speichern-Seite. Liegt hier statt in der Seite, damit Titel und Tags
 * stehen bleiben, wenn man zwischendurch zur Fahrt zurückwischt.
 */
export interface UploadDraft {
  name: string;
  description: string;
  commute: boolean;
  trainer: boolean;
  hideFromHome: boolean;
  sportType: RideSportType;
  /** Selbst gewählt: dann überschreibt die Radwahl den Typ nicht mehr. */
  sportTypeChosen: boolean;
  /** Rad in Kudos Care, `null` = keins */
  bikeId: number | null;
  /** Zu Strava hochladen; `null` = noch nicht entschieden, Einstellung im Konto gilt. */
  uploadToStrava: boolean | null;
  /** Gewähltes Fahrtprofil (Pendeln, Training, …), `null` = keins. */
  profile: RideProfileKey | null;
  /** Die Beschreibung stammt vom Profil: sie folgt dann Profilwechsel und Endstand der Fahrt. */
  descriptionAuto: boolean;
}

export const emptyDraft = (bikeId: number | null = null): UploadDraft => ({
  name: '',
  description: '',
  commute: false,
  trainer: false,
  hideFromHome: false,
  sportType: 'Ride',
  sportTypeChosen: false,
  bikeId,
  uploadToStrava: null,
  profile: null,
  descriptionAuto: false,
});

/**
 * Speichern und Export der Fahrt.
 *
 * Gespeichert wird zuerst in Kudos Care (`activities/import/`), mit einer UUID je Fahrt:
 * geht die Antwort im Funkloch verloren und man tippt noch einmal, erkennt das Backend die
 * Fahrt wieder, statt sie doppelt anzulegen. Den Upload zu Strava macht danach das Backend
 * im Hintergrund — mit derselben UUID, sodass die Fahrt auch dort nur einmal ankommt und
 * beim Zurückmelden nicht verdoppelt wird.
 *
 * Ohne Konto oder ohne Netz kommt die Fahrt in die Ablage auf dem Gerät (`RideOutbox`) und geht
 * später von selbst ins Konto. Der Radcomputer ist sofort frei für die nächste.
 */
@Injectable({ providedIn: 'root' })
export class RideSync {
  private readonly ride = inject(RideRecorder);
  private readonly kudos = inject(StravaService);
  private readonly settings = inject(SettingsStore);
  private readonly outbox = inject(RideOutbox);

  readonly saving = signal(false);
  readonly draft = signal<UploadDraft>(emptyDraft());

  private buildFile(): { xml: string; name: string } | null {
    const { track, laps, stats } = this.ride.snapshot();
    const xml = buildTcx(track, laps, stats);
    return xml ? { xml, name: tcxFileName(track[0][0]) } : null;
  }

  /** Dieselbe UUID, solange es dieselbe Fahrt ist (gleicher Start). */
  rideId(): string {
    const startedAt = this.ride.stats().startedAt ?? 0;
    const saved = store.get<{ startedAt: number; id: string }>(RIDE_ID_KEY);
    if (saved && saved.startedAt === startedAt) return saved.id;
    const id = crypto.randomUUID();
    store.set(RIDE_ID_KEY, { startedAt, id });
    return id;
  }

  /**
   * Positionsmarken in Sekunden ab dem ersten Trackpunkt — derselbe Nullpunkt wie die
   * Zeitreihe, die das Backend aus der TCX-Datei liest. Vor dem ersten Umsitzen fuhr man die
   * Grundposition; die steht dann am Anfang, sonst bliebe der Beginn ohne Position.
   */
  private positionMarks(): { t: number; key: string; name: string }[] {
    const { track, positions } = this.ride.snapshot();
    if (!track.length || !positions?.length) return [];
    const start = track[0][0];
    const marks: PositionMark[] = [...positions];
    if (marks[0].t > start) {
      const base = effectivePositions(this.settings.value().aeroPositions)[0];
      marks.unshift({ t: start, key: base.key, name: base.name });
    }
    return marks.map((m) => ({
      t: Math.max(0, Math.round((m.t - start) / 100) / 10),
      key: m.key,
      name: m.name,
    }));
  }

  forgetRideId(): void {
    store.del(RIDE_ID_KEY);
  }

  async share(): Promise<ShareResult> {
    const file = this.buildFile();
    return file ? shareFile(this.outbox.file({ tcx: file.xml, fileName: file.name })) : 'empty';
  }

  /**
   * Speichert die Fahrt in Kudos Care und stößt, wenn gewünscht, den Upload zu Strava an. Ohne Konto
   * oder Netz bleibt sie auf dem Gerät. Wirft mit Klartext, wenn weder das eine noch das andere
   * ging, dann ist sie weiter die laufende Fahrt.
   */
  async save(name: string, draft: UploadDraft): Promise<SaveResult> {
    const file = this.buildFile();
    if (!file) throw new Error($localize`Noch nichts aufgezeichnet.`);
    const { stats } = this.ride.snapshot();
    const ride = {
      id: this.rideId(),
      name,
      startedAt: stats.startedAt ?? 0,
      distanceKm: stats.distanceM / 1000,
      movingMs: stats.movingMs,
      fields: this.fields(name, draft),
      fileName: file.name,
      tcx: file.xml,
      problem: '',
    };

    this.saving.set(true);
    try {
      let why: 'guest' | 'offline' = 'guest';
      if (!this.kudos.signedOut()) {
        try {
          return { kind: 'saved', ride: await this.outbox.upload(ride) };
        } catch (err) {
          if (!(err instanceof UploadError)) throw err;
          if (err.reason === 'duplicate' || err.reason === 'refused') throw err;
          if (err.reason === 'offline') why = 'offline';
        }
      }
      await this.keep(ride, why);
      return { kind: 'kept', id: ride.id, why };
    } finally {
      this.saving.set(false);
    }
  }

  private async keep(ride: KeptRide, why: 'guest' | 'offline'): Promise<void> {
    try {
      await this.outbox.keep(ride);
    } catch {
      throw new Error(
        why === 'offline'
          ? $localize`Keine Verbindung zu Kudos Care. Netz prüfen.`
          : $localize`Dieses Gerät gibt keinen Speicher frei. Sichere die Fahrt als Datei.`,
      );
    }
  }

  /** Alles für `activities/import/` außer der Datei. */
  private fields(name: string, draft: UploadDraft): [string, string][] {
    const fields: [string, string][] = [
      ['source', 'recorder'],
      ['external_id', this.rideId()],
      ['name', name],
      ['timezone', Intl.DateTimeFormat().resolvedOptions().timeZone],
    ];
    if (draft.bikeId != null) fields.push(['bike', String(draft.bikeId)]);
    if (draft.uploadToStrava != null) {
      fields.push(['upload_to_strava', String(draft.uploadToStrava)]);
    }
    if (draft.description.trim()) fields.push(['description', draft.description.trim()]);
    if (draft.commute) fields.push(['commute', 'true']);
    // Die Rolle zählt auch ohne den Tag: das Backend rechnet dann ohne Ort und Wetter.
    if (draft.trainer || this.ride.indoor()) {
      fields.push(['trainer', 'true'], ['indoor', this.settings.value().trainerMount]);
    }
    if (draft.hideFromHome) fields.push(['hide_from_home', 'true']);
    if (draft.sportType !== 'Ride') fields.push(['sport_type', draft.sportType]);
    const marks = this.positionMarks();
    if (marks.length) fields.push(['aero_positions', JSON.stringify(marks)]);
    return fields;
  }
}

/** Öffnet das Teilen-Menü (iOS: „In Dateien sichern“), sonst lädt der Browser die Datei herunter. */
export async function shareFile(file: File): Promise<Exclude<ShareResult, 'empty'>> {
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: file.name });
      return 'shared';
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') return 'cancelled';
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'downloaded';
}
