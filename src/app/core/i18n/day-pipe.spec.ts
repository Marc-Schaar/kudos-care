import { formatDay } from './day-pipe';

describe('formatDay', () => {
  const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } })
    .process.env;
  const zone = env['TZ'];
  afterEach(() => {
    if (zone === undefined) delete env['TZ'];
    else env['TZ'] = zone;
  });

  it('nennt bei einem Datum ohne Uhrzeit überall denselben Tag', () => {
    env['TZ'] = 'America/Denver';
    expect(new Date('2026-09-23').getDate()).toBe(22);
    expect(formatDay('2026-09-23', 'medium')).toContain('23');
  });

  it('rechnet einen Zeitpunkt in die Zeit des Geräts um', () => {
    expect(formatDay('2026-09-23T12:00:00Z', 'long', 'UTC')).toBe('23. September 2026');
  });
});
