/* Erzeugt von tools/landing-bike/landscape.py, nicht von Hand ändern. */

/** Breite einer Kachel in Bildpunkten, für alle Ebenen gleich. */
export const LAND_W = 2328;

/** Je Ebene: Abstand der Ober- und Unterkante zur Fahrbahn und der Umriss. */
export const LAND_LAYERS = [
  {
    name: 'far',
    top: 900,
    bottom: 280,
    // prettier-ignore
    line: 'M0 439l12 -3l32 -1l10 -3l30 -2l17 -4l29 -1l36 1l8 2l9 -1l31 3l37 0l8 -1l8 1l66 0l30 2l31 -2l7 2l40 2l5 2l7 -3l24 2l9 -2l35 1l5 2l5 -3l60 -3l41 4l68 -1l15 4l5 -2l5 2l28 0l26 3l9 -3l38 3l10 3l86 2l17 4l6 -1l25 2l48 0l12 2l7 -2l10 2l12 -2l40 4l25 0l7 -3l8 4l8 -5l10 3l11 -2l5 3l27 3l9 -2l8 2l8 -2l24 0l13 4l6 -3l5 2l7 -2l28 -1l33 3l18 -2l15 3l6 -3l6 1l19 -2l8 1l8 -3l30 -1l8 1l16 -2l13 2l17 -2l35 2l21 -3l11 2l18 -2l29 1l37 -1l13 1l17 -2l7 2l62 -1l29 2l19 -3l21 2l8 -2l12 2l6 -2l22 1l10 -2l7 1l13 -2l38 0l9 -2l49 -3l32 1l12 3l10 -3l8 3l12 -3l9 1l51 1l14 3l20 2l8 -2l9 -1l16 3l14 -4l25 3l32 -1l17 -4l15 -1l26 -4',
  },
  {
    name: 'wood',
    top: 490,
    bottom: 70,
    // prettier-ignore
    line: 'M0 64l3 -9l4 3l3 -4l6 -1l3 7l2 -8l3 2l4 -4l2 4l6 -11l4 8l3 -4l4 5l1 -2l9 -5l4 6l6 -3l2 6l3 -5l5 0l3 -4l7 2l6 -11l5 7l5 2l4 -2l2 4l3 -5l4 -1l6 3l4 -5l7 6l5 0l1 4l2 -9l3 2l5 -12l4 15l5 -5l9 7l6 -5l9 7l3 -2l8 9l4 -3l13 -2l3 -3l5 1l4 4l5 -2l8 3l6 0l8 9l5 -7l3 -1l2 4l4 -5l3 5l4 -4l4 9l6 -3l3 3l3 -3l4 5l5 -5l4 2l6 -1l5 6l9 -7l7 16l4 -6l4 0l1 -4l6 -4l7 9l3 -4l2 1l2 -5l1 2l4 -1l3 5l3 -8l5 8l3 -4l5 10l6 0l9 -11l3 7l7 -2l4 2l5 -8l4 6l5 -3l1 4l7 -2l5 6l3 -4l3 6l5 -8l3 1l3 6l3 -4l4 6l7 -6l4 4l4 -3l3 5l2 -4l2 5l5 -2l3 3l2 -4l6 7l5 -5l5 4l2 -4l3 3l6 -1l2 -4l3 -1l9 9l3 -5l9 3l7 -4l3 6l5 -1l4 5l4 -4l7 4l1 -4l5 8l3 -8l2 -1l1 5l5 -8l9 11l6 -7l5 7l9 -2l4 -5l6 6l3 -1l3 4l4 0l2 -3l2 2l5 -10l6 9l5 -2l4 7l3 -3l2 5l12 -5l4 4l8 -6l3 4l7 -5l6 5l6 -6l4 5l4 -6l2 2l2 -6l7 10l5 -2l6 -7l4 7l7 -6l3 6l6 -8l3 6l8 -4l6 6l7 -5l2 4l4 -6l3 6l4 -4l3 5l3 -2l3 4l3 -4l4 3l7 -10l4 6l2 -2l2 4l3 -5l2 2l2 -4l3 3l4 -4l2 6l2 -3l2 2l2 -2l2 5l2 -3l4 4l2 -2l5 2l2 -3l3 6l7 -4l2 6l4 -7l3 4l3 0l3 -5l2 5l3 -3l4 6l3 -2l1 -5l3 5l7 -8l2 3l3 -2l6 7l5 -8l6 5l4 -8l4 7l3 -4l3 8l8 -7l3 6l3 -3l7 6l7 -6l3 3l4 -5l5 7l3 -11l4 9l4 -9l6 12l1 -6l4 -3l4 8l3 -3l2 6l6 4l4 -12l3 8l5 0l3 -3l4 7l6 -9l5 9l5 -10l2 5l7 -5l2 1l2 -1l3 6l2 -4l4 1l4 -2l7 5l5 -1l3 3l5 -5l3 2l2 -4l5 4l5 -5l2 -6l3 8l4 1l3 6l8 -19l3 8l6 -5l2 3l4 -3l3 6l3 -3l3 3l2 -4l5 0l2 -4l3 8l2 -3l5 2l3 -8l3 2l2 -3l3 7l6 -4l3 5l4 1l2 -4l4 0l4 -5l8 5l3 -5l2 3l4 -2l3 5l2 -3l6 -2l1 -4l7 9l3 -2l4 4l2 -6l8 5l7 -9l5 8l3 -5l4 3l4 -6l5 3l3 5l3 -2l5 5l7 -12l4 0l2 -3l3 4l4 -2l4 8l3 -6l9 15l1 -5l2 -1l5 3l5 -7l7 7l5 -4l2 -6l7 4l3 -2l2 3l3 -5l3 5l7 -7l3 3l2 -2l3 7l4 3l4 -1l3 -10l5 6l6 -6l6 7l4 -7l5 8l5 -4l8 6l7 -8l11 11l7 -8l7 6l4 -1l2 -8l7 12l6 -6l3 4l2 -7l4 9l3 -8l4 -1l4 1l5 9l6 -10l5 11l6 -3l1 -3l3 2l2 -2l2 3l3 -5l3 9l3 -3l2 2l5 -6l7 9l7 -3l6 5l6 -1l8 5l4 -3l4 3l2 -3l9 6l5 -7l4 5l3 -2l6 7l11 -5l2 2l2 -3l3 5l4 0l6 -5l6 6l8 -4l3 3l10 0l6 4l11 -3l9 6l3 -5l16 7l5 -5l7 6l3 0l6 -11l8 11l6 -7l8 8l8 -1l3 5l6 -6l4 6l5 -5l10 2l3 -4l5 8l5 -3l3 1l3 -6l4 2l4 6l10 -7l6 7l3 -9l6 4l4 -5l3 7l5 -4l3 12l4 -16l3 4l3 -5l2 4l5 -2l2 -9l3 3l4 -5l5 8l4 -2l3 3l4 -2l2 -4l6 6l1 5l6 2l16 -17l5 7l5 -4l6 9l2 -11l3 -3l5 10l4 -4l5 8l8 -17l6 5l5 -8l6 13l12 -16l4 3l4 -6l4 10l4 -5l3 0l6 7l8 -10l3 9l2 0l4 -6l3 1l4 -9l6 0l5 -11l5 11l6 3l7 18l11 -11l3 -12l9 14l8 -8l5 0l2 -5l4 3l3 7l7 -15l4 10l6 -14l5 7l1 -8l9 -18l5 7l1 9l4 1l2 -5l3 10l10 -22l3 8l4 4l7 -5l9 11l9 -8l4 4l8 -5l4 -10l7 10l4 -5l6 14l3 -8l3 2l3 -3l4 6l4 -3l7 4l6 -6l3 4l2 -4l5 -4',
  },
  {
    name: 'trees',
    top: 310,
    bottom: 0,
    // prettier-ignore
    line: 'M0 63l13 12l6 3l5 -3l2 6l3 -2l1 6l3 -13l3 25l3 -5l8 4l1 21l2 -4l5 19l6 -1l1 13l2 -16l2 -1l6 6l8 -11l1 -19l3 5l2 -19l13 8l1 9l4 3l1 -3l7 2l1 4l3 -3l3 5l6 -17l13 25l1 13l1 -5l9 -2l13 17l4 -2l2 9l2 -7l4 2l1 -12l2 3l4 -4l1 6l1 -6l2 8l1 -33l11 5l1 -27l5 1l5 15l4 -1l6 4l6 -5l4 13l5 -6l3 1l2 8l3 -8l4 6l7 -4l6 21l4 -8l7 12l3 -1l1 20l3 -2l5 4l4 -19l2 10l5 -2l1 18l10 -8l8 24l7 -17l7 1l1 6l3 -8l6 19l1 -21l5 -3l1 5l5 1l6 -22l7 18l8 8l1 11l3 4l3 -7l4 5l3 -5l4 14l5 0l1 6l2 -23l2 2l1 -6l5 2l4 -5l3 7l1 -15l3 -1l5 13l5 -2l3 5l3 -3l9 14l4 -17l10 4l3 -3l1 12l3 -29l6 -4l3 18l6 1l1 10l7 3l1 -16l3 7l2 -10l7 23l3 -1l1 4l3 -3l3 8l2 -3l3 10l3 -3l4 3l4 35l7 -6l1 10l8 -8l6 12l2 -15l4 -2l2 5l3 -17l5 1l3 -3l5 66l4 -16l1 16l4 0l1 -15l4 2l1 -17l6 -9l1 -9l7 -3l3 -14l2 5l2 -7l4 2l1 7l8 0l2 3l1 -19l3 -2l1 4l3 -22l10 -1l4 -31l9 -3l3 3l1 -20l1 17l1 -16l13 6l1 -27l5 6l4 -17l3 4l3 -8l1 3l3 -3l1 14l2 -1l3 5l3 -2l1 21l9 -3l1 16l3 -3l1 9l4 -1l1 -10l8 -6l4 19l7 -7l4 6l7 -5l1 19l11 10l4 -16l7 -2l5 -14l1 8l7 0l1 27l3 -5l12 -4l3 4l1 34l9 5l4 -2l9 -15l7 4l2 7l4 -4l2 18l11 -8l1 13l9 -13l3 2l1 -16l9 1l5 -14l7 10l5 -13l4 5l1 -15l4 -1l3 11l3 -1l2 -12l2 2l3 -4l4 4l5 -23l4 1l1 -9l10 -5l1 10l4 1l1 33l7 -7l1 47l9 -7l5 5l1 14l1 -23l7 0l3 5l1 -22l5 0l3 5l6 -29l5 -5l1 3l1 -10l6 4l2 -7l4 1l1 -5l1 7l2 -10l3 5l4 1l1 -4l3 13l3 -4l1 17l1 -5l4 5l4 -4l3 12l1 -38l8 9l1 -11l15 4l1 -21l3 -2l4 3l1 10l7 2l5 14l3 -4l2 2l1 -8l3 -1l4 19l3 -2l4 9l4 -15l4 7l1 -5l5 0l1 12l6 3l2 -19l13 4l2 6l7 -8l4 2l1 8l1 -9l6 4l1 -25l13 5l1 -19l9 -6l4 4l7 -1l1 7l1 -4l3 2l2 24l2 2l2 -7l5 5l3 -5l1 39l7 -2l1 12l5 -27l10 8l4 -9l2 2l4 -4l4 5l1 -8l9 -13l1 -15l4 -4l2 2l2 -3l1 14l6 -9l4 19l3 -4l4 2l3 9l4 -1l2 8l2 -5l8 3l3 -4l1 9l9 3l6 -11l4 4l1 10l1 -11l5 22l7 -3l4 7l7 0l2 -30l10 -1l1 -10l5 -6l7 1l3 14l3 -4l3 5l2 -4l7 -1l2 14l4 -1l7 12l3 -5l6 1l4 13l3 -14l4 2l8 -15l6 11l5 -9l7 -3l4 3l1 20l8 -7l1 6l8 3l1 25l4 -10l5 2l3 9l3 -5l2 -22l5 6l9 1l3 -27l9 0l4 20l3 -3l3 21l1 -6l4 0l1 22l10 -9l5 18l8 -31l4 5l1 -7l2 7l5 -9l1 -16l6 2l1 -15l12 6l7 -15l4 19l6 2l7 -5l1 10l1 -16l3 -3l1 7l3 0l1 18l4 -1l3 -10l2 8l6 2l3 7l5 -4l1 -18l6 -9l3 17l2 1l1 -9l8 6l3 -5l9 20l1 -7l1 8l2 -16l3 2l4 -2l1 -15l2 -1l4 9l1 -5l4 2l2 -8l5 3l5 -8l6 12l2 19l6 -5l12 -3l4 43l2 -3l2 5l2 -3l2 -23l5 2l3 -10l4 0l3 10l1 -12l9 -9l3 1l3 21l7 -6l3 27l8 9l1 -4l3 11l4 -27l4 0l5 5l1 -4l2 6l1 -6l6 -2l1 3l10 4l5 -22l1 11l2 -14l3 6l1 -29l9 3l1 -17l3 -4l3 2l1 -14l6 4l1 -4l4 2l8 -5l4 7l11 -7l1 14l5 -5l3 18l4 -5l4 2l2 -17l2 3l2 -2l2 19l3 0l1 9l1 -9l3 18l8 -8l3 20l3 -2l3 3l2 -4l7 3l6 -7l8 11l4 -11l10 5l5 -20l5 -1l2 5l9 -24l7 0l4 6l1 -13l4 -2l3 4l1 -17l3 2l1 -9l7 5l1 -12l2 4l10 -1l1 19l3 3l4 -4l3 6l1 -3l3 1l1 5l5 -6l9 23l6 -6l6 2l1 9l9 -2l1 10l3 -2l1 12l3 1l1 14l8 -21l6 7l1 -15l5 -12l6 0l1 -7l4 1l3 -8l6 22l7 1l3 18l3 -12l7 0l4 -18l8 9l4 -11l2 13l5 -30l3 2l1 -16l6 2l6 -20l6 -2l4 18l3 -4l2 8l11 6l6 -13l1 -29l10 0l3 20l4 -1l5 20l5 -20l3 3l3 -14l9 -20l7 9l2 -15l10 0l1 6l3 -2l1 9l4 -11',
  },
] as const;

/** Straße: Zeilen über und unter der Reifenkante, Höhe der Randlinie, Umriss des Grases. */
export const LAND_ROAD = {
  above: 109,
  below: 234,
  marking: 17,
  // prettier-ignore
  line: 'M0 44l5 7l19 -7l14 9l5 -6l12 2l6 -13l18 0l8 6l7 -8l4 11l15 -4l1 8l8 0l2 -6l7 5l21 -3l1 -5l7 4l18 -4l4 6l44 -4l9 -12l9 3l4 -9l4 0l4 14l18 -4l2 -5l20 5l1 -7l13 2l2 -4l10 5l7 -4l1 6l22 3l2 -5l12 -4l20 12l6 -16l4 0l4 16l10 -4l5 4l7 -8l5 7l32 -6l3 11l5 -7l12 7l1 -8l5 0l11 9l3 -15l14 -2l4 4l1 -4l14 -2l14 20l19 -10l16 3l10 -10l14 2l5 -7l2 5l6 -5l11 12l14 0l2 -12l4 0l11 18l3 -8l10 7l3 -12l5 -1l15 16l4 -4l19 0l1 5l1 -14l6 1l6 -5l6 16l15 -6l4 16l1 -4l9 2l13 -15l8 7l14 -10l10 10l8 -24l15 0l7 21l5 -6l75 7l1 -9l4 0l5 9l18 5l9 -2l7 -11l5 0l4 10l14 -4l10 6l8 -12l15 9l2 -8l5 4l1 -10l8 6l4 -4l15 4l10 -6l17 8l18 -5l4 5l5 -16l5 2l2 10l6 1l9 -12l6 1l5 10l9 -1l1 -9l4 0l5 13l21 -5l1 -6l24 6l22 -9l3 10l10 -2l13 8l1 -8l4 0l6 11l14 -6l1 -11l6 3l2 -9l6 5l6 -6l4 10l7 -10l14 -3l9 18l5 -10l15 8l4 -11l10 7l4 -6l6 1l5 -15l4 0l1 21l10 -5l2 13l7 0l8 13l3 -19l5 0l13 18l16 -1l3 -8l19 2l1 -11l7 2l1 -9l7 7l8 -2l9 10l18 -10l1 12l1 -8l9 -1l8 -10l10 21l1 -5l7 5l2 -8l10 -3l11 12l4 -13l12 -2l8 9l14 -2l4 -12l6 -1l3 18l4 -7l14 -3l5 13l9 -12l6 11l8 -4l11 10l1 -15l5 0l5 19l5 -5l5 5l17 0l2 -14l4 0l2 19l14 -2l3 -15l8 1l5 10l9 -2l1 -5l9 -2l1 -26l5 1l7 16l1 -21l6 -1l2 13l9 -4l1 22l6 -1l3 11l2 -4l9 0l3 -20l4 0l2 27l7 -1l3 5l1 -11l7 3l8 -11l4 0l1 11l5 -6l7 6l2 -12l8 6l3 -22l5 2l2 14l1 -10l9 5l3 -9l7 11l7 0l1 -9l18 2l1 6l2 -14l4 0l4 16l13 -6l2 12l13 1l2 8l3 -12l6 -1l1 5l20 -1l5 -7l8 5l3 -17l8 7l6 -8l1 22l5 -1l3 9l4 -10l15 4l1 -15l8 5l25 -3l7 8l7 -6l2 16l9 -6l2 7l9 -6l9 7l12 -2l6 -10l4 0l1 10l7 -6l10 6l4 -11l9 -3l2 13l7 1l2 -11l8 3l5 -20l5 -1l3 16l12 16l8 -16l4 0l1 15l7 2l25 -6l16 -2',
} as const;

/** Leitpfosten. */
export const POST = {
  width: 102,
  height: 762,
  // prettier-ignore
  line: 'M14.5 2.5L8.5 4.5L2.5 12.5L3.5 761.5L97.5 761.5L98.5 43.5L92.5 35.5L35.5 4.5Z',
} as const;
