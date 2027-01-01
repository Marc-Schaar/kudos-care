import {
  LANGUAGE,
  languageChoice,
  localeFor,
  matchLanguage,
  storeLanguageChoice,
} from './language';

describe('Sprache', () => {
  afterEach(() => storeLanguageChoice('de'));

  it('nimmt die erste Gerätesprache, die es gibt', () => {
    expect(matchLanguage(['de-AT'])).toBe('de');
    expect(matchLanguage(['it'])).toBe('it');
    expect(matchLanguage(['fr-FR', 'it-IT', 'en'])).toBe('it');
    expect(matchLanguage(['pt_BR'])).toBe('en');
    expect(matchLanguage([])).toBe('en');
  });

  it('schreibt Zahlen und Datum wie die Region des Geräts', () => {
    expect(localeFor('en', ['en-US', 'en'])).toBe('en-US');
    expect(localeFor('en', ['fr-FR'])).toBe('en-GB');
    expect(localeFor('de', ['de-CH'])).toBe('de-CH');
    expect(localeFor('it', ['en-US'])).toBe('it-IT');
  });

  it('merkt sich die Wahl, „automatisch“ löscht sie', () => {
    expect(LANGUAGE).toBe('de');
    storeLanguageChoice('it');
    expect(languageChoice()).toBe('it');
    storeLanguageChoice(null);
    expect(languageChoice()).toBeNull();
  });

  it('übergeht eine unbekannte Sprache im Speicher', () => {
    localStorage.setItem('kudos.language', 'xx');
    expect(languageChoice()).toBeNull();
  });
});
