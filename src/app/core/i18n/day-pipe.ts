import { Pipe, PipeTransform } from '@angular/core';

import { LOCALE } from './language';

/**
 * Wie ein Datum aussieht, in der Schreibweise der Sprache. Feste Muster wie „dd.MM.yyyy“ wären auf
 * Englisch zweideutig: 01.02. ist in London der Februar, in New York der Januar.
 */
const STYLES = {
  /** 1. Januar 2027 */
  long: { day: 'numeric', month: 'long', year: 'numeric' },
  /** 1. Januar 2027, 14:05 */
  longTime: { dateStyle: 'long', timeStyle: 'short' },
  /** Freitag, 1. Januar 2027, 14:05 */
  full: { dateStyle: 'full', timeStyle: 'short' },
  /** Freitag, 1. Januar 2027 */
  fullDay: { dateStyle: 'full' },
  /** Freitag, 1. Januar */
  weekday: { weekday: 'long', day: 'numeric', month: 'long' },
  /** Freitag */
  weekdayName: { weekday: 'long' },
  /** Fr., 1. Jan. */
  weekdayShort: { weekday: 'short', day: 'numeric', month: 'short' },
  /** 1. Januar */
  day: { day: 'numeric', month: 'long' },
  /** 1. Jan. */
  short: { day: 'numeric', month: 'short' },
  /** 1. Jan. 2027 */
  medium: { day: 'numeric', month: 'short', year: 'numeric' },
  /** Januar 2027 */
  monthYear: { month: 'long', year: 'numeric' },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

export type DayStyle = keyof typeof STYLES;

const formats = new Map<string, Intl.DateTimeFormat>();

/** „2026-09-23“ ohne Uhrzeit: derselbe Tag, egal in welcher Zeitzone man ihn liest. */
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export function formatDay(value: string | number | Date, style: DayStyle, zone?: 'UTC'): string {
  const timeZone = typeof value === 'string' && DATE_ONLY.test(value) ? 'UTC' : zone;
  const key = `${style}-${timeZone ?? ''}`;
  let format = formats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(LOCALE, { ...STYLES[style], timeZone });
    formats.set(key, format);
  }
  return format.format(new Date(value));
}

const CLOCK = new Intl.DateTimeFormat(LOCALE, { timeStyle: 'short' });

/** Uhrzeit, wie man sie hier schreibt: „14:05“ oder „2:05 PM“. */
export const clockTime = (at: string | number | Date): string => CLOCK.format(new Date(at));

/** `{{ ride.start_date | day: 'long' : 'UTC' }}` */
@Pipe({ name: 'day' })
export class DayPipe implements PipeTransform {
  transform(value: string | number | Date | null | undefined, style: DayStyle, zone?: 'UTC') {
    return value == null || value === '' ? '' : formatDay(value, style, zone);
  }
}
