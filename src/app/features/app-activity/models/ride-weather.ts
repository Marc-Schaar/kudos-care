import { ActivityDetailModel } from './activity-detail-model';
import { mean, weatherSentence, WET_MM_PER_HOUR } from './ride-insights';
import { profileSegments, verdictSentence, windVerdict } from './wind-profile';

type Ridden = Pick<
  ActivityDetailModel,
  'distance_km' | 'indoor' | 'ride_precipitation' | 'weather_timeline' | 'wind_segments'
>;

/** Regen während der Fahrt in mm/h, `null` ohne Wetterdaten. */
export const ridePrecipitationOf = (ride: Ridden | null): number | null =>
  ride?.ride_precipitation ?? mean(ride?.weather_timeline?.precipitation);

export const wasWet = (ride: Ridden | null): boolean =>
  (ridePrecipitationOf(ride) ?? 0) >= WET_MM_PER_HOUR;

/** Das Wetter der Fahrt in einem Satz; `null` auf der Rolle und ohne Wetterdaten. */
export function rideWeatherSentence(ride: Ridden | null): string | null {
  if (!ride || ride.indoor) return null;
  return weatherSentence({
    precipitation: ridePrecipitationOf(ride),
    temperature: mean(ride.weather_timeline?.temperature_2m),
    windSentence: windSentence(ride),
    avgHeadwind: ride.weather_timeline?.avg_headwind,
  });
}

/**
 * Wie viel der Strecke gegen den Wind ging. Nur bei abschnittsgenauen Daten: die grobe
 * Start-Ziel-Schätzung kennt nur eine Richtung und würde „42 von 42 km“ behaupten.
 */
function windSentence({ wind_segments: segments, distance_km: km }: Ridden): string | null {
  if (segments?.wind_source !== 'stream') return null;
  const verdict = windVerdict(profileSegments(segments, km));
  return verdict ? verdictSentence(verdict) : null;
}
