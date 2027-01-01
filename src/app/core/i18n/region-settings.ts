import { Injectable, computed, inject } from '@angular/core';
import { DOCUMENT } from '@angular/common';

import { UnitChoice, deviceUnits, setUnitChoice, unitChoice } from '../../shared/units/units';
import {
  LANGUAGES,
  Language,
  LanguageChoice,
  addressLanguage,
  deviceLocales,
  languageChoice,
  matchLanguage,
  storeLanguageChoice,
} from './language';

/** Ein Eintrag einer Auswahl; der leere Wert heißt „wie das Gerät“. */
export interface RegionOption<T extends string> {
  value: T | '';
  label: string;
}

/** Sprache und Einheiten zum Einstellen, für Konto, Radcomputer und Fußzeile. */
@Injectable({ providedIn: 'root' })
export class RegionSettings {
  private readonly document = inject(DOCUMENT);

  readonly language = languageChoice() ?? '';
  readonly units = computed(() => unitChoice() ?? '');

  readonly languageOptions: RegionOption<Language>[] = [
    {
      value: '',
      label: $localize`Wie das Gerät (${nameOf(matchLanguage(deviceLocales()))}:language:)`,
    },
    ...LANGUAGES.map(({ key, name }) => ({ value: key, label: name })),
  ];

  readonly unitOptions: RegionOption<'metric' | 'imperial'>[] = [
    {
      value: '',
      label:
        deviceUnits() === 'metric'
          ? $localize`Wie das Gerät (Kilometer)`
          : $localize`Wie das Gerät (Meilen)`,
    },
    { value: 'metric', label: $localize`Kilometer` },
    { value: 'imperial', label: $localize`Meilen` },
  ];

  /** Lädt die Seite neu: viele Texte stehen in Konstanten und sind schon übersetzt. */
  setLanguage(value: string): void {
    storeLanguageChoice(
      LANGUAGES.some(({ key }) => key === value) ? (value as Language) : (null as LanguageChoice),
    );
    const { location } = this.document;
    // `/en` zeigte nach dem Neuladen wieder Englisch.
    if (addressLanguage(location.pathname)) location.assign('/');
    else location.reload();
  }

  setUnits(value: string): void {
    setUnitChoice(value === 'metric' || value === 'imperial' ? value : (null as UnitChoice));
  }
}

const nameOf = (language: Language): string =>
  LANGUAGES.find(({ key }) => key === language)?.name ?? language;
