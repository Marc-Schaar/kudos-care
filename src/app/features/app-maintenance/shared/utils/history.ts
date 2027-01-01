import { LOCALE } from '../../../../core/i18n/language';
import { measure } from '../../../../shared/units/units';
import { HistoryEvent, HistoryEventKind } from '../../models/maintenance.models';

/** Die drei Fragen, mit denen man im Verlauf sucht. */
export type HistoryFilter = 'all' | 'swap' | 'check' | 'care';

const FILTER_KINDS: Record<Exclude<HistoryFilter, 'all'>, HistoryEventKind[]> = {
  swap: ['installed', 'retired', 'mounted', 'parked', 'assembly_retired'],
  check: ['checked'],
  care: ['done'],
};

export function filterHistory(events: HistoryEvent[], filter: HistoryFilter): HistoryEvent[] {
  if (filter === 'all') return events;
  const kinds = FILTER_KINDS[filter];
  return events.filter((event) => kinds.includes(event.kind));
}

/** Ein Eintrag, wie er dasteht: ein Laufradwechsel ist einer, nicht vier. */
export interface HistoryEntry extends HistoryEvent {
  /** Beim Wechsel: was dafür in den Keller ging. */
  replaced?: string;
}

/** In jeder Sprache: die Namen stehen so im Konto, wie sie einmal angelegt wurden. */
const SIDE = /\s+(vorne|hinten|front|rear|anteriore|posteriore)$|^(front|rear)\s+/i;

const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * "Alu vorne" + "Alu hinten" heißen zusammen "Alu". Ist nur eine Seite dabei, bleibt sie stehen:
 * dann wurde auch nur dieses eine Laufrad gewechselt.
 */
function wheelSets(events: HistoryEvent[]): HistoryEvent[] {
  // „Front wheel“ + „Rear wheel“ heißen zusammen „Wheel“, im Satz steht das Wort vorn.
  const base = (title: string) => capitalized(title.replace(SIDE, ''));
  const sets = new Map<string, HistoryEvent>();
  for (const event of events) {
    const name = base(event.title);
    const pair = events.some((other) => other.title !== event.title && base(other.title) === name);
    const title = pair ? name : event.title;
    if (!sets.has(title)) sets.set(title, { ...event, title });
  }
  return [...sets.values()];
}

/**
 * Fasst das Auf- und Abziehen eines Tages zusammen. Der Server meldet jedes Laufrad einzeln, ein
 * Satzwechsel stand so mit vier Zeilen da. Ging ein Satz runter und ein anderer drauf, wird
 * daraus ein "Alu → Carbon". Bei mehreren Wechseln am selben Tag ist nicht zu erkennen, was wofür
 * kam; dann steht je Satz und Richtung eine Zeile.
 */
export function collapseSwitches(events: HistoryEvent[]): HistoryEntry[] {
  const isSwitch = (event: HistoryEvent) => event.kind === 'mounted' || event.kind === 'parked';
  const byDay = new Map<string, HistoryEvent[]>();
  for (const event of events) {
    if (isSwitch(event)) byDay.set(event.date, [...(byDay.get(event.date) ?? []), event]);
  }

  const written = new Set<string>();
  return events.flatMap((event): HistoryEntry[] => {
    if (!isSwitch(event)) return [event];
    if (written.has(event.date)) return [];
    written.add(event.date);

    const day = byDay.get(event.date)!;
    const mounted = day.filter((entry) => entry.kind === 'mounted');
    const parked = day.filter((entry) => entry.kind === 'parked');
    const [on, off] = [wheelSets(mounted), wheelSets(parked)];
    if (on.length === 1 && off.length === 1 && on[0].title !== off[0].title) {
      return [{ ...on[0], replaced: off[0].title }];
    }
    return [...off, ...on];
  });
}

/** Der Satz zu einem Eintrag: was passiert ist, in der Sprache der Werkstatt. */
export function describeEvent(event: HistoryEntry): string {
  // Beim Teil sagt der Platz, worum es geht ("Kette"); das Produkt steht darunter.
  const name = event.part || event.title;
  switch (event.kind) {
    case 'installed':
      return event.replaces ? $localize`${name}:name: ersetzt` : $localize`${name}:name: eingebaut`;
    case 'retired':
    case 'assembly_retired':
      return $localize`${name}:name: ausgemustert`;
    case 'checked':
      return event.condition_pct != null
        ? $localize`${name}:name: geprüft, noch ${event.condition_pct}:condition_pct: %`
        : $localize`${name}:name: geprüft und freigegeben`;
    case 'done':
      return $localize`${name}:name: erledigt`;
    case 'mounted':
      return event.replaced
        ? $localize`${event.replaced}:replaced: → ${event.title}:title: gewechselt`
        : $localize`${event.title}:title: aufgezogen`;
    case 'parked':
      return $localize`${event.title}:title: in den Keller`;
    case 'handed_over':
      return $localize`Rad übergeben, mit seiner ganzen Geschichte`;
  }
}

/** Die Zeile unter dem Satz: wo, welches Produkt, welche Notiz. */
export function eventDetail(event: HistoryEntry): string {
  return [event.where, event.product, event.note && `„${event.note}“`].filter(Boolean).join(' · ');
}

const km = (value: number): string => measure(value, 'distance');

/** Näher beieinander als das ist kein Unterschied, sondern eine Fahrt mehr oder weniger. */
const SAME_LIFE = 0.03;

/**
 * Wie lange das Teil gehalten hat: "Das alte Teil hielt 2.140 km, 310 km weniger als das davor."
 * "Teil" statt des Namens, weil Kette, Reifen und Bremsbeläge verschiedene Artikel brauchen. Leer
 * ohne km: "hielt 0 km" stünde da, wenn die Fahrten von damals fehlen.
 */
export function eventLifetime(event: HistoryEntry): string {
  if (event.kind === 'retired') {
    return event.km && event.km >= 1 ? $localize`Hielt ${km(event.km)}:km:.` : '';
  }
  const old = event.replaces;
  if (!old?.km || old.km < 1) return '';
  const lasted = km(old.km);
  if (!old.previous_km || old.previous_km < 1) {
    return $localize`Das alte Teil hielt ${lasted}:lasted:.`;
  }
  const difference = Math.round(old.km) - Math.round(old.previous_km);
  if (Math.abs(difference) <= old.previous_km * SAME_LIFE) {
    return $localize`Das alte Teil hielt ${lasted}:lasted:, etwa so viel wie das davor.`;
  }
  const by = km(Math.abs(difference));
  return difference > 0
    ? $localize`Das alte Teil hielt ${lasted}:lasted:, ${by}:difference: mehr als das davor.`
    : $localize`Das alte Teil hielt ${lasted}:lasted:, ${by}:difference: weniger als das davor.`;
}

export interface HistoryMonth {
  key: string;
  label: string;
  events: HistoryEvent[];
}

const MONTH = new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric' });

/**
 * Nach Monat gruppiert, in der Reihenfolge des Servers (neueste zuerst). Das Datum kommt als
 * `YYYY-MM-DD` und wird als Kalendertag gelesen, nicht als UTC-Zeitpunkt: sonst rutscht der
 * Erste eines Monats westlich von Greenwich in den Vormonat.
 */
export function groupByMonth(events: HistoryEvent[]): HistoryMonth[] {
  const months: HistoryMonth[] = [];
  for (const event of events) {
    const key = event.date.slice(0, 7);
    let month = months.at(-1);
    if (month?.key !== key) {
      const [year, monthIndex] = key.split('-').map(Number);
      month = { key, label: MONTH.format(new Date(year, monthIndex - 1, 1)), events: [] };
      months.push(month);
    }
    month.events.push(event);
  }
  return months;
}
