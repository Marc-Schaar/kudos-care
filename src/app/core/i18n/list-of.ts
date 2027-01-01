import { LOCALE } from './language';

const AND = new Intl.ListFormat(LOCALE, { type: 'conjunction' });

/** Aufzählung im Satz: „Kette, Kassette und Reifen“, „chain, cassette and tyres“. */
export const listOf = (names: readonly string[]): string => AND.format(names);
