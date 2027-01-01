import { compassPoint } from '../../../shared/units/compass';
import { convert, figure, measure, measureRain, unitOf } from '../../../shared/units/units';
import { WindSegmentCollection, WindSegmentProperties } from './wind-segments';

/**
 * Das Windprofil: die Fahrt auf eine Distanzachse abgerollt, wie ein Höhenprofil. Reine
 * Funktionen über `wind_segments`, damit Profil, Karte und Befund-Satz aus derselben Quelle
 * lesen und dieselben Zahlen nennen.
 */

export type ProfileMode = 'wind' | 'rain';

/**
 * Unterhalb dieser Stärke (km/h) zählt ein Abschnitt weder als Gegen- noch als Rückenwind.
 * Höher als die Schwelle in `weatherSentence()`: die beurteilt einen Durchschnitt, hier
 * geht es um einzelne Abschnitte, in denen Seitenwind kleine Reste in Fahrtrichtung lässt.
 */
export const CROSSWIND_KMH = 2;

/**
 * Untergrenze der Regenskala in mm/h. Wind wird bewusst relativ zur Fahrt skaliert, Regen nicht
 * ganz: sonst füllt Niesel von 0,1 mm/h die volle Höhe und sieht aus wie ein Wolkenbruch. Karte
 * und Profil müssen dieselbe Grenze benutzen.
 */
export const RAIN_SCALE_FLOOR_MM = 1;

export interface ProfileSegment {
  index: number;
  startKm: number;
  endKm: number;
  props: WindSegmentProperties;
}

/**
 * Abschnitte in Fahrtreihenfolge, mit ihrer Lage auf der Distanzachse.
 *
 * Mit `rideKm` wird die Achse auf die Distanz gestreckt, die Strava für die Fahrt meldet. Die
 * Abschnittslängen kommen aus dem GPS-Stream und weichen davon ab (gemessen: 16,8 statt
 * 15,8 km); ohne Angleich nennte dieselbe Seite zwei Längen für dieselbe Fahrt.
 */
export function profileSegments(
  collection: WindSegmentCollection | null,
  rideKm?: number | null,
): ProfileSegment[] {
  const features = [...(collection?.features ?? [])].sort(
    (a, b) => a.properties.index - b.properties.index,
  );
  const measured = features.reduce((sum, f) => sum + (f.properties.distance_km ?? 0), 0);
  const scale = rideKm && rideKm > 0 && measured > 0 ? rideKm / measured : 1;
  let km = 0;
  return features.map((feature) => {
    const startKm = km;
    km += (feature.properties.distance_km ?? 0) * scale;
    return { index: feature.properties.index, startKm, endKm: km, props: feature.properties };
  });
}

export function profileValue(segment: ProfileSegment, mode: ProfileMode): number | null {
  return mode === 'rain' ? segment.props.precipitation : segment.props.headwind;
}

export function hasProfileData(segments: ProfileSegment[], mode: ProfileMode): boolean {
  return segments.some((segment) => profileValue(segment, mode) != null);
}

/** Der Abschnitt, der am meisten gegen dich war bzw. in dem es am stärksten regnete. */
export function peakSegment(segments: ProfileSegment[], mode: ProfileMode): ProfileSegment | null {
  let peak: ProfileSegment | null = null;
  for (const segment of segments) {
    const value = profileValue(segment, mode);
    if (value == null || value <= 0) continue;
    if (!peak || value > (profileValue(peak, mode) ?? 0)) peak = segment;
  }
  return peak;
}

export interface WindVerdict {
  headwindKm: number;
  tailwindKm: number;
  totalKm: number;
}

/** Null, wenn kein Abschnitt Winddaten hat: dann gibt es nichts zu behaupten. */
export function windVerdict(segments: ProfileSegment[]): WindVerdict | null {
  if (!hasProfileData(segments, 'wind')) return null;
  const verdict = { headwindKm: 0, tailwindKm: 0, totalKm: 0 };
  for (const segment of segments) {
    const length = segment.endKm - segment.startKm;
    const headwind = segment.props.headwind;
    verdict.totalKm += length;
    if (headwind == null) continue;
    if (headwind >= CROSSWIND_KMH) verdict.headwindKm += length;
    else if (headwind <= -CROSSWIND_KMH) verdict.tailwindKm += length;
  }
  return verdict;
}

export function verdictSentence(verdict: WindVerdict): string {
  const headwind = Math.round(verdict.headwindKm);
  if (headwind === 0) return $localize`Kein Kilometer gegen den Wind.`;
  return $localize`${figure(headwind, 'distance')}:headwind: von ${measure(verdict.totalKm, 'distance')}:totalKm: gegen den Wind.`;
}

/** Eine Stelle auf der Strecke, auf eine Nachkommastelle. */
const mark = (km: number): string => figure(km, 'distance', 1);

function kmRange(segment: ProfileSegment): string {
  return $localize`${unitOf('distance')}:unitOf: ${mark(segment.startKm)}:startKm: bis ${mark(segment.endKm)}:endKm:`;
}

/** Der Satz zu einem Abschnitt, den man im Profil oder auf der Karte angetippt hat. */
export function segmentSentence(segment: ProfileSegment, mode: ProfileMode): string {
  const p = segment.props;
  if (mode === 'rain') {
    if (p.precipitation == null) return $localize`${kmRange(segment)}:kmRange:: keine Regendaten.`;
    if (p.precipitation <= 0) return $localize`${kmRange(segment)}:kmRange:: trocken.`;
    return $localize`${kmRange(segment)}:kmRange:: ${measureRain(p.precipitation, true)}:precipitation: Regen.`;
  }

  if (p.headwind == null) return $localize`${kmRange(segment)}:kmRange:: keine Winddaten.`;
  const direction =
    p.wind_direction != null && p.bearing != null
      ? $localize` Wind aus ${compassPoint(p.wind_direction)}:compassPoint:, du fuhrst nach ${compassPoint(p.bearing)}:compassPoint2:.`
      : '';
  if (Math.abs(p.headwind) < CROSSWIND_KMH) {
    const speed = p.wind_speed != null ? `, ${measure(p.wind_speed, 'speed')}` : '';
    return $localize`${kmRange(segment)}:kmRange:: Wind von der Seite${speed}:speed:.${direction}:direction:`;
  }
  const speed = measure(Math.abs(p.headwind), 'speed', 1);
  return p.headwind > 0
    ? $localize`${kmRange(segment)}:kmRange:: ${speed}:speed: Gegenwind.${direction}:direction:`
    : $localize`${kmRange(segment)}:kmRange:: ${speed}:speed: Rückenwind.${direction}:direction:`;
}

/** Was das Profil sagt, solange nichts angetippt ist: die Stelle, auf die es ankommt. */
export function idleSentence(segments: ProfileSegment[], mode: ProfileMode): string {
  const peak = peakSegment(segments, mode);
  if (mode === 'rain') {
    if (!peak) return $localize`Auf der ganzen Strecke trocken.`;
    const rain = measureRain(peak.props.precipitation ?? 0, true);
    return $localize`Am meisten Regen ab ${unitOf('distance')}:unitOf: ${mark(peak.startKm)}:startKm:: ${rain}:rain:.`;
  }
  if (!peak || (peak.props.headwind ?? 0) < CROSSWIND_KMH) {
    return $localize`Nirgends nennenswerter Gegenwind.`;
  }
  const speed = measure(peak.props.headwind ?? 0, 'speed', 1);
  return $localize`Am stärksten gegen dich ab ${unitOf('distance')}:unitOf: ${mark(peak.startKm)}:startKm:: ${speed}:speed:.`;
}

export interface RulerTick {
  /** Runde Zahl in der eingestellten Einheit. */
  label: number;
  /** Lage auf der Strecke in Prozent. */
  x: number;
}

/** Ein Lineal mit runden Abständen und vier bis sieben Teilstrichen, in km oder Meilen. */
export function rulerTicks(totalKm: number): RulerTick[] {
  if (totalKm <= 0) return [{ label: 0, x: 0 }];
  const total = convert(totalKm, 'distance');
  const step = [1, 2, 5, 10, 20, 25, 50, 100].find((s) => total / s <= 6) ?? 200;
  const ticks: RulerTick[] = [];
  for (let at = 0; at <= total + 1e-9; at += step) ticks.push({ label: at, x: (at / total) * 100 });
  return ticks;
}

export function segmentAtKm(segments: ProfileSegment[], km: number): ProfileSegment | null {
  if (!segments.length) return null;
  return (
    segments.find((segment) => km >= segment.startKm && km < segment.endKm) ??
    (km < 0 ? segments[0] : segments[segments.length - 1])
  );
}
