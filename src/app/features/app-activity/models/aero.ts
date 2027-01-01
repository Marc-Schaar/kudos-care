/**
 * Antwort von `GET /activities/<id>/aero/` (Backend `app_dashboard/api/aero.py`).
 *
 * Hauptaussage ist `positions[].comparison`: der Vergleich mit der Grundposition, nur aus
 * Abschnitten gleicher Richtung und Zeit. Der absolute `cda` kommt nur, wenn die Fahrt
 * mehrere Richtungen hatte (`fit_status: 'ok'`).
 */
export type AeroStatus = 'ok' | 'no_stream' | 'no_power' | 'no_altitude' | 'too_few_segments';

export interface AeroComparison {
  status: 'ok' | 'no_common_direction';
  /** Abweichung zur Grundposition in %, negativ = aerodynamischer. */
  pct?: number;
  /** ± in Prozentpunkten (95 %). */
  pct_range?: number;
  bins?: number;
  matched_minutes?: number;
  /** Watt bei deinem Tempo, negativ = gespart. */
  watts?: number;
  /** Sekunden, um die die ganze Fahrt in dieser Position schneller gewesen wäre. */
  time_s?: number;
}

export interface AeroPositionResult {
  key: string | null;
  name: string;
  is_base: boolean;
  minutes: number;
  calm_minutes: number;
  cda: number | null;
  cda_range: number | null;
  comparison: AeroComparison | null;
}

export interface AeroSuggestion {
  /** Sekunden ab Start. */
  t: number;
  change_pct: number;
}

export interface AeroResult {
  status: AeroStatus;
  mass_kg?: number;
  mass_assumed?: boolean;
  weather?: boolean;
  calm_minutes?: number;
  moving_minutes?: number;
  fit_status?: 'ok' | 'one_direction' | 'wind_unclear' | 'positions_unclear' | 'implausible';
  wind_error?: { speed_ms: number; from_deg: number } | null;
  speed_ref_kmh?: number;
  base?: { key: string; name: string } | null;
  positions?: AeroPositionResult[];
  cda?: number | null;
  cda_range?: number | null;
  share?: { air: number; roll: number; climb: number };
  at_speed?: { kmh: number; air_pct: number; air_watts: number };
  suggestions?: AeroSuggestion[];
  position_track?: {
    type: 'FeatureCollection';
    features: {
      geometry: { type: 'LineString'; coordinates: [number, number][] };
      properties: { key: string; name: string };
    }[];
  } | null;
}

export interface AeroHistoryEntry {
  id: number;
  name: string;
  start_date: string;
  bike: number | null;
  cda: number | null;
  cda_range: number | null;
  base: { key: string; name: string } | null;
  positions: { key: string; name: string; pct: number | null }[];
}

/** Positionsmarke wie im Backend: Sekunden ab Start. */
export interface AeroMarker {
  t: number;
  key: string;
  name?: string;
}

export const AERO_POSITION_NAMES: Record<string, string> = {
  hoods: $localize`Bremsgriffe`,
  drops: $localize`Unterlenker`,
  tops: $localize`Oberlenker`,
  aerobars: $localize`Aufleger`,
};
