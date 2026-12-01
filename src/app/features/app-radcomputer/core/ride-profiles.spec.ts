import { RIDE_PROFILES, profileDescription, profileTitle, rideProfile } from './ride-profiles';

const at = (h: number, day = 1) => new Date(2026, 11, day, h, 15).getTime(); // 1.12.2026 = Dienstag

const stats = {
  startedAt: at(7),
  movingMs: 34 * 60_000 + 10_000,
  distanceM: 12_400,
  ascentM: 85,
  pwrSum: 0,
  pwrN: 0,
};

describe('Fahrtprofile', () => {
  it('Pendeln: Hinweg am Morgen, Heimweg am Abend, Strava-Tag commute', () => {
    const commute = rideProfile('commute')!;
    expect(profileTitle(commute, at(7))).toBe('Weg zur Arbeit');
    expect(profileTitle(commute, at(17))).toBe('Heimweg');
    expect(commute.tags).toEqual({ commute: true, trainer: false, hideFromHome: false });
  });

  it('Rolle setzt trainer, Ausfahrt nennt den Wochentag', () => {
    expect(rideProfile('indoor')!.tags.trainer).toBe(true);
    expect(profileTitle(rideProfile('endurance')!, at(9))).toBe('Dienstagsausfahrt');
    expect(profileTitle(rideProfile('training')!, at(19))).toBe('Training am Abend');
  });

  it('Beschreibung: Zahlen, Spruch, Herkunft', () => {
    const text = profileDescription(rideProfile('commute')!, stats);
    const [head, line, footer] = text.split('\n');
    expect(head).toBe('🚲 Pendeln · 12,4 km · 34:10 · Ø 21,8 km/h · ↑ 85 hm');
    expect(rideProfile('commute')!.lines).toContain(line);
    expect(footer).toBe('Verschleiß im Blick mit Kudos Care');
  });

  it('nennt nur, was gemessen wurde', () => {
    const indoor = profileDescription(rideProfile('indoor')!, {
      ...stats,
      distanceM: 0,
      ascentM: 0,
      pwrSum: 200 * 100,
      pwrN: 100,
    });
    expect(indoor.split('\n')[0]).toBe('🏠 Rolle · 34:10 · Ø 200 W');
  });

  it('derselbe Start gibt denselben Spruch', () => {
    const p = rideProfile('training')!;
    expect(profileDescription(p, stats)).toBe(profileDescription(p, { ...stats }));
  });

  it('jedes Profil hat Sprüche und einen Titel', () => {
    for (const p of RIDE_PROFILES) {
      expect(p.lines.length).toBeGreaterThan(0);
      expect(profileTitle(p, at(12)).length).toBeGreaterThan(0);
    }
  });
});
