/**
 * Aussteuerungsanzeige wie die Lampenketten alter Verstärker: Sie läuft dem Wert kurz nach, und
 * die Spitze bleibt kurz stehen, bevor sie Lampe für Lampe fällt.
 */
export interface Meter {
  /** Leuchtende Lampen, 0 bis `METER_LAMPS`. */
  level: number;
  peak: number;
  /** Wie lange die Spitze noch stehen bleibt, in ms. */
  hold: number;
}

export const METER_LAMPS = 20;

/** Zeiten in ms: `rise` und `fall` sind Zeitkonstanten, `drop` gilt je Lampe. */
const RISE = 90;
const FALL = 150;
const HOLD = 380;
const DROP = 26;

/**
 * Führt die Anzeige um `dt` ms auf `target` zu. `true`, solange noch etwas läuft. Mit
 * `dt = Infinity` steht sie sofort, samt Spitze.
 */
export function runMeter(meter: Meter, target: number, dt: number): boolean {
  const pace = target > meter.level ? RISE : FALL;
  meter.level += (target - meter.level) * (1 - Math.exp(-dt / pace));
  if (Math.abs(target - meter.level) < 0.05) meter.level = target;

  if (meter.level >= meter.peak || dt === Infinity) {
    meter.peak = meter.level;
    meter.hold = HOLD;
  } else if (meter.hold > 0) {
    meter.hold -= dt;
  } else {
    meter.peak = Math.max(meter.level, meter.peak - dt / DROP);
  }
  return meter.level !== target || meter.peak !== meter.level;
}
