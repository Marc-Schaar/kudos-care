import { LANGUAGE, Language, LOCALE } from './language';

/**
 * Volle Stunden im Satz. Die Präposition gehört dazu, weil sie im Italienischen den Artikel trägt
 * („dalle 12 alle 18“) und im Deutschen das „Uhr“ hinten steht. Gleiche Schreibweise wie die
 * Nachrichten vom Server (`core/region.py::clock_span`).
 */

const NBSP = '\u00a0';

const usesAmPm = (locale: string): boolean =>
  new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions().hour12 === true;

const half = (hour: number): string => (hour % 24 < 12 ? 'AM' : 'PM');
const twelve = (hour: number): string => String(hour % 12 || 12);

/** Die Stunde allein, wie sie unter der Leiste steht: „15“, „3 PM“. */
export function hourLabel(hour: number, locale = LOCALE): string {
  return usesAmPm(locale) ? `${twelve(hour)}${NBSP}${half(hour)}` : String(hour);
}

function inSentence(hour: number, language: Language, locale: string): string {
  if (language !== 'en' || usesAmPm(locale)) return hourLabel(hour, locale);
  return `${String(hour).padStart(2, '0')}:00`;
}

/** „von 12 bis 18 Uhr“, „from 9 AM to 2 PM“, „from 12:00 to 18:00“, „dalle 12 alle 18“. */
export function hourSpan(from: number, to: number, language = LANGUAGE, locale = LOCALE): string {
  const end = inSentence(to, language, locale);
  if (language === 'de') return `von ${from} bis ${to}${NBSP}Uhr`;
  if (language === 'it') return `dalle ${from} alle ${to}`;
  const start = usesAmPm(locale) && half(from) === half(to) ? twelve(from) : null;
  return `from ${start ?? inSentence(from, language, locale)} to ${end}`;
}

/** „bis 18 Uhr“, „until 6 PM“, „fino alle 18“. */
export function untilHour(hour: number, language = LANGUAGE, locale = LOCALE): string {
  if (language === 'de') return `bis ${hour}${NBSP}Uhr`;
  if (language === 'it') return `fino alle ${hour}`;
  return `until ${inSentence(hour, language, locale)}`;
}

/** Am Satzanfang: „Ab 17 Uhr“, „From 5 PM“, „Dalle 17“. */
export function fromHour(hour: number, language = LANGUAGE, locale = LOCALE): string {
  if (language === 'de') return `Ab ${hour}${NBSP}Uhr`;
  if (language === 'it') return `Dalle ${hour}`;
  return `From ${inSentence(hour, language, locale)}`;
}

/** „jetzt bis 18 Uhr“ am Satzanfang groß geschrieben: „Bis 11 Uhr regnet es.“ */
export const capitalized = (text: string): string =>
  text.charAt(0).toLocaleUpperCase(LOCALE) + text.slice(1);
