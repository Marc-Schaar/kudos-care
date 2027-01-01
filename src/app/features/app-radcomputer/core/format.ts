import { LOCALE } from '../../../core/i18n/language';
import { Quantity, convert, unitOf, unitSystem } from '../../../shared/units/units';

export const DASH = '--';

const pad = (n: number): string => String(n).padStart(2, '0');

const DECIMAL = (0.1).toLocaleString(LOCALE).charAt(1);

/** Zahl mit dem Dezimalzeichen der Sprache, `--` wenn kein Wert vorliegt. */
export function num(v: number | null | undefined, digits = 0): string {
  return v == null || !Number.isFinite(v) ? DASH : v.toFixed(digits).replace('.', DECIMAL);
}

/** 0:07, 12:34 oder 1:23:45 */
export function fmtTime(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

/** Messwert in der eingestellten Einheit, ohne sie: die steht im Feld klein daneben. */
export const shown = (v: number | null | undefined, quantity: Quantity, digits = 0): string =>
  num(v == null ? null : convert(v, quantity), digits);

export function kmh(meters: number, ms: number): number | null {
  return ms >= 1000 ? (meters / (ms / 1000)) * 3.6 : null;
}

/** Bis hierhin zählt man Meter oder Fuß, darüber Kilometer oder Meilen (0,2 mi). */
const SHORT_FEET = 1000;

/** Entfernung für die Anzeige, zerlegt: „350 m“, „4,2 km“, „38 km“, „800 ft“, „0,3 mi“. */
export function splitDistance(m: number): { value: string; unit: string } {
  if (unitSystem() === 'imperial') {
    const feet = convert(m, 'height');
    if (feet < SHORT_FEET)
      return { value: String(Math.max(0, Math.round(feet / 50) * 50)), unit: 'ft' };
  } else if (m < 1000) {
    return { value: String(Math.max(0, Math.round(m / 10) * 10)), unit: 'm' };
  }
  const value = convert(m / 1000, 'distance');
  return { value: num(value, value >= 10 ? 0 : 1), unit: unitOf('distance') };
}

export function fmtDistance(m: number): string {
  const { value, unit } = splitDistance(m);
  return `${value} ${unit}`;
}

const decimal = (v: number): string => String(v).replace('.', DECIMAL);

/**
 * Entfernung für die Sprachausgabe. Im Dativ für „in 200 Metern“,
 * sonst im Nominativ für „4,2 Kilometer bis …“.
 */
export function speakDistance(m: number, dative = true): string {
  if (unitSystem() === 'imperial') {
    const feet = convert(m, 'height');
    if (feet < SHORT_FEET) return $localize`${Math.max(100, Math.round(feet / 100) * 100)}:x: Fuß`;
    const miles = Math.round(convert(m / 100, 'distance')) / 10;
    if (miles === 1) return dative ? $localize`einer Meile` : $localize`eine Meile`;
    return $localize`${decimal(miles)}:decimal: Meilen`;
  }
  if (m < 950) {
    const meters = Math.max(50, Math.round(m / 50) * 50);
    return dative ? $localize`${meters}:meters: Metern` : $localize`${meters}:meters: Meter`;
  }
  const km = Math.round(m / 100) / 10;
  if (km === 1) return dative ? $localize`einem Kilometer` : $localize`ein Kilometer`;
  return dative
    ? $localize`${decimal(km)}:decimal: Kilometern`
    : $localize`${decimal(km)}:decimal: Kilometer`;
}

/** Dauer für die Sprachausgabe: „4 Minuten 30 Sekunden“ */
export function speakDuration(totalS: number): string {
  const s = Math.max(0, Math.round(totalS));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const parts: string[] = [];
  if (h) parts.push(h === 1 ? $localize`1 Stunde` : $localize`${h}:h: Stunden`);
  if (m) parts.push(m === 1 ? $localize`1 Minute` : $localize`${m}:m: Minuten`);
  if (sec && !h) parts.push(sec === 1 ? $localize`1 Sekunde` : $localize`${sec}:sec: Sekunden`);
  return parts.length ? parts.join(' ') : $localize`0 Sekunden`;
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}
