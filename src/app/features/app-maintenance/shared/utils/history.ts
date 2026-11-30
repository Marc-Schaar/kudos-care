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

/** Der Satz zu einem Eintrag: was passiert ist, in der Sprache der Werkstatt. */
export function describeEvent(event: HistoryEvent): string {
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
      return `${event.title} aufgezogen`;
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
