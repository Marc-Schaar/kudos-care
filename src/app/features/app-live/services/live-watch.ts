import { DOCUMENT } from '@angular/common';
import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/error-interceptor/error-interceptor';
import { LiveAnswer, LiveRide, merge } from '../models/live.models';

/** In Fahrt so oft, wie der Radcomputer schickt, sonst gemächlicher (ms). */
const RIDING_EVERY = 15_000;
const IDLE_EVERY = 45_000;
const CLOCK_EVERY = 10_000;

/**
 * Verfolgt eine geteilte Fahrt, solange jemand hinsieht. Im Hintergrund fragt die Seite nichts ab,
 * sonst stünde beim Fahrer „Gerade sieht jemand zu“. Gehört in die `providers` der Seite.
 */
@Injectable()
export class LiveWatch {
  private readonly http = inject(HttpClient);
  private readonly doc = inject(DOCUMENT);

  readonly ride = signal<LiveRide | null>(null);
  /** Den Link gibt es nicht (mehr). */
  readonly missing = signal(false);
  /** Die letzte Anfrage kam nicht durch: gezeigt wird der Stand von `askedAt`. */
  readonly failed = signal(false);
  /** Wann zuletzt eine Antwort kam. */
  readonly askedAt = signal(0);
  /** Uhrzeit des Servers. Eine verstellte Uhr machte sonst aus „gerade eben“ ein Funkloch. */
  readonly now = signal(Date.now());

  private token = '';
  private offset = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private request: Subscription | null = null;

  constructor() {
    const clock = setInterval(() => this.tick(), CLOCK_EVERY);
    const wake = (): void => {
      if (this.doc.hidden) this.rest();
      else this.ask();
    };
    this.doc.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(clock);
      this.doc.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
      this.rest();
    });
  }

  follow(token: string): void {
    this.token = token;
    this.ask();
  }

  ask(): void {
    this.rest();
    if (!this.token || this.missing()) return;
    const known = this.ride();
    this.request = this.http
      .get<LiveAnswer>(`${environment.apiUrl}/live/${encodeURIComponent(this.token)}/`, {
        params: known
          ? { ride: known.ride_id ?? '', since: known.track.length, route: known.route_id }
          : {},
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      })
      .subscribe({
        next: (answer) => {
          this.offset = Date.parse(answer.now) - Date.now();
          this.tick();
          this.askedAt.set(this.now());
          this.failed.set(false);
          this.ride.set(merge(known, answer));
          this.askAgain();
        },
        error: (err: HttpErrorResponse) => {
          if (err.status === 404) {
            this.missing.set(true);
            return;
          }
          this.failed.set(true);
          this.askAgain();
        },
      });
  }

  private askAgain(): void {
    if (this.doc.hidden) return;
    const state = this.ride()?.state;
    const every = state === 'riding' || state === 'paused' ? RIDING_EVERY : IDLE_EVERY;
    this.timer = setTimeout(() => this.ask(), every);
  }

  private rest(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.request?.unsubscribe();
    this.request = null;
  }

  private tick(): void {
    this.now.set(Date.now() + this.offset);
  }
}
