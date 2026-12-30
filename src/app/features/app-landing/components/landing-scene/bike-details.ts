import {
  FRONT,
  GROUND_Y,
  Point,
  REAR,
  RIM_INNER_R,
  RIM_OUTER_R,
  WHEEL_R,
  spokes,
} from './bike-geometry';

/**
 * Was aus dem Umriss des Rads eine Illustration macht: Rohre rund schattiert, Lenkerband,
 * Schrauben, Mittellinien. Nur für die Zeichnung, das Foto bringt all das selbst mit.
 *
 * Licht von oben. Schatten auf drehenden Teilen steht still (`WHEEL_SHADE`), sonst eiert das Rad:
 * derselbe Grundsatz wie beim Foto.
 */

type Pair = readonly [number, number];
/** Kante eines Rohrs: gerade mit zwei Punkten, gebogen als kubische Kurve mit vier. */
type Edge = readonly Pair[];

const n = (value: number): number => Math.round(value * 10) / 10;

const mix = (a: Pair, b: Pair, at: number): Pair => [
  a[0] + (b[0] - a[0]) * at,
  a[1] + (b[1] - a[1]) * at,
];

function cubic(edge: Edge): Pair[] {
  if (edge.length === 4) return [...edge];
  const [a, b] = edge;
  return [a, mix(a, b, 1 / 3), mix(a, b, 2 / 3), b];
}

/** Der Teil einer kubischen Kurve bis `at`, nach de Casteljau. */
function head([a, b, c, d]: Pair[], at: number): Pair[] {
  const ab = mix(a, b, at);
  const bc = mix(b, c, at);
  const cd = mix(c, d, at);
  const abc = mix(ab, bc, at);
  return [a, ab, abc, mix(abc, mix(bc, cd, at), at)];
}

function cut(curve: Pair[], from: number, to: number): Pair[] {
  const start = head(curve, to).reverse();
  return head(start, 1 - from / to).reverse();
}

function draw([a, b, c, d]: Pair[]): string {
  const [p, q, r, s] = [a, b, c, d].map(([x, y]) => `${n(x)} ${n(y)}`);
  return `M${p}C${q} ${r} ${s}`;
}

/**
 * Ein Rohr rund zeichnen, wie im Maschinenbau gestochen: Linien längs der Achse, zur
 * Schattenseite hin immer enger. `lit` ist die Kante im Licht, `dark` die im Schatten.
 */
function tube(lit: Edge, dark: Edge, ends: Pair = [0, 1]): string {
  const [a, b] = [cubic(lit), cubic(dark)];
  const lines: [number, number, number][] = [
    // Lage zwischen den Kanten, Anfang und Ende: die lichten Linien laufen früher aus
    [0.52, 0.2, 0.62],
    [0.65, 0.08, 0.84],
    [0.76, 0.03, 0.95],
    [0.85, 0, 1],
    [0.925, 0, 1],
  ];
  const [from, to] = ends;
  return lines
    .map(([at, start, end]) => {
      const curve = a.map((p, i) => mix(p, b[i], at));
      return draw(
        cut(curve, Math.max(0.001, from + (to - from) * start), from + (to - from) * end),
      );
    })
    .join('');
}

/** Schatten der Rohre, in der Reihenfolge von `FRAME_PARTS`; leer, wo keiner hingehört. */
export const FRAME_SHADES: readonly string[] = [
  // Sattelstrebe
  tube(
    [
      [633, 268],
      [372, 599],
    ],
    [
      [646, 296],
      [428, 580],
    ],
    [0.06, 0.97],
  ),
  // Kettenstrebe
  tube(
    [
      [430, 608],
      [692, 654],
    ],
    [
      [440, 638],
      [684, 691],
    ],
  ) +
    tube(
      [
        [692, 654],
        [781, 672],
      ],
      [
        [684, 691],
        [781, 712],
      ],
      [0, 0.7],
    ),
  // Sattelstütze
  tube(
    [
      [630, 130],
      [652, 213],
    ],
    [
      [597, 117],
      [625, 217],
    ],
  ),
  // Oberrohr
  tube(
    [
      [660, 246],
      [800, 220],
      [980, 180],
      [1121, 172],
    ],
    [
      [668, 273],
      [800, 246],
      [960, 222],
      [1100, 215],
    ],
  ),
  // Unterrohr
  tube(
    [
      [1140, 236],
      [822, 606],
    ],
    [
      [1161, 304],
      [865, 636],
    ],
  ),
  // Sitzrohr
  tube(
    [
      [676, 272],
      [768, 592],
    ],
    [
      [645, 297],
      [737, 602],
    ],
  ),
  // Steuerrohr
  tube(
    [
      [1181, 180],
      [1219, 291],
    ],
    [
      [1130, 180],
      [1170, 306],
    ],
    [0.12, 1],
  ),
  // Gabel
  tube(
    [
      [1219, 291],
      [1240, 330],
      [1246, 350],
      [1251, 371],
    ],
    [
      [1170, 308],
      [1180, 334],
      [1190, 350],
      [1201, 369],
    ],
  ) +
    tube(
      [
        [1251, 371],
        [1301, 490],
      ],
      [
        [1201, 369],
        [1280, 524],
      ],
    ) +
    tube(
      [
        [1301, 490],
        [1355, 617],
      ],
      [
        [1280, 524],
        [1334, 628],
      ],
      [0, 0.88],
    ),
  '',
  '',
];

/** Punkte auf einer Folge quadratischer Bögen (Anfang, dann je Stützpunkt und Ende). */
function along(points: Edge, count: number): Pair[] {
  const arcs = (points.length - 1) / 2;
  return Array.from({ length: count }, (_, i) => {
    const t = (i / (count - 1)) * arcs;
    const arc = Math.min(Math.floor(t), arcs - 1);
    const [a, b, c] = points.slice(arc * 2, arc * 2 + 3);
    return mix(mix(a, b, t - arc), mix(b, c, t - arc), t - arc);
  });
}

/** Lenkerband: Wicklungen, die sich schräg überlappen. */
const TAPE_OUT = along(
  [
    [1318, 94],
    [1336, 106],
    [1337, 138],
    [1334, 186],
    [1286, 222],
    [1250, 244],
    [1202, 246],
  ],
  15,
);
const TAPE_IN = along(
  [
    [1264, 115],
    [1288, 118],
    [1294, 146],
    [1296, 168],
    [1272, 190],
    [1246, 208],
    [1201, 215],
  ],
  15,
);
const WRAPS = TAPE_OUT.slice(1, 13)
  .map(([x, y], i) => {
    const [ix, iy] = TAPE_IN[i + 2];
    const [mx, my] = mix([x, y], [ix, iy], 0.5);
    // leicht gewölbt, weil das Band um ein rundes Rohr läuft
    return `M${n(x)} ${n(y)}Q${n(mx + (iy - y) * 0.12)} ${n(my - (ix - x) * 0.12)} ${n(ix)} ${n(iy)}`;
  })
  .join('');
export const BAR_DETAIL =
  WRAPS + 'M1238 84 L1286 86M1240 108 L1262 107M1196 226 L1205 243M1199 218 L1210 243';

/** Schaltbremsgriff: Kante der Gummihaube, Rippen, Entriegelung. */
export const HOOD_DETAIL =
  'M1338 71 Q1356 82 1354 113M1296 85 Q1328 90 1342 112M1361 46 Q1366 58 1360 74M1372 34 Q1380 50 1373 70M1383 28 Q1394 46 1386 66M1395 27 Q1405 42 1399 60';
export const LEVER_DETAILS: readonly string[] = [
  'M1374 112 Q1374 134 1362 156 L1381 188',
  'M1401 78 Q1404 104 1394 142 Q1390 170 1402 190',
];
/** Fugen der Spacer, dann Vorbaukappe und Kante. */
export const STEM_DETAILS: readonly string[] = [
  'M1127 155 L1163 144',
  'M1206 86 L1217 120M1145 96 L1206 86M1122 104 L1129 145M1164 122 L1206 114M1168 127 L1210 119',
];
/** Schrauben: Vorbauklemmung, Sattelklemme, vorderer Bremssattel. */
export const BOLTS: readonly { at: Point; r: number }[] = [
  { at: { x: 1135, y: 108 }, r: 4 },
  { at: { x: 1139, y: 126 }, r: 4 },
  { at: { x: 1221, y: 90 }, r: 3.4 },
  { at: { x: 1229, y: 112 }, r: 3.4 },
  { at: { x: 644, y: 224 }, r: 4 },
  { at: { x: 577, y: 74 }, r: 5 },
  { at: { x: 1283, y: 553 }, r: 4 },
  { at: { x: 1286, y: 582 }, r: 4 },
];
export const CALIPER_DETAIL = 'M1262 566 L1290 592M1267 552 L1298 584M1256 580 L1266 590';
/** Sattel: Naht und der Schatten unter der Nase. */
export const SADDLE_DETAIL =
  'M476 15 Q540 26 606 24 T704 27M516 40 Q548 52 590 44M532 46 Q560 50 582 45M604 37 Q630 31 656 31';
/** Radcomputer: Gehäusekante, seitliche Taste und das Lenkerrohr in der Schelle. */
export const COMPUTER_DETAIL =
  'M21.5 -33L33 -31.4H98L108 -33.4M38.8 -23L43 -27.9H53.9L50 -23ZM-13 1a13 13 0 1 0 26 0a13 13 0 1 0 -26 0';

// ── Laufräder ────────────────────────────────────────────────────────────────

/** Bogen um die Nabe, `middle` in Grad (90 = unten), `half` nach beiden Seiten. */
function arc(at: Point, r: number, middle: number, half: number): string {
  const on = (deg: number): string => {
    const rad = (deg * Math.PI) / 180;
    return `${n(at.x + r * Math.cos(rad))} ${n(at.y + r * Math.sin(rad))}`;
  };
  return `M${on(middle - half)}A${r} ${r} 0 0 1 ${on(middle + half)}`;
}

/**
 * Reifen und Felge sind liegende Ringe: unten liegt der Schatten außen, oben innen. Steht still,
 * während sich das Rad darunter dreht.
 */
const RING_SHADES: readonly Pair[] = [
  [WHEEL_R - 3.5, 66],
  [WHEEL_R - 7.5, 52],
  [WHEEL_R - 12.5, 35],
  [RIM_OUTER_R - 3, 58],
  [RIM_OUTER_R - 7, 42],
  [RIM_OUTER_R - 12, 26],
];
const TOP_SHADES: readonly Pair[] = [
  [RIM_OUTER_R + 3, 62],
  [RIM_OUTER_R + 7, 46],
  [RIM_OUTER_R + 12, 28],
  [RIM_INNER_R + 3, 64],
  [RIM_INNER_R + 7, 48],
  [RIM_INNER_R + 12, 30],
];

/** Nippel: der dickere Fuß jeder Speiche an der Felge. */
const nipples = (at: Point): string =>
  spokes(at.x, at.y)
    .map(({ x1, y1, x2, y2 }) => {
      const [x, y] = mix([x2, y2], [x1, y1], 0.05);
      return `M${n(x2)} ${n(y2)}L${n(x)} ${n(y)}`;
    })
    .join('');

/** Arme der Bremsscheibe, wie die Speichen schräg angesetzt. */
const rotorArms = (at: Point): string =>
  Array.from({ length: 6 }, (_, i) => {
    const rad = (i * Math.PI) / 3;
    const on = (r: number, turn: number): string =>
      `${n(at.x + r * Math.cos(rad + turn))} ${n(at.y + r * Math.sin(rad + turn))}`;
    return `M${on(25, 0)}L${on(59, 0.42)}M${on(25, 0.32)}L${on(59, 0.58)}`;
  }).join('');

export const WHEEL_DETAILS = [REAR, FRONT].map((at) => ({
  nipples: nipples(at),
  rotorArms: rotorArms(at),
  shade:
    RING_SHADES.map(([r, half]) => arc(at, r, 90, half)).join('') +
    TOP_SHADES.map(([r, half]) => arc(at, r, 270, half)).join(''),
  /** Mittellinien, stehen wie in jeder technischen Zeichnung ein Stück über. */
  axes: `M${at.x - WHEEL_R - 40} ${at.y}h${2 * WHEEL_R + 80}M${at.x} ${at.y - WHEEL_R - 40}v${2 * WHEEL_R + 30}`,
  /** Schatten auf der Straße */
  contact: `M${at.x - 96} ${GROUND_Y + 7}h176M${at.x - 62} ${GROUND_Y + 12}h118M${at.x - 34} ${GROUND_Y + 17}h64`,
}));

/** Maßlinie am Vorderrad. 28 Zoll ist das Nennmaß jedes Rennrads, kein Messwert. */
const MEASURE_X = FRONT.x + WHEEL_R + 74;
const MEASURE_TOP = FRONT.y - WHEEL_R;
export const MEASURE = {
  label: '28″',
  x: MEASURE_X,
  y: (MEASURE_TOP + GROUND_Y) / 2,
  lines: `M${FRONT.x + 34} ${MEASURE_TOP}H${MEASURE_X + 14}M${MEASURE_X} ${MEASURE_TOP}V${FRONT.y - 34}M${MEASURE_X} ${FRONT.y + 34}V${GROUND_Y}`,
  arrows: `M${MEASURE_X} ${MEASURE_TOP}l-5 20h10ZM${MEASURE_X} ${GROUND_Y}l-5 -20h10Z`,
};
