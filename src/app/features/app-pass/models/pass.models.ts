import {
  BikeBrakes,
  BikeType,
  HistoryEventKind,
  MeasureKind,
  MountPosition,
  ReplacedPart,
  WarnStatus,
  WearBasis,
} from '../../app-maintenance/models/maintenance.models';

/**
 * Was auf dem Rad-Pass steht (`api/bike_pass.py::pass_sheet` im Backend). `km` ist überall `null`,
 * wenn es niemand weiß oder wenn Strava-Fahrten dabei waren: die darf kein Fremder sehen.
 */
export interface PassSheet {
  title: string;
  bike_type: BikeType;
  bike_type_display: string;
  brakes: BikeBrakes;
  /** Die letzten vier Zeichen, mehr verrät der Pass nicht. */
  frame_number_end: string;
  as_of: string;
  /** Der älteste Eintrag. Er kann später nachgetragen sein, geführt wird erst ab `kept_since`. */
  since: string;
  kept_since: string;
  /** Vom Verkäufer abgelesen. */
  declared_km: number | null;
  declared_at: string | null;
  /** Selbst aufgezeichnet, ohne Strava. */
  recorded: { km: number; wet_km: number | null } | null;
  /** Es gibt Strava-Fahrten, die hier nicht mitzählen. */
  incomplete: boolean;
  places: PassPlace[];
  events: PassEvent[];
  entries: { total: number; on_time: number };
  handovers: string[];
}

/** Eine Stelle am Rad mit allem, was dort sitzt. */
export interface PassPlace {
  key: string;
  /** Leer bei Teilen ohne Baugruppe. */
  title: string;
  /** Wie der Besitzer sie nennt, wenn er ihr einen Namen gab („Alu vorne“). */
  label: string;
  category: string;
  position: MountPosition;
  in_cellar: boolean;
  parts: PassPart[];
  care: PassCare[];
}

export interface PassPart {
  key: string;
  name: string;
  category: string;
  position: MountPosition;
  mounted: PassPartState | null;
  spares: PassPartState[];
  segments: PassSegment[];
  checks: PassReading[];
}

export interface PassPartState {
  product: string;
  since: string | null;
  status: WarnStatus;
  km: number | null;
  basis: WearBasis | null;
  last_check: PassReading | null;
}

/** Ein Teil in seinem Platz, von wann bis wann. */
export interface PassSegment {
  product: string;
  start: string;
  /** `null`: ist noch da. */
  end: string | null;
  km: number | null;
}

export interface PassReading {
  date: string;
  measure_kind: MeasureKind | '';
  measure_value: number | null;
  condition_pct: number | null;
  on_time: boolean | null;
}

export interface PassCare {
  key: string;
  name: string;
  status: WarnStatus;
  last_done: string | null;
  interval_km: number | null;
  interval_days: number | null;
  km_since: number | null;
  done: { date: string; on_time: boolean | null }[];
}

export interface PassEvent {
  date: string;
  kind: HistoryEventKind;
  place: string | null;
  title: string;
  where: string;
  part: string;
  product: string;
  km: number | null;
  replaces: ReplacedPart | null;
  on_time: boolean | null;
}

/** Die öffentliche Antwort zu einem Link. */
export type PublicPass =
  | { state: 'open'; handover_open: boolean; sheet: PassSheet }
  | { state: 'handed_over'; handed_over_on: string; sheet: null };

/** Was der Besitzer über seinen Pass sieht und einstellt. */
export interface OwnPass {
  title: string;
  declared_km: number | null;
  frame_number: string;
  with_cellar: boolean;
  has_cellar: boolean;
  token: string | null;
  published_at: string | null;
  handover: { secret: string; until: string } | null;
  handed_over_at: string | null;
  sheet: PassSheet;
}

export type OwnPassPatch = Partial<
  Pick<OwnPass, 'title' | 'declared_km' | 'frame_number' | 'with_cellar'>
>;

export interface ClaimedBike {
  bike_id: number;
  name: string;
}
