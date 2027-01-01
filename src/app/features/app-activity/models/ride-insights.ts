import { LOCALE } from '../../../core/i18n/language';
import { measure, measureRain } from '../../../shared/units/units';
import { Activity } from '../../../shared/services/strava-service/strava-service';

/**
 * Was sich aus `GET /activities/` ablesen lässt, ohne jede Fahrt einzeln zu laden. Reine
 * Funktionen, damit Startseite und Fahrtenliste dieselbe Antwort geben.
 */

/**
 * Ab hier zählt eine Fahrt als nass. Bewusst niedrig: Die Stundenwerte sind Modelldaten für
 * eine ganze Rasterzelle, leichter Dauerregen kommt darin nur mit 0,2 bis 0,3 mm/h an.
 */
export const WET_MM_PER_HOUR = 0.2;

export interface RideWeather {
  wet: boolean;
  avgPrecipitation: number | null;
  avgTemperature: number | null;
}

export function mean(values: (number | null | undefined)[] | undefined): number | null {
  const known = (values ?? []).filter((value): value is number => value != null);
  return known.length ? known.reduce((sum, value) => sum + value, 0) / known.length : null;
}

const HOUR_MS = 3_600_000;

/** Open-Meteo-Stunde ohne Zonenangabe; gelesen wie `start_date`, als „UTC“. */
function hourMs(time: string): number {
  return Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(time) ? time : `${time}Z`);
}

/**
 * Niederschlag während der Fahrt in mm/h.
 *
 * Der Stundenwert von Open-Meteo zur Zeit T ist die Menge der Stunde davor. Das
 * gespeicherte Fenster beginnt mit der vollen Stunde vor dem Start und reicht eine Stunde
 * über das Ende; ein einfacher Mittelwert zählte also bis zu zwei Stunden mit, in denen gar
 * nicht gefahren wurde. Bei einer einstündigen Fahrt durch einen Schauer drückte das den
 * Wert unter die Schwelle, die Fahrt erschien trocken. Gewichtet wird deshalb jede Stunde
 * mit dem Anteil, den die Fahrt an ihr hat. Ohne Zeiten bleibt es beim Mittelwert.
 * Liegen 15-Minuten-Werte vor, gilt der vom Backend daraus berechnete Wert.
 */
export function ridePrecipitation(activity: Activity): number | null {
  const data = activity.weather_data;
  if (data?.ride_rain) return data.ride_rain.mm_h;
  const values = data?.precipitation;
  if (!values?.length) return null;
  const times = data?.time;
  const start = activity.start_date ? Date.parse(activity.start_date) : NaN;
  const duration = (activity.elapsed_time ?? 0) * 1000;
  if (!times || times.length !== values.length || !Number.isFinite(start) || duration <= 0)
    return mean(values);

  const end = start + duration;
  let mm = 0;
  let coveredMs = 0;
  values.forEach((value, i) => {
    const hourEnd = hourMs(times[i]);
    if (value == null || !Number.isFinite(hourEnd)) return;
    const overlap = Math.min(hourEnd, end) - Math.max(hourEnd - HOUR_MS, start);
    if (overlap <= 0) return;
    mm += (value * overlap) / HOUR_MS;
    coveredMs += overlap;
  });
  return coveredMs > 0 ? mm / (coveredMs / HOUR_MS) : mean(values);
}

/** Null, wenn für die Fahrt keine Wetterdaten vorliegen (keine Einwilligung, alte Fahrt). */
export function rideWeather(activity: Activity): RideWeather | null {
  const data = activity.weather_data;
  if (!data) return null;
  const avgPrecipitation = ridePrecipitation(activity);
  return {
    wet: avgPrecipitation !== null && avgPrecipitation >= WET_MM_PER_HOUR,
    avgPrecipitation,
    avgTemperature: mean(data.temperature_2m),
  };
}

/** Pfad der Strecke in einem quadratischen Feld. Null ohne Track. */
export function routePath(
  track: string | null | undefined,
  size = 48,
  maxPoints = 40,
): string | null {
  const body = track?.match(/LINESTRING\s*\(([^)]*)\)/i)?.[1];
  if (!body) return null;

  const all = body.split(',').map((pair) => pair.trim().split(/\s+/).map(Number));
  const step = Math.max(1, Math.ceil(all.length / maxPoints));
  const points = all.filter((_, index) => index % step === 0 || index === all.length - 1);
  if (
    points.length < 2 ||
    points.some(([lng, lat]) => !Number.isFinite(lng) || !Number.isFinite(lat))
  ) {
    return null;
  }

  // Längengrade rücken nach Norden zusammen. Ohne Korrektur wäre jede Runde in die Breite gezogen.
  const lats = points.map(([, lat]) => lat);
  const squeeze = Math.cos((((Math.min(...lats) + Math.max(...lats)) / 2) * Math.PI) / 180);
  const xs = points.map(([lng]) => lng * squeeze);
  const minX = Math.min(...xs);
  const maxLat = Math.max(...lats);
  const width = Math.max(...xs) - minX;
  const height = maxLat - Math.min(...lats);
  const span = Math.max(width, height);
  if (span === 0) return null;

  const padding = 2;
  const scale = (size - padding * 2) / span;
  const offsetX = (size - width * scale) / 2;
  const offsetY = (size - height * scale) / 2;

  return points
    .map(([, lat], index) => {
      const x = offsetX + (xs[index] - minX) * scale;
      const y = offsetY + (maxLat - lat) * scale;
      return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join('');
}

export function rideKm(activity: Activity): number {
  return (activity.distance ?? 0) / 1000;
}

/** Zu welchem Rad eine Fahrt gehört. Ohne Rad zählt sie bei keinem Teil als Verschleiß. */
export interface RideBike {
  text: string;
  missing: boolean;
}

/**
 * Was zum Rad an der Zeile steht. Null, wenn es nichts zu klären gibt: es gibt nur ein Rad, oder
 * die Liste zeigt ohnehin nur dieses (dann kommt sie ohne `bikes`).
 */
export function rideBike(
  ride: Pick<Activity, 'bike'>,
  bikes: readonly { id: number; name: string }[],
): RideBike | null {
  if (bikes.length === 0) return null;
  if (ride.bike == null) return { text: $localize`ohne Rad`, missing: true };
  if (bikes.length < 2) return null;
  const name = bikes.find((bike) => bike.id === ride.bike)?.name;
  return name ? { text: name, missing: false } : null;
}

/** Die Auswahl über der Liste: alle, ein Rad (Id) oder die Fahrten ohne Rad. */
export type RideFilter = 'all' | 'none' | number;

export function filterRides(activities: Activity[], filter: RideFilter): Activity[] {
  if (filter === 'all') return activities;
  return activities.filter((ride) =>
    filter === 'none' ? ride.bike == null : ride.bike === filter,
  );
}

export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds) return '–';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  if (hours === 0) return $localize`${minutes}:minutes: min`;
  return $localize`${hours}:hours: h ${minutes.toString().padStart(2, '0')}:padStart: min`;
}

/**
 * Schnitt in km/h. Ohne Fahrzeit bleibt nur die Gesamtdauer; `withPauses` sagt es, damit die Zahl
 * nicht mit einem echten Schnitt verwechselt wird.
 */
export function averageSpeed(
  km: number | null | undefined,
  movingSeconds: number | null | undefined,
  elapsedSeconds: number | null | undefined,
): { kmh: number; withPauses: boolean } | null {
  const seconds = movingSeconds || elapsedSeconds;
  if (!km || !seconds) return null;
  return { kmh: km / (seconds / 3600), withPauses: !movingSeconds };
}

/** Unter diesem Durchschnitt (km/h) wäre „Gegenwind“ oder „Rückenwind“ eine Behauptung zu viel. */
const NOTABLE_WIND_KMH = 1;

/**
 * Das Wetter der Fahrt in einer Zeile, `null` ohne Wetterdaten. `windSentence` ist der Befund aus
 * den Abschnitten; ohne ihn (grobe Schätzung) steht der Durchschnitt da.
 */
export function weatherSentence(weather: {
  precipitation: number | null;
  temperature: number | null;
  windSentence?: string | null;
  avgHeadwind?: number | null;
}): string | null {
  const { precipitation, temperature, windSentence, avgHeadwind } = weather;
  const sky: string[] = [];
  if (precipitation != null) {
    if (precipitation >= WET_MM_PER_HOUR)
      sky.push($localize`Regen ${measureRain(precipitation, true)}:precipitation:`);
    else sky.push(precipitation > 0 ? $localize`Kaum Regen` : $localize`Trocken`);
  }
  if (temperature != null) sky.push(measure(temperature, 'temperature'));

  const sentences: string[] = [];
  if (sky.length) sentences.push(`${sky.join(', ')}.`);
  if (windSentence) sentences.push(windSentence);
  else if (avgHeadwind != null && Math.abs(avgHeadwind) >= NOTABLE_WIND_KMH) {
    const speed = measure(Math.abs(avgHeadwind), 'speed');
    sentences.push(
      avgHeadwind > 0
        ? $localize`Im Schnitt ${speed}:speed: Gegenwind.`
        : $localize`Im Schnitt ${speed}:speed: Rückenwind.`,
    );
  }
  return sentences.length ? sentences.join(' ') : null;
}

export interface MonthGroup {
  key: string;
  label: string;
  rides: Activity[];
  km: number;
}

/**
 * `start_date` ist die Ortszeit der Fahrt, als „UTC“ beschriftet (wie Stravas
 * `start_date_local`). Angezeigt und gruppiert wird deshalb überall in UTC; in der Zone des
 * Browsers stünde die Fahrt ein bis zwei Stunden zu spät da, am Abend am falschen Tag.
 */
const monthFormat = new Intl.DateTimeFormat(LOCALE, {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** Die Wanduhr des Geräts auf derselben Uhr wie `start_date`. */
export function rideClock(now: Date): number {
  return now.getTime() - now.getTimezoneOffset() * 60_000;
}

/** Neueste zuerst. Fahrten ohne Datum landen am Ende in einer eigenen Gruppe. */
export function groupByMonth(activities: Activity[]): MonthGroup[] {
  const groups = new Map<string, MonthGroup>();
  const sorted = [...activities].sort(
    (a, b) => Date.parse(b.start_date ?? '') - Date.parse(a.start_date ?? '') || 0,
  );
  for (const ride of sorted) {
    const date = ride.start_date ? new Date(ride.start_date) : null;
    const key = date ? `${date.getUTCFullYear()}-${date.getUTCMonth()}` : 'none';
    const group =
      groups.get(key) ??
      ({
        key,
        label: date ? monthFormat.format(date) : $localize`Ohne Datum`,
        rides: [],
        km: 0,
      } as MonthGroup);
    group.rides.push(ride);
    group.km += rideKm(ride);
    groups.set(key, group);
  }
  return [...groups.values()];
}

const DAY_MS = 86_400_000;

export interface TallyMark {
  id: number;
  name: string;
  date: Date;
  km: number;
  wet: boolean;
  /** Lage auf der Zeitachse in Prozent. */
  x: number;
  /** Höhe relativ zur längsten Fahrt im Fenster, in Prozent. */
  height: number;
}

export interface Tally {
  marks: TallyMark[];
  ticks: { label: string; x: number }[];
  totalKm: number;
  /** `null`: zu keiner Fahrt ist das Wetter bekannt, „0 nass“ wäre erfunden. */
  wetCount: number | null;
  /** Monat der ersten Fahrt im Fenster ("September"), leer ohne Fahrten. */
  since: string;
}

const sinceFormat = new Intl.DateTimeFormat(LOCALE, { month: 'long', timeZone: 'UTC' });
const tickFormat = new Intl.DateTimeFormat(LOCALE, { month: 'short', timeZone: 'UTC' });

/** Mit Jahr, wenn der Monat sonst der falsche wäre: "Juni 2025" nach einer langen Pause. */
function sinceLabel(marks: TallyMark[], now: Date): string {
  if (marks.length === 0) return '';
  const first = marks.reduce((a, b) => (b.date < a.date ? b : a)).date;
  const recent = rideClock(now) - first.getTime() < 330 * DAY_MS;
  return (recent ? sinceFormat : monthFormat).format(first);
}

/**
 * Die Strichliste: jede Fahrt ein Strich auf der Zeitachse, nasse hervorgehoben. Das Fenster endet
 * heute, außer es liegt keine Fahrt darin: dann endet es bei der letzten Fahrt, sonst bliebe nach
 * einer Winterpause eine leere Fläche stehen. Es beginnt an einem Monatsersten, sonst fehlten in
 * "Seit Juli: 31 Fahrten" die Fahrten der ersten Julitage.
 */
export function buildTally(activities: Activity[], now: Date, months = 6): Tally {
  const dated = activities.filter((ride) => ride.start_date);
  const latest = Math.max(...dated.map((ride) => Date.parse(ride.start_date!)), 0);
  const windowDays = Math.round(months * 30.44);

  let end = rideClock(now);
  if (latest && end - latest > windowDays * DAY_MS) end = latest;
  const first = new Date(end - windowDays * DAY_MS);
  const start = Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), 1);

  const rides = dated.filter((ride) => {
    const time = Date.parse(ride.start_date!);
    return time >= start && time <= end;
  });
  const longest = Math.max(...rides.map(rideKm), 1);

  const marks = rides.map((ride) => {
    const date = new Date(ride.start_date!);
    return {
      id: ride.id,
      name: ride.name,
      date,
      km: rideKm(ride),
      wet: rideWeather(ride)?.wet ?? false,
      x: ((date.getTime() - start) / (end - start)) * 100,
      // Auch die kürzeste Fahrt bleibt als Strich lesbar.
      height: Math.max(14, (rideKm(ride) / longest) * 100),
    };
  });

  const ticks: Tally['ticks'] = [];
  const cursor = new Date(start);
  cursor.setUTCDate(1);
  cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  cursor.setUTCHours(0, 0, 0, 0);
  while (cursor.getTime() < end) {
    const x = ((cursor.getTime() - start) / (end - start)) * 100;
    if (x > 3 && x < 97) ticks.push({ label: tickFormat.format(cursor).replace('.', ''), x });
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }

  return {
    marks,
    ticks,
    totalKm: marks.reduce((sum, mark) => sum + mark.km, 0),
    wetCount: rides.some((ride) => rideWeather(ride)?.avgPrecipitation != null)
      ? marks.filter((mark) => mark.wet).length
      : null,
    since: sinceLabel(marks, now),
  };
}
