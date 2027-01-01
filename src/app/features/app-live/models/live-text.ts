import { clockTime } from '../../../core/i18n/day-pipe';
import { LOCALE } from '../../../core/i18n/language';
import { measure } from '../../../shared/units/units';
import { formatDuration } from '../../app-activity/models/ride-insights';
import { LiveRide } from './live.models';

/** Der Radcomputer meldet sich im Stehen nur jede Minute, drei verpasste sind ein Funkloch. */
const SILENT_AFTER_MS = 4 * 60_000;
/** So lange dauert ein Funkloch selten. */
const WORRY_AFTER_MS = 45 * 60_000;
/** Näher ist man da, auch wenn die Aufnahme noch läuft. */
const AT_GOAL_M = 60;

/**
 * Was gerade los ist. `silent`: der Lenker meldet sich nicht mehr. `hidden`: die Umgebung des Starts
 * zeigt die Seite nicht.
 */
export type Mood = 'waiting' | 'hidden' | 'riding' | 'paused' | 'silent' | 'finished';

export function moodOf(ride: LiveRide, now: number): Mood {
  if (ride.state === 'waiting' || ride.state === 'finished') return ride.state;
  if (silentFor(ride, now) > SILENT_AFTER_MS) return 'silent';
  if (ride.state === 'paused') return 'paused';
  return ride.near_start ? 'hidden' : 'riding';
}

const silentFor = (ride: LiveRide, now: number): number =>
  ride.received_at ? now - Date.parse(ride.received_at) : 0;

const km = (m: number): string => measure(m / 1000, 'distance', m < 100_000 ? 1 : 0);

const AGO = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'always' });

/** „vor 12 Minuten“, „vor 2 Stunden“ */
function ago(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  return minutes < 90
    ? AGO.format(-minutes, 'minute')
    : AGO.format(-Math.round(minutes / 60), 'hour');
}

/** Die eine Antwort der Seite: wo jemand ist oder was los ist. */
export function headline(ride: LiveRide, mood: Mood, place: string | null, now: number): string {
  const name = ride.name;
  switch (mood) {
    case 'waiting':
      return ride.every_ride
        ? $localize`${name}:name: fährt gerade nicht`
        : $localize`${name}:name: ist noch nicht losgefahren`;
    case 'hidden':
      return ride.track.length
        ? $localize`${name}:name: ist wieder nah am Start`
        : $localize`${name}:name: ist losgefahren`;
    case 'paused':
      return $localize`${name}:name: macht Pause`;
    case 'silent':
      return $localize`Letzte Nachricht ${ago(silentFor(ride, now))}:ago:`;
    case 'finished':
      return $localize`${name}:name: hat die Fahrt beendet`;
    default:
      return place
        ? $localize`${name}:name: ist bei ${place}:place:`
        : $localize`${name}:name: ist unterwegs`;
  }
}

/** Ein Satz dazu: was als Nächstes kommt oder was man daraus schließen darf. */
export function lead(ride: LiveRide, mood: Mood, place: string | null, now: number): string {
  switch (mood) {
    case 'waiting':
      return $localize`Lass die Seite offen. Sobald es losgeht, siehst du hier die Karte.`;
    case 'hidden':
      return ride.track.length
        ? $localize`Die Umgebung des Starts zeigt diese Karte nicht.`
        : $localize`Die Karte beginnt ein Stück hinter dem Start, damit er verborgen bleibt.`;
    case 'paused': {
      const since = clockTime(ride.paused_since ?? ride.received_at ?? now);
      return place
        ? $localize`Seit ${since}:time:, bei ${place}:place:.`
        : $localize`Seit ${since}:time:.`;
    }
    case 'silent': {
      const hint =
        silentFor(ride, now) < WORRY_AFTER_MS
          ? $localize`Meist ist das nur ein Funkloch. Die Karte geht von selbst weiter.`
          : $localize`So lange dauert ein Funkloch selten. Ruf am besten kurz an.`;
      return place ? `${$localize`Zuletzt bei ${place}:place:.`} ${hint}` : hint;
    }
    case 'finished': {
      const time = clockTime(ride.ended_at ?? now);
      return $localize`Um ${time}:time:, nach ${km(ride.distance_m)}:distance: und ${formatDuration(ride.moving_s)}:duration: im Sattel.`;
    }
    default:
      return onTheWay(ride, now);
  }
}

function onTheWay(ride: LiveRide, now: number): string {
  if (ride.remaining_m != null && ride.remaining_m < AT_GOAL_M) {
    return $localize`Am Ziel der Route.`;
  }
  if (ride.remaining_m != null && ride.eta && Date.parse(ride.eta) > now) {
    return $localize`Gegen ${clockTime(ride.eta)}:time: am Ziel.`;
  }
  return ride.started_at ? $localize`Seit ${clockTime(ride.started_at)}:time: auf dem Rad.` : '';
}

/** Zahlen an der Straße: was hinter dem Rad liegt und, mit Route, was davor. */
export function roadFigures(ride: LiveRide): {
  done: string;
  left: string | null;
  at: number | null;
} {
  const left = ride.remaining_m;
  return {
    done: km(ride.distance_m),
    left: left == null ? null : km(left),
    at: left == null ? null : ride.distance_m / Math.max(1, ride.distance_m + left),
  };
}
