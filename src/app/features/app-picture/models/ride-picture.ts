import { formatDay } from '../../../core/i18n/day-pipe';
import { figure, formatNumber, measure, unitOf } from '../../../shared/units/units';
import { BikeBrakes, BikeType } from '../../app-maintenance/models/maintenance.models';
import { sunPosition } from '../../app-radcomputer/core/sun';
import { openRoute } from './open-route';

/**
 * Was im Bild zu sehen ist. `horizon`: die Höhen der Fahrt als Berge. `route`: ihre Form als Lichtspur
 * am Himmel. `room`: das Rad in der Werkstatt, für die Rolle. `photo`: ein eigenes Foto.
 */
export type Motif = 'horizon' | 'route' | 'room' | 'photo';

/** Hochformat für den Beitrag (4:5) und für die Story (9:16). */
export type Format = 'post' | 'story';

export const FORMATS: Record<Format, { width: number; height: number }> = {
  post: { width: 1080, height: 1350 },
  story: { width: 1080, height: 1920 },
};

/** Lage auf der Strecke (0 bis 1) und Höhe in Metern. */
export type ProfilePoint = readonly [at: number, metres: number];

/** Längen- und Breitengrad. */
export type LonLat = readonly [lon: number, lat: number];

export interface PictureBike {
  type: BikeType;
  brakes?: BikeBrakes;
}

/** Die Fahrt, aus der ein Bild wird, in den Maßen des Servers. Kommt vom Konto oder vom Gerät. */
export interface PictureRide {
  title: string;
  /** Tag der Fahrt, „2027-01-02“. Leer, wenn er nicht bekannt ist. */
  day: string;
  distanceKm: number | null;
  movingS: number | null;
  ascentM: number | null;
  avgWatts: number | null;
  indoor: boolean;
  /** Beginn und Ende als Zeitstempel; `null`, wenn nur die Ortszeit bekannt ist. */
  startedAt: number | null;
  endedAt: number | null;
  profile: readonly ProfilePoint[] | null;
  highestM: number | null;
  /** Die ganze Strecke. Anfang und Ende fallen erst fürs Bild weg. */
  route: readonly LonLat[] | null;
  wet: boolean;
  /** Das Wetter in einem Satz, leer ohne Wetterdaten. */
  weather: string;
  bike: PictureBike | null;
}

/** Eine Zahl unten im Bild, schon in den Einheiten und der Sprache von dem, der teilt. */
export interface PictureFigure {
  value: string;
  unit: string;
  /** Höhenmeter: das Bild sagt es mit einem Pfeil, „1.240 m“ allein könnte auch die Strecke sein. */
  climb?: boolean;
}

/** Alles, was ins Bild kommt, fertig gerechnet. Der Zeichner kennt weder Fahrt noch Sprache. */
export interface RidePicture {
  title: string;
  date: string;
  weather: string;
  figures: readonly PictureFigure[];
  profile: readonly ProfilePoint[] | null;
  /** Beschriftung am höchsten Punkt, „915 m“. */
  summit: string | null;
  /** Die Strecke ohne Anfang und Ende, in Stücken. */
  route: readonly (readonly LonLat[])[] | null;
  /** Sonnenhöhe in Grad; `null`, wenn Ort oder Uhrzeit fehlen. */
  sun: number | null;
  /** Vormittags steht das Licht links, abends rechts. */
  morning: boolean;
  wet: boolean;
  bike: PictureBike;
}

/** Unter so vielen Höhenmetern trägt die Form der Strecke das Bild besser als ihre Höhen. */
const HILLY_ASCENT_M = 150;

/** Womit das Bild anfängt, steht vorn. Nur Motive, zu denen die Fahrt etwas hergibt. */
export function motifsOf(ride: PictureRide): Motif[] {
  if (ride.indoor) return ['room', 'photo'];
  const motifs: Motif[] = [];
  if (ride.profile && ride.profile.length > 7) motifs.push('horizon');
  if (openRoute(ride.route).length) motifs.push('route');
  if (motifs.length === 2 && (ride.ascentM ?? 0) < HILLY_ASCENT_M) motifs.reverse();
  // Von Hand eingetragen: keine Höhen, keine Strecke. Dann bleibt die Straße.
  if (!motifs.length) motifs.push('horizon');
  return [...motifs, 'photo'];
}

export function buildPicture(ride: PictureRide, title = ride.title): RidePicture {
  const route = openRoute(ride.route);
  const light = bestLight(ride);
  return {
    title,
    date: ride.day && formatDay(ride.day, 'fullDay'),
    weather: ride.weather,
    figures: figuresOf(ride),
    profile: ride.profile,
    summit: ride.highestM == null ? null : measure(ride.highestM, 'height'),
    route: route.length ? route : null,
    sun: light?.height ?? null,
    morning: light?.rising ?? false,
    wet: ride.wet,
    // Ohne bekanntes Rad das unauffällige: eins muss auf der Straße stehen.
    bike: ride.bike ?? { type: 'other' },
  };
}

/** Höchstens drei Zahlen: Strecke, Zeit und das, was diese Fahrt am ehesten ausmacht. */
function figuresOf(ride: PictureRide): PictureFigure[] {
  const figures: PictureFigure[] = [];
  const { distanceKm, movingS, ascentM, avgWatts } = ride;
  if (distanceKm) {
    figures.push({ value: figure(distanceKm, 'distance', 1), unit: unitOf('distance') });
  }
  if (movingS) figures.push(duration(movingS));
  if (ride.indoor) {
    if (avgWatts) figures.push({ value: formatNumber(avgWatts), unit: 'W' });
  } else if (ascentM != null && ascentM >= 1) {
    figures.push({ value: figure(ascentM, 'height'), unit: unitOf('height'), climb: true });
  } else if (distanceKm && movingS) {
    figures.push({
      value: figure(distanceKm / (movingS / 3600), 'speed', 1),
      unit: unitOf('speed'),
    });
  }
  return figures;
}

function duration(seconds: number): PictureFigure {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return { value: String(minutes), unit: 'min' };
  return {
    value: `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`,
    unit: 'h',
  };
}

/** Diese Sonnenhöhe färbt den Himmel am schönsten: kurz vor Aufgang, kurz nach Untergang. */
const BLUE_HOUR = -2;
const LOOKS = 24;

/**
 * Der schönste Himmel, den die Fahrt gesehen hat. Wer morgens im Dunkeln losfährt und mittags
 * ankommt, bekommt den Sonnenaufgang, nicht den Mittag.
 */
function bestLight(ride: PictureRide): { height: number; rising: boolean } | null {
  const place = ride.route?.[0];
  if (!place || ride.startedAt == null) return null;
  const [lon, lat] = place;
  const from = ride.startedAt;
  const length = Math.max(0, (ride.endedAt ?? from) - from);
  let best: { height: number; rising: boolean } | null = null;
  for (let i = 0; i <= LOOKS; i++) {
    const sun = sunPosition(new Date(from + (length * i) / LOOKS), lat, lon);
    if (!best || Math.abs(sun.height - BLUE_HOUR) < Math.abs(best.height - BLUE_HOUR)) best = sun;
  }
  return best;
}
