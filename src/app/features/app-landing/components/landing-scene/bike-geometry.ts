/**
 * Das Rad der Landing-Page in Zeichnungseinheiten (viewBox 0 0 1730 960, Fahrbahn bei y = 940).
 * Zeichnung (Papierhälfte) und Foto (dunkle Hälfte, `photo-bike.ts`) teilen sich diese Maße:
 * an der Trennlinie muss jede Linie genau in das Bauteil laufen. Vermessen am Teileblatt unter
 * `tools/landing-bike/`; wer hier eine Achse verschiebt, verschiebt sie auf beiden Seiten.
 * Das Rad fährt nach rechts, deshalb liegt die Kette hinten links und der Tacho vorn am Lenker.
 */

export const VIEW_W = 1730;
export const VIEW_H = 960;
export const GROUND_Y = 940;

export const REAR = { x: 386, y: 622 };
export const FRONT = { x: 1344, y: 622 };
export const BB = { x: 781, y: 688.3 };
export const WHEEL_R = 318;
/** Felge außen und innen, Bremsscheibe. */
export const RIM_OUTER_R = 294;
export const RIM_INNER_R = 265;
export const ROTOR_R = 76;
export const CRANK_LENGTH = 167;

/** Kurbelarm in Ruhestellung, waagerecht nach vorn. */
export const CRANK_ARM = `M${BB.x} ${BB.y - 24}l70 1.4l97 5.6a17 17 0 0 1 0 34l-97 1.7l-70 3.3Z`;

/** Umriss des Pedals um seine Achse. Der Durchbruch gehört dazu, also `fill-rule: evenodd`. */
export const PEDAL =
  'M-45.2 -22.9L-42.9 -8.6L-39.5 -0.7L-38 1L-30.5 3.5L-25.4 2.7L-12.4 3.1L-7.8 4.1L-4.8 6.5L-0.5 7.8L5.2 6.3L9 2L13.1 -0.1L37.6 -7.3L46.3 -13.9L47.1 -17.3L46.3 -22L42.9 -25.2L35.9 -27.1L33.5 -27.1L28 -25L8.6 -26.9L2 -32.4L-1 -32.4L-4.8 -30.7L-7.1 -27.6L-12.4 -24.4L-22.9 -23.9L-24.4 -25L-23.7 -28L-25.4 -29.9L-30.1 -33.1L-33.5 -33.9L-36.3 -32.2L-38.2 -29L-42.4 -26.5ZM34.1 -16.7L31.8 -14.6L28.4 -13.1L16.5 -11.8L11.6 -12.4L15.9 -14.1Z';

/**
 * Der Radcomputer hängt mit seiner Schelle am Lenkerrohr, um diesen Punkt ist er gezeichnet. Genau
 * von der Seite: vom Display ist nur ein Streifen zu sehen.
 */
export const CLAMP = { x: 1227, y: 95 };
export const COMPUTER =
  'M-25.6 1L-17.9 11L-11.3 16.3L-4 19L5.6 18.7L20.2 11L22.9 11L25.6 8.7L27.1 4.8L27.1 -1.3L29 -3.7L47.5 -4L75.6 -12.1L80.2 -15.2L81.7 -19.8L94.8 -20.2L102.9 -23.3L105.6 -26L109.8 -34.8L106.3 -36.7L96 -37.9L33.7 -37.9L23.7 -36.7L20.2 -34.8L19.8 -32.5L22.5 -25.2L24.8 -22.9L32.9 -19.8L44.8 -19.8L46.3 -16.7L41.7 -14.8L21 -14.8L15.2 -16.3L7.5 -20.6L2.1 -21.7L-5.2 -21.3L-13.7 -17.5L-24 -6.7Z';
export const COMPUTER_SCREEN = 'M39.2 -37.3L93.5 -37.2L95.8 -33.6L38.5 -33.6Z';

/** Teilkreise, auf denen die Kette liegt. */
export const RING_R = 94.7;
export const COG_R = 45.4;
export const UPPER_PULLEY = { x: 416, y: 690, r: 17 };
export const LOWER_PULLEY = { x: 407, y: 769, r: 17 };

/** Übersetzung 50/24: so oft dreht sich das Hinterrad je Kurbelumdrehung. */
export const GEAR_RATIO = 50 / 24;

export interface Point {
  x: number;
  y: number;
}

export interface Line {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

const round = (value: number): number => Math.round(value * 10) / 10;

/**
 * 24 Speichen, paarweise vor- und nachlaufend wie am fotografierten Laufrad: jede tangiert den
 * Nabenflansch und trifft die Felge alle 15°.
 */
export function spokes(cx: number, cy: number): Line[] {
  const flange = 21;
  const alongAt = (radius: number): number => Math.sqrt(radius ** 2 - flange ** 2);
  return Array.from({ length: 24 }, (_, i) => {
    const lean = i % 4 < 2 ? 1 : -1;
    const along = ((7.5 + i * 15 + lean * 4.8) * Math.PI) / 180;
    const side = along - (lean * Math.PI) / 2;
    const at = (radius: number): Point => ({
      x: round(cx + flange * Math.cos(side) + alongAt(radius) * Math.cos(along)),
      y: round(cy + flange * Math.sin(side) + alongAt(radius) * Math.sin(along)),
    });
    const hub = at(24);
    const rim = at(RIM_INNER_R);
    return { x1: hub.x, y1: hub.y, x2: rim.x, y2: rim.y };
  });
}

/** Hinten nach vorn gezeichnet: was später kommt, verdeckt, was davor kommt. */
export const FRAME_PARTS: readonly string[] = [
  // Sattelstrebe
  'M633 268 L372 599 Q362 616 380 630 L420 612 Q412 598 428 580 L646 296 Z',
  // Kettenstrebe
  'M380 634 Q404 637 440 638 L684 691 L781 712 L781 672 L692 654 L506 621 Q470 612 430 608 L396 606 Z',
  // Sattelstütze
  'M559 68 Q560 82 575 90 Q590 98 597 117 L625 217 L652 213 L630 130 L612 82 L602 66 Z',
  // Oberrohr
  'M660 246 C800 220 980 180 1121 172 L1140 236 Q1134 216 1100 215 C960 222 800 246 668 273 Z',
  // Unterrohr
  'M1140 236 L822 606 L768 668 L802 706 L865 636 L1161 304 L1172 262 Z',
  // Sitzrohr
  'M632 231 L638 268 L645 297 L737 602 L748 668 L786 664 L768 592 L676 272 L664 228 Z',
  // Steuerrohr
  'M1121 172 L1126 165 L1169 151 Q1181 180 1190 207 L1219 291 Q1192 302 1170 308 L1158 300 L1140 236 Z',
  // Gabel
  'M1170 308 Q1196 302 1219 291 Q1240 330 1251 371 L1301 490 L1355 617 A12 12 0 0 1 1334 628 L1280 524 L1201 369 Q1180 334 1170 308 Z',
  // Tretlagergehäuse
  'M753 688 A28 28 0 1 0 809 688 A28 28 0 1 0 753 688 Z',
  // Ausfallende
  'M370 622 A16 16 0 1 0 402 622 A16 16 0 1 0 370 622 Z',
];

export const SADDLE_RAILS = 'M500 42 Q512 60 540 66 L600 62 Q636 58 656 36';
export const SADDLE =
  'M460 19 Q461 9 474 8 C510 15 560 19 606 17 C650 14 690 16 706 24 Q719 31 712 36 Q692 38 662 35 C634 35 616 43 580 50 C556 56 532 56 520 48 C504 36 488 30 467 24 Q460 22 460 19 Z';
export const SEAT_COLLAR = 'M615 226 L620 221 L654 213 L660 224 L630 234 L619 235 Z';

/** Vorbau samt Kappe und Spacern. */
export const STEM: readonly string[] = [
  'M1128 146 L1158 138 L1169 151 L1126 165 Z',
  'M1113 98 L1141 89 L1145 95 L1207 85 L1226 77 L1238 120 L1216 120 L1160 129 L1157 138 L1128 146 L1124 138 L1116 136 Z',
];
/** Bremshebel, hinten nach vorn. */
export const LEVERS: readonly string[] = [
  'M1364 110 Q1366 130 1349 154 L1379 201 L1383 198 Q1371 172 1380 128 L1382 96 Z',
  'M1409 68 Q1414 96 1404 140 Q1400 176 1412 198 L1409 202 Q1386 182 1373 152 Q1390 128 1391 100 L1386 88 Z',
];
export const HOOD =
  'M1315 75 L1338 71 Q1346 62 1351 46 Q1360 40 1366 40 Q1370 24 1388 20 Q1409 20 1416 36 Q1421 52 1409 70 Q1398 86 1364 110 L1336 125 Q1330 98 1294 92 L1287 78 Z';
export const BAR =
  'M1225 76 L1287 78 Q1300 90 1318 94 Q1336 106 1337 138 Q1334 186 1286 222 Q1250 244 1202 246 L1194 230 L1201 215 Q1246 208 1272 190 Q1296 168 1294 146 Q1288 118 1264 115 L1238 118 Z';
export const CABLES: readonly string[] = [
  'M1238 118 Q1238 170 1200 213',
  'M1243 113 Q1256 150 1240 200',
  'M1228 245 Q1219 270 1221 292',
  'M1194 221 L1160 244 Q1118 272 1111 292',
];

/** Schaltwerk: Körper, Leitkäfig und die Zugschlaufe zum Rahmen. */
export const DERAILLEUR: readonly string[] = [
  'M370 634 Q366 642 350 643 L342 644 Q330 652 320 652 L320 660 Q340 668 344 684 Q350 696 362 692 Q376 708 390 706 L412 700 L436 694 Q434 668 412 669 L364 667 L352 664 Q366 660 374 658 Q384 652 390 636 Z',
  'M412 700 Q418 726 408 744 Q398 762 376 786 L381 793 L417 790 L424 782 L415 752 Q430 730 435 700 Z',
];
export const SHIFT_CABLE = 'M382 598 C346 582 318 592 320 640';

/** Bremssättel hinten und vorn. */
export const CALIPERS: readonly string[] = [
  'M448 594 L459 570 A9 9 0 0 1 477 566 L481 569 L493 597 L490 610 L452 606 Z',
  'M1251 578 L1262 566 L1267 552 L1282 534 L1304 580 L1290 592 L1264 597 Z',
];

// ── Kette ────────────────────────────────────────────────────────────────────

interface Sprocket extends Point {
  r: number;
  /** 1 = im Uhrzeigersinn. Das obere Röllchen läuft andersherum, daher die S-Form. */
  turn: 1 | -1;
}

/** In Laufrichtung: Blatt, unteres Röllchen, oberes Röllchen, Ritzel. */
const SPROCKETS: readonly Sprocket[] = [
  { ...BB, r: RING_R, turn: 1 },
  { ...LOWER_PULLEY, turn: 1 },
  { ...UPPER_PULLEY, turn: -1 },
  { ...REAR, r: COG_R, turn: 1 },
];

/** Kettenlauf aus den gemeinsamen Tangenten, als geschlossener Pfad samt Länge. */
function chainRun(sprockets: readonly Sprocket[]): { d: string; length: number } {
  const count = sprockets.length;
  const spans = sprockets.map((from, i) => {
    const to = sprockets[(i + 1) % count];
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const offset = to.turn * to.r - from.turn * from.r;
    const length = Math.sqrt(dx ** 2 + dy ** 2 - offset ** 2);
    const heading = Math.atan2(dy, dx) - Math.atan2(offset, length);
    // Berührpunkt: senkrecht zur Laufrichtung, je nach Drehsinn links oder rechts.
    const touch = (s: Sprocket): Point => ({
      x: s.x + s.turn * s.r * Math.sin(heading),
      y: s.y - s.turn * s.r * Math.cos(heading),
    });
    return { start: touch(from), end: touch(to), heading, length };
  });

  let d = '';
  let length = 0;
  sprockets.forEach((s, i) => {
    const arrival = spans[(i + count - 1) % count];
    const departure = spans[i];
    const full = 2 * Math.PI;
    const swept = ((((departure.heading - arrival.heading) * s.turn) % full) + full) % full;
    if (i === 0) d += `M${round(arrival.end.x)} ${round(arrival.end.y)}`;
    d +=
      `A${s.r} ${s.r} 0 ${swept > Math.PI ? 1 : 0} ${s.turn === 1 ? 1 : 0} ` +
      `${round(departure.start.x)} ${round(departure.start.y)}` +
      `L${round(departure.end.x)} ${round(departure.end.y)}`;
    length += swept * s.r + departure.length;
  });
  return { d: `${d}Z`, length };
}

const run = chainRun(SPROCKETS);

export const CHAIN_PATH = run.d;

/** Gerade Zahl an Gliedern, damit Innen- und Außenlaschen am Anfang des Pfads aufgehen. */
const LINKS = 2 * Math.round(run.length / (2 * ((2 * Math.PI * RING_R) / 50)));
export const CHAIN_PITCH = run.length / LINKS;

// ── Regen ────────────────────────────────────────────────────────────────────

/** Oberkante des Rads ohne Reifen, als Linienzug von links nach rechts. */
const TOP_EDGES: readonly (readonly [number, number][])[] = [
  // Sattel
  [
    [460, 19],
    [474, 8],
    [606, 17],
    [712, 30],
  ],
  // Oberrohr
  [
    [660, 246],
    [800, 221],
    [900, 203],
    [1000, 187],
    [1121, 172],
  ],
  // Vorbau, Lenker, Griff
  [
    [1113, 98],
    [1141, 89],
    [1207, 85],
    [1238, 77],
    [1338, 71],
    [1366, 40],
    [1388, 20],
    [1416, 36],
  ],
  // Radcomputer
  [
    [1247, 60],
    [1257, 57],
    [1323, 57],
    [1337, 60],
  ],
];

/** Wo ein Tropfen von oben zuerst auf das Rad trifft, `Infinity` neben dem Rad. */
export function bikeTop(x: number): number {
  let top = Infinity;
  for (const edge of TOP_EDGES) {
    for (let i = 1; i < edge.length; i++) {
      const [x0, y0] = edge[i - 1];
      const [x1, y1] = edge[i];
      if (x >= x0 && x <= x1) top = Math.min(top, y0 + ((y1 - y0) * (x - x0)) / (x1 - x0));
    }
  }
  for (const axle of [REAR, FRONT]) {
    const across = Math.abs(x - axle.x);
    if (across < WHEEL_R) top = Math.min(top, axle.y - Math.sqrt(WHEEL_R ** 2 - across ** 2));
  }
  return top;
}

/** Tiefste Punkte, an denen sich Wasser sammelt: Sattel, Lenkerende, Tretlager, Gabel. */
export const DRIP_POINTS: readonly Point[] = [
  { x: 466, y: 25 },
  { x: 1204, y: 247 },
  { x: 783, y: 717 },
  { x: 1382, y: 203 },
  { x: 1350, y: 632 },
];
