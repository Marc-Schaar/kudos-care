import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/error-interceptor/error-interceptor';
import { WET_MM_PER_HOUR } from '../../app-activity/models/ride-insights';
import { WearDriver } from '../../app-activity/models/wear-impact';
import { shown } from './format';
import { measure } from '../../../shared/units/units';

/** `GET activities/<id>/after-ride/`: was die eben gespeicherte Fahrt fürs Rad heißt. */
export interface AfterRide {
  /** `null`, wenn die Fahrt zu keinem Rad gehört. */
  bike_id: number | null;
  distance_km: number | null;
  /** mm je Stunde während der Fahrt */
  precipitation: number | null;
  /** Ohne Zustimmung, ohne Ort oder auf der Rolle gibt es kein Wetter. */
  weather_known: boolean;
  /** Teile, die bei dieser Fahrt am Rad waren */
  part_count: number;
  /** Das Teil, das das Wetter am meisten getroffen hat; `null`, wenn es nichts gekostet hat. */
  hardest_hit: {
    name: string;
    /** So viele km zählt die Fahrt für dieses Teil. */
    counted_km: number;
    extra_pct: number;
    driver: WearDriver | null;
  } | null;
  due: AfterRideNeed[];
}

export interface AfterRideNeed {
  key: string;
  title: string;
  status: 'warn' | 'critical';
  /** Erst diese Fahrt hat es über die Grenze geschoben. */
  new: boolean;
}

/** Der Satz zur Fahrt: eine Zahl, die man sich merkt, und woher sie kommt. */
export interface RideCost {
  headline: string;
  detail: string;
  /** Anteil der gefahrenen an den gezählten km, fürs Bild; `null` ohne Aufschlag. */
  ridden: number | null;
}

export interface NeedLine {
  key: string;
  title: string;
  state: string;
  tone: 'warn' | 'critical';
}

/** So viele fällige Dinge stehen nach der Fahrt da, der Rest in der Werkstatt. */
const NAMED_NEEDS = 3;

/**
 * Was die Fahrt das Rad gekostet hat. Genannt wird das eine Teil, das es am härtesten traf, in
 * Kilometern statt Prozent: „61 statt 42 km“ versteht man auch nach vier Stunden im Regen.
 */
export function rideCost(after: AfterRide, indoor: boolean): RideCost {
  const ridden = after.distance_km ?? 0;
  const plain = $localize`Für jedes Teil zählen ${measure(ridden, 'distance')}:distance:.`;
  if (indoor) {
    return {
      headline: $localize`Auf der Rolle zählen nur die Kilometer`,
      detail: $localize`Bremsen und Vorderrad zählen nicht mit.`,
      ridden: null,
    };
  }
  if (!after.weather_known) {
    return { headline: $localize`Ohne Wetter gerechnet`, detail: plain, ridden: null };
  }
  const hit = after.hardest_hit;
  const from = shown(ridden, 'distance');
  // Unter einem Kilometer Aufschlag stünde da zweimal dieselbe Zahl.
  if (!hit || shown(hit.counted_km, 'distance') === from) {
    return {
      headline: $localize`Das Wetter hat nichts extra gekostet`,
      detail: plain,
      ridden: null,
    };
  }
  return {
    headline: $localize`${hit.name}:part:: ${measure(hit.counted_km, 'distance')}:counted: statt ${from}:ridden:`,
    detail: reason(hit.driver, after.precipitation),
    ridden: ridden / hit.counted_km,
  };
}

/** Der Server rechnet mit nasser Straße: nach einem Guss vor dem Start hat es unterwegs nicht geregnet. */
function reason(driver: WearDriver | null, precipitation: number | null): string {
  switch (driver) {
    case 'rain':
      return precipitation != null && precipitation < WET_MM_PER_HOUR
        ? $localize`So viel zählt die Fahrt für dieses Teil, weil die Straße nass war.`
        : $localize`So viel zählt die Fahrt für dieses Teil, weil es geregnet hat.`;
    case 'heat':
      return $localize`So viel zählt die Fahrt für dieses Teil, weil es heiß war.`;
    case 'cold':
      return $localize`So viel zählt die Fahrt für dieses Teil, weil es kalt war.`;
    case 'wind':
      return $localize`So viel zählt die Fahrt für dieses Teil, weil es windig war.`;
    default:
      return $localize`So viel zählt die Fahrt für dieses Teil bei diesem Wetter.`;
  }
}

/** Was am Rad ansteht, in der Reihenfolge des Servers. `more`: wie viele dahinter noch kommen. */
export function needLines(due: readonly AfterRideNeed[]): { lines: NeedLine[]; more: number } {
  return {
    lines: due.slice(0, NAMED_NEEDS).map((need) => ({
      key: need.key,
      title: need.title,
      state: stateOf(need),
      tone: need.status,
    })),
    more: Math.max(0, due.length - NAMED_NEEDS),
  };
}

function stateOf(need: AfterRideNeed): string {
  if (need.status === 'critical') {
    return need.new ? $localize`seit dieser Fahrt überfällig` : $localize`überfällig`;
  }
  return need.new ? $localize`seit dieser Fahrt bald fällig` : $localize`bald fällig`;
}

@Injectable({ providedIn: 'root' })
export class AfterRideApi {
  private readonly http = inject(HttpClient);

  load(rideId: number): Observable<AfterRide> {
    return this.http.get<AfterRide>(`${environment.apiUrl}/activities/${rideId}/after-ride/`, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }
}
