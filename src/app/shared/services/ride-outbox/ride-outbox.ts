import { DOCUMENT } from '@angular/common';
import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/error-interceptor/error-interceptor';
import { RideCreated, StravaService } from '../strava-service/strava-service';
import { KeptRide, RideStore } from './ride-store';

/** Merkt sich, dass etwas in der Ablage liegt: ohne das öffnet die App sie gar nicht erst. */
const FLAG_KEY = 'kudos.keptRides';
/** Danach gilt das Netz als weg. Die UUID verhindert, dass ein zweiter Versuch etwas verdoppelt. */
const UPLOAD_PATIENCE_MS = 90_000;

/** Eine Fahrt, die seit dem Öffnen der App aus der Ablage ins Konto gewandert ist. */
export interface SentRide {
  id: string;
  name: string;
  /** `null`, wenn sie schon da war oder ein anderes Fenster sie hochgeladen hat. */
  ride: RideCreated | null;
}

/** Warum ein Upload nicht ging, und ob ein späterer Versuch helfen kann. */
export class UploadError extends Error {
  constructor(
    message: string,
    readonly reason: 'offline' | 'signed-out' | 'duplicate' | 'refused',
  ) {
    super(message);
  }
}

/**
 * Fertige Fahrten, die noch nicht im Konto sind: ohne Konto gefahren oder im Funkloch gespeichert.
 *
 * Sie liegen auf dem Gerät und gehen von selbst hoch, sobald jemand angemeldet und Netz da ist.
 * Liegt außerhalb des Radcomputers, damit das auch passiert, wenn man sich auf der Startseite
 * anmeldet und den Radcomputer nie wieder öffnet.
 */
@Injectable({ providedIn: 'root' })
export class RideOutbox {
  private readonly store = inject(RideStore);
  private readonly kudos = inject(StravaService);

  readonly kept = signal<readonly KeptRide[]>([]);
  readonly sent = signal<readonly SentRide[]>([]);
  readonly busy = signal(false);
  readonly count = computed(() => this.kept().length);

  private loading: Promise<void> | null = null;

  constructor() {
    if (this.flagged()) void this.reload();
    // Gerade angemeldet, oder die App ging angemeldet auf.
    effect(() => {
      if (this.kudos.user()) untracked(() => void this.flush());
    });
    inject(DOCUMENT).defaultView?.addEventListener('online', () => {
      if (this.kudos.user()) void this.flush();
    });
  }

  /** Nachsehen, ob ein zweites Fenster inzwischen etwas hochgeladen hat. */
  async refresh(): Promise<void> {
    if (!this.busy() && this.flagged()) await this.reload();
  }

  private reload(): Promise<void> {
    this.loading ??= this.read().finally(() => (this.loading = null));
    return this.loading;
  }

  /** Legt eine Fahrt auf dem Gerät ab. Wirft, wenn das Gerät sie nicht annimmt. */
  async keep(ride: KeptRide): Promise<void> {
    this.flag(true);
    await this.store.put(ride);
    this.kept.update((list) => [ride, ...list.filter((r) => r.id !== ride.id)]);
  }

  async discard(id: string): Promise<void> {
    await this.store.remove(id);
    this.drop(id);
  }

  file(ride: Pick<KeptRide, 'tcx' | 'fileName'>): File {
    return new File([ride.tcx], ride.fileName, { type: 'application/xml' });
  }

  /** Schickt eine Fahrt ins Konto. Wirft `UploadError`, der Text ist für die Anzeige gedacht. */
  async upload(ride: Pick<KeptRide, 'tcx' | 'fileName' | 'fields'>): Promise<RideCreated> {
    const form = new FormData();
    form.append('file', this.file(ride), ride.fileName);
    for (const [key, value] of ride.fields) form.append(key, value);
    try {
      return await firstValueFrom(
        this.kudos
          .importRide(form, new HttpContext().set(SKIP_ERROR_TOAST, true))
          .pipe(timeout(UPLOAD_PATIENCE_MS)),
      );
    } catch (err) {
      throw uploadError(err);
    }
  }

  /** Schickt alles hoch, was liegt. Beim ersten Netz- oder Anmeldefehler ist Schluss für jetzt. */
  async flush(): Promise<void> {
    if (this.busy() || !this.flagged()) return;
    this.busy.set(true);
    try {
      await this.reload();
      // Älteste zuerst, damit der Verschleiß in der Reihenfolge der Fahrten wächst.
      for (const ride of [...this.kept()].reverse()) {
        try {
          this.finish(ride, await this.upload(ride));
        } catch (err) {
          const reason = err instanceof UploadError ? err.reason : 'refused';
          if (reason === 'duplicate') this.finish(ride, null);
          else if (reason === 'refused') {
            await this.keep({ ...ride, problem: err instanceof Error ? err.message : '' });
          } else break;
        }
        if (this.sent().some((s) => s.id === ride.id)) await this.store.remove(ride.id);
      }
    } catch {
      // Die Ablage selbst klemmt: beim nächsten Öffnen noch einmal.
    } finally {
      this.busy.set(false);
      if (!this.kept().length) this.flag(false);
    }
  }

  private finish(ride: KeptRide, created: RideCreated | null): void {
    this.sent.update((list) => [
      { id: ride.id, name: created?.name || ride.name, ride: created },
      ...list,
    ]);
    this.kept.update((list) => list.filter((r) => r.id !== ride.id));
  }

  private async read(): Promise<void> {
    const before = this.kept();
    try {
      const rides = await this.store.all();
      this.kept.set(rides.sort((a, b) => b.startedAt - a.startedAt));
      // Lag eben noch hier und ist weg: dann hat ein anderes Fenster sie hochgeladen.
      const gone = before.filter((b) => !rides.some((r) => r.id === b.id));
      if (gone.length) {
        this.sent.update((list) => [
          ...gone.map(({ id, name }) => ({ id, name, ride: null })),
          ...list,
        ]);
      }
    } catch {
      // Ohne Speicher gibt es auch nichts aufzuheben.
    }
  }

  private drop(id: string): void {
    this.kept.update((list) => list.filter((r) => r.id !== id));
    if (!this.kept().length) this.flag(false);
  }

  private flagged(): boolean {
    try {
      return localStorage.getItem(FLAG_KEY) != null;
    } catch {
      return true;
    }
  }

  private flag(on: boolean): void {
    try {
      if (on) localStorage.setItem(FLAG_KEY, '1');
      else localStorage.removeItem(FLAG_KEY);
    } catch {
      // Ohne localStorage wird die Ablage eben jedes Mal geöffnet.
    }
  }
}

function uploadError(err: unknown): UploadError {
  if (!(err instanceof HttpErrorResponse) || err.status === 0 || err.status >= 502) {
    return new UploadError($localize`Keine Verbindung zu Kudos Care.`, 'offline');
  }
  const body = err.error as { error?: string; code?: string } | null;
  if (body?.code === 'duplicate_ride') {
    return new UploadError(
      $localize`Diese Fahrt ist schon in Kudos Care, etwa weil dein Gerät sie zu Strava geschickt hat.`,
      'duplicate',
    );
  }
  if (err.status === 401 || err.status === 403) {
    return new UploadError($localize`Bitte bei Kudos Care neu anmelden.`, 'signed-out');
  }
  return new UploadError(body?.error ?? $localize`Speichern fehlgeschlagen.`, 'refused');
}
