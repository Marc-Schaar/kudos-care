import { Cue, CueKind } from '../nav/nav-models';
import { GuideCall } from '../nav/route-guide';
import { RideDisplayState } from './models';

/**
 * Was die Uhr zeigt. Zahlen und Sätze kommen fertig geschrieben vom iPhone, damit Sprache, Einheiten
 * und Rundung auf beiden gleich sind. Gegenstück: `native/ios/App/KudosWatch/Face.swift`, jede Änderung
 * hier auch dort nachziehen.
 */
export interface WatchFace {
  /** Wann es abgeschickt wurde (ms): ein verspäteter Impuls führte in die falsche Straße. */
  at: number;
  /** `off`: der Radcomputer ist zu. */
  phase: RideDisplayState | 'off';
  /** Beginn der Fahrt (ms), zugleich ihre Kennung. */
  ride?: number;
  /** `false`: vor dem Start fragt das iPhone noch etwas, das auf die Uhr nicht passt. */
  canStart: boolean;
  indoor: boolean;
  /** Die Fahrt danach auch in Apple Health sichern. */
  keep: boolean;
  time: string;
  speed: string;
  speedUnit: string;
  distance: string;
  distanceUnit: string;
  lap: number;
  /** Nur mit Pulsgurt: dann zeigt die Uhr dessen Wert statt ihres eigenen. */
  heart?: number;
  sign?: WatchSign;
  buzz?: Buzz;
}

export interface WatchSign {
  kind: CueKind;
  /** Route verlassen. */
  off: boolean;
  /** Nah genug, dass der Hinweis alles andere verdrängt. */
  near: boolean;
  distance: string;
  text: string;
}

/** Was am Handgelenk zu spüren ist. Die Muster stehen in `Haptics.swift`. */
export type Buzz = 'soon' | 'left' | 'right' | 'ahead' | 'arrive' | 'off' | 'back';

const TURN: Record<CueKind, Buzz> = {
  left: 'left',
  'slight-left': 'left',
  'sharp-left': 'left',
  right: 'right',
  'slight-right': 'right',
  'sharp-right': 'right',
  uturn: 'ahead',
  straight: 'ahead',
  roundabout: 'ahead',
  arrive: 'arrive',
};

const turnBuzz = (cue: Cue): Buzz => TURN[cue.kind];

/** Die Ankündigung ist ein kurzer Tipp, die Richtung spürt man erst an der Abzweigung. */
export function buzzFor(call: GuideCall): Buzz {
  switch (call.kind) {
    case 'soon':
      return 'soon';
    case 'now':
      return turnBuzz(call.cue);
    default:
      return call.kind;
  }
}

/** Ändert sich etwas davon, geht es sofort an die Uhr, sonst erst mit dem nächsten Takt. */
export function watchKey(face: WatchFace): string {
  const { phase, ride, canStart, indoor, keep, lap, sign } = face;
  return JSON.stringify([
    phase,
    ride,
    canStart,
    indoor,
    keep,
    lap,
    sign && [sign.kind, sign.off, sign.near, sign.text],
  ]);
}

/** Davon hängt ab, ob die Uhr misst. Das muss sie auch erfahren, wenn sie gerade nicht zuhört. */
export const watchRide = ({ phase, ride, keep }: WatchFace): string =>
  JSON.stringify([phase, ride, keep]);

export type WatchCommand = 'start' | 'pause' | 'resume' | 'lap';

/** Was die Uhr erzählt. */
export type WatchWord =
  /** Gerade geöffnet: sie braucht den Stand. */
  | { kind: 'hello' }
  /** Jemand hebt den Arm oder lässt ihn sinken. */
  | { kind: 'look'; on: boolean }
  | { kind: 'heart'; bpm: number; at: number }
  | { kind: 'do'; command: WatchCommand };

const COMMANDS: readonly string[] = ['start', 'pause', 'resume', 'lap'] satisfies WatchCommand[];
/** Was ein Herz kann. Alles andere ist ein Messfehler. */
const HEART = { min: 25, max: 250 };

/** `null` bei allem, was diese Fassung nicht kennt: Uhr und iPhone werden nicht zugleich erneuert. */
export function readWatch(json: string): WatchWord | null {
  let word: Record<string, unknown>;
  try {
    word = JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
  switch (word?.['kind']) {
    case 'hello':
      return { kind: 'hello' };
    case 'look':
      return { kind: 'look', on: word['on'] === true };
    case 'heart': {
      const { bpm, at } = word;
      if (typeof bpm !== 'number' || typeof at !== 'number') return null;
      return bpm >= HEART.min && bpm <= HEART.max
        ? { kind: 'heart', bpm: Math.round(bpm), at }
        : null;
    }
    case 'do': {
      const command = word['command'];
      return typeof command === 'string' && COMMANDS.includes(command)
        ? { kind: 'do', command: command as WatchCommand }
        : null;
    }
    default:
      return null;
  }
}
