import { figure, formatNumber, measure } from '../../../../shared/units/units';
import {
  AssembliesResponse,
  BikeAssembly,
  BikeComponent,
  BrakeType,
  ComponentSlot,
  MaintenanceInterval,
  WarnStatus,
} from '../../models/maintenance.models';

const STATUS_PRIORITY: WarnStatus[] = ['critical', 'warn', 'ok', 'unknown'];

/** Der schlechteste Status einer Sammlung — dieselbe Reihenfolge wie im Backend. */
export function worstStatus(statuses: WarnStatus[]): WarnStatus {
  return STATUS_PRIORITY.find((status) => statuses.includes(status)) ?? 'unknown';
}

/** Heute im lokalen Kalender. `toISOString()` wäre nach Mitternacht noch beim Vortag. */
export function todayIso(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

/** Fürs Backend: heute heißt "jetzt", nur ein anderer Tag wird mitgeschickt. */
export function dayParam(value: string | null | undefined): string | null {
  return value && value !== todayIso() ? value : null;
}

/** Verbrauchter Anteil für einen Balken: 0–100, auch wenn das Teil überfällig ist. */
export function ratioPercent(ratio: number | null | undefined): number {
  return ratio == null ? 0 : Math.min(Math.round(ratio * 100), 100);
}

export function partsLabel(count: number): string {
  return `${count} ${count === 1 ? $localize`Teil` : $localize`Teile`}`;
}

// ── Laufradsätze ─────────────────────────────────────────────────────────────

export interface WheelSet {
  key: string;
  name: string;
  wheels: BikeAssembly[];
  /** Mindestens ein Laufrad ist gerade am Rad. */
  onBike: boolean;
  /** Alle Laufräder des Satzes sind am Rad, es gibt also nichts zu wechseln. */
  fullyOn: boolean;
  status: WarnStatus;
}

/**
 * "Carbon vorne" + "Carbon hinten" heißen als Satz "Carbon". Ohne gemeinsames erstes Wort
 * bleiben beide Namen stehen: raten wäre schlimmer als ein langer Titel.
 */
function setName(wheels: BikeAssembly[]): string {
  if (wheels.length === 1) return wheels[0].display_name;
  const firstWords = wheels.map((wheel) => wheel.name.trim().split(/\s+/)[0] ?? '');
  if (firstWords[0] && firstWords.every((word) => word === firstWords[0])) return firstWords[0];
  if (wheels.every((wheel) => !wheel.name.trim())) return $localize`Laufradsatz`;
  return wheels.map((wheel) => wheel.display_name).join(' + ');
}

/** Fasst gekoppelte Laufräder zu Sätzen zusammen — der Satz am Rad steht vorne. */
export function buildWheelSets(assemblies: BikeAssembly[]): WheelSet[] {
  const wheels = assemblies.filter((assembly) => assembly.group_detail.kind === 'assembly');
  const byId = new Map(wheels.map((wheel) => [wheel.id, wheel]));
  const seen = new Set<number>();
  const sets: WheelSet[] = [];

  for (const wheel of wheels) {
    if (seen.has(wheel.id)) continue;
    const members: BikeAssembly[] = [];
    const queue = [wheel];
    while (queue.length) {
      const current = queue.shift()!;
      if (seen.has(current.id)) continue;
      seen.add(current.id);
      members.push(current);
      for (const linkedId of current.linked_assembly_ids) {
        const linked = byId.get(linkedId);
        if (linked) queue.push(linked);
      }
    }
    members.sort((a, b) => a.group_detail.sort_order - b.group_detail.sort_order);
    sets.push({
      key: members.map((member) => member.id).join('-'),
      name: setName(members),
      wheels: members,
      onBike: members.some((member) => member.is_active),
      fullyOn: members.every((member) => member.is_active),
      status: worstStatus(members.map((member) => member.worst_status)),
    });
  }

  return sets.sort((a, b) => Number(b.onBike) - Number(a.onBike));
}

// ── Rad | Keller ─────────────────────────────────────────────────────────────

/** Ein Stück auf der Tafel: ein Laufradsatz oder eine Baugruppe mit Alternative. */
export interface BoardEntry {
  key: string;
  name: string;
  kind: 'wheelset' | 'area';
  members: BikeAssembly[];
  /** Worüber der Wechsel läuft: ein Mitglied, das noch nicht am Rad ist. */
  target: BikeAssembly;
  status: WarnStatus;
  /** Nur ein Teil des Satzes ist am Rad (z.B. nur das Vorderrad getauscht). */
  partial: boolean;
  /** Bei Bereichen im Keller: was am Rad gerade an dieser Stelle sitzt. */
  instead: string | null;
}

export interface Board {
  rad: BoardEntry[];
  keller: BoardEntry[];
}

/**
 * Teilt alles, was sich wechseln lässt, an der Linie zwischen Rad und Keller auf.
 * Laufradsätze immer; Bereiche (Bremse, Cockpit) nur, wenn es von ihnen eine zweite Instanz
 * gibt — eine Bremse ohne Alternative hat im Keller nichts zu suchen und steht nur unter
 * Baugruppen.
 */
export function buildBoard(active: BikeAssembly[], parked: BikeAssembly[]): Board {
  const board: Board = { rad: [], keller: [] };

  for (const set of buildWheelSets([...active, ...parked])) {
    const entry: BoardEntry = {
      key: `w${set.key}`,
      name: set.name,
      kind: 'wheelset',
      members: set.wheels,
      target: set.wheels.find((wheel) => !wheel.is_active) ?? set.wheels[0],
      status: set.status,
      partial: set.onBike && !set.fullyOn,
      instead: null,
    };
    (set.onBike ? board.rad : board.keller).push(entry);
  }

  const parkedAreas = parked.filter((assembly) => assembly.group_detail.kind === 'area');
  const groupsWithAlternative = new Set(parkedAreas.map((assembly) => assembly.group));
  const activeByGroup = new Map(
    active
      .filter((assembly) => assembly.group_detail.kind === 'area')
      .map((assembly) => [assembly.group, assembly]),
  );

  for (const [group, assembly] of activeByGroup) {
    if (!groupsWithAlternative.has(group)) continue;
    board.rad.push(areaEntry(assembly, null));
  }
  for (const assembly of parkedAreas) {
    board.keller.push(areaEntry(assembly, activeByGroup.get(assembly.group)?.display_name ?? null));
  }

  return board;
}

function areaEntry(assembly: BikeAssembly, instead: string | null): BoardEntry {
  return {
    key: `a${assembly.id}`,
    name: assembly.display_name,
    kind: 'area',
    members: [assembly],
    target: assembly,
    status: assembly.worst_status,
    partial: false,
    instead,
  };
}

// ── Was als Nächstes dran ist ────────────────────────────────────────────────

export interface DueItem {
  key: string;
  ratio: number | null;
  status: WarnStatus;
  title: string;
  where: string;
  detail: string;
  /** "noch 709 km" bzw. "863 km drüber": die Zahl, nach der man handelt. */
  remaining: string;
  /** Dieselbe Zahl zum Zeichnen: negativ heißt drüber. */
  left?: { value: number; unit: 'km' | 'days' } | null;
  /** Null bei Alt-Plätzen ohne Baugruppe. */
  assembly: BikeAssembly | null;
  slot?: ComponentSlot;
  component?: BikeComponent;
  interval?: MaintenanceInterval;
}

/** „Kette, noch 709 km“ oder nur „Kette“, wenn es keine Grenze gibt, gegen die man misst. */
export const describeDue = (item: DueItem): string =>
  item.remaining ? `${item.title}, ${item.remaining}` : item.title;

const formatCount = (value: number): string => formatNumber(value);

const hard = (text: string): string => text.replace(' ', '\u00a0');
const days = (count: number): string =>
  hard(count === 1 ? $localize`1 Tag` : $localize`${formatCount(count)}:count: Tage`);

/**
 * Abstand zur Grenze in Worten. Über der Grenze zählt die Zahl weiter, statt bei 100 % zu enden.
 * Geschütztes Leerzeichen, damit im Satz nie die Einheit allein in die nächste Zeile rutscht.
 */
function distanceToLimit(used: number, limit: number, unit: 'km' | 'days'): string {
  const left = Math.round(limit - used);
  if (left === 0) return $localize`jetzt fällig`;
  const amount = unit === 'km' ? hard(measure(Math.abs(left), 'distance')) : days(Math.abs(left));
  return left > 0 ? $localize`noch ${amount}:amount:` : $localize`${amount}:amount: drüber`;
}

/**
 * Wie weit ist das Teil? Die Zahl kommt aus `wear_basis`, also von der Achse, die auch die Ampel
 * bestimmt. Selbst aus Gesamt-km gerechnet stand nach einer Freigabe „863 km drüber“ neben Grün.
 * Die Warn-Mails formulieren aus demselben Feld (Backend `presentation.py::wear_line`).
 */
export function partRemaining(component: Pick<BikeComponent, 'wear_basis'>): string {
  const basis = component.wear_basis;
  return basis ? distanceToLimit(basis.used, basis.limit, basis.unit) : '';
}

/** Die Achse, die beim Intervall zuerst fällig wird. */
function intervalAxis(
  interval: MaintenanceInterval,
): { used: number; limit: number; unit: 'km' | 'days' } | null {
  const kmRatio = interval.interval_km ? interval.km_since / interval.interval_km : null;
  const daysRatio =
    interval.interval_days && interval.days_since != null
      ? interval.days_since / interval.interval_days
      : null;
  if (kmRatio === null && daysRatio === null) return null;
  if (kmRatio !== null && (daysRatio === null || kmRatio >= daysRatio)) {
    return { used: interval.km_since, limit: interval.interval_km!, unit: 'km' };
  }
  return { used: interval.days_since!, limit: interval.interval_days!, unit: 'days' };
}

export function intervalRemaining(interval: MaintenanceInterval): string {
  if (needsFirstCheck({ status: interval.status, interval })) return '';
  const axis = intervalAxis(interval);
  return axis ? distanceToLimit(axis.used, axis.limit, axis.unit) : '';
}

function leftOf(
  axis: { used: number; limit: number; unit: 'km' | 'days' } | null | undefined,
): DueItem['left'] {
  return axis ? { value: axis.limit - axis.used, unit: axis.unit } : null;
}

/**
 * Was das Wetter auf die Kilometer aufschlägt, null wenn es nichts Sichtbares ist. Unter 1 %
 * wäre der Unterschied nur Rundungsrauschen und die zweite Zahl eine Ablenkung.
 */
export function weatherSurplusKm(component: BikeComponent): number | null {
  const weather = component.weather_wear_km;
  if (weather == null || !component.wear_km) return null;
  const surplus = weather - component.wear_km;
  return surplus >= component.wear_km * 0.01 ? surplus : null;
}

/**
 * Der Tacho-Stand hinter einer Wetter-Zahl, über denselben Zeitraum wie sie: nach einer Prüfung
 * ab der Prüfung. Null, wenn das Wetter nicht die Achse ist, die zählt, oder kaum etwas aufschlägt.
 */
export function tachoKm(component: BikeComponent): number | null {
  const basis = component.wear_basis;
  if (!basis?.weather || !basis.tacho) return null;
  return basis.used - basis.tacho >= basis.tacho * 0.01 ? basis.tacho : null;
}

export function tachoRatio(component: BikeComponent): number | null {
  const tacho = tachoKm(component);
  return tacho === null ? null : tacho / component.wear_basis!.limit;
}

/** „3.312 von 5.000 km“ */
export const kmOf = (used: number, limit: number): string =>
  $localize`${figure(used, 'distance')}:used: von ${measure(limit, 'distance')}:limit:`;
export const daysOf = (used: number, limit: number): string =>
  $localize`${formatCount(used)}:used: von ${formatCount(limit)}:limit: Tagen`;

/**
 * Gefahrene km eines Teils in Worten. Kam es ohne km vom Vorbesitzer (Rad-Pass), zählt die Zahl erst
 * ab der Übernahme, und das muss dabeistehen: „0 km“ an einer alten Kette wäre falsch.
 */
export function partMileage(component: Pick<BikeComponent, 'wear_km' | 'km_gap'>): string {
  const km = hard(measure(component.wear_km, 'distance'));
  if (!component.km_gap) return km;
  return component.wear_km < 1
    ? $localize`Kilometer unbekannt`
    : $localize`${km}:km: seit der Übernahme`;
}

/** Die Herleitung zu `partRemaining()`: „3.312 von 5.000 km seit der Prüfung“. */
export function partDetail(component: BikeComponent): string {
  const basis = component.wear_basis;
  if (!basis) return partMileage(component);
  const text =
    basis.unit === 'km' ? kmOf(basis.used, basis.limit) : daysOf(basis.used, basis.limit);
  if (basis.weather) {
    return basis.since_check
      ? $localize`${text}:text: mit Wetter seit der Prüfung`
      : $localize`${text}:text: mit Wetter`;
  }
  return basis.since_check ? $localize`${text}:text: seit der Prüfung` : text;
}

function intervalDetail(interval: MaintenanceInterval): string {
  if (interval.interval_km) {
    return kmOf(interval.km_since, interval.interval_km);
  }
  if (interval.interval_days && interval.days_since != null) {
    return daysOf(interval.days_since, interval.interval_days);
  }
  return $localize`Pflege`;
}

/**
 * Teile und Intervalle auf derselben Kennzahl (verbrauchter Anteil), damit "als Nächstes
 * dran" eine echte Reihenfolge ist statt zweier Listen. Posten ohne Datenbasis stehen hinten.
 */
export function buildDueList(
  assemblies: BikeAssembly[],
  ungroupedSlots: ComponentSlot[] = [],
): DueItem[] {
  const items: DueItem[] = [];
  for (const assembly of assemblies) {
    for (const slot of assembly.slots) addPart(items, slot, assembly);
    for (const interval of assembly.intervals) {
      const open = needsFirstCheck({ status: interval.status, interval });
      items.push({
        key: `interval-${interval.id}`,
        ratio: interval.usage_ratio,
        status: interval.status,
        title: interval.label,
        where: assembly.display_name,
        detail: open ? $localize`einmal erledigen, dann zählt es ab da` : intervalDetail(interval),
        remaining: open ? $localize`Stand unbekannt` : intervalRemaining(interval),
        left: open ? null : leftOf(intervalAxis(interval)),
        assembly,
        interval,
      });
    }
  }
  // Teile ohne Baugruppe zählen in der Ampel des Rads mit, also auch hier.
  for (const slot of ungroupedSlots) addPart(items, slot, null);
  return items.sort((a, b) => (b.ratio ?? -1) - (a.ratio ?? -1));
}

/** Alles, was gerade am Rad ist — dieselbe Menge, aus der das Backend die Ampel bildet. */
export function garageDue(garage: AssembliesResponse | null | undefined): DueItem[] {
  return garage ? buildDueList(garage.assemblies, garage.ungrouped_slots) : [];
}

function addPart(items: DueItem[], slot: ComponentSlot, assembly: BikeAssembly | null): void {
  const component = slot.mounted_component;
  if (!component) return;
  const open = needsFirstCheck({ status: component.warn_status_overall, component });
  items.push({
    key: `part-${component.id}`,
    ratio: component.wear_ratio,
    status: component.warn_status_overall,
    title: slot.display_name,
    where: assembly?.display_name ?? $localize`Ohne Baugruppe`,
    detail: open ? $localize`einmal prüfen, dann zählt es ab da` : partDetail(component),
    remaining: open ? $localize`Stand unbekannt` : partRemaining(component),
    left: open ? null : leftOf(component.wear_basis),
    assembly,
    slot,
    component,
  });
}

/**
 * Kam ohne km vom Vorbesitzer: einmal prüfen oder erledigen, ab da rechnet Kudos Care weiter. Ein
 * Teil ohne Grenze ist auch „unbekannt“, aber daran gibt es nichts zu tun.
 */
export function needsFirstCheck(item: Pick<DueItem, 'status' | 'component' | 'interval'>): boolean {
  return item.status === 'unknown' && !!(item.component ?? item.interval)?.km_gap;
}

/** Überfällig oder bald fällig: das, was auf die Tafel der Werkstatt gehört. */
export function needsAttention(item: DueItem): boolean {
  return item.status === 'warn' || item.status === 'critical';
}

/** So weit zurück zählt der Fahrrhythmus: länger, und eine Winterpause gälte noch im Mai. */
const RHYTHM_DAYS = 90;
const DAY_MS = 86_400_000;

/** Gefahrene Kilometer je Tag mit diesem Rad, 0 ohne Fahrten in den letzten 90 Tagen. */
export function kmPerDay(
  rides: { bike: number | null; distance: number | null; start_date: string | null }[],
  bikeId: number,
  now = Date.now(),
): number {
  const since = now - RHYTHM_DAYS * DAY_MS;
  const meters = rides
    .filter((ride) => ride.bike === bikeId && Date.parse(ride.start_date ?? '') >= since)
    .reduce((sum, ride) => sum + (ride.distance ?? 0), 0);
  return meters / 1000 / RHYTHM_DAYS;
}

/**
 * In wie vielen Tagen etwas fällig wird, negativ heißt schon drüber. Nur zum Sortieren: 4 Tage und
 * 60 km lassen sich sonst nicht vergleichen. Nie anzeigen, die Umrechnung ist eine Schätzung.
 * Null ohne Grenze und bei km ohne Fahrten.
 */
export function daysUntilDue(item: DueItem, kmPerDay: number): number | null {
  if (!item.left) return null;
  if (item.left.unit === 'days') return item.left.value;
  return kmPerDay > 0 ? item.left.value / kmPerDay : null;
}

const URGENCY: Record<WarnStatus, number> = { critical: 0, warn: 1, ok: 2, unknown: 3 };

/**
 * Die Reihenfolge jeder Aufgabenliste: erst Überfälliges, dann bald Fälliges, darin das Eiligste
 * zuerst. Was sich nicht in Tagen sagen lässt, steht je Gruppe hinten, nach verbrauchtem Anteil:
 * ein Rad, das seit drei Monaten steht, eilt nicht.
 */
export function compareUrgency(
  a: { item: DueItem; days: number | null },
  b: { item: DueItem; days: number | null },
): number {
  return (
    URGENCY[a.item.status] - URGENCY[b.item.status] ||
    (a.days ?? Infinity) - (b.days ?? Infinity) ||
    (b.item.ratio ?? -1) - (a.item.ratio ?? -1)
  );
}

export function sortByUrgency(items: DueItem[], kmPerDay: number): DueItem[] {
  return items
    .map((item) => ({ item, days: daysUntilDue(item, kmPerDay) }))
    .sort(compareUrgency)
    .map(({ item }) => item);
}

// ── Kettenpflege ─────────────────────────────────────────────────────────────

const CHAIN = /kette|chain|catena/i;
const WAX = /wachs|wax|cera/i;
const OIL = /öl|schmier|\b(oil|lube)|lubrific|olio/i;

/**
 * Womit eine Pflege die Kette schmiert, null wenn sie es nicht tut. Am Namen erkannt wie im
 * Backend (`views.py::_interval_kind_for_template`), der Katalog hat dafür kein Feld. Der Name
 * kommt in der Sprache der Oberfläche an, ein selbst getippter in irgendeiner.
 */
export function chainLube(name: string): 'wax' | 'oil' | null {
  if (!CHAIN.test(name)) return null;
  if (WAX.test(name)) return 'wax';
  return OIL.test(name) ? 'oil' : null;
}

/**
 * Wachs hält nicht auf einer geölten Kette, beides zugleich gibt es also nicht. Tauch- und
 * Tropfwachs schließen sich dagegen nicht aus: viele frischen zwischen zwei Bädern nach.
 */
export function lubesConflict(a: string, b: string): boolean {
  const [first, second] = [chainLube(a), chainLube(b)];
  return first !== null && second !== null && first !== second;
}

// ── Wohin ein Teil passt ─────────────────────────────────────────────────────

/** Alle Baugruppen des Rads, die nicht ausgemustert sind. */
export function liveAssemblies(garage: AssembliesResponse): BikeAssembly[] {
  return [...garage.assemblies, ...garage.parked_assemblies];
}

/** Plätze gleicher Art an anderen Baugruppen — dorthin kann ein Teil umziehen. */
export function moveTargets(
  garage: AssembliesResponse,
  template: number,
  currentSlot: number,
): { slot: ComponentSlot; assembly: BikeAssembly }[] {
  const targets: { slot: ComponentSlot; assembly: BikeAssembly }[] = [];
  for (const assembly of liveAssemblies(garage)) {
    for (const slot of assembly.slots) {
      if (slot.template === template && slot.id !== currentSlot) {
        targets.push({ slot, assembly });
      }
    }
  }
  return targets;
}

/** Plätze, deren montiertes Teil nicht zur Bremse passt (Scheibenbeläge an der Felgenbremse). */
export function slotsNotFitting(slots: ComponentSlot[], brake: BrakeType): ComponentSlot[] {
  return slots.filter((slot) => {
    const fits = slot.template_detail.brake_types ?? [];
    return slot.mounted_component !== null && fits.length > 0 && !fits.includes(brake);
  });
}
