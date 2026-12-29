import { HttpClient, HttpContext } from '@angular/common/http';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/error-interceptor/error-interceptor';
import { inject, Injectable, signal } from '@angular/core';
import { tap } from 'rxjs';
import { ActivityDetailModel, IndoorMount } from '../../models/activity-detail-model';
import { AeroHistoryEntry, AeroMarker, AeroResult } from '../../models/aero';
import { RideSummary } from '../../models/ride-summary';
import { WearImpactResponse } from '../../models/wear-impact';
import { environment } from './../../../../../environments/environment';

@Injectable({
  providedIn: 'root',
})
export class ActivityService {
  private http = inject(HttpClient);
  private baseUrl = environment.apiUrl;

  public activityData = signal<ActivityDetailModel | null>(null);

  public getActivityDetail(id: number) {
    return this.http
      .get<ActivityDetailModel>(`${this.baseUrl}/activities/${id}/`, {
        // Die Seite zeigt den Fehler selbst.
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      })
      .pipe(tap((data) => this.activityData.set(data)));
  }

  public getRideSummary(id: number, refresh = false) {
    const params = refresh ? '?refresh=true' : '';
    return this.http.get<RideSummary>(`${this.baseUrl}/activities/${id}/summary/${params}`);
  }

  /** Was diese Fahrt die Komponenten gekostet hat (Zahlen + optionaler KI-Text). */
  public getWearImpact(id: number, refresh = false) {
    const params = refresh ? '?refresh=true' : '';
    return this.http.get<WearImpactResponse>(
      `${this.baseUrl}/activities/${id}/wear-impact/${params}`,
    );
  }

  /** Nur die Zahlen (und ein schon gespeicherter Text), nie ein KI-Aufruf. Lädt von selbst. */
  public getWearNumbers(id: number) {
    return this.http.get<WearImpactResponse>(
      `${this.baseUrl}/activities/${id}/wear-impact/?numbers_only=true`,
      { context: new HttpContext().set(SKIP_ERROR_TOAST, true) },
    );
  }

  /** Aerodynamik dieser Fahrt; serverseitig zwischengespeichert, `refresh` rechnet neu. */
  public getAero(id: number, refresh = false) {
    const params = refresh ? '?refresh=true' : '';
    // Lädt von selbst: ohne Pro (403 `pro_required`) bleibt die Karte still weg.
    return this.http.get<AeroResult>(`${this.baseUrl}/activities/${id}/aero/${params}`, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  /** Die Grundposition über die letzten Fahrten eines Rads. */
  public getAeroHistory(bikeId: number) {
    return this.http.get<{ rides: AeroHistoryEntry[] }>(
      `${this.baseUrl}/activities/aero-history/?bike=${bikeId}`,
      { context: new HttpContext().set(SKIP_ERROR_TOAST, true) },
    );
  }

  /** Drinnen oder draußen korrigieren; Wetter und Verschleiß rechnet der Server neu. */
  public setIndoor(id: number, indoor: IndoorMount) {
    return this.http.patch(`${this.baseUrl}/activities/${id}/`, { indoor });
  }

  /** Positionen nachträglich zuordnen (erkannte Wechsel oder eine Korrektur). */
  public setAeroPositions(id: number, markers: AeroMarker[]) {
    return this.http.patch(`${this.baseUrl}/activities/${id}/`, { aero_positions: markers });
  }
}
