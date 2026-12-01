import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { tap } from 'rxjs';
import { ActivityDetailModel } from '../../models/activity-detail-model';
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
      .get<ActivityDetailModel>(`${this.baseUrl}/activities/${id}/`)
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

  /** Aerodynamik dieser Fahrt; serverseitig zwischengespeichert, `refresh` rechnet neu. */
  public getAero(id: number, refresh = false) {
    const params = refresh ? '?refresh=true' : '';
    return this.http.get<AeroResult>(`${this.baseUrl}/activities/${id}/aero/${params}`);
  }

  /** Die Grundposition über die letzten Fahrten eines Rads. */
  public getAeroHistory(bikeId: number) {
    return this.http.get<{ rides: AeroHistoryEntry[] }>(
      `${this.baseUrl}/activities/aero-history/?bike=${bikeId}`,
    );
  }

  /** Positionen nachträglich zuordnen (erkannte Wechsel oder eine Korrektur). */
  public setAeroPositions(id: number, markers: AeroMarker[]) {
    return this.http.patch(`${this.baseUrl}/activities/${id}/`, { aero_positions: markers });
  }
}
