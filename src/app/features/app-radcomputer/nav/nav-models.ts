import { Place } from '../core/models';

export interface RoutePoint {
  lat: number;
  lon: number;
  /** Strecke ab Routenbeginn in Metern */
  dist: number;
  /** Höhe in Metern, wenn die Quelle sie kennt (GPX, BRouter; OSRM nicht). */
  ele?: number | null;
}

/** Breite, Länge und, wenn bekannt, Höhe. */
export type RouteCoord = readonly [lat: number, lon: number, ele?: number | null];

export type CueKind =
  | 'left'
  | 'right'
  | 'slight-left'
  | 'slight-right'
  | 'sharp-left'
  | 'sharp-right'
  | 'uturn'
  | 'straight'
  | 'roundabout'
  | 'arrive';

export interface Cue {
  /** Index des Routenpunkts, an dem der Hinweis gilt */
  index: number;
  dist: number;
  kind: CueKind;
  text: string;
}

/** Hinweis mit Koordinate, bevor er einem Routenpunkt zugeordnet ist. */
export interface RawCue {
  lat: number;
  lon: number;
  kind: CueKind;
  text: string;
}

export interface NavRoute {
  name: string;
  points: RoutePoint[];
  cues: Cue[];
  lengthM: number;
  /** Gesetzt bei Zielführung: dorthin wird bei Abweichung neu geroutet. */
  destination: Place | null;
  /** Aus Strava geladen. Deren Daten dürfen nicht an andere gehen, auch nicht beim Standort teilen. */
  fromStrava?: boolean;
}

export interface NavProgress {
  /** Index des Routenabschnitts, auf dem wir gerade sind */
  index: number;
  alongM: number;
  /** Abstand zur Route */
  offM: number;
  remainingM: number;
  nextCue: Cue | null;
  cueDistM: number | null;
  offRoute: boolean;
  arrived: boolean;
}

export const CUE_TEXT: Record<CueKind, string> = {
  left: $localize`Links abbiegen`,
  right: $localize`Rechts abbiegen`,
  'slight-left': $localize`Leicht links halten`,
  'slight-right': $localize`Leicht rechts halten`,
  'sharp-left': $localize`Scharf links abbiegen`,
  'sharp-right': $localize`Scharf rechts abbiegen`,
  uturn: $localize`Wenden`,
  straight: $localize`Geradeaus weiter`,
  roundabout: $localize`In den Kreisverkehr einfahren`,
  arrive: $localize`Ziel erreicht`,
};
