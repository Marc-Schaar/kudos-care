// ── Enums ─────────────────────────────────────────────────────────────────────

export type BikeType =
  | 'road'
  | 'mtb'
  | 'gravel'
  | 'ebike_road'
  | 'ebike_mtb'
  | 'ebike_city'
  | 'city'
  | 'cx'
  | 'triathlon'
  | 'other';

export type ComponentCategory =
  | 'drivetrain'
  | 'brakes'
  | 'wheels'
  | 'suspension'
  | 'cockpit'
  | 'frame'
  | 'electric'
  | 'lighting'
  | 'accessories'
  | 'other';

export type WarnStatus = 'ok' | 'warn' | 'critical' | 'unknown';

export type MaintenanceKind = 'part' | 'consumable';

export type MaintenanceIntervalKind =
  | 'chain_lube'
  | 'sealant'
  | 'brake_bleed'
  | 'di2_charge'
  | 'battery'
  | 'custom';

// ── ComponentTemplate ─────────────────────────────────────────────────────────

/** Seite am Rad — ein Feld, kein Wort im Namen (Backend: MountPosition). */
export type MountPosition = 'front' | 'rear' | '';

/** `rim_bb`: Felgenbremse unter den Kettenstreben am Tretlager, gibt es nur hinten. */
export type BrakeType = 'disc' | 'disc_cable' | 'rim' | 'rim_bb';

export interface BikeBrakes {
  front: BrakeType;
  rear: BrakeType;
}

/**
 * `assembly` = physische Einheit, am Stück wechselbar (Laufrad). Davon darf es
 * mehrere je Rad geben, eine davon ist aufgezogen.
 * `area` = Teile am selben Ort, die unabhängig verschleißen (Bremse, Cockpit). Gibt
 * es je Rad einmal; getauscht wird dort pro Platz.
 */
export type GroupKind = 'assembly' | 'area';

export interface ComponentTemplate {
  id: number;
  name: string;
  /** Seite am Rad. Leer = ohne Seite. */
  position: MountPosition;
  category: ComponentCategory;
  category_display: string;
  applicable_bike_types: BikeType[];
  warn_km: number | null;
  warn_hours: number | null;
  warn_days: number | null;
  is_system: boolean;
  supports_condition_estimate: boolean;
  maintenance_kind: MaintenanceKind;
  default_in_group: boolean;
  /** Sitzt nicht auf dem Laufrad, muss aber dazu passen (Bremsbeläge, Scheiben). */
  follows_wheel: boolean;
  /** Zu welchen Bremsen das Teil passt. Leer = kein Bremsteil. */
  brake_types?: BrakeType[];
  /** Womit man den Zustand bei einer Prüfung angibt. */
  measure_kind?: MeasureKind;
  notes: string;
  group: number | null;
  group_name: string | null;
}

export interface CreateTemplatePayload {
  name: string;
  category: ComponentCategory;
  group: number;
  maintenance_kind: MaintenanceKind;
  applicable_bike_types: BikeType[];
  warn_km?: number | null;
  warn_days?: number | null;
}

// ── ComponentCheck ("Prüfen/Freigeben") ────────────────────────────────────────

/** Stufen, Kettenlehre (Längung in %, 0 = „unter 0,5“) oder Restbelag in mm. */
export type MeasureKind = 'estimate' | 'chain_wear' | 'pad_mm';

export interface ComponentCheckSummary {
  checked_at: string;
  condition_pct: number | null;
  /** Leer bei Prüfungen von vor den Messwerten oder ohne Zustandsangabe. */
  measure_kind?: MeasureKind | '';
  measure_value?: number | null;
  snooze_km: number | null;
  snooze_days: number | null;
  note: string;
}

export interface ComponentCheckPayload {
  /** Nur bei `estimate`; aus einem Messwert rechnet das Backend den Zustand selbst. */
  condition_pct?: number | null;
  measure_kind?: MeasureKind;
  measure_value?: number | null;
  snooze_km?: number | null;
  snooze_days?: number | null;
  note?: string;
}

/** Was die eigenen Prüfungen über die Lebensdauer sagen. Null = kein Vorschlag. */
export interface LifeEstimate {
  suggested_warn_km: number | null;
  current_warn_km: number | null;
  check_count: number;
}

// ── Component ─────────────────────────────────────────────────────────────────

/** montiert = am Platz, spare = im Keller und noch gut, retired = ausgemustert. */
export type ComponentStatus = 'mounted' | 'spare' | 'retired';

/** Ein Einsatz des Teils. Die km ergeben sich aus den Fahrten in diesem Zeitraum. */
export interface UsagePeriod {
  id: number;
  started_at: string;
  ended_at: string | null;
  km: number;
}

/**
 * Die Achse, die den Status bestimmt, in Zahlen. Nach einer Prüfung ab der Prüfung gezählt
 * und gegen das dabei gewählte „wieder prüfen in“, sonst ab dem Einbau gegen die Lebensdauer.
 */
export interface WearBasis {
  unit: 'km' | 'days';
  used: number;
  limit: number;
  /** Die km samt Wetteraufschlag. */
  weather: boolean;
  /** Nur auf der Wetter-Achse: die gefahrenen km desselben Zeitraums wie `used`. */
  tacho: number | null;
  since_check: boolean;
}

export interface BikeComponent {
  id: number;
  slot: number;
  /** Marke + Modell, sonst der Name des Platzes. */
  label: string;
  brand: string;
  model_name: string;
  status: ComponentStatus;
  is_mounted: boolean;
  installed_at: string | null;
  retired_at: string | null;
  /** Km, die das Teil schon hatte, bevor es hier erfasst wurde. */
  prior_km: number | null;
  notes: string;
  custom_warn_km: number | null;
  custom_warn_days: number | null;
  effective_warn_km: number | null;
  effective_warn_days: number | null;
  created_at: string;
  updated_at: string;
  wear_km: number;
  /** Die km davor sind unbekannt: das Rad wurde übernommen und fuhr mit Strava. */
  km_gap?: boolean;
  wear_days: number | null;
  /** Verbrauchter Anteil der Lebensdauer auf der schlechtesten Achse. */
  wear_ratio: number | null;
  /** Null ohne Grenze, gegen die man messen könnte. */
  wear_basis: WearBasis | null;
  warn_status_km: WarnStatus;
  warn_status_days: WarnStatus;
  weather_wear_km: number | null;
  weather_wear_computed_at: string | null;
  weather_wear_ride_count: number | null;
  warn_status_weather_km: WarnStatus;
  warn_status_overall: WarnStatus;
  condition_pct: number | null;
  last_check: ComponentCheckSummary | null;
  periods: UsagePeriod[];
}

export interface CreateComponentPayload {
  brand: string;
  model_name: string;
  notes?: string;
  custom_warn_km?: number | null;
  custom_warn_days?: number | null;
  prior_km?: number | null;
  /** Gleich aufziehen (das bisherige Teil wandert in den Keller) oder nur in den Keller legen. */
  mount: boolean;
  installed_at?: string;
}

export type UpdateComponentPayload = Partial<
  Pick<
    BikeComponent,
    | 'brand'
    | 'model_name'
    | 'notes'
    | 'custom_warn_km'
    | 'custom_warn_days'
    | 'prior_km'
    | 'installed_at'
  >
>;

// ── Wetter-Verschleiß-Erklärung (KI-generiert, on-demand) ──────────────────────

export interface WeatherWearExplanation {
  explanation: string;
  generated_at: string; // ISO datetime
  cached: boolean;
}

// ── Prüfanleitung (KI-generiert, on-demand) ────────────────────────────────────

export interface CheckInstructions {
  instructions: string;
  generated_at: string; // ISO datetime
  cached: boolean;
}

// ── Zustandsbericht (KI-generiert, on-demand, pro Bike) ───────────────────────

export interface BikeConditionReport {
  report: string;
  generated_at: string; // ISO datetime
  cached: boolean;
}

// ── Platz am Rad (ComponentSlot) ──────────────────────────────────────────────

export interface ComponentSlot {
  id: number;
  bike: number;
  assembly: number | null;
  template: number;
  template_detail: ComponentTemplate;
  custom_name: string;
  display_name: string;
  category: ComponentCategory;
  category_display: string;
  warn_status: WarnStatus;
  mounted_component: BikeComponent | null;
  spare_components: BikeComponent[];
  retired_components: BikeComponent[];
}

/** Ein Teil im Keller, mit seiner Herkunft. */
export interface SpareComponent {
  id: number;
  slot: number;
  slot_name: string;
  assembly: number | null;
  assembly_name: string | null;
  /** Seine Baugruppe ist ausgemustert: es braucht einen neuen Platz. */
  orphaned: boolean;
  template: number;
  label: string;
  brand: string;
  model_name: string;
  status: ComponentStatus;
  installed_at: string | null;
  retired_at: string | null;
  /** Bisher gefahrene km — bleiben bei einer Übernahme erhalten. */
  prior_wear_km: number;
}

// ── Baugruppen-Katalog (ComponentGroup) ──────────────────────────────────────

export interface ComponentGroupCatalog {
  id: number;
  name: string;
  notes: string;
  category: ComponentCategory;
  category_display: string;
  applicable_bike_types: BikeType[];
  sort_order: number;
  recommended: boolean;
  is_system: boolean;
  /** Steuert, ob "Wechseln" angeboten wird und ob es mehrere Instanzen geben darf. */
  kind: GroupKind;
  position: MountPosition;
  parts: ComponentTemplate[];
  consumables: ComponentTemplate[];
  /** True, wenn das Bike bereits eine aufgezogene Instanz dieser Gruppe hat. */
  has_active_instance: boolean;
}

// ── Wartungs-Intervall (Verbrauchsmaterial / Pflege) ─────────────────────────

export interface MaintenanceLog {
  id: number;
  done_at: string;
  note: string;
  created_at: string;
}

export interface MaintenanceInterval {
  id: number;
  bike: number;
  assembly: number | null;
  template: number | null;
  kind: MaintenanceIntervalKind;
  label: string;
  interval_km: number | null;
  interval_days: number | null;
  last_done_at: string | null;
  notes: string;
  status: WarnStatus;
  km_since: number;
  /** Wie bei `BikeComponent.km_gap`: die km seit der letzten Pflege kennt niemand. */
  km_gap?: boolean;
  days_since: number | null;
  /** Verbrauchter Anteil des Intervalls, schlechteste Achse. */
  usage_ratio: number | null;
  last_log: MaintenanceLog | null;
}

export interface IntervalLogPayload {
  done_at?: string;
  note?: string;
}

export interface CreateIntervalPayload {
  assembly?: number | null;
  kind?: MaintenanceIntervalKind;
  label: string;
  interval_km?: number | null;
  interval_days?: number | null;
  last_done_at?: string;
  notes?: string;
}

// ── Baugruppe (BikeAssembly, Bike-Instanz) ───────────────────────────────────

export type AssemblyStatus = 'active' | 'parked' | 'retired';

export interface BikeAssembly {
  id: number;
  bike: number;
  group: number;
  group_detail: ComponentGroupCatalog;
  name: string;
  display_name: string;
  installed_at: string | null;
  retired_at: string | null;
  status: AssemblyStatus;
  is_active: boolean;
  /** Abgezogen, aber nicht entsorgt — z.B. der Sommer-LRS im Keller. */
  is_parked: boolean;
  is_retired: boolean;
  /** Bei geparkten Sätzen der Tag des Abziehens, bei aufgezogenen heute. */
  last_used_at: string | null;
  slots: ComponentSlot[];
  intervals: MaintenanceInterval[];
  assembly_km: number;
  worst_status: WarnStatus;
  periods: { started_at: string; ended_at: string | null }[];
  /** Was beim Aufziehen mitwechselt: das andere Laufrad des Satzes … */
  linked_assembly_ids: number[];
  /** … und einzelne Teile aus Bereichen wie der Bremse. */
  linked_component_ids: number[];
  created_at: string;
  updated_at: string;
}

export interface AssembliesResponse {
  assemblies: BikeAssembly[];
  /** Alternativen zum Wechseln (nicht am Rad, aber nicht ausgemustert). */
  parked_assemblies: BikeAssembly[];
  retired_assemblies: BikeAssembly[];
  ungrouped_slots: ComponentSlot[];
  spare_components: SpareComponent[];
  available_groups: ComponentGroupCatalog[];
}

/** Was ein Wechsel auslöst — Vorschau und Ergebnis haben dieselbe Form. */
export interface ActivationPlan {
  activate: { id: number; name: string; group_name: string }[];
  park: { id: number; name: string; group_name: string }[];
  mount: { component_id: number; label: string; slot_name: string; replaces: string | null }[];
  unpaired: { component_id: number; label: string; slot_name: string; from_assembly: string }[];
}

export interface AssemblyPartItem {
  template_id: number;
  include: boolean;
  brand?: string;
  model_name?: string;
  custom_warn_km?: number | null;
  custom_warn_days?: number | null;
  /**
   * Statt eine neue Komponente anzulegen: eine bereits vorhandene, noch
   * ungruppierte ComponentSlot-Id übernehmen (samt Verlauf). brand/model_name/
   * custom_warn_* werden dann vom Backend ignoriert.
   */
  existing_slot_id?: number;
  /**
   * Statt eine neue Komponente anzulegen: ein bereits ausgebautes Teil (siehe
   * `SpareComponent`) reaktivieren. Schließt sich mit `existing_slot_id` aus.
   */
  reuse_component_id?: number;
}

export interface AssemblyIntervalItem {
  template_id: number;
  include: boolean;
  interval_km?: number | null;
  interval_days?: number | null;
}

export interface CreateAssemblyPayload {
  group_id?: number;
  name?: string;
  installed_at?: string;
  parts: AssemblyPartItem[];
  intervals: AssemblyIntervalItem[];
  /**
   * Neue Instanz direkt aufziehen? Ohne Angabe entscheidet das Backend: ist die
   * Gruppe noch frei, wird aufgezogen — ist bereits ein Satz drauf, wird die
   * neue Instanz geparkt angelegt statt den bestehenden zu verdrängen.
   */
  activate?: boolean;
  /** Gleich mitkoppeln: das andere Laufrad des neuen Satzes. */
  linked_assembly_ids?: number[];
}

// ── Bike ──────────────────────────────────────────────────────────────────────

export interface BikeList {
  id: number;
  /** Null = von Hand angelegt, ohne Strava-Bezug. */
  strava_bike_id: string | null;
  name: string;
  bike_type: BikeType;
  bike_type_display: string;
  retired: boolean;
  /** Für die Aero-Auswertung; leer = Vorgabe je Radtyp im Backend. */
  weight_kg?: number | null;
  /** Die Angabe des Nutzers, leer = keine. Angezeigt wird immer `brakes`. */
  front_brake?: BrakeType | '';
  rear_brake?: BrakeType | '';
  /** Womit gerechnet wird: Angabe, sonst aus den Teilen, sonst die Vorgabe der Radart. */
  brakes?: BikeBrakes;
  total_distance_km: number | null;
  /** Davon auf der Rolle, wo Bremsen und Vorderrad nicht mitzählen. */
  indoor_distance_km?: number;
  warn_status: WarnStatus;
}

export interface BikeDetail extends BikeList {
  slots: ComponentSlot[];
  created_at: string;
  updated_at: string;
}

export const BRAKE_LABELS: Record<BrakeType, string> = {
  disc: $localize`Scheibe, hydraulisch`,
  disc_cable: $localize`Scheibe, mit Zug`,
  rim: $localize`Felge`,
  rim_bb: $localize`Felge am Tretlager`,
};

/** Vorgabe wie `DEFAULT_BRAKE_BY_TYPE` im Backend. */
export function defaultBrakes(type: BikeType): BikeBrakes {
  const brake: BrakeType = type === 'other' ? 'rim' : 'disc';
  return { front: brake, rear: brake };
}

export const BIKE_TYPE_LABELS: Record<BikeType, string> = {
  road: $localize`Rennrad`,
  mtb: $localize`Mountainbike`,
  gravel: $localize`Gravel`,
  ebike_road: $localize`E-Rennrad`,
  ebike_mtb: $localize`E-MTB`,
  ebike_city: $localize`E-Stadtrad`,
  city: $localize`Stadtrad`,
  cx: $localize`Cyclocross`,
  triathlon: $localize`Triathlon/Zeitfahrrad`,
  other: $localize`Sonstiges`,
};

// ── "Kudo" — KI-Assistent fürs Bike-Anlegen ──────────────────────────────────
// Vorschläge, keine Fakten: `confidence` sagt, wie sicher sich Kudo ist, und jede
// Zeile bleibt im Stepper editierbar. Die `template_id`s sind serverseitig gegen
// den Katalog geprüft (app_maintenance/api/bike_assistant.py).

export type KudoConfidence = 'high' | 'medium' | 'low';

/** Antwort von POST bikes/<id>/installed-at/. */
export interface BulkInstalledAtResult {
  installed_at: string;
  components_updated: number;
  assemblies_updated: number;
}

/** Body fuer POST assemblies/<id>/items/ — Teil ODER Verbrauchsmaterial. */
export interface AddAssemblyItemPayload {
  template_id: number;
  brand?: string;
  model_name?: string;
  installed_at?: string | null;
  custom_warn_km?: number | null;
  interval_km?: number | null;
  interval_days?: number | null;
}

export interface KudoModelCandidate {
  model: string;
  year_range: string;
  /** Serienausstattung in Stichworten. Wird angezeigt UND an Schritt 2 durchgereicht. */
  spec: string;
  confidence: KudoConfidence;
  note: string;
}

export interface KudoPartSuggestion {
  template_id: number;
  include: boolean;
  brand: string;
  model_name: string;
  custom_warn_km: number | null;
  custom_warn_days: number | null;
  confidence: KudoConfidence;
  note: string;
}

export interface KudoIntervalSuggestion {
  template_id: number;
  include: boolean;
  interval_km: number | null;
  interval_days: number | null;
  confidence: KudoConfidence;
  note: string;
}

export interface KudoGroupSuggestion {
  group_id: number;
  group_name: string;
  parts: KudoPartSuggestion[];
  intervals: KudoIntervalSuggestion[];
}

export interface KudoSetupSuggestion {
  manufacturer: string;
  model: string;
  year: number | null;
  /** Ausstattung, die Kudo ermittelt hat — die Teileauswahl wird dagegen geprueft. */
  spec: Record<string, string | boolean>;
  /** Ob wirklich im Web recherchiert wurde (sonst: aus dem Modellwissen). */
  researched: boolean;
  groups: KudoGroupSuggestion[];
}

/** Vorbelegung je Baugruppe, wie der Stepper sie an die Checkliste durchreicht. */
export type KudoPrefill = ReadonlyMap<number, KudoGroupSuggestion>;

// ── Prognose: nächste Fahrt ─────────────────────────────────────────────────

/** Ein Posten, der zur nächsten Fahrt mindestens bald fällig ist. Titel & Co. kommen aus `assemblies/`. */
export interface NextRideItem {
  kind: 'part' | 'interval';
  /** Component- bzw. Interval-Id, passt zu `DueItem.key` (`part-<id>` / `interval-<id>`). */
  id: number;
  status_today: WarnStatus;
  status_then: WarnStatus;
}

/** Was im Verlauf eines Rads passiert sein kann (`api/history.py` im Backend). */
export type HistoryEventKind =
  | 'installed'
  | 'retired'
  | 'checked'
  | 'done'
  | 'mounted'
  | 'parked'
  | 'assembly_retired'
  /** Das Rad wechselte den Besitzer (Rad-Pass). */
  | 'handed_over';

/** Beim Tausch: das alte Teil und was es geschafft hat, samt der km von vor der Erfassung. */
export interface ReplacedPart {
  label: string;
  /** Null, wenn unbekannt ist, wie weit es fuhr (übernommenes Rad mit Strava-Fahrten). */
  km: number | null;
  /** Dasselbe für das Teil davor im selben Platz. */
  previous_km: number | null;
}

/**
 * Ein Eintrag aus `GET maintenance/bikes/<id>/history/`. Der Server liefert Daten, keine
 * Sätze; formuliert wird in `shared/utils/history.ts`.
 */
export interface HistoryEvent {
  date: string;
  kind: HistoryEventKind;
  /** Das Ding, um das es geht: Teil, Pflege oder Baugruppe. */
  title: string;
  /** Wo es sitzt; leer, wenn das Ding selbst die Baugruppe ist. */
  where: string;
  assembly_id: number | null;
  condition_pct: number | null;
  note: string;
  /** Der Platz ("Kette") und das Produkt darin ("KMC X11"); leer bei Pflege und Baugruppen. */
  part: string;
  product: string;
  /** Beim Ausmustern: was das Teil geschafft hat. */
  km: number | null;
  /** Gesetzt, wenn am selben Tag ein anderes Teil aus diesem Platz ausgemustert wurde. */
  replaces: ReplacedPart | null;
}

export type WeatherDriver = 'rain' | 'cold' | 'heat' | 'wind';

/** Wetteraufschlag eines Jahres für eine Kategorie; die Treiber summieren sich zu `extra_km`. */
export interface CategoryWeatherWear {
  category: ComponentCategory;
  category_display: string;
  extra_km: number;
  drivers: Record<WeatherDriver, number>;
}

/** `GET maintenance/bikes/<id>/stats/?year=`: die Jahresbilanz im Showroom. */
export interface BikeYearStats {
  year: number;
  distance_km: number;
  ride_count: number;
  wet_ride_count: number;
  /** Nur Kategorien mit Aufschlag, größter zuerst. */
  weather_wear: CategoryWeatherWear[];
}

/** `GET maintenance/bikes/<id>/next-ride/`. Ohne genug Fahrten ist `predicted_date` null. */
export interface NextRideForecast {
  min_rides: number;
  ride_count: number;
  predicted_date: string | null;
  days_until?: number;
  /** Nach dem eigenen Rhythmus schon überfällig (Pause): dann ist `predicted_date` heute. */
  is_overdue?: boolean;
  predicted_km?: number | null;
  median_gap_days?: number;
  rides_considered?: number;
  last_ride?: string;
  items: NextRideItem[];
  /** Fehlt ohne Prognose. */
  weather?: RideDayWeather;
}

/** Warum es keinen Wetterbericht gibt; nur `consent_required` kann der Nutzer ändern. */
export type RideDayWeatherStatus =
  | 'ok'
  | 'consent_required'
  | 'out_of_range'
  | 'no_location'
  | 'unavailable';

/** Wetter im Fahrfenster (8–20 Uhr Ortszeit) am voraussichtlichen Fahrtag. */
export interface RideDayWeatherReport {
  date: string;
  condition: string | null;
  weather_code: number | null;
  temp_min: number;
  temp_max: number;
  precipitation_mm: number;
  precipitation_probability: number | null;
  wind_kmh: number;
  gusts_kmh: number | null;
  /** Meteorologisch: woher der Wind kommt, 0 = Nord. */
  wind_direction_deg: number | null;
  wind_from: string | null;
  /** Was das Wetter fürs Rad bedeutet, gerechnet mit der Wetter-Verschleiß-Formel. */
  wear: {
    extra_pct: number;
    category: ComponentCategory | null;
    driver: 'rain' | 'heat' | 'cold' | 'wind' | null;
    text: string;
  };
}

export interface RideDayWeather {
  status: RideDayWeatherStatus;
  report: RideDayWeatherReport | null;
}
