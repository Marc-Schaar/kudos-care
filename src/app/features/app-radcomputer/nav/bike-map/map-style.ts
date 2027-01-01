import { Theme } from '../../core/models';
import { LineKey, ShapeKey } from './tile-decode';

/**
 * Das Kartenbild von Kudos Care, für den Blick vom Lenker: aus einem Meter, bei Sonne oder
 * nachts, eine Sekunde lang. Darum wenige Töne statt einer Legende. Was ein Rad gern fährt, tritt
 * hervor (Radwege), was es meidet, tritt zurück (Autobahn). Die Route selbst zeichnet `MapCanvas`
 * darüber, sie bleibt das Hellste im Bild.
 */
export interface MapPalette {
  land: string;
  built: string;
  green: string;
  forest: string;
  water: string;
  building: string;
  /** Farbe der Wege. Am Tag sind Straßen weiß und brauchen eine Kante. */
  line: Record<LineKey, string>;
  /** Kante der Straßen, `null` = keine (nachts stehen sie hell auf Schwarz). */
  casing: string | null;
  text: string;
  place: string;
  halo: string;
  tap: string;
  tapInk: string;
}

export const PALETTES: Record<Theme, MapPalette> = {
  night: {
    land: '#050607',
    built: '#0e1013',
    green: '#0c1610',
    forest: '#10231a',
    water: '#10273a',
    building: '#191c21',
    line: {
      stream: '#17405c',
      river: '#17405c',
      tunnel: '#2a2e35',
      foot: '#3a3e47',
      path: '#4b505a',
      track: '#5a5646',
      lot: '#2a2d34',
      service: '#33373f',
      minor: '#4a4f5a',
      side: '#666c79',
      main: '#7d8492',
      motorway: '#3d414b',
      rail: '#2f343c',
      cycle: '#4fa3a0',
      cycleRough: '#4fa3a0',
    },
    casing: null,
    text: '#c3c8d2',
    place: '#ffffff',
    halo: '#050607',
    tap: '#5bb8f0',
    tapInk: '#04121c',
  },
  day: {
    land: '#f5f4ef',
    built: '#ebe9e2',
    green: '#e0ead4',
    forest: '#cbdfc2',
    water: '#b3d5e8',
    building: '#dedbd2',
    line: {
      stream: '#8fbdd6',
      river: '#8fbdd6',
      tunnel: '#c9c6bd',
      foot: '#bdb9ae',
      path: '#98948a',
      track: '#a08c5e',
      lot: '#f8f7f3',
      service: '#ffffff',
      minor: '#ffffff',
      side: '#ffffff',
      main: '#ffffff',
      motorway: '#d5d2c9',
      rail: '#aaa79e',
      cycle: '#0b7f7c',
      cycleRough: '#0b7f7c',
    },
    casing: '#a5a298',
    text: '#33363c',
    place: '#000000',
    halo: '#ffffff',
    tap: '#0369a1',
    tapInk: '#ffffff',
  },
};

export interface LineStyle {
  key: LineKey;
  /** Ab dieser Zoomstufe der Karte */
  from: number;
  /** Breite in Pixeln auf Stufe 13 und auf Stufe 17, dazwischen wächst sie gleichmäßig. */
  width: readonly [number, number];
  /** Strich und Lücke als Vielfaches der Breite */
  dash?: readonly [number, number];
  cased?: boolean;
}

/** Von unten nach oben. Flächen zuerst, Gebäude erst, wenn man nah genug für eine Einfahrt ist. */
export const FILLS: readonly { key: ShapeKey; from: number }[] = [
  { key: 'built', from: 9 },
  { key: 'green', from: 10 },
  { key: 'forest', from: 8 },
  { key: 'water', from: 0 },
  { key: 'building', from: 15.5 },
];

export const LINES: readonly LineStyle[] = [
  { key: 'stream', from: 13.5, width: [0.8, 2.5] },
  { key: 'river', from: 9, width: [1.6, 5] },
  { key: 'tunnel', from: 13, width: [1.5, 6], dash: [1.5, 1] },
  { key: 'foot', from: 16, width: [0.8, 1.8], dash: [1.6, 1.8] },
  { key: 'lot', from: 16.25, width: [0.8, 3], cased: true },
  { key: 'service', from: 15, width: [0.8, 5], cased: true },
  { key: 'path', from: 14.25, width: [0.9, 2.4], dash: [2.2, 1.6] },
  { key: 'track', from: 13, width: [1, 3], dash: [4, 1.4] },
  { key: 'rail', from: 13, width: [0.9, 2] },
  { key: 'motorway', from: 6, width: [2.4, 12], cased: true },
  { key: 'minor', from: 13, width: [1, 9], cased: true },
  { key: 'side', from: 11.5, width: [1.6, 11], cased: true },
  { key: 'main', from: 8.5, width: [2, 13], cased: true },
  { key: 'cycleRough', from: 12.5, width: [1.6, 4.5], dash: [3, 1.2] },
  { key: 'cycle', from: 12.5, width: [1.6, 4.5] },
];

const LOW = 13;
const HIGH = 17;
/** Unter Stufe 13 werden die Linien langsam dünner, statt zu einem Knäuel zusammenzulaufen. */
const SHRINK = 0.82;

/** Breite einer Linie in Pixeln auf dieser Stufe. */
export function lineWidth([low, high]: readonly [number, number], zoom: number): number {
  if (zoom <= LOW) return Math.max(0.6, low * SHRINK ** (LOW - zoom));
  return low * (high / low) ** ((zoom - LOW) / (HIGH - LOW));
}
