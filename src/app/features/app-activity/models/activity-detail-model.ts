import { RideSource } from '../../../shared/services/strava-service/strava-service';
import { ActivityFeature } from './activity-feature';
import { WeatherTimeline } from './weather-timeline';
import { WindSegmentCollection } from './wind-segments';

/** Entscheidet, welche Teile die Fahrt verschleißt (`wears_indoor` im Backend). */
export type IndoorMount = '' | 'direct' | 'wheel_on';

export interface ActivityDetailModel {
  name: string;
  distance_km: number | null;
  elapsed_time: number | null;
  /** Fahrzeit ohne Pausen in Sekunden; leer, wenn die Quelle sie nicht kennt. */
  moving_time?: number | null;
  /** Höhenmeter bergauf; auf der Rolle immer leer. */
  ascent_m?: number | null;
  /** Nur mit Leistungsmesser, nie Stravas Schätzung. */
  avg_watts?: number | null;
  start_date: string | null;
  bike_name: string | null;
  bike?: number | null;
  /** Woher die Fahrt stammt; beim Trennen von Strava wird nur `strava` gelöscht. */
  source?: RideSource;
  strava_id?: number | null;
  /** Auf der Rolle gefahren und wie; leer = draußen. */
  indoor?: IndoorMount;
  /** Aufzeichnungsgerät laut Strava, etwa „Garmin Edge 530“; leer, wenn unbekannt. */
  device_name?: string;
  strava_upload?: {
    status: 'pending' | 'processing' | 'done' | 'failed' | 'off';
    error?: string | null;
  };
  geo_json_full: { type: string; features: ActivityFeature[] };
  weather_timeline: Partial<WeatherTimeline>;
  /** Regen während der Fahrt in mm/h, dieselbe Zahl wie in Fahrtenliste und Verschleiß. */
  ride_precipitation?: number | null;
  /**
   * Abschnittsweiser Gegenwind/Niederschlag für die Karte. Wird vom Backend aus
   * dem GPS-Stream berechnet — dieselbe Quelle wie `weather_timeline.avg_headwind`.
   */
  wind_segments: WindSegmentCollection;
}

/** Was sich an einer Fahrt ändern lässt; `bike: null` heißt „kein Rad“. */
export interface RideEdit {
  name?: string;
  bike?: number | null;
  indoor?: IndoorMount;
}

/** Was aus der Änderung auf Strava wurde; `null`, wenn die Fahrt dort nicht liegt. */
export type StravaUpdate =
  | 'done'
  | 'bike_unknown'
  | 'scope_missing'
  | 'strava_not_connected'
  | 'failed'
  | null;
