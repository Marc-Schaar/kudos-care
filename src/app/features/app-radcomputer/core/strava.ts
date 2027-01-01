import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/error-interceptor/error-interceptor';
import { StravaService } from '../../../shared/services/strava-service/strava-service';
import { BikeBrakes } from '../../app-maintenance/models/maintenance.models';

/** Fehler zeigt der Radcomputer in seiner eigenen Leiste, nicht als Kudos-Toast. */
const context = (): HttpContext => new HttpContext().set(SKIP_ERROR_TOAST, true);

export interface StravaRoute {
  id: string;
  name: string;
  distance_m: number;
  elevation_m: number;
  ride: boolean;
  private: boolean;
  updated_at: string | null;
  /** Grobe Form als Google-Polyline, leer ohne Kartendaten */
  polyline: string;
}

/** Ein Rad aus Kudos Care, soweit die Speichern-Seite es braucht. */
export interface KudosBike {
  id: number;
  strava_bike_id: string | null;
  name: string;
  bike_type: string;
  retired: boolean;
  /** Für die Aero-Anzeige; leer = Vorgabe je Radtyp. */
  weight_kg?: number | null;
  /** Für das Bild der Fahrt. */
  brakes?: BikeBrakes;
}

/** Rad-Sportarten bei Strava, wie `activities/import/` sie für den Upload annimmt. */
export type RideSportType =
  | 'Ride'
  | 'GravelRide'
  | 'MountainBikeRide'
  | 'EBikeRide'
  | 'EMountainBikeRide'
  | 'VirtualRide';

/**
 * Strava im Radcomputer, über die Anmeldung von Kudos Care (Session-Cookie). Ohne Konto ist
 * `guest` gesetzt, dann fragt hier niemand etwas ab. Die Anmeldung fragt
 * activity:write schon mit an; hat jemand es bei Strava abgewählt, holt `grantUpload()` es nach.
 *
 * Gespeichert wird eine Fahrt nicht mehr hier, sondern über `activities/import/` (RideSync):
 * erst in Kudos Care, dann im Hintergrund zu Strava.
 */
@Injectable({ providedIn: 'root' })
export class Strava {
  private readonly http = inject(HttpClient);
  private readonly kudos = inject(StravaService);
  private readonly api = `${environment.apiUrl}/radcomputer`;

  readonly user = this.kudos.user;
  /** Niemand angemeldet, und der Server hat es bestätigt (ohne Netz bleibt es offen). */
  readonly guest = this.kudos.signedOut.asReadonly();
  readonly firstname = computed(() => this.user()?.firstname ?? '');
  readonly stravaConnected = computed(() => this.user()?.strava_connected === true);
  readonly canUpload = computed(() => this.user()?.can_upload === true);
  readonly privateRoutes = computed(() => this.user()?.private_routes === true);
  readonly busy = signal(false);

  /** Aktualisiert die Rechte, z. B. nach dem Freischalten. */
  check(): void {
    this.kudos.fetchUser().subscribe({ error: () => undefined });
  }

  /**
   * Leitet zu Strava, um Upload und private Routen freizugeben (oder Strava erst zu
   * verbinden). Zurück geht es über den Kudos-Callback, der das Konto verbindet.
   */
  grantUpload(): void {
    this.busy.set(true);
    window.location.href = this.kudos.stravaAuthorizeUrl('radcomputer');
  }

  /** Alle aktiven Räder: die Wahl entscheidet, welche Teile die Kilometer bekommen. */
  async bikes(): Promise<KudosBike[]> {
    const res = await this.request(() =>
      this.http.get<{ bikes: KudosBike[] }>(`${environment.apiUrl}/maintenance/bikes/`, {
        context: context(),
      }),
    );
    return res.bikes.filter((b) => !b.retired);
  }

  async routes(page = 1): Promise<{ routes: StravaRoute[]; more: boolean }> {
    return this.request(() =>
      this.http.get<{ routes: StravaRoute[]; more: boolean }>(`${this.api}/routes/`, {
        params: { page },
        context: context(),
      }),
    );
  }

  async routeGpx(id: string): Promise<string> {
    return this.request(() =>
      this.http.get(`${this.api}/routes/${id}/gpx/`, { responseType: 'text', context: context() }),
    );
  }

  private async request<T>(call: () => Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(call());
    } catch (err) {
      throw new Error(this.message(err));
    }
  }

  /** Klartext für die Anzeige. */
  private message(err: unknown): string {
    if (err instanceof HttpErrorResponse) {
      const body =
        typeof err.error === 'object' && err.error
          ? (err.error as { detail?: string; code?: string })
          : null;
      if (err.status === 0) return $localize`Keine Verbindung zu Kudos Care. Netz prüfen.`;
      if (body?.code === 'scope_missing') {
        this.check();
        return $localize`Upload noch nicht freigeschaltet. Unter Konto → Strava freigeben.`;
      }
      if (err.status === 401 || err.status === 403)
        return body?.detail ?? $localize`Bitte bei Kudos Care neu anmelden.`;
      return body?.detail ?? $localize`Anfrage fehlgeschlagen (HTTP ${err.status}:status:).`;
    }
    return err instanceof Error ? err.message : $localize`Anfrage fehlgeschlagen.`;
  }
}
