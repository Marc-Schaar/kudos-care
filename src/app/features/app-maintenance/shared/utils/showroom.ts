import { measure } from '../../../../shared/units/units';
import { BikeYearStats, WarnStatus, WeatherDriver } from '../../models/maintenance.models';
import { DueItem, sortByUrgency } from './utils';

export interface BikeVerdict {
  headline: string;
  lead: string;
  tone: WarnStatus;
}

/** "Kette, 150 km drüber" oder nur "Kette", wenn es keine Grenze gibt, gegen die man misst. */
function describe(item: DueItem): string {
  return item.remaining ? `${item.title}, ${item.remaining}` : item.title;
}

/** Mehr Namen passen nicht in den Satz; der Rest steht in der Werkstatt. */
const NAMED_SOON = 2;

/**
 * "Dazu bald fällig: Bremsbeläge und Kette ölen." Die Namen stehen im Satz, weil der Showroom
 * keine Liste mehr darunter hat: ohne sie hieße es nur "2 Dinge", und man müsste raten.
 */
function soonSentence(warn: DueItem[]): string {
  if (warn.length === 0) return '';
  const names = warn.slice(0, NAMED_SOON).map((item) => item.title);
  const rest = warn.length - names.length;
  const list =
    rest > 0
      ? `${names.join(', ')} und ${rest} ${rest === 1 ? 'weiteres' : 'weitere'}`
      : names.join(' und ');
  return ` Dazu bald fällig: ${list}.`;
}

/**
 * Der eine Satz oben im Showroom. Anders als der Befund der Startseite (`app-dashboard`
 * `buildVerdict`) geht es um genau ein Rad, sein Name steht schon darüber. Bei einem einzigen
 * überfälligen Teil nennt die Überschrift das Teil selbst, das ist konkreter als eine Zahl.
 *
 * Bewusst kein "fahrbereit": ob man mit überfälligen Bremsbelägen fahren kann, weiß die App nicht.
 */
export function bikeVerdict(allDue: DueItem[], kmPerDay = 0): BikeVerdict {
  if (allDue.length === 0) {
    return {
      headline: 'Noch nichts eingetragen.',
      lead: 'Trag in der Werkstatt die Teile ein, dann rechnet Kudos Care mit.',
      tone: 'unknown',
    };
  }

  // Dieselbe Reihenfolge wie die Tafel in der Werkstatt, sonst nennen beide ein anderes „Zuerst“.
  const sorted = sortByUrgency(allDue, kmPerDay);
  const critical = sorted.filter((item) => item.status === 'critical');
  const warn = sorted.filter((item) => item.status === 'warn');

  if (critical.length > 0) {
    const more = soonSentence(warn);
    if (critical.length === 1) {
      return {
        headline: `${critical[0].title} ist überfällig.`,
        lead: `${capitalize(critical[0].remaining || 'Über der Grenze')}.${more}`,
        tone: 'critical',
      };
    }
    return {
      headline: `${critical.length} Dinge sind überfällig.`,
      lead: `Zuerst: ${describe(critical[0])}.${more}`,
      tone: 'critical',
    };
  }

  if (warn.length > 0) {
    return {
      headline:
        warn.length === 1 ? 'Bald wird etwas fällig.' : `Bald werden ${warn.length} Dinge fällig.`,
      lead: `Zuerst: ${describe(warn[0])}.`,
      tone: 'warn',
    };
  }

  const next = sorted.find((item) => item.ratio !== null);
  return {
    headline: 'Alles in Ordnung.',
    lead: next
      ? `Als Nächstes: ${describe(next)}.`
      : 'Für die eingetragenen Teile ist noch keine Lebensdauer hinterlegt.',
    tone: 'ok',
  };
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Wen das Wetter getroffen hat, im Akkusativ: "traf das Wetter den Antrieb". */
const CATEGORY_ACCUSATIVE: Record<string, string> = {
  drivetrain: 'den Antrieb',
  brakes: 'die Bremsen',
  wheels: 'die Laufräder',
  suspension: 'die Federung',
  cockpit: 'das Cockpit',
  frame: 'Rahmen und Lager',
  electric: 'den E-Antrieb',
  lighting: 'die Beleuchtung',
  accessories: 'das Zubehör',
};

const DRIVER_LABEL: Record<WeatherDriver, string> = {
  rain: 'Regen',
  cold: 'Kälte',
  heat: 'Hitze',
  wind: 'Wind',
};

export interface WeatherBar {
  driver: WeatherDriver;
  label: string;
  km: number;
  /** Länge relativ zum größten Treiber, 0–100. */
  pct: number;
}

export interface WeatherBalance {
  /** "den Antrieb" */
  subject: string;
  extraKm: number;
  bars: WeatherBar[];
  /** "Bremsen +80 km, Laufräder +30 km" oder leer. */
  others: string;
}

const formatKm = (km: number): string => `+${measure(km, 'distance')}`;

/**
 * Was das Wetter in diesem Jahr gekostet hat, für den Showroom. Genannt wird die am stärksten
 * getroffene Kategorie mit ihren Treibern; eine Summe über alle Kategorien gibt es bewusst nicht,
 * weil jede Kategorie ihren eigenen Aufschlag zahlt und die Summe kein Teil je gesehen hätte.
 */
export function weatherBalance(stats: BikeYearStats): WeatherBalance | null {
  const [top, ...rest] = stats.weather_wear;
  if (!top) return null;

  const entries = (Object.keys(DRIVER_LABEL) as WeatherDriver[])
    .map((driver) => ({ driver, km: top.drivers[driver] ?? 0 }))
    .filter((entry) => entry.km > 0)
    .sort((a, b) => b.km - a.km);
  const max = entries[0]?.km ?? 0;

  return {
    subject: CATEGORY_ACCUSATIVE[top.category] ?? top.category_display,
    extraKm: top.extra_km,
    bars: entries.map((entry) => ({
      ...entry,
      label: DRIVER_LABEL[entry.driver],
      pct: max > 0 ? Math.max(4, Math.round((entry.km / max) * 100)) : 0,
    })),
    others: rest
      .slice(0, 3)
      .map((entry) => `${entry.category_display} ${formatKm(entry.extra_km)}`)
      .join(', '),
  };
}
