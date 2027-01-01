import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { DOCUMENT } from '@angular/common';
import { computed, inject, Injectable, Injector, signal, effect, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/error-interceptor/error-interceptor';
import {
  HEALTH,
  HEALTH_BUSY,
  HEALTH_NAME,
  HealthRide,
  HealthState,
} from '../../../../core/native/health';
import { isFullscreenRoute } from '../../../../shared/components/main-nav/main-nav';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { NotificationService } from '../../../../shared/services/notification-service/notification-service';
import { RideOutbox } from '../../../../shared/services/ride-outbox/ride-outbox';
import {
  RideCreated,
  StravaService,
} from '../../../../shared/services/strava-service/strava-service';
import { hasUnsavedRide } from '../../../app-radcomputer/core/unsaved-ride';
import { healthTcx, isWorthBringing, recorderName, withoutDoubles } from '../../models/health-ride';
import { FoundRide, idOf, importForm, RideArchive, SourceBusy } from '../ride-archive/ride-archive';

const STORAGE_KEY = 'kudos.health.v1';
const DAY_MS = 86_400_000;
/** So lange kann eine Fahrt unterwegs sein, bis ihre App sie ablegt. */
const LATE_MS = 30 * DAY_MS;
const LOOK_EVERY_MS = 10 * 60_000;
/** Ab so vielen rechnet der Server Verschleiß und Wetter für alle zusammen (`bulk`). */
const MANY = 6;
const REMEMBERED = 500;

/** Liegt auf dem Gerät, denn dort liegen auch die Fahrten und die Freigabe. */
interface HealthSettings {
  /** Konto, für das es gilt. Meldet sich hier jemand anders an, bekommt er diese Fahrten nicht. */
  account: number | null;
  bike: number | null;
  /** Seit wann neue Fahrten von selbst kommen (ms). */
  from: number;
  /** Was schon dran war. Löscht jemand so eine Fahrt, kommt sie nicht wieder. */
  seen: string[];
}

/** `waiting`: es ist gerade nicht dran, etwa weil im Radcomputer noch eine Fahrt liegt. */
export type LookResult = 'looked' | 'waiting' | 'failed';

export interface HealthLook {
  at: Date;
  brought: number;
}

/**
 * Fahrten aus Apple Health und Health Connect: alle auf einmal für „Alte Fahrten mitbringen“, und
 * danach die neuen von selbst, sobald die App aufgeht. Im Browser gibt es nichts davon (`kind`
 * ist dann `null`).
 */
@Injectable({ providedIn: 'root' })
export class HealthRides {
  private readonly health = inject(HEALTH);
  private readonly kudos = inject(StravaService);
  private readonly archive = inject(RideArchive);
  private readonly outbox = inject(RideOutbox);
  private readonly notifications = inject(NotificationService);
  private readonly nav = inject(NavigationService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);

  readonly kind = this.health?.kind ?? null;
  readonly name = this.kind ? HEALTH_NAME[this.kind] : '';

  readonly state = signal<HealthState | null>(null);
  /** Eine Fahrt, deren Strecke es gibt, die aber nicht freigegeben ist (nur Android). */
  readonly lockedRoute = signal<string | null>(null);
  readonly looking = signal(false);
  readonly lastLook = signal<HealthLook | null>(null);

  private readonly settings = signal(readSettings());
  private readonly account = computed(() => this.kudos.user()?.profile_id ?? null);
  /** Neue Fahrten kommen von selbst. */
  readonly on = computed(() => {
    const settings = this.settings();
    return !!settings && !!this.kudos.user() && settings.account === this.account();
  });
  readonly bike = computed(() => this.settings()?.bike ?? null);

  private nextLook = 0;

  /** Sieht nach, sobald jemand angemeldet ist, und jedes Mal, wenn die App wieder aufgeht. */
  start(): void {
    effect(
      () => {
        if (this.on()) untracked(() => void this.look());
      },
      { injector: this.injector },
    );
    this.document.addEventListener('visibilitychange', () => {
      if (this.document.visibilityState === 'visible') void this.look();
    });
  }

  async check(): Promise<HealthState | null> {
    if (!this.health) return null;
    try {
      this.state.set(await this.health.plugin.status());
    } catch {
      this.state.set({ available: 'no', allowed: false, history: false });
    }
    return this.state();
  }

  /** Öffnet das Fenster mit den Freigaben. `false`, wenn danach nichts zu lesen ist. */
  async connect(): Promise<boolean> {
    if (!this.health) return false;
    this.state.set(await this.health.plugin.connect());
    return this.state()?.allowed === true;
  }

  /** Alle Radfahrten, die es dort gibt, die älteste zuerst. */
  async all(): Promise<FoundRide[]> {
    const rides = await this.read(0);
    await this.findLockedRoute(rides);
    return Promise.all(rides.map((ride) => this.found(ride)));
  }

  /** Fragt nach den Strecken und sieht nach, ob jetzt alle lesbar sind. */
  async allowRoutes(): Promise<void> {
    const id = this.lockedRoute();
    if (!this.health || !id) return;
    this.state.set(await this.health.plugin.allowRoutes({ id }));
    await this.findLockedRoute(await this.read(0), id);
  }

  turnOn(bike: number | null): void {
    const from = this.on() ? this.settings()!.from : Date.now();
    const seen = this.on() ? this.settings()!.seen : [];
    this.save({ account: this.account(), bike, from, seen });
  }

  turnOff(): void {
    this.save(null);
    this.lastLook.set(null);
  }

  setBike(bike: number | null): void {
    const settings = this.settings();
    if (settings) this.save({ ...settings, bike });
  }

  /** `asked`: jemand hat auf „Jetzt nachsehen“ getippt, dann gilt die Wartezeit nicht. */
  async look(asked = false): Promise<LookResult> {
    if (!this.health || !this.on() || this.looking()) return 'waiting';
    if (this.otherRideFirst() || (!asked && Date.now() < this.nextLook)) return 'waiting';
    this.looking.set(true);
    this.nextLook = Date.now() + LOOK_EVERY_MS;
    try {
      const { from, seen } = this.settings()!;
      const recent = await this.read(Math.max(from - DAY_MS, Date.now() - LATE_MS));
      const fresh = recent.filter((ride) => ride.end > from && !seen.includes(ride.id));
      const brought = await this.bring(fresh);
      this.lastLook.set({ at: new Date(), brought: brought.length });
      if (brought.length) this.announce(brought);
      return 'looked';
    } catch {
      // Keine Freigabe mehr oder gerade nicht lesbar. Beim nächsten Öffnen wieder.
      return 'failed';
    } finally {
      this.looking.set(false);
    }
  }

  /**
   * Nicht, solange im Radcomputer eine Fahrt wartet: die Uhr hat sie oft auch, und die aus dem
   * Radcomputer ist die bessere.
   */
  private otherRideFirst(): boolean {
    return (
      hasUnsavedRide() ||
      this.outbox.count() > 0 ||
      this.archive.phase() === 'bringing' ||
      isFullscreenRoute(this.router.url)
    );
  }

  private async bring(rides: HealthRide[]): Promise<RideCreated[]> {
    const brought: RideCreated[] = [];
    for (const ride of rides) {
      try {
        const form = await importForm(await this.found(ride), this.bike());
        if (rides.length >= MANY) form.append('bulk', 'true');
        brought.push(await firstValueFrom(this.kudos.sendRide(form, quiet())));
      } catch (err) {
        const answer = err instanceof HttpErrorResponse ? err : null;
        if (this.bike() !== null && answer?.status === 400 && answer.error?.bike) {
          // Das Rad gibt es nicht mehr. Dann ohne, statt die Fahrt zu verlieren.
          this.setBike(null);
          break;
        }
        // Schon da oder nicht lesbar: beides ändert sich nicht. Alles andere später noch einmal.
        if (answer?.status !== 409 && answer?.status !== 400) break;
      }
      this.remember(ride.id);
    }
    if (brought.length) this.kudos.fetchActivities().subscribe({ error: () => undefined });
    return brought;
  }

  private announce(brought: RideCreated[]): void {
    const [only] = brought;
    const message =
      brought.length === 1
        ? $localize`Neue Fahrt aus ${this.name}:source:.`
        : $localize`${brought.length}:count: neue Fahrten aus ${this.name}:source:.`;
    this.notifications.show(message, 'success', {
      label: $localize`Ansehen`,
      run: () =>
        void this.nav.goTo(
          brought.length === 1 ? this.nav.to.activity(only.id) : this.nav.to.activities(),
        ),
    });
  }

  private async read(since: number): Promise<HealthRide[]> {
    const { rides } = await this.health!.plugin.rides({ since: Math.max(0, since) });
    return withoutDoubles(rides.filter(isWorthBringing));
  }

  /** Auf dem iPhone ist jede Strecke lesbar, Android fragt je Fahrt oder für alle. */
  private async findLockedRoute(rides: HealthRide[], except?: string): Promise<void> {
    const probe = rides.filter((ride) => ride.route && ride.id !== except).at(-1);
    if (!this.health || this.kind !== 'health_connect' || !probe) {
      this.lockedRoute.set(null);
      return;
    }
    const { state } = await this.health.plugin.route({ id: probe.id });
    this.lockedRoute.set(state === 'ask' ? probe.id : null);
  }

  private async found(ride: HealthRide): Promise<FoundRide> {
    const id = UUID.test(ride.id) ? ride.id.toLowerCase() : await idOf(utf8(ride.id));
    return {
      id,
      file: `${this.kind}-${new Date(ride.start).toISOString().slice(0, 10)}.tcx`,
      start: new Date(ride.start),
      km: ride.meters / 1000,
      name: ride.title,
      gear: '',
      health: {
        kind: this.kind!,
        recorder: recorderName(ride.app),
        seconds: Math.round((ride.end - ride.start) / 1000),
        unmapped: !ride.route && !ride.indoor,
      },
      read: async () => {
        const points = ride.route ? (await this.route(ride.id)).points : [];
        return new Blob([healthTcx(ride, points)], { type: 'application/xml' });
      },
    };
  }

  private async route(id: string) {
    try {
      return await this.health!.plugin.route({ id });
    } catch (err) {
      const inBackground = this.document.visibilityState === 'hidden';
      if (inBackground || isBusy(err)) throw new SourceBusy();
      throw err;
    }
  }

  private remember(id: string): void {
    const settings = this.settings();
    if (settings) this.save({ ...settings, seen: [...settings.seen, id].slice(-REMEMBERED) });
  }

  private save(settings: HealthSettings | null): void {
    this.settings.set(settings);
    try {
      if (settings) localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Voller Speicher: dann gilt es, bis die App zugeht.
    }
  }
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Health Connect lässt sich nur begrenzt oft lesen. */
export const isBusy = (err: unknown): boolean =>
  (err as { code?: string } | null)?.code === HEALTH_BUSY;

const utf8 = (text: string) => new TextEncoder().encode(text);

const quiet = () => new HttpContext().set(SKIP_ERROR_TOAST, true);

function readSettings(): HealthSettings | null {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as HealthSettings | null;
    return saved && typeof saved.from === 'number' && Array.isArray(saved.seen) ? saved : null;
  } catch {
    return null;
  }
}
