import { HttpContext } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/error-interceptor/error-interceptor';
import { RideCreated, StravaService } from '../../../shared/services/strava-service/strava-service';
import { effectivePositions } from './positions';
import { PositionMark, RideRecorder } from './ride-recorder';
import { SettingsStore } from './settings-store';
import { RideProfileKey } from './ride-profiles';
import { store } from './storage';
import { RideSportType } from './strava';
import { buildTcx, tcxFileName } from './tcx';

export type ShareResult = 'shared' | 'downloaded' | 'cancelled' | 'empty';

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
 */
@Injectable({ providedIn: 'root' })
export class RideSync {
  private readonly ride = inject(RideRecorder);
  private readonly kudos = inject(StravaService);
  private readonly settings = inject(SettingsStore);

  readonly saving = signal(false);
  readonly draft = signal<UploadDraft>(emptyDraft());

  private buildFile(): File | null {
    const { track, laps, stats } = this.ride.snapshot();
    const xml = buildTcx(track, laps, stats);
    return xml ? new File([xml], tcxFileName(track[0][0]), { type: 'application/xml' }) : null;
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

  /** Öffnet das Teilen-Menü (iOS: „In Dateien sichern“), sonst lädt der Browser die Datei herunter. */
  async share(): Promise<ShareResult> {
    const file = this.buildFile();
    if (!file) return 'empty';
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

  /**
   * Speichert die Fahrt in Kudos Care und stößt, wenn gewünscht, den Upload zu Strava an.
   * Wirft mit Klartext, wenn die Fahrt nicht gespeichert wurde — dann bleibt sie auf dem Gerät.
   */
  async save(name: string, draft: UploadDraft): Promise<RideCreated> {
    const file = this.buildFile();
    if (!file) throw new Error('Noch nichts aufgezeichnet.');

    const form = new FormData();
    form.append('file', file, file.name);
    form.append('source', 'recorder');
    form.append('external_id', this.rideId());
    form.append('name', name);
    form.append('timezone', Intl.DateTimeFormat().resolvedOptions().timeZone);
    if (draft.bikeId != null) form.append('bike', String(draft.bikeId));
    if (draft.uploadToStrava != null) form.append('upload_to_strava', String(draft.uploadToStrava));
    if (draft.description.trim()) form.append('description', draft.description.trim());
    if (draft.commute) form.append('commute', 'true');
    // Die Rolle zählt auch ohne den Tag: das Backend rechnet dann ohne Ort und Wetter.
    if (draft.trainer || this.ride.indoor()) {
      form.append('trainer', 'true');
      form.append('indoor', this.settings.value().trainerMount);
    }
    if (draft.hideFromHome) form.append('hide_from_home', 'true');
    if (draft.sportType !== 'Ride') form.append('sport_type', draft.sportType);
    const marks = this.positionMarks();
    if (marks.length) form.append('aero_positions', JSON.stringify(marks));

    this.saving.set(true);
    try {
      return await firstValueFrom(
        this.kudos.importRide(form, new HttpContext().set(SKIP_ERROR_TOAST, true)),
      );
    } catch (err) {
      throw new Error(saveError(err));
    } finally {
      this.saving.set(false);
    }
  }
}

function saveError(err: unknown): string {
  const e = err as { status?: number; error?: { error?: string; code?: string } };
  if (e?.status === 0) return 'Keine Verbindung zu Kudos Care. Netz prüfen.';
  if (e?.error?.code === 'duplicate_ride') {
    return 'Diese Fahrt ist schon in Kudos Care, etwa weil dein Gerät sie zu Strava geschickt hat.';
  }
  if (e?.status === 401 || e?.status === 403) return 'Bitte bei Kudos Care neu anmelden.';
  return e?.error?.error ?? 'Speichern fehlgeschlagen.';
}
