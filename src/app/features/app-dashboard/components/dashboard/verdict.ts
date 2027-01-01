import { listOf } from '../../../../core/i18n/list-of';
import { BikeList, WarnStatus } from '../../../app-maintenance/models/maintenance.models';
import { describeDue, DueItem, needsFirstCheck } from '../../../app-maintenance/shared/utils/utils';

/** Ein Rad mit allem, was daran gerade Lebensdauer verbraucht. */
export interface BikeDue {
  bike: BikeList;
  due: DueItem[];
}

export interface Verdict {
  headline: string;
  lead: string;
  tone: WarnStatus;
}

const count = (items: DueItem[], status: WarnStatus): number =>
  items.filter((item) => item.status === status).length;

const names = (entries: BikeDue[]): string => listOf(entries.map((entry) => entry.bike.name));

/** Ganze Sätze statt Satzteile: in anderen Sprachen stehen Ort und Verb woanders. */
function overdue(amount: number, bike: string | null): string {
  if (amount === 1) return $localize`Eine Sache am ${bike ?? ''}:bike: ist überfällig.`;
  return bike === null
    ? $localize`${amount}:count: Dinge sind überfällig.`
    : $localize`${amount}:count: Dinge am ${bike}:bike: sind überfällig.`;
}

/**
 * Der eine Satz oben auf der Startseite. Er beantwortet die Frage, wegen der man die App öffnet,
 * bevor man eine Zahl lesen muss, und zählt Dinge statt Räder: vorher stand hier "1 überfällig",
 * während die Rad-Seite daneben "6 überfällig" meldete.
 *
 * `missing` sind Räder, deren Stand nicht geladen hat. Dann spricht der Satz nicht mehr von
 * "deinen Rädern", sondern nennt die, von denen er etwas weiß. `retired` sind Räder im Ruhestand:
 * mit ihnen wäre ein neues Rad nicht das erste.
 */
export function buildVerdict(entries: BikeDue[], missing = 0, retired = 0): Verdict {
  if (entries.length === 0 && missing > 0) {
    return {
      headline: $localize`Deine Räder ließen sich nicht laden.`,
      lead: $localize`Ob etwas ansteht, lässt sich deshalb gerade nicht sagen.`,
      tone: 'unknown',
    };
  }

  if (entries.length === 0) {
    return {
      headline:
        retired > 0
          ? $localize`Gerade ist kein Rad in Gebrauch.`
          : $localize`Leg dein erstes Rad an.`,
      lead: $localize`Dann seine Teile. Ab der ersten Fahrt rechnet Kudos Care mit.`,
      tone: 'unknown',
    };
  }

  const withParts = entries.filter((entry) => entry.due.length > 0);
  if (withParts.length === 0) {
    return {
      headline:
        entries.length === 1
          ? $localize`${entries[0].bike.name}:name: ist noch nicht eingerichtet.`
          : missing > 0
            ? $localize`${names(entries)}:names: sind noch nicht eingerichtet.`
            : $localize`Deine Räder sind noch nicht eingerichtet.`,
      lead: $localize`Trag die Teile ein, dann rechnet Kudos Care mit.`,
      tone: 'unknown',
    };
  }

  const all = withParts
    .flatMap((entry) => entry.due.map((item) => ({ item, bike: entry.bike })))
    .sort((a, b) => (b.item.ratio ?? -1) - (a.item.ratio ?? -1));
  const items = all.map((entry) => entry.item);
  const critical = count(items, 'critical');
  const warn = count(items, 'warn');
  const first = all[0];
  const affected = (status: WarnStatus): BikeDue[] =>
    withParts.filter((entry) => count(entry.due, status) > 0);
  // Bei mehreren Rädern muss dabeistehen, an welchem das Erste hängt.
  const many = withParts.length > 1;
  const start = many
    ? $localize`Zuerst am ${first.bike.name}:bike:: ${describeDue(first.item)}:item:.`
    : $localize`Zuerst: ${describeDue(first.item)}:item:.`;

  if (critical > 0) {
    const bikes = affected('critical');
    const more =
      warn === 1
        ? $localize`Dazu eine Sache bald fällig.`
        : $localize`Dazu ${warn}:count: Dinge bald fällig.`;
    return {
      headline: overdue(critical, bikes.length === 1 ? bikes[0].bike.name : null),
      lead: warn > 0 ? `${start} ${more}` : start,
      tone: 'critical',
    };
  }

  if (warn > 0) {
    const bikes = affected('warn');
    return {
      headline:
        bikes.length === 1
          ? $localize`Am ${bikes[0].bike.name}:name: wird bald etwas fällig.`
          : $localize`An deinen Rädern wird bald etwas fällig.`,
      lead: start,
      tone: 'warn',
    };
  }

  // Ein übernommenes Rad ohne km des Vorbesitzers: „alles in Ordnung“ weiß hier niemand.
  const unchecked = withParts.filter((entry) => entry.due.some(needsFirstCheck));
  if (unchecked.length > 0) {
    return {
      headline: $localize`Prüf ${names(unchecked)}:bikes: einmal durch.`,
      lead: $localize`Vom Vorbesitzer fehlen Kilometer. Ab der Prüfung rechnet Kudos Care mit.`,
      tone: 'unknown',
    };
  }

  const next = first.item.ratio === null ? null : first;
  return {
    headline:
      withParts.length === 1
        ? $localize`Am ${withParts[0].bike.name}:name: ist alles in Ordnung.`
        : missing > 0
          ? $localize`Alles in Ordnung an ${names(withParts)}:bikes:.`
          : $localize`An deinen Rädern ist alles in Ordnung.`,
    lead: next
      ? many
        ? $localize`Als Nächstes am ${next.bike.name}:bike:: ${describeDue(next.item)}:item:.`
        : $localize`Als Nächstes: ${describeDue(next.item)}:item:.`
      : $localize`Für die eingetragenen Teile ist noch keine Lebensdauer hinterlegt.`,
    tone: 'ok',
  };
}
