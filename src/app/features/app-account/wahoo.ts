import { HttpClient, HttpContext } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { tap } from 'rxjs';

import { environment } from '../../../environments/environment';
import { SKIP_ERROR_TOAST } from '../../core/interceptors/error-interceptor/error-interceptor';
import { StravaService } from '../../shared/services/strava-service/strava-service';

/** Alte Fahrten holen. Gezählt werden Trainings jeder Art, übernommen nur Radfahrten. */
export interface WahooHistory {
  /** Leer: noch nie gestartet. */
  status: '' | 'running' | 'done' | 'failed';
  total: number;
  seen: number;
  added: number;
  /** Wahoo beantwortet nur so und so viele Anfragen; dann geht es hier weiter. */
  resume_at: string | null;
}

export interface WahooState {
  /** `false`: der Server hat keinen Zugang zu Wahoo, dann zeigt die App nichts davon. */
  available: boolean;
  connected: boolean;
  /** Wahoo nimmt unseren Schlüssel nicht mehr, etwa weil die Freigabe dort beendet ist. */
  needs_reconnect: boolean;
  bike: number | null;
  last_ride_at: string | null;
  /** Auch ohne Verbindung: was beim Trennen geblieben ist. */
  rides: number;
  history: WahooHistory | null;
}

/** Was mit den Fahrten passiert, wenn man Wahoo trennt. Entscheidet immer der Nutzer. */
export type WahooRides = 'keep' | 'delete';

/** Die Verbindung mit Wahoo (`/api/wahoo/`). Den Zugang selbst hält nur der Server. */
@Injectable({ providedIn: 'root' })
export class Wahoo {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/wahoo/`;
  /** Die Seiten sagen selbst, was nicht geklappt hat. */
  private readonly quiet = { context: new HttpContext().set(SKIP_ERROR_TOAST, true) };

  private readonly user = inject(StravaService).user;
  private readonly known = signal<{ owner?: number; state: WahooState } | null>(null);
  /** Der letzte bekannte Stand, aber nie der eines anderen Kontos auf demselben Gerät. */
  readonly state = computed(() => {
    const known = this.known();
    return known && known.owner === this.user()?.profile_id ? known.state : null;
  });

  load() {
    return this.http.get<WahooState>(this.url, this.quiet).pipe(this.keep());
  }

  /** Die Adresse, unter der Wahoo um Erlaubnis fragt. Gilt nur für diese Sitzung. */
  authorize() {
    return this.http.post<{ url: string }>(`${this.url}authorize/`, {}, this.quiet);
  }

  connect(code: string, state: string) {
    return this.http
      .post<WahooState>(`${this.url}connect/`, { code, state }, this.quiet)
      .pipe(this.keep());
  }

  setBike(bike: number | null) {
    return this.http.patch<WahooState>(this.url, { bike }, this.quiet).pipe(this.keep());
  }

  fetchHistory() {
    return this.http.post<WahooState>(`${this.url}history/`, {}, this.quiet).pipe(this.keep());
  }

  /** Geht auch ohne Verbindung: `delete` räumt dann weg, was beim Trennen geblieben ist. */
  disconnect(rides: WahooRides) {
    return this.http
      .delete<WahooState & { deleted_rides: number }>(this.url, {
        ...this.quiet,
        params: { rides },
      })
      .pipe(this.keep());
  }

  private keep<T extends WahooState>() {
    return tap<T>((state) => this.known.set({ owner: this.user()?.profile_id, state }));
  }
}
