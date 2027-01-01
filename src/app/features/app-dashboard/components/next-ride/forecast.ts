import { LOCALE } from '../../../../core/i18n/language';
import { measure } from '../../../../shared/units/units';
import { NextRideForecast, WarnStatus } from '../../../app-maintenance/models/maintenance.models';
import { DueItem } from '../../../app-maintenance/shared/utils/utils';

/** Ein Posten, den die nächste Fahrt über eine Grenze schiebt. */
export interface ForecastCheck {
  item: DueItem;
  then: WarnStatus;
}

export type ForecastView =
  | { kind: 'pending'; sentence: string }
  | {
      kind: 'ready';
      sentence: string;
      /** Der Fahrtag kurz ("Sa", "12. Jan."); null für heute und nach einer Pause. */
      day: string | null;
      checks: ForecastCheck[];
      /** "Danach überfällig: Kette." Leer, wenn die Fahrt nichts Neues fällig macht. */
      effect: string;
      basis: string;
    };

const RANK: Record<WarnStatus, number> = { unknown: 0, ok: 1, warn: 2, critical: 3 };

const km = (value: number): string => measure(value, 'distance');

/** Bis zum gleichen Wochentag der nächsten Woche ist ein Wochentag eindeutig, danach das Datum. */
const isThisWeek = (days: number): boolean => days < 7;

function format(date: string, options: Intl.DateTimeFormatOptions): string {
  // Mittags, damit keine Zeitzone den Tag verschiebt.
  return new Date(`${date}T12:00:00`).toLocaleDateString(LOCALE, options);
}

function when(date: string, days: number): string {
  if (days <= 0) return $localize`heute`;
  if (days === 1) return $localize`morgen`;
  return isThisWeek(days)
    ? $localize`:Wochentag|Wochentag:am ${format(date, { weekday: 'long' })}:format:`
    : $localize`:Datum|Datum:am ${format(date, { day: 'numeric', month: 'long' })}:format:`;
}

function rhythm(gapDays: number): string {
  const gap = Math.round(gapDays);
  if (gap <= 0) return $localize`meist mehrmals am Tag`;
  if (gap === 1) return $localize`meist täglich`;
  return $localize`meist alle ${gap}:gap: Tage`;
}

function effectSentence(checks: ForecastCheck[]): string {
  const names = (status: WarnStatus): string =>
    checks
      .filter((check) => check.then === status)
      .map((check) => check.item.title)
      .join(', ');
  const critical = names('critical');
  const warn = names('warn');
  return [
    critical && $localize`Danach überfällig: ${critical}:critical:.`,
    warn && $localize`Danach bald fällig: ${warn}:warn:.`,
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * Die Prognose in Worten. Die Rechnung macht der Server (dieselbe Projektion wie die
 * Vorhersage-Mail); hier wird nur zugeordnet und formuliert. Der Titel kommt aus den schon
 * geladenen `DueItem`s, damit dasselbe Teil nicht an zwei Stellen verschieden heißt.
 */
export function buildForecast(forecast: NextRideForecast, due: DueItem[]): ForecastView {
  if (!forecast.predicted_date) {
    const left = Math.max(forecast.min_rides - forecast.ride_count, 1);
    return {
      kind: 'pending',
      sentence:
        left === 1
          ? $localize`Noch eine Fahrt mit diesem Rad, dann schätzt Kudos Care, wann du wieder fährst und was bis dahin fällig wird.`
          : $localize`Noch ${left}:left: Fahrten mit diesem Rad, dann schätzt Kudos Care, wann du wieder fährst und was bis dahin fällig wird.`,
    };
  }

  const date = forecast.predicted_date;
  const days = forecast.days_until ?? 0;
  const distance = forecast.predicted_km ?? null;
  const about = distance ? km(distance) : null;

  const byKey = new Map(due.map((item) => [item.key, item]));
  const checks: ForecastCheck[] = [];
  for (const entry of forecast.items) {
    const item = byKey.get(`${entry.kind}-${entry.id}`);
    // Was heute schon fällig ist, macht nicht erst die Fahrt fällig.
    if (item && RANK[entry.status_then] > RANK[entry.status_today]) {
      checks.push({ item, then: entry.status_then });
    }
  }

  const count = forecast.rides_considered ?? 0;
  const gap = rhythm(forecast.median_gap_days ?? 0);
  return {
    kind: 'ready',
    sentence: forecast.is_overdue
      ? about
        ? $localize`Nach deinem Rhythmus wärst du schon wieder dran, rund ${about}:about:`
        : $localize`Nach deinem Rhythmus wärst du schon wieder dran`
      : about
        ? $localize`Wohl ${when(date, days)}:when:, rund ${about}:about:`
        : $localize`Wohl ${when(date, days)}:when:`,
    day:
      forecast.is_overdue || days <= 0
        ? null
        : format(
            date,
            isThisWeek(days) ? { weekday: 'short' } : { day: 'numeric', month: 'short' },
          ),
    checks,
    effect: effectSentence(checks),
    basis: about
      ? $localize`Geschätzt aus deinen letzten ${count}:count: Fahrten mit diesem Rad: ${gap}:gap:, meist ${about}:about:.`
      : $localize`Geschätzt aus deinen letzten ${count}:count: Fahrten mit diesem Rad: ${gap}:gap:.`,
  };
}
