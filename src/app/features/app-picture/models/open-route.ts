import { haversine } from '../../app-radcomputer/core/geo';
import { hiddenAround } from '../../app-radcomputer/core/live-track';
import { LonLat } from './ride-picture';

/** Kürzere Reste sind kein Bild der Strecke, nur ein Strich am Rand des verborgenen Kreises. */
const MIN_PIECE_M = 300;

/**
 * Die Strecke, wie andere sie sehen dürfen: ohne die Umgebung von Anfang und Ende, denn dort wohnt
 * meist jemand. Auch wer unterwegs noch einmal vorbeikommt, ist dort nicht zu sehen. Ergibt Stücke,
 * keins, wenn nichts übrig bleibt.
 */
export function openRoute(route: readonly LonLat[] | null): LonLat[][] {
  if (!route || route.length < 2) return [];
  const [startLon, startLat] = route[0];
  const [endLon, endLat] = route[route.length - 1];
  const hidden = [hiddenAround(startLat, startLon), hiddenAround(endLat, endLon)];
  const pieces: LonLat[][] = [];
  let piece: LonLat[] = [];
  for (const point of route) {
    if (hidden.some((hides) => hides(point[1], point[0]))) {
      if (piece.length) pieces.push(piece);
      piece = [];
    } else piece.push(point);
  }
  if (piece.length) pieces.push(piece);
  return pieces.filter((p) => lengthOf(p) >= MIN_PIECE_M);
}

function lengthOf(piece: readonly LonLat[]): number {
  let metres = 0;
  for (let i = 1; i < piece.length; i++) {
    metres += haversine(piece[i - 1][1], piece[i - 1][0], piece[i][1], piece[i][0]);
  }
  return metres;
}
