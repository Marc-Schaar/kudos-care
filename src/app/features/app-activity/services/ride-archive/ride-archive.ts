import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { DOCUMENT } from '@angular/common';
import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../../../environments/environment';
import { HealthKind } from '../../../../core/native/health';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/error-interceptor/error-interceptor';
import { NotificationService } from '../../../../shared/services/notification-service/notification-service';
import {
  RideCreated,
  StravaService,
} from '../../../../shared/services/strava-service/strava-service';
import { ScreenWake } from '../../../app-radcomputer/core/screen-wake';
import { ArchiveFile, openArchive } from '../../models/archive-files';
import { baseName, readNotes, RideNote } from '../../models/archive-notes';
import { isRide, scanRide } from '../../models/ride-scan';

export type ArchivePhase = 'empty' | 'reading' | 'ready' | 'bringing' | 'paused' | 'done';

/**
 * Warum es nicht weitergeht. `offline` geht von selbst weiter, sobald wieder Netz da ist. `health`:
 * die Gesundheitsdaten lassen sich gerade nicht lesen. Health Connect begrenzt das auf so und so
 * viel in einer Viertelstunde, und Strecken gibt es nur her, solange die App vorn ist.
 */
export type PauseReason = 'asked' | 'offline' | 'server' | 'signed-out' | 'health';

/** `here`: war schon da. `refused`: der Server wollte sie nicht, der Grund steht in `why`. */
export type RideState = 'new' | 'here' | 'brought' | 'refused';

export interface FoundRide {
  /** Aus dem Inhalt berechnet: dieselbe Datei ist immer dieselbe Fahrt. */
  id: string;
  file: string;
  start: Date;
  km: number;
  name: string;
  /** Name des Rads laut Archiv, leer ohne Angabe. */
  gear: string;
  /** Nur bei Fahrten aus den Gesundheitsdaten des Telefons. */
  health?: HealthOrigin;
  read(): Promise<Blob>;
}

export interface HealthOrigin {
  kind: HealthKind;
  /** App oder Uhr, die aufgezeichnet hat, leer wenn unbekannt. */
  recorder: string;
  /** Dauer samt Pausen: was in dieser Zeit schon aufgezeichnet wurde, ist dieselbe Fahrt. */
  seconds: number;
  /** Draußen gefahren, aber ohne Strecke abgelegt: dann gibt es keine Karte und kein Wetter. */
  unmapped: boolean;
}

/** Die Quelle lässt sich gerade nicht lesen, die Fahrt selbst ist in Ordnung. */
export class SourceBusy extends Error {}

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const CHECK_AT_ONCE = 500;
/** Zwei zugleich: mehr bringt wenig, der Server liest jede Datei erst einmal durch. */
const AT_ONCE = 2;
/** So nah beieinander ist es dieselbe Fahrt, nur aus zwei Dateien. Wie auf dem Server. */
const SAME_START_MS = 2 * 60_000;
const SAME_LENGTH = 0.05;
/** So oft zeigt sich beim Lesen, was neu gefunden ist. */
const SHOW_EVERY_MS = 150;
/** Der Server ist überlastet oder startet gerade neu. Das liegt nicht an der Datei. */
const SERVER_AWAY = [429, 502, 503, 504];

/**
 * Alte Fahrten mitbringen: liest Archive und viele Dateien auf einmal, sucht die Radfahrten
 * heraus und schickt sie einzeln hoch.
 *
 * Gelesen wird auf dem Gerät. Hochgeladen wird nur, was eine Radfahrt ist und noch fehlt; Läufe,
 * Schlaf und Fotos aus demselben Archiv sieht der Server nie. Der Dienst lebt so lange wie die
 * App: während die Fahrten kommen, kann man sich darin umsehen.
 */
@Injectable({ providedIn: 'root' })
export class RideArchive {
  private readonly http = inject(HttpClient);
  private readonly kudos = inject(StravaService);
  private readonly notifications = inject(NotificationService);
  private readonly wake = inject(ScreenWake);
  private readonly window = inject(DOCUMENT).defaultView;

  readonly phase = signal<ArchivePhase>('empty');
  readonly pause = signal<PauseReason>('asked');
  /** Woher die Fahrten kommen: aus Dateien (`null`) oder aus den Gesundheitsdaten. */
  readonly source = signal<HealthKind | null>(null);
  /** Nach Datum, die älteste zuerst. */
  readonly rides = signal<FoundRide[]>([]);
  readonly states = signal<ReadonlyMap<string, RideState>>(new Map());
  readonly refused = signal<ReadonlyMap<string, string>>(new Map());
  /** Dateien im Archiv, die eine Fahrt sein könnten, und wie viele davon gelesen sind. */
  readonly filesFound = signal(0);
  readonly filesRead = signal(0);
  /** Läufe, Wanderungen und was sonst keine Radfahrt war. */
  readonly otherSports = signal(0);
  /** Dateien, die sich nicht öffnen ließen. */
  readonly broken = signal(0);
  /** Solange jemand auf der Seite ist, braucht es am Ende keinen Hinweis. */
  readonly watched = signal(false);

  readonly total = computed(() => this.rides().length);
  readonly missing = computed(() => this.rides().filter((r) => this.stateOf(r) === 'new'));
  readonly here = computed(() => this.count('here'));
  readonly brought = computed(() => this.count('brought'));
  readonly km = computed(() => this.rides().reduce((sum, ride) => sum + ride.km, 0));

  /** Steigt mit jedem Anfang: wer noch an einem alten Archiv arbeitet, merkt es und hört auf. */
  private run = 0;
  private bikeOf: (ride: FoundRide) => number | null = () => null;

  constructor() {
    const goOn = (after: PauseReason[]) => {
      if (this.phase() === 'paused' && after.includes(this.pause())) void this.bring(this.bikeOf);
    };
    this.window?.addEventListener('online', () => goOn(['offline']));
    this.window?.document.addEventListener('visibilitychange', () => {
      if (this.window?.document.visibilityState === 'visible') goOn(['offline', 'health']);
    });
    this.window?.addEventListener('beforeunload', (event) => {
      if (this.phase() === 'bringing') event.preventDefault();
    });
    // Beim Abmelden bleibt nichts von einem zum nächsten Konto liegen.
    effect(() => {
      if (this.kudos.signedOut()) this.reset();
    });
  }

  stateOf(ride: FoundRide): RideState {
    return this.states().get(ride.id) ?? 'new';
  }

  reset(): void {
    this.run++;
    this.wake.keepAwake(false);
    this.phase.set('empty');
    this.source.set(null);
    this.rides.set([]);
    this.states.set(new Map());
    this.refused.set(new Map());
    for (const counter of [this.filesFound, this.filesRead, this.otherSports, this.broken]) {
      counter.set(0);
    }
  }

  /** Liest alles durch und fragt danach, was davon schon da ist. */
  async open(sources: File[]): Promise<void> {
    this.reset();
    const run = this.run;
    this.phase.set('reading');
    const notes = new Map<string, RideNote>();
    const found = new Map<string, FoundRide>();
    let shown = 0;

    await openArchive(sources, {
      stopped: () => run !== this.run,
      broken: () => this.broken.update((n) => n + 1),
      found: (count) => this.filesFound.update((n) => n + count),
      notes: async (file) => {
        for (const [name, note] of readNotes(await file.text())) notes.set(name, note);
      },
      ride: async (file) => {
        const ride = await this.look(file);
        if (run !== this.run) return;
        this.filesRead.update((n) => n + 1);
        if (!ride || found.has(ride.id)) return;
        found.set(ride.id, ride);
        if (performance.now() - shown < SHOW_EVERY_MS) return;
        shown = performance.now();
        this.rides.set(inOrder([...found.values()]));
      },
    });
    if (run !== this.run) return;

    this.rides.set(
      inOrder([...found.values()]).map((ride) => {
        const note = notes.get(baseName(ride.file));
        return note ? { ...ride, name: note.name || ride.name, gear: note.gear } : ride;
      }),
    );
    await this.findKnown(run);
    if (run === this.run) this.phase.set('ready');
  }

  /** Dasselbe für Fahrten aus den Gesundheitsdaten. Scheitert `list`, ist die Seite wieder leer. */
  async openHealth(source: HealthKind, list: () => Promise<FoundRide[]>): Promise<void> {
    this.reset();
    const run = this.run;
    this.source.set(source);
    this.phase.set('reading');
    try {
      const rides = await list();
      if (run !== this.run) return;
      this.rides.set(rides);
      await this.findKnown(run);
      if (run === this.run) this.phase.set('ready');
    } catch (err) {
      if (run === this.run) this.reset();
      throw err;
    }
  }

  /** Bringt alle mit, die noch fehlen. Nach einer Pause dort weiter, wo es aufhörte. */
  async bring(bikeOf: (ride: FoundRide) => number | null): Promise<void> {
    const run = ++this.run;
    this.bikeOf = bikeOf;
    this.phase.set('bringing');
    this.wake.keepAwake(true);
    const queue = [...this.missing()];
    const worker = async () => {
      for (let ride = queue.shift(); ride && run === this.run; ride = queue.shift()) {
        await this.send(ride, run);
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, worker));
    if (run !== this.run) return;

    this.wake.keepAwake(false);
    this.phase.set('done');
    this.kudos.fetchActivities().subscribe({ error: () => undefined });
    if (!this.watched()) {
      this.notifications.show($localize`${this.brought()}:count: Fahrten mitgebracht.`, 'success');
    }
  }

  halt(reason: PauseReason = 'asked'): void {
    this.run++;
    this.wake.keepAwake(false);
    this.pause.set(reason);
    this.phase.set('paused');
  }

  private count(state: RideState): number {
    return this.rides().filter((ride) => this.stateOf(ride) === state).length;
  }

  private mark(ids: string[], state: RideState): void {
    this.states.update((states) => new Map([...states, ...ids.map((id) => [id, state] as const)]));
  }

  private async look(file: ArchiveFile): Promise<FoundRide | null> {
    try {
      const blob = file.size > MAX_FILE_BYTES ? null : await file.read();
      if (!blob || blob.size > MAX_FILE_BYTES) {
        this.broken.update((n) => n + 1);
        return null;
      }
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const scan = scanRide(bytes);
      if (!scan) return null;
      if (!isRide(scan)) {
        this.otherSports.update((n) => n + 1);
        return null;
      }
      return {
        id: await idOf(bytes),
        file: file.name,
        start: scan.start,
        km: (scan.distance ?? 0) / 1000,
        name: scan.name,
        gear: '',
        read: file.read,
      };
    } catch {
      this.broken.update((n) => n + 1);
      return null;
    }
  }

  /** Scheitert das, ist nichts verloren: beim Hochladen erkennt der Server sie auch. */
  private async findKnown(run: number): Promise<void> {
    const rides = this.rides();
    for (let i = 0; i < rides.length; i += CHECK_AT_ONCE) {
      try {
        const { known } = await firstValueFrom(
          this.http.post<{ known: string[] }>(
            `${environment.apiUrl}/activities/import/check/`,
            {
              rides: rides.slice(i, i + CHECK_AT_ONCE).map((ride) => ({
                external_id: ride.id,
                start: ride.start.toISOString(),
                distance_m: ride.km > 0 ? Math.round(ride.km * 1000) : null,
                ...(ride.health && { elapsed_s: ride.health.seconds }),
              })),
            },
            { context: quiet() },
          ),
        );
        if (run !== this.run) return;
        this.mark(known, 'here');
      } catch {
        return;
      }
    }
  }

  private async send(ride: FoundRide, run: number): Promise<void> {
    try {
      const form = await importForm(ride, this.bikeOf(ride));
      form.append('bulk', 'true');
      await firstValueFrom(
        this.http.post<RideCreated>(`${environment.apiUrl}/activities/import/`, form, {
          context: quiet(),
        }),
      );
      this.mark([ride.id], 'brought');
    } catch (err) {
      if (run !== this.run) return;
      this.failed(ride, err);
    }
  }

  private failed(ride: FoundRide, err: unknown): void {
    const status = err instanceof HttpErrorResponse ? err.status : null;
    const body = err instanceof HttpErrorResponse ? (err.error as { error?: string } | null) : null;
    if (err instanceof SourceBusy) this.halt('health');
    else if (status === 409) this.mark([ride.id], 'here');
    else if (status === 0) this.halt('offline');
    else if (status !== null && SERVER_AWAY.includes(status)) this.halt('server');
    else if (status === 401 || status === 403) this.halt('signed-out');
    else {
      this.mark([ride.id], 'refused');
      const why = body?.error ?? $localize`Die Fahrt konnte nicht gespeichert werden.`;
      this.refused.update((all) => new Map([...all, [ride.id, why]]));
    }
  }
}

/** Was mit jeder Fahrt zum Server geht. Diese kommen nie zu Strava: dort sind sie meist schon. */
export async function importForm(ride: FoundRide, bike: number | null): Promise<FormData> {
  const form = new FormData();
  form.append('file', await ride.read(), baseName(ride.file).replace(/\.gz$/i, ''));
  form.append('source', ride.health?.kind ?? 'file');
  if (ride.health?.recorder) form.append('device_name', ride.health.recorder.slice(0, 120));
  form.append('upload_to_strava', 'false');
  form.append('external_id', ride.id);
  form.append('timezone', Intl.DateTimeFormat().resolvedOptions().timeZone);
  if (ride.name) form.append('name', ride.name.slice(0, 255));
  if (bike !== null) form.append('bike', String(bike));
  return form;
}

const quiet = () => new HttpContext().set(SKIP_ERROR_TOAST, true);

/** Nach Datum, und jede Fahrt nur einmal: Garmin legt manche doppelt ins Archiv. */
export function inOrder(rides: FoundRide[]): FoundRide[] {
  const sorted = rides.sort((a, b) => a.start.getTime() - b.start.getTime());
  return sorted.filter((ride, i) => {
    for (let j = i - 1; j >= 0; j--) {
      const gap = ride.start.getTime() - sorted[j].start.getTime();
      if (gap > SAME_START_MS) return true;
      const longer = Math.max(ride.km, sorted[j].km);
      if (longer < 0.1 || Math.abs(ride.km - sorted[j].km) / longer <= SAME_LENGTH) return false;
    }
    return true;
  });
}

/** UUID aus dem Inhalt (Version 8: eigene Berechnung). */
export async function idOf(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)).slice(0, 16);
  hash[6] = (hash[6] & 0x0f) | 0x80;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}
