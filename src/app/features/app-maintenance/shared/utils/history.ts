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

const SIDE = /\s+(vorne|hinten)$/i;

/**
 * "Alu vorne" + "Alu hinten" heißen zusammen "Alu". Ist nur eine Seite dabei, bleibt sie stehen:
 * dann wurde auch nur dieses eine Laufrad gewechselt.
 */
function setNames(events: HistoryEvent[]): string[] {
  const titles = [...new Set(events.map((event) => event.title))];
  const base = (title: string) => title.replace(SIDE, '');
  return [
    ...new Set(
      titles.map((title) =>
        titles.some((other) => other !== title && base(other) === base(title))
          ? base(title)
          : title,
      ),
    ),
  ];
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
    const [on, off] = [setNames(mounted), setNames(parked)];
    if (on.length === 1 && off.length === 1 && on[0] !== off[0]) {
      return [{ ...mounted[0], title: on[0], replaced: off[0] }];
    }
    const entries = (names: string[], source: HistoryEvent[]) =>
      names.map((title) => ({
        ...source.find((entry) => entry.title.startsWith(title))!,
        title,
      }));
    return [...entries(off, parked), ...entries(on, mounted)];
  });
}

/** Der Satz zu einem Eintrag: was passiert ist, in der Sprache der Werkstatt. */
export function describeEvent(event: HistoryEntry): string {
  switch (event.kind) {
    case 'installed':
      return `${event.title} eingebaut`;
    case 'retired':
    case 'assembly_retired':
      return `${event.title} ausgemustert`;
    case 'checked':
      return event.condition_pct != null
        ? `${event.title} geprüft, noch ${event.condition_pct} %`
        : `${event.title} geprüft und freigegeben`;
    case 'done':
      return `${event.title} erledigt`;
    case 'mounted':
      return event.replaced
        ? `${event.replaced} → ${event.title} gewechselt`
        : `${event.title} aufgezogen`;
    case 'parked':
      return `${event.title} in den Keller`;
  }
}

export interface HistoryMonth {
  key: string;
  label: string;
  events: HistoryEvent[];
}

const MONTH = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric' });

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
