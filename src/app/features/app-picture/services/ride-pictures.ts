import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, map } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/error-interceptor/error-interceptor';
import { ActivityDetailModel } from '../../app-activity/models/activity-detail-model';
import { rideWeatherSentence, wasWet } from '../../app-activity/models/ride-weather';
import { BikeBrakes, BikeType } from '../../app-maintenance/models/maintenance.models';
import { LonLat, PictureRide, ProfilePoint } from '../models/ride-picture';

/** `GET activities/<id>/picture/`: was die Fahrt-Seite nicht schon weiß. */
export interface PictureData {
  profile: ProfilePoint[] | null;
  highest_m: number | null;
  route: LonLat[] | null;
  started_at: string | null;
  ended_at: string | null;
  bike: { bike_type: BikeType; brakes: BikeBrakes } | null;
}

/** Holt eine Fahrt aus dem Konto so, wie das Bild sie braucht. */
@Injectable({ providedIn: 'root' })
export class RidePictures {
  private readonly http = inject(HttpClient);

  load(id: number): Observable<PictureRide> {
    const url = `${environment.apiUrl}/activities/${id}/`;
    // Den Fehler zeigt das Blatt selbst.
    const options = { context: new HttpContext().set(SKIP_ERROR_TOAST, true) };
    return forkJoin([
      this.http.get<ActivityDetailModel>(url, options),
      this.http.get<PictureData>(`${url}picture/`, options),
    ]).pipe(map(([ride, data]) => pictureRide(ride, data)));
  }
}

export function pictureRide(ride: ActivityDetailModel, data: PictureData): PictureRide {
  return {
    title: ride.name,
    day: ride.start_date?.slice(0, 10) ?? '',
    distanceKm: ride.distance_km,
    movingS: ride.moving_time || ride.elapsed_time,
    ascentM: ride.ascent_m ?? null,
    avgWatts: ride.avg_watts ?? null,
    indoor: !!ride.indoor,
    startedAt: timestamp(data.started_at),
    endedAt: timestamp(data.ended_at),
    profile: data.profile,
    highestM: data.highest_m,
    route: data.route,
    wet: !ride.indoor && wasWet(ride),
    weather: rideWeatherSentence(ride) ?? '',
    bike: data.bike && { type: data.bike.bike_type, brakes: data.bike.brakes },
  };
}

const timestamp = (iso: string | null): number | null => (iso ? Date.parse(iso) : null);
