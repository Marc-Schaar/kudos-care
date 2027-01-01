import { registerLocaleData } from '@angular/common';

export type Language = 'de' | 'en' | 'it';
/** `null` heißt: nach dem Gerät richten. */
export type LanguageChoice = Language | null;

/** Jede Sprache steht so in der Auswahl, wie sie sich selbst nennt. */
export const LANGUAGES: readonly { key: Language; name: string }[] = [
  { key: 'de', name: 'Deutsch' },
  { key: 'en', name: 'English' },
  { key: 'it', name: 'Italiano' },
];

const STORAGE_KEY = 'kudos.language';
/** Wer keine der drei Sprachen eingestellt hat, versteht am ehesten Englisch. */
const FALLBACK: Language = 'en';

const isLanguage = (value: string): value is Language =>
  LANGUAGES.some((language) => language.key === value);

/** Die Sprachen des Geräts, die liebste zuerst. */
export function deviceLocales(): readonly string[] {
  if (typeof navigator === 'undefined') return ['de-DE'];
  return navigator.languages?.length ? navigator.languages : [navigator.language ?? 'de-DE'];
}

/** Die erste Gerätesprache, die es hier gibt: bei „fr, it, en“ also Italienisch. */
export function matchLanguage(locales: readonly string[]): Language {
  for (const locale of locales) {
    const language = locale.toLowerCase().split(/[-_]/)[0];
    if (isLanguage(language)) return language;
  }
  return FALLBACK;
}

/**
 * `/de`, `/en` und `/it` zeigen die Startseite in genau dieser Sprache, für Suchmaschinen und zum
 * Verschicken. Die Sprache bleibt für diesen Tab, ohne die eigene Einstellung zu ändern.
 */
export function addressLanguage(path: string): LanguageChoice {
  const first = path.split('/')[1] ?? '';
  return isLanguage(first) ? first : null;
}

function tabLanguage(): LanguageChoice {
  try {
    const asked = addressLanguage(location.pathname);
    if (asked) sessionStorage.setItem(STORAGE_KEY, asked);
    const kept = sessionStorage.getItem(STORAGE_KEY) ?? '';
    return isLanguage(kept) ? kept : null;
  } catch {
    return null;
  }
}

export function languageChoice(): LanguageChoice {
  try {
    const stored = localStorage.getItem(STORAGE_KEY) ?? '';
    return isLanguage(stored) ? stored : null;
  } catch {
    return null;
  }
}

/** Gilt ab dem nächsten Laden der Seite, die Texte stehen dann schon fest. */
export function storeLanguageChoice(choice: LanguageChoice): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
    if (choice) localStorage.setItem(STORAGE_KEY, choice);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ohne Speicher bleibt die Gerätesprache.
  }
}

/** Sprache dieser Sitzung. Ein Wechsel lädt die Seite neu, deshalb steht sie hier fest. */
export const LANGUAGE: Language = tabLanguage() ?? ownLanguage();

/** Die eigene Sprache, auch wenn dieser Tab über `/en` oder `/it` kam. */
export function ownLanguage(): Language {
  return languageChoice() ?? matchLanguage(deviceLocales());
}

/**
 * Gebietsschema für Zahlen, Datum und Uhrzeit. Folgt der Region des Geräts, solange sie zur Sprache
 * passt: Englisch in London schreibt 24 Stunden und „1 January“, in New York nicht.
 */
export const LOCALE: string = localeFor(LANGUAGE, deviceLocales());

export function localeFor(language: Language, locales: readonly string[]): string {
  const own = locales.find((locale) => locale.toLowerCase().startsWith(`${language}-`));
  if (language === 'en') return own ?? 'en-GB';
  return own ?? { de: 'de-DE', it: 'it-IT' }[language];
}

/** Bezeichnung mitten im Satz: nur im Deutschen bleibt „Regen“ groß. */
export const midSentence = (label: string): string =>
  LANGUAGE === 'de' ? label : label.charAt(0).toLocaleLowerCase(LOCALE) + label.slice(1);

/** Was Angulars Pipes brauchen. Amerikanisches Englisch bringt Angular mit. */
export const ANGULAR_LOCALE: string =
  LANGUAGE === 'en' ? (LOCALE.toLowerCase() === 'en-us' ? 'en-US' : 'en-GB') : LANGUAGE;

const LOCALE_DATA: Record<string, () => Promise<{ default: unknown }>> = {
  de: () => import('@angular/common/locales/de'),
  it: () => import('@angular/common/locales/it'),
  'en-GB': () => import('@angular/common/locales/en-GB'),
};

const TRANSLATIONS: Record<Exclude<Language, 'de'>, () => Promise<{ default: Translations }>> = {
  en: () => import('../../../locale/en.json'),
  it: () => import('../../../locale/it.json'),
};

type Translations = Record<string, string>;

/**
 * Lädt Texte und Gebietsschema. Muss fertig sein, **bevor** irgendein Modul mit `$localize` läuft,
 * deshalb lädt `main.ts` die App erst danach. Deutsch ist die Quellsprache und braucht keine Texte.
 */
export async function loadLanguage(): Promise<void> {
  document.documentElement.lang = LANGUAGE;
  const [texts, locale] = await Promise.all([
    // Lieber deutsch als eine leere Seite, falls die Datei nicht kommt.
    LANGUAGE === 'de' ? null : TRANSLATIONS[LANGUAGE]().catch(() => null),
    LOCALE_DATA[ANGULAR_LOCALE]?.(),
  ]);
  if (locale) registerLocaleData(locale.default, ANGULAR_LOCALE);
  if (texts) {
    const { loadTranslations } = await import('@angular/localize');
    loadTranslations(texts.default);
  }
}
