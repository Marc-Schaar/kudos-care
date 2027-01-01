import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/error-interceptor/error-interceptor';

/** Was stört. Die letzten vier schließen eine Fahrt aus. */
export type RideReason =
  | 'rain'
  | 'wet_road'
  | 'cold'
  | 'heat'
  | 'wind'
  | 'dark'
  | 'thunder'
  | 'snow'
  | 'ice'
  | 'storm';

export type RideLevel = 'good' | 'fair' | 'poor';

/** Zeiten sind Ortszeit ohne Zone (`2027-01-01T14:00`), Maße metrisch. */
export interface RideWindow {
  start: string;
  end: string;
  /** Liegt in der Zeit, zu der dieser Nutzer meistens losfährt. */
  by_habit: boolean;
  /** Das Schlimmste zuerst; leer, wenn nichts stört. */
  reasons: RideReason[];
  temp_min: number;
  temp_max: number;
  rain_mm: number;
  rain_probability: number | null;
  wind_kmh: number;
  gusts_kmh: number | null;
  /** Woher der Wind kommt. Null, wenn er im Fenster dreht. */
  wind_deg: number | null;
  dark: boolean;
}

export interface RideHour {
  start: string;
  temp_c: number;
  rain_mm: number;
  rain_probability: number | null;
  wind_kmh: number;
  wind_deg: number | null;
  blocker: RideReason | null;
  dark: boolean;
}

export interface RideOutlook {
  now: string;
  ride_hours: number;
  ridden_today: boolean;
  /** Danach kommt so schnell nichts Gutes mehr. */
  last_chance: boolean;
  day: {
    date: string;
    level: RideLevel;
    window: RideWindow;
    sunrise: string | null;
    sunset: string | null;
    hours: RideHour[];
  };
  /** Der nächste gute Tag, wenn dieser keiner ist. */
  better: { date: string; level: RideLevel; window: RideWindow } | null;
}

export interface RideWindowResponse {
  status: 'ok' | 'consent_required' | 'no_location' | 'unavailable';
  outlook: RideOutlook | null;
}

/** „Heute fahren?“: gerechnet wird auf dem Server (`app_dashboard/api/ride_window.py`). */
@Injectable({ providedIn: 'root' })
export class RideWindowApi {
  private readonly http = inject(HttpClient);

  /** Still: fehlt die Antwort, fehlt nur die Karte. */
  fetch(): Observable<RideWindowResponse> {
    return this.http.get<RideWindowResponse>(`${environment.apiUrl}/ride-window/`, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }
}
