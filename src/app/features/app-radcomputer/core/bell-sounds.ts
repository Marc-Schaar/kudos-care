import { BellSound } from './models';

/**
 * Die Klingeltöne (Einstellungen → Klingel). Backend: `RadcomputerSettings.BellSound`, dieselben
 * Schlüssel. Ein Klang ist entweder eine Aufnahme (`BELL_SAMPLES`) oder wird erzeugt
 * (`BELL_SHAPES`); `classic` und `ding_dong` gibt es doppelt, die Aufnahme geht vor.
 */

/** Ein Teilton einer Glocke: Frequenz relativ zum Grundton, Lautstärke, Abklingzeit (s). */
interface BellPartial {
  ratio: number;
  gain: number;
  decay: number;
}

export interface BellShape {
  /** Anschläge: Zeitpunkt (s), Grundton (Hz), Lautstärke relativ. */
  strikes: { at: number; hz: number; gain?: number }[];
  partials: BellPartial[];
  /** Gleicht die Klänge an: so laut es geht, ohne zu übersteuern (am Ausgang gemessen). */
  level: number;
}

/**
 * Glockenschale: Grundton im Bereich, in dem Telefonlautsprecher am lautesten sind (2–4 kHz),
 * dazu unharmonische Teiltöne. Der leicht verstimmte zweite Grundton lässt sie schwebend
 * nachklingen statt wie ein Piepton.
 */
const BOWL: BellPartial[] = [
  { ratio: 1, gain: 0.5, decay: 1.4 },
  { ratio: 1.004, gain: 0.3, decay: 1.2 },
  { ratio: 2.32, gain: 0.25, decay: 0.7 },
  { ratio: 4.25, gain: 0.12, decay: 0.35 },
];
/** Messing: tiefer, mit länger klingenden oberen Teiltönen. */
const BRASS: BellPartial[] = [
  { ratio: 1, gain: 0.5, decay: 2.4 },
  { ratio: 1.006, gain: 0.3, decay: 2.1 },
  { ratio: 2.76, gain: 0.28, decay: 1.3 },
  { ratio: 5.4, gain: 0.1, decay: 0.6 },
];
/** Kurze, harte Schläge für die Drehklingel. */
const CLAPPER: BellPartial[] = [
  { ratio: 1, gain: 0.45, decay: 0.22 },
  { ratio: 2.4, gain: 0.25, decay: 0.12 },
];

/** Im Browser erzeugte Klingeln, ohne Datei und deshalb immer da. */
export const BELL_SHAPES = {
  classic: {
    strikes: [
      { at: 0, hz: 2100 },
      { at: 0.16, hz: 2100 },
    ],
    partials: BOWL,
    level: 0.9,
  },
  single: { strikes: [{ at: 0, hz: 2100, gain: 1.2 }], partials: BOWL, level: 1.8 },
  ding_dong: {
    strikes: [
      { at: 0, hz: 2350 },
      { at: 0.32, hz: 1760 },
    ],
    partials: BOWL,
    level: 0.9,
  },
  triple: {
    strikes: [0, 0.12, 0.24].map((at) => ({ at, hz: 2300, gain: 0.85 })),
    partials: BOWL,
    level: 0.74,
  },
  brass: {
    strikes: [
      { at: 0, hz: 1250 },
      { at: 0.22, hz: 1250 },
    ],
    partials: BRASS,
    level: 0.68,
  },
  rattle: {
    strikes: Array.from({ length: 10 }, (_, i) => ({
      at: i * 0.045,
      hz: i % 2 ? 2750 : 2600,
      gain: 0.8,
    })),
    partials: CLAPPER,
    level: 1.55,
  },
} satisfies Partial<Record<BellSound, BellShape>>;

/**
 * Aufnahmen in `public/bell-sounds/<Schlüssel>.mp3`, auf möglichst laut gemastert: Tiefen raus, die
 * ein Handylautsprecher nicht wiedergibt, dafür mehr bei 1,5 bis 4,5 kHz.
 */
export const BELL_SAMPLES: ReadonlySet<BellSound> = new Set<BellSound>([
  'classic',
  'ding_dong',
  'ice_cream',
  'horn',
  'tram',
  'truck',
  'steam',
  'cowbell',
  'duck',
  'laser',
]);

/** Der erzeugte Klang zu einer Auswahl; ohne eigenen die klassische Klingel. */
export function shapeFor(sound: BellSound): BellShape {
  const shapes: Partial<Record<BellSound, BellShape>> = BELL_SHAPES;
  return shapes[sound] ?? BELL_SHAPES.classic;
}
