import { formatDay } from '../../../core/i18n/day-pipe';
import { LOCALE } from '../../../core/i18n/language';
import { formatNumber, measure, percent } from '../../../shared/units/units';
import { WarnStatus } from '../../app-maintenance/models/maintenance.models';
import {
  collapseSwitches,
  describeEvent,
  eventLifetime,
  HistoryEntry,
} from '../../app-maintenance/shared/utils/history';
import {
  PassCare,
  PassEvent,
  PassPartState,
  PassReading,
  PassSegment,
  PassSheet,
} from '../models/pass.models';
import { partRemaining } from '../../app-maintenance/shared/utils/utils';
import { shortCare } from './timeline';

/** Was in einem Monat am Rad geschah, in Sätzen. Dasselbe steht neben der Zeichnung und im Verlauf. */
export interface PassMonth {
  /** `2026-08` */
  key: string;
  label: string;
  entries: PassEntry[];
  /** Die Stellen am Rad, an denen etwas geschah. */
  places: ReadonlySet<string>;
}

export interface PassEntry {
  place: string | null;
  text: string;
  detail: string;
  /** Später nachgetragen. */
  late: boolean;
  kind: 'swap' | 'check' | 'care' | 'setup' | 'handover';
}

/** So viele neue Teile auf einmal sind kein Umbau, sondern das Eintragen des Rads. */
const SETUP_PARTS = 4;

const MONTH = new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric', timeZone: 'UTC' });
/** „August 2026“ zu `2026-08`. */
export const monthLabel = (key: string): string => MONTH.format(new Date(`${key}-01T00:00:00Z`));

/** Was gemessen wurde, in der Sprache des Werkzeugs. Leer bei einer Freigabe ohne Messung. */
export function readingText(reading: PassReading): string {
  const { measure_kind: kind, measure_value: value, condition_pct: condition } = reading;
  if (kind === 'chain_wear' && value !== null) {
    return value === 0
      ? $localize`Kettenlehre unter ${formatNumber(0.5, 2)}:limit:`
      : $localize`Kettenlehre bei ${formatNumber(value, 2)}:value:`;
  }
  if (kind === 'pad_mm' && value !== null) {
    return $localize`${formatNumber(value, 1)}:value: mm Belag`;
  }
  return condition !== null ? $localize`noch ${percent(condition)}:percent:` : '';
}

/** Neueste zuerst, wie der Server. */
export function buildMonths(sheet: PassSheet): PassMonth[] {
  const byMonth = new Map<string, PassEvent[]>();
  for (const event of sheet.events) {
    const key = event.date.slice(0, 7);
    byMonth.set(key, [...(byMonth.get(key) ?? []), event]);
  }
  return [...byMonth].map(([key, events]) => ({
    key,
    label: monthLabel(key),
    entries: entriesOf(events, sheet),
    places: new Set(events.flatMap((event) => event.place ?? [])),
  }));
}

function entriesOf(events: PassEvent[], sheet: PassSheet): PassEntry[] {
  const isSetup = (event: PassEvent) => event.kind === 'installed' && !event.replaces;
  const setup = events.filter(isSetup);
  const grouped = setup.length >= SETUP_PARTS;
  // Ausgemustert steht schon beim neuen Teil, das seinen Platz nahm.
  const replaced = new Set(
    events.filter((event) => event.replaces).map((event) => `${event.date}|${event.part}`),
  );
  // Wer ein Rad einträgt, zieht dabei auch die Laufräder auf. Das sagt schon die Zeile dazu.
  const setupDays = new Set(grouped ? setup.map((event) => event.date) : []);
  const rest = events.filter(
    (event) =>
      event.kind !== 'done' &&
      !(event.kind === 'mounted' && setupDays.has(event.date)) &&
      !(grouped && isSetup(event)) &&
      !(event.kind === 'retired' && replaced.has(`${event.date}|${event.part}`)),
  );

  const entries = collapseSwitches(
    rest.map((event) => ({ ...event, assembly_id: null, condition_pct: null, note: '' })),
  ).map((entry) => describe(entry as HistoryEntry & PassEvent, sheet));
  if (grouped) {
    entries.push({
      place: null,
      text: $localize`${setup.length}:count: Teile eingetragen`,
      detail: '',
      late: setup.some((event) => event.on_time === false),
      kind: 'setup',
    });
  }
  return [...entries, ...careEntries(events)];
}

function describe(event: HistoryEntry & PassEvent, sheet: PassSheet): PassEntry {
  const base = { place: event.place, late: event.on_time === false };
  if (event.kind === 'checked') {
    const check = sheet.places
      .find((place) => place.key === event.place)
      ?.parts.find((part) => part.name === event.part)
      ?.checks.find((reading) => reading.date === event.date);
    return {
      ...base,
      text: $localize`${event.part || event.title}:name: geprüft`,
      detail: check ? readingText(check) : '',
      kind: 'check',
    };
  }
  return {
    ...base,
    text: describeEvent(event),
    detail: eventLifetime(event) || event.product,
    kind: event.kind === 'handed_over' ? 'handover' : 'swap',
  };
}

/** Dieselbe Pflege steht im Monat einmal, mit ihrer Zahl. */
function careEntries(events: PassEvent[]): PassEntry[] {
  const byName = new Map<string, PassEvent[]>();
  for (const event of events) {
    if (event.kind !== 'done') continue;
    const key = `${event.place}|${event.title}`;
    byName.set(key, [...(byName.get(key) ?? []), event]);
  }
  return [...byName.values()].map((done) => ({
    place: done[0].place,
    text: shortCare(done[0].title),
    detail: done.length > 1 ? $localize`${done.length}:count:-mal erledigt` : $localize`erledigt`,
    late: done.some((event) => event.on_time === false),
    kind: 'care' as const,
  }));
}

// ── Der Befund ───────────────────────────────────────────────────────────────

export interface VerdictLine {
  status: WarnStatus;
  text: string;
}

const NAMED = 3;

function nameList(names: string[]): string {
  const shown = names.slice(0, NAMED).join(', ');
  const more = names.length - NAMED;
  return more > 0 ? $localize`${shown}:names: und ${more}:count: weitere` : shown;
}

/**
 * Wie das Rad heute dasteht. Nur, was sich aus Kilometern, Tagen und Prüfungen sagen lässt: ob es
 * fahrbereit ist, weiß der Pass nicht und behauptet es auch nicht.
 */
export function passVerdict(sheet: PassSheet): VerdictLine[] {
  const things = sheet.places
    .filter((place) => !place.in_cellar)
    .flatMap((place) => [
      ...place.parts.flatMap((part) =>
        part.mounted ? [{ name: part.name, status: part.mounted.status }] : [],
      ),
      ...place.care.map((care) => ({ name: shortCare(care.name), status: care.status })),
    ]);
  const named = (status: WarnStatus) =>
    things.filter((thing) => thing.status === status).map((thing) => thing.name);
  const [overdue, soon, unknown, ok] = [
    named('critical'),
    named('warn'),
    named('unknown'),
    named('ok'),
  ];

  const lines: VerdictLine[] = [];
  if (overdue.length) {
    lines.push({ status: 'critical', text: $localize`Überfällig: ${nameList(overdue)}:names:` });
  }
  if (soon.length) {
    lines.push({ status: 'warn', text: $localize`Bald fällig: ${nameList(soon)}:names:` });
  }
  if (ok.length) {
    lines.push({
      status: 'ok',
      text: unknown.length
        ? $localize`In Ordnung: ${nameList(ok)}:names:`
        : overdue.length || soon.length
          ? $localize`Alles andere ist in Ordnung`
          : $localize`Zurzeit ist nichts fällig`,
    });
  }
  if (unknown.length) {
    lines.push({
      status: 'unknown',
      text: ok.length
        ? $localize`Ohne Angabe: ${nameList(unknown)}:names:`
        : $localize`Wie weit die Teile verschlissen sind, steht hier nicht`,
    });
  }
  return lines;
}

// ── Kilometer ────────────────────────────────────────────────────────────────

/** Die Maßlinie unter dem Rad. Anteile von 0 bis 1 der ganzen Linie. */
export interface Mileage {
  text: string;
  detail: string;
  /** Selbst aufgezeichnet. */
  recorded: number;
  /** Davon auf nasser Straße. */
  wet: number;
}

export function mileage(sheet: PassSheet): Mileage | null {
  const { declared_km: declared, recorded } = sheet;
  const wetKm = recorded?.wet_km ?? 0;
  const wetText = wetKm >= 1 ? $localize`davon ${measure(wetKm, 'distance')}:wet: bei Nässe` : '';
  if (declared && declared > (recorded?.km ?? 0)) {
    return {
      text: measure(declared, 'distance'),
      detail: recorded
        ? $localize`laut Verkäufer, ${measure(recorded.km, 'distance')}:recorded: aufgezeichnet`
        : $localize`laut Verkäufer`,
      recorded: (recorded?.km ?? 0) / declared,
      wet: wetKm / declared,
    };
  }
  if (!recorded) return null;
  return {
    text: measure(recorded.km, 'distance'),
    detail: wetText || $localize`aufgezeichnet`,
    recorded: 1,
    wet: wetKm / recorded.km,
  };
}

/** Geschütztes Leerzeichen, damit „km“ nicht allein in die nächste Zeile rutscht. */
const fixed = (text: string): string => text.replace(' ', '\u00a0');

// ── Die Stückliste ───────────────────────────────────────────────────────────

/** „KMC X12 2.658 km, Shimano CN-M7100 2.832 km“: was vorher in diesem Platz war, neuestes zuerst. */
export function predecessors(segments: readonly PassSegment[]): string {
  return segments
    .filter((segment) => segment.end !== null)
    .reverse()
    .map((segment) =>
      segment.km !== null && segment.km >= 1
        ? `${segment.product} ${fixed(measure(segment.km, 'distance'))}`.trim()
        : segment.product,
    )
    .filter(Boolean)
    .join(', ');
}

/** Wie lange es noch hält, sonst das Wort zum Status. */
export function stateText(state: PassPartState): string {
  return state.status === 'unknown'
    ? $localize`Ohne Angabe`
    : partRemaining({ wear_basis: state.basis });
}

/** „Geprüft am 5. Dezember 2026, 1,6 mm Belag“ */
export function checkText(check: PassReading): string {
  const date = formatDay(check.date, 'medium');
  const reading = readingText(check);
  return reading
    ? $localize`Geprüft am ${date}:date:, ${reading}:reading:`
    : $localize`Geprüft am ${date}:date:`;
}

/** Das Wort zum Status einer Pflege. */
export function careStateText(status: WarnStatus): string {
  switch (status) {
    case 'ok':
      return $localize`In Ordnung`;
    case 'warn':
      return $localize`Bald fällig`;
    case 'critical':
      return $localize`Überfällig`;
    default:
      return $localize`Ohne Angabe`;
  }
}

/** „47-mal, zuletzt am 17. Dezember 2026“ */
export function careText(care: PassCare): string {
  if (!care.last_done) return $localize`Noch nicht gemacht`;
  const last = formatDay(care.last_done, 'medium');
  return care.done.length > 1
    ? $localize`${care.done.length}:count:-mal, zuletzt am ${last}:date:`
    : $localize`Zuletzt am ${last}:date:`;
}

// ── Wie sicher ist das? ──────────────────────────────────────────────────────

/** Woher die Angaben kommen und was der Pass nicht weiß. Jeder Satz nur, wenn er stimmt. */
export function trustNotes(sheet: PassSheet): string[] {
  const { entries } = sheet;
  const late = entries.total - entries.on_time;
  const notes: string[] = [];
  if (entries.total > 1) {
    notes.push(
      late === 0
        ? $localize`Alle ${entries.total}:total: Einträge entstanden am Tag selbst oder kurz danach.`
        : $localize`${entries.on_time}:onTime: von ${entries.total}:total: Einträgen entstanden am Tag selbst oder kurz danach, die übrigen wurden später nachgetragen.`,
    );
  }
  if (sheet.declared_km && sheet.declared_at) {
    notes.push(
      $localize`Den Kilometerstand hat der Besitzer am ${formatDay(sheet.declared_at, 'long')}:date: angegeben.`,
    );
  }
  if (sheet.incomplete) {
    notes.push(
      $localize`Manche Fahrten kamen von Strava oder Wahoo und dürfen Fremden nicht gezeigt werden. Deshalb fehlt bei einigen Teilen, wie weit sie gefahren sind.`,
    );
  } else if (sheet.recorded) {
    notes.push($localize`Die gefahrenen Kilometer stammen aus aufgezeichneten Fahrten.`);
  }
  notes.push(
    $localize`Kudos Care hat das Rad nicht gesehen, die Angaben kommen vom Besitzer. Schau es dir an und fahr es Probe, bevor du es kaufst.`,
  );
  return notes;
}
