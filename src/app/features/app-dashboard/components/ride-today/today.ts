import { clockTime, formatDay } from '../../../../core/i18n/day-pipe';
import { capitalized, fromHour, hourSpan, untilHour } from '../../../../core/i18n/hours';
import { compassPoint } from '../../../../shared/units/compass';
import { figure, measure, unitOf } from '../../../../shared/units/units';
import { RideHour, RideOutlook, RideReason, RideWindow } from './ride-window';

/** Eine Stunde in der Leiste. */
export interface StripHour {
  hour: number;
  /** Gehört zum empfohlenen Fenster. */
  lit: boolean;
  /** Vorbei. */
  past: boolean;
  /** Läuft gerade. */
  now: boolean;
  /** Regen, 0 bis 1. */
  rain: number;
  blocked: boolean;
}

export interface TodayView {
  title: string;
  /** Die Antwort auf die Frage im Titel. */
  answer: string;
  /** „Trocken, 9 bis 12 °C“ */
  conditions: string;
  advice: string[];
  /** „Besser am Sonntag von 10 bis 16 Uhr.“ */
  better: string | null;
  strip: StripHour[];
  /** Regen auf dem Bild. */
  wet: boolean;
  /** Das Fenster ist jetzt offen: man kann gleich los. */
  open: boolean;
}

/** Ab hier merkt man die Richtung, und es lohnt sich, erst dagegen zu fahren. */
const WIND_MATTERS_KMH = 12;
const WET_HOUR_MM = 0.1;
/** Darüber ist „trocken“ zu viel versprochen. */
const DRY_PROBABILITY = 25;
/** Endet das Fenster so nah am Sonnenuntergang, liegt es an ihm. */
const SUNSET_NEAR_MS = 75 * 60_000;
const MAX_ADVICE = 3;

// „T14:00“ ohne Zone liest der Browser als eigene Ortszeit, heraus kommt dieselbe Uhrzeit.
const time = (stamp: string): number => new Date(stamp).getTime();
const hourOf = (stamp: string): number => new Date(stamp).getHours();
/** Das Ende um Mitternacht heißt 24, nicht 0. */
const endHour = (window: RideWindow): number => hourOf(window.end) || 24;
const span = (window: RideWindow): string => hourSpan(hourOf(window.start), endHour(window));

const AGAINST_WIND: Record<string, string> = {
  N: $localize`Fahr zuerst nach Norden, dann schiebt dich der Wind nach Hause.`,
  NO: $localize`Fahr zuerst nach Nordosten, dann schiebt dich der Wind nach Hause.`,
  O: $localize`Fahr zuerst nach Osten, dann schiebt dich der Wind nach Hause.`,
  SO: $localize`Fahr zuerst nach Südosten, dann schiebt dich der Wind nach Hause.`,
  S: $localize`Fahr zuerst nach Süden, dann schiebt dich der Wind nach Hause.`,
  SW: $localize`Fahr zuerst nach Südwesten, dann schiebt dich der Wind nach Hause.`,
  W: $localize`Fahr zuerst nach Westen, dann schiebt dich der Wind nach Hause.`,
  NW: $localize`Fahr zuerst nach Nordwesten, dann schiebt dich der Wind nach Hause.`,
};

function answer(outlook: RideOutlook, open: boolean): string {
  const { level, window } = outlook.day;
  if (level === 'poor') return $localize`Lieber nicht`;
  if (open) {
    const until = untilHour(endHour(window));
    return level === 'good'
      ? $localize`Ja, jetzt ${until}:until:`
      : $localize`Geht, jetzt ${until}:until:`;
  }
  return level === 'good'
    ? $localize`Ja, ${span(window)}:span:`
    : $localize`Geht, ${span(window)}:span:`;
}

function temperatures(window: RideWindow): string {
  const [low, high] = [window.temp_min, window.temp_max].map((value) =>
    figure(value, 'temperature').replace('-', '−'),
  );
  const unit = unitOf('temperature');
  return low === high ? `${high} ${unit}` : `${$localize`${low}:low: bis ${high}:high:`} ${unit}`;
}

function sky(window: RideWindow): string {
  if (window.reasons[0] === 'snow') return $localize`Schnee`;
  if (window.reasons[0] === 'thunder') return $localize`Gewitter`;
  if (window.rain_mm >= 1) return $localize`Regen`;
  if (window.rain_mm >= WET_HOUR_MM) return $localize`Leichter Regen`;
  return (window.rain_probability ?? 0) < DRY_PROBABILITY
    ? $localize`Trocken`
    : $localize`Wohl trocken`;
}

/** Was man wissen oder einpacken sollte. Regen und Schnee stehen schon in `sky()`. */
function reasonSentence(reason: RideReason, window: RideWindow): string | null {
  const gusts = measure(window.gusts_kmh ?? window.wind_kmh, 'speed');
  switch (reason) {
    case 'wet_road':
      return $localize`Die Straße ist noch nass.`;
    case 'cold':
      return $localize`Zieh dich warm an.`;
    case 'heat':
      return $localize`Nimm genug zu trinken mit.`;
    case 'wind':
      return $localize`Windig, in Böen bis ${gusts}:gusts:.`;
    case 'storm':
      return $localize`Es stürmt, in Böen bis ${gusts}:gusts:.`;
    case 'ice':
      return $localize`Die Straße kann glatt sein.`;
    case 'dark':
      return $localize`Nimm Licht mit.`;
    default:
      return null;
  }
}

const isWet = (hour: RideHour): boolean => hour.rain_mm >= WET_HOUR_MM;

/** Warum das Fenster nicht früher beginnt oder länger dauert. */
function edges(outlook: RideOutlook): string[] {
  const { window, hours, sunset } = outlook.day;
  const [now, start, end] = [time(outlook.now), time(window.start), time(window.end)];
  const before = hours.filter(
    (hour) => isWet(hour) && time(hour.start) >= now && time(hour.start) < start,
  );
  const after = hours.find((hour) => isWet(hour) && time(hour.start) >= end);
  const lines: string[] = [];
  const last = before.at(-1);
  if (last) {
    const until = capitalized(untilHour(hourOf(last.start) + 1));
    lines.push($localize`${until}:until: regnet es.`);
  }
  if (after) {
    lines.push($localize`${fromHour(hourOf(after.start))}:from: regnet es.`);
  } else if (sunset && !window.dark && Math.abs(time(sunset) - end) <= SUNSET_NEAR_MS) {
    lines.push($localize`Sonnenuntergang um ${clockTime(sunset)}:sunset:.`);
  }
  return lines;
}

function advice(outlook: RideOutlook): string[] {
  const { level, window } = outlook.day;
  const named = window.reasons
    .map((reason) => reasonSentence(reason, window))
    .filter((sentence) => sentence !== null);
  if (level === 'poor') return named.slice(0, 2);

  // Im Dunkeln braucht es Licht, auch wenn sonst nichts stört.
  const light = window.dark && !window.reasons.includes('dark') ? [$localize`Nimm Licht mit.`] : [];
  const wind =
    window.wind_deg !== null && window.wind_kmh >= WIND_MATTERS_KMH
      ? [AGAINST_WIND[compassPoint(window.wind_deg)]]
      : [];
  return [...named, ...light, ...wind, ...edges(outlook)].slice(0, MAX_ADVICE);
}

function betterDay(outlook: RideOutlook): string | null {
  const { better, now } = outlook;
  if (!better) {
    return outlook.last_chance ? $localize`Die Tage danach werden schlechter.` : null;
  }
  const tomorrow = new Date(`${now.slice(0, 10)}T12:00:00`);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const hours = span(better.window);
  if (new Date(`${better.date}T12:00:00`).toDateString() === tomorrow.toDateString()) {
    return $localize`Besser morgen ${hours}:hours:.`;
  }
  return $localize`Besser am ${formatDay(better.date, 'weekdayName')}:weekday: ${hours}:hours:.`;
}

function strip(outlook: RideOutlook): StripHour[] {
  const { hours, level, window } = outlook.day;
  const now = time(outlook.now);
  return hours.map((hour) => {
    const start = time(hour.start);
    return {
      hour: hourOf(hour.start),
      lit: level !== 'poor' && start >= time(window.start) && start < time(window.end),
      past: start + 3_600_000 <= now,
      now: start <= now && now < start + 3_600_000,
      // Die Wurzel, damit Niesel zu sehen ist und ein Guss nicht alles andere flach drückt.
      rain: isWet(hour) ? Math.min(1, 0.25 + Math.sqrt(hour.rain_mm) / 2.7) : 0,
      blocked: hour.blocker !== null,
    };
  });
}

/** Die Karte „Heute fahren?“ in Worten. Ob und wann es sich lohnt, hat der Server gerechnet. */
export function buildToday(outlook: RideOutlook): TodayView {
  const { date, window, level } = outlook.day;
  const isToday = date === outlook.now.slice(0, 10);
  const open = level !== 'poor' && isToday && time(window.start) <= time(outlook.now);
  return {
    title: isToday
      ? $localize`Heute fahren?`
      : outlook.ridden_today
        ? $localize`Morgen wieder fahren?`
        : $localize`Morgen fahren?`,
    answer: answer(outlook, open),
    conditions: `${sky(window)}, ${temperatures(window)}`,
    advice: advice(outlook),
    better: betterDay(outlook),
    strip: strip(outlook),
    wet: window.rain_mm >= WET_HOUR_MM,
    open,
  };
}
