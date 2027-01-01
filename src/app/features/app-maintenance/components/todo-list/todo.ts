import { buildForecast } from '../../../app-dashboard/components/next-ride/forecast';
import { NextRideForecast } from '../../models/maintenance.models';
import {
  compareUrgency,
  daysUntilDue,
  DueItem,
  needsAttention,
  needsFirstCheck,
} from '../../shared/utils/utils';

/** Ein Rad mit allem, woraus seine Aufgaben entstehen. */
export interface TodoSource {
  bike: { id: number; name: string };
  due: DueItem[];
  forecast: NextRideForecast | null;
  kmPerDay: number;
}

export interface TodoEntry {
  key: string;
  bike: { id: number; name: string };
  item: DueItem;
  /** Warum etwas Grünes hier steht: "nach der Fahrt am Sa überfällig". */
  note: string | null;
  /** Nur zum Sortieren. */
  days: number | null;
}

export interface Todo {
  entries: TodoEntry[];
  /** Was als Nächstes kommt, wenn nichts zu tun ist. */
  next: TodoEntry | null;
  /** Für jedes Rad gibt es eine Prognose, die leere Liste gilt also auch danach. */
  pastNextRide: boolean;
  /** Der Satz darüber nennt das Rad nicht, also muss es an der Zeile stehen. */
  nameBikes: boolean;
}

/** Was die nächste Fahrt über eine Grenze schiebt, je Posten in Worten. */
function rideNotes(source: TodoSource): Map<string, string> {
  const notes = new Map<string, string>();
  const view = source.forecast && buildForecast(source.forecast, source.due);
  if (view?.kind !== 'ready') return notes;
  const when = view.day
    ? $localize`nach der Fahrt am ${view.day}:day:`
    : $localize`nach der nächsten Fahrt`;
  for (const { item, then } of view.checks) {
    notes.set(
      item.key,
      `${when} ${then === 'critical' ? $localize`überfällig` : $localize`bald fällig`}`,
    );
  }
  return notes;
}

/**
 * Die eine Liste "Zu tun", auf der Startseite über alle Räder, in der Werkstatt für eins: was
 * überfällig oder bald fällig ist, dazu Grünes, das die nächste Fahrt nicht hält. Ganz hinten, was mit
 * einem gebrauchten Rad ohne km kam und einmal geprüft werden muss.
 */
export function buildTodo(sources: TodoSource[]): Todo {
  const all = sources.flatMap((source) => {
    const notes = rideNotes(source);
    return source.due.map(
      (item): TodoEntry => ({
        key: `${source.bike.id}-${item.key}`,
        bike: source.bike,
        item,
        note: notes.get(item.key) ?? null,
        days: daysUntilDue(item, source.kmPerDay),
      }),
    );
  });
  all.sort(compareUrgency);

  const entries = all.filter(
    (entry) => needsAttention(entry.item) || entry.note !== null || needsFirstCheck(entry.item),
  );
  const bikes = new Set(entries.map((entry) => entry.bike.id));

  return {
    entries,
    nameBikes:
      bikes.size > 1 ||
      (sources.length > 1 && !entries.some((entry) => needsAttention(entry.item))),
    next: all.find((entry) => entry.item.status === 'ok' && entry.item.ratio !== null) ?? null,
    pastNextRide:
      sources.length > 0 && sources.every((source) => !!source.forecast?.predicted_date),
  };
}
