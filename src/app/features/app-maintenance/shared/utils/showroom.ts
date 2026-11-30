import { WarnStatus } from '../../models/maintenance.models';
import { DueItem } from './utils';

export interface BikeVerdict {
  headline: string;
  lead: string;
  tone: WarnStatus;
}

/** "Kette, 150 km drüber" oder nur "Kette", wenn es keine Grenze gibt, gegen die man misst. */
function describe(item: DueItem): string {
  return item.remaining ? `${item.title}, ${item.remaining}` : item.title;
}

function things(amount: number): string {
  return amount === 1 ? 'eine Sache' : `${amount} Dinge`;
}

/**
 * Der eine Satz oben im Showroom. Anders als der Befund der Startseite (`app-dashboard`
 * `buildVerdict`) geht es um genau ein Rad, sein Name steht schon darüber. Bei einem einzigen
 * überfälligen Teil nennt die Überschrift das Teil selbst, das ist konkreter als eine Zahl.
 *
 * Bewusst kein "fahrbereit": ob man mit überfälligen Bremsbelägen fahren kann, weiß die App nicht.
 */
export function bikeVerdict(allDue: DueItem[]): BikeVerdict {
  if (allDue.length === 0) {
    return {
      headline: 'Noch nichts eingetragen.',
      lead: 'Trag in der Werkstatt die Teile ein, dann rechnet Kudos Care mit.',
      tone: 'unknown',
    };
  }

  const sorted = [...allDue].sort((a, b) => (b.ratio ?? -1) - (a.ratio ?? -1));
  const critical = sorted.filter((item) => item.status === 'critical');
  const warn = sorted.filter((item) => item.status === 'warn');

  if (critical.length > 0) {
    const more = warn.length > 0 ? ` Dazu ${things(warn.length)} bald fällig.` : '';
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
