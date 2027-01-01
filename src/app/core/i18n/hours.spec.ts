import { fromHour, hourLabel, hourSpan, untilHour } from './hours';

const plain = (text: string): string => text.replaceAll('\u00a0', ' ');

describe('Stunden im Satz', () => {
  it('schreibt sie in jeder Sprache, wie man sie dort sagt', () => {
    expect(plain(hourSpan(12, 18, 'de', 'de-DE'))).toBe('von 12 bis 18 Uhr');
    expect(plain(hourSpan(9, 14, 'en', 'en-US'))).toBe('from 9 AM to 2 PM');
    expect(plain(hourSpan(12, 18, 'en', 'en-US'))).toBe('from 12 to 6 PM');
    expect(plain(hourSpan(9, 14, 'en', 'en-GB'))).toBe('from 09:00 to 14:00');
    expect(plain(hourSpan(9, 14, 'it', 'it-IT'))).toBe('dalle 9 alle 14');
  });

  it('kennt Anfang und Ende allein', () => {
    expect(plain(untilHour(18, 'de', 'de-DE'))).toBe('bis 18 Uhr');
    expect(plain(untilHour(18, 'en', 'en-US'))).toBe('until 6 PM');
    expect(plain(fromHour(17, 'it', 'it-IT'))).toBe('Dalle 17');
    expect(plain(fromHour(17, 'en', 'en-GB'))).toBe('From 17:00');
  });

  it('kürzt unter der Leiste', () => {
    expect(plain(hourLabel(15, 'en-US'))).toBe('3 PM');
    expect(hourLabel(15, 'de-DE')).toBe('15');
  });
});
