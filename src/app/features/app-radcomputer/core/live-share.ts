import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/error-interceptor/error-interceptor';
import { arrivalAt } from '../nav/arrival';
import { NavRoute } from '../nav/nav-models';
import { RouteGuide } from '../nav/route-guide';
import { syncWithAccount } from './account-sync';
import { Gps } from './gps';
import { Heading } from './heading';
import { LiveTrack, roundDeg } from './live-track';
import { RideBike } from './ride-bike';
import { RideRecorder } from './ride-recorder';
import { RideSync } from './ride-sync';
import { store } from './storage';
import { Ticker } from './ticker';
import { Toasts } from './toasts';

export interface SharedLink {
  token: string;
  name: string;
  every_ride: boolean;
  /** Zuletzt hat jemand die Seite angesehen. */
  watched_at: string | null;
}

interface PositionAnswer {
  have: number;
  route_id: string;
  watched_at: string | null;
}

type Ending = Record<string, unknown> & { ride_id: string };

const SHARE_KEY = 'radcomputer.live.v1';
/** Das Ende einer Fahrt muss ankommen, sonst stünde man für die Zuschauer weiter im Wald. */
const ENDING_KEY = 'radcomputer.live.ending';
const NAME_KEY = 'radcomputer.live.name';

/** Abstand der Nachrichten in Fahrt und im Stehen (ms). */
const RIDING_EVERY = 15_000;
const PAUSED_EVERY = 60_000;
/** Kürzer steht man an einer Ampel, das ist noch keine Pause (ms). */
const PAUSE_AFTER = 60_000;
/** So viele Punkte nimmt der Server auf einmal (nach einem langen Funkloch). */
const MAX_POINTS = 1000;

const quiet = (): HttpContext => new HttpContext().set(SKIP_ERROR_TOAST, true);

/**
 * Standort teilen: schickt die laufende Fahrt alle paar Sekunden an Kudos Care, wo sie jeder mit dem
 * Link sieht. Ohne Link geht nichts raus.
 *
 * Verborgen bleibt die Umgebung des Starts (`LiveTrack`) und jede Route aus Strava: deren Daten
 * dürfen an niemanden weitergehen. Im Funkloch sammelt sich nichts an, die nächste Nachricht
 * erzählt ab dem Punkt, den der Server zuletzt bestätigt hat.
 */
@Injectable({ providedIn: 'root' })
export class LiveShare {
  private readonly http = inject(HttpClient);
  private readonly ticker = inject(Ticker);
  private readonly ride = inject(RideRecorder);
  private readonly sync = inject(RideSync);
  private readonly gps = inject(Gps);
  private readonly heading = inject(Heading);
  private readonly guide = inject(RouteGuide);
  private readonly bike = inject(RideBike);
  private readonly toasts = inject(Toasts);
  private readonly api = `${environment.apiUrl}/radcomputer/live/`;

  readonly share = signal<SharedLink | null>(store.get<SharedLink>(SHARE_KEY));
  readonly url = computed(() => {
    const token = this.share()?.token;
    return token ? `${environment.redirectUrl}/live/${token}` : '';
  });
  /** Gerade sieht jeder mit dem Link, wo man ist. */
  readonly active = computed(
    () => !!this.share() && this.ride.status() !== 'idle' && !this.ride.indoor(),
  );
  /** Die letzte Nachricht kam nicht an. */
  readonly offline = signal(false);
  /** Wie man sich beim letzten Mal genannt hat. */
  readonly lastName = signal(store.get<string>(NAME_KEY) ?? '');

  private rideId = '';
  private track = new LiveTrack();
  private have = 0;
  private serverRoute = '';
  private routeIds = new WeakMap<NavRoute, string>();
  private sending = false;
  private sentAt = 0;
  private stoppedAt: number | null = null;

  constructor() {
    syncWithAccount(
      () => void this.load(),
      () => this.keep(null),
    );
    this.ticker.onTick((now) => this.onTick(now));
    effect(() => {
      if (this.active()) untracked(() => this.toasts.show($localize`Dein Standort wird geteilt.`));
    });
  }

  /** Stand vom Server; ohne Netz gilt der vom letzten Mal. */
  private async load(): Promise<void> {
    // Erst das Ende der letzten Fahrt: bis dahin hielte der Server ihren Link für offen.
    await this.flushEnding();
    try {
      const { share } = await firstValueFrom(
        this.http.get<{ share: SharedLink | null }>(this.api, { context: quiet() }),
      );
      this.keep(share);
    } catch {
      /* bleibt, wie es war */
    }
  }

  /** Teilt ab jetzt oder ändert Name und Dauer. Wirft mit Klartext. */
  async save(name: string, everyRide: boolean): Promise<void> {
    await this.flushEnding();
    try {
      const { share } = await firstValueFrom(
        this.http.put<{ share: SharedLink | null }>(
          this.api,
          { name, every_ride: everyRide },
          { context: quiet() },
        ),
      );
      const fresh = share?.token !== this.share()?.token;
      this.keep(share);
      this.lastName.set(name);
      store.set(NAME_KEY, name);
      if (fresh) this.restart();
    } catch (err) {
      throw new Error(reason(err));
    }
  }

  /** Beendet das Teilen, der Link zeigt ab sofort nichts mehr. Wirft mit Klartext. */
  async stop(): Promise<void> {
    try {
      await firstValueFrom(this.http.delete(this.api, { context: quiet() }));
      this.keep(null);
    } catch (err) {
      throw new Error(reason(err));
    }
  }

  /**
   * Die Fahrt ist gespeichert oder verworfen. Aufrufen, bevor der Recorder sie vergisst. Ein Link
   * für eine Fahrt hat damit ausgedient, nach dem Verwerfen gilt er noch: er ist schon verschickt.
   */
  finish(state: 'finished' | 'discarded'): void {
    if (!this.active()) return;
    const stats = this.ride.stats();
    const ending: Ending = {
      ride_id: this.sync.rideId(),
      state,
      started_at: iso(stats.startedAt),
      ended_at: iso(Date.now()),
      distance_m: Math.round(stats.distanceM),
      moving_s: Math.round(stats.movingMs / 1000),
    };
    store.set(ENDING_KEY, ending);
    if (state === 'finished' && !this.share()?.every_ride) this.keep(null);
    void this.sendEnding(ending);
  }

  private async flushEnding(): Promise<void> {
    const ending = store.get<Ending>(ENDING_KEY);
    if (ending && !this.active()) await this.sendEnding(ending);
  }

  private async sendEnding(ending: Ending): Promise<void> {
    this.sentAt = Date.now();
    try {
      await firstValueFrom(this.http.post(`${this.api}position/`, ending, { context: quiet() }));
    } catch (err) {
      if (!isOffline(err)) store.del(ENDING_KEY);
      return;
    }
    if (store.get<Ending>(ENDING_KEY)?.ride_id === ending.ride_id) store.del(ENDING_KEY);
  }

  private onTick(now: number): void {
    const since = now - this.sentAt;
    if (!this.active()) {
      this.stoppedAt = null;
      if (since < PAUSED_EVERY) return;
      void this.flushEnding();
      return;
    }
    const state = this.stateAt(now);
    const every = state === 'paused' ? PAUSED_EVERY : RIDING_EVERY;
    if (!this.sending && since >= every) void this.send(now, state);
  }

  private stateAt(now: number): 'riding' | 'paused' {
    if (this.ride.displayState() === 'running') this.stoppedAt = null;
    else this.stoppedAt ??= now;
    return this.stoppedAt != null && now - this.stoppedAt >= PAUSE_AFTER ? 'paused' : 'riding';
  }

  private async send(now: number, state: 'riding' | 'paused'): Promise<void> {
    const rideId = this.sync.rideId();
    if (rideId !== this.rideId) {
      this.rideId = rideId;
      this.restart();
    }
    this.track.extend(this.ride.snapshot().track);
    this.sending = true;
    this.sentAt = now;
    const from = this.have;
    const points = this.track.points.slice(from, from + MAX_POINTS);
    try {
      const answer = await firstValueFrom(
        this.http.post<PositionAnswer>(
          `${this.api}position/`,
          { ...this.message(now, state), from_index: from, points },
          { context: quiet() },
        ),
      );
      this.offline.set(false);
      this.have = answer.have;
      this.serverRoute = answer.route_id;
      this.share.update((share) => share && { ...share, watched_at: answer.watched_at });
      // Fehlt dort noch etwas, kommt es gleich nach und nicht erst in 15 s.
      if (this.have < this.track.points.length || this.serverRoute !== this.routeId()) {
        this.sentAt = now - RIDING_EVERY + 2000;
      }
    } catch (err) {
      if (err instanceof HttpErrorResponse && err.status === 410) this.goneElsewhere();
      else this.offline.set(isOffline(err));
    } finally {
      this.sending = false;
    }
  }

  private message(now: number, state: 'riding' | 'paused'): Record<string, unknown> {
    const stats = this.ride.stats();
    const fix = this.gps.fix();
    const hidden = !fix || this.track.hides(fix.lat, fix.lon);
    const route = this.sharedRoute();
    const routeId = this.routeId();
    const remaining = route ? this.guide.progress()?.remainingM : null;
    return {
      ride_id: this.rideId,
      state,
      started_at: iso(stats.startedAt),
      paused_since: state === 'paused' ? iso(this.stoppedAt) : null,
      distance_m: Math.round(stats.distanceM),
      moving_s: Math.round(stats.movingMs / 1000),
      bike_id: this.bike.current()?.id ?? null,
      near_start: hidden,
      here: hidden ? null : [roundDeg(fix.lat), roundDeg(fix.lon)],
      heading: hidden ? null : this.heading.value(),
      fix_at: fix ? iso(fix.t) : null,
      route_id: routeId,
      ...(route && routeId !== this.serverRoute ? { route: this.track.routeLine(route) } : {}),
      remaining_m: remaining == null ? null : Math.round(remaining),
      eta: iso(arrivalAt(now, remaining, stats, this.ride.speed())),
    };
  }

  /** Strava erlaubt nicht, seine Routen anderen zu zeigen, auch nicht als Ankunftszeit. */
  private sharedRoute(): NavRoute | null {
    const route = this.guide.route();
    return route && !route.fromStrava ? route : null;
  }

  private routeId(): string {
    const route = this.sharedRoute();
    if (!route) return '';
    let id = this.routeIds.get(route);
    if (!id) {
      id = crypto.randomUUID();
      this.routeIds.set(route, id);
    }
    return id;
  }

  /** Von vorn erzählen: neue Fahrt oder neuer Link. */
  private restart(): void {
    this.track = new LiveTrack();
    this.have = 0;
    this.serverRoute = '';
    this.sentAt = 0;
  }

  /** Auf einem anderen Gerät beendet. */
  private goneElsewhere(): void {
    this.keep(null);
    this.toasts.show($localize`Dein Standort wird nicht mehr geteilt.`);
  }

  private keep(share: SharedLink | null): void {
    this.share.set(share);
    if (share) store.set(SHARE_KEY, share);
    else store.del(SHARE_KEY);
    if (!share) this.offline.set(false);
  }
}

const iso = (at: number | null): string | null => (at == null ? null : new Date(at).toISOString());

/** Kein Netz oder der Server gestört: später noch einmal. Alles andere hat er verstanden. */
const isOffline = (err: unknown): boolean =>
  err instanceof HttpErrorResponse && (err.status === 0 || err.status >= 500 || err.status === 429);

const reason = (err: unknown): string =>
  isOffline(err)
    ? $localize`Keine Verbindung. Versuch es gleich nochmal.`
    : $localize`Das hat nicht geklappt. Versuch es gleich nochmal.`;
