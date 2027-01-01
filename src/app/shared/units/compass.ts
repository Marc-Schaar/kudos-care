/** Acht Himmelsrichtungen ab Norden im Uhrzeigersinn. Auf Italienisch ist O Westen, auf Deutsch Osten. */
const POINTS = 'N NO O SO S SW W NW'.split(' ');

/** Richtung als Kürzel: 225 wird „SW“. */
export function compassPoint(degrees: number): string {
  return POINTS[Math.round((((degrees % 360) + 360) % 360) / 45) % 8];
}
