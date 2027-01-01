import { clockTime } from '../../../core/i18n/day-pipe';
import { NOW, rideOf } from './live.fixture';
import { headline, lead, moodOf, roadFigures } from './live-text';
import { LiveRide } from './live.models';

const MIN = 60_000;
const ago = (minutes: number): string => new Date(NOW - minutes * MIN).toISOString();

function says(change: Partial<LiveRide>, place: string | null = 'Erlenbach'): string {
  const ride = rideOf(change);
  const mood = moodOf(ride, NOW);
  return `${headline(ride, mood, place, NOW)}. ${lead(ride, mood, place, NOW)}`;
}

describe('Was die Seite der Zuschauer sagt', () => {
  it('beantwortet zuerst, wo jemand ist, und dann, wann er ankommt', () => {
    expect(says({})).toBe(`Jo ist bei Erlenbach. Gegen ${clockTime(NOW + 20 * MIN)} am Ziel.`);
    expect(says({}, null)).toContain('Jo ist unterwegs.');
  });

  it('nennt ohne Ziel, seit wann gefahren wird, und verspricht keine Ankunft in der Vergangenheit', () => {
    const since = `Seit ${clockTime(NOW - 50 * MIN)} auf dem Rad.`;
    expect(says({ remaining_m: null, eta: null })).toContain(since);
    expect(says({ eta: ago(3) })).toContain(since);
    expect(says({ remaining_m: 20 })).toContain('Am Ziel der Route.');
  });

  it('erklärt, warum am Anfang keine Stelle zu sehen ist', () => {
    const hidden = { near_start: true, here: null };
    expect(says({ ...hidden, track: [] }, null)).toContain('Jo ist losgefahren. Die Karte beginnt');
    expect(says(hidden, null)).toContain('Jo ist wieder nah am Start.');
  });

  it('beruhigt im Funkloch, aber nicht für immer', () => {
    expect(says({ received_at: ago(3) })).toContain('Jo ist bei Erlenbach');
    expect(says({ received_at: ago(12) })).toBe(
      'Letzte Nachricht vor 12 Minuten. Zuletzt bei Erlenbach. Meist ist das nur ein Funkloch. Die Karte geht von selbst weiter.',
    );
    expect(says({ received_at: ago(70) })).toContain('Ruf am besten kurz an.');
    expect(says({ received_at: ago(190) })).toContain('Letzte Nachricht vor 3 Stunden');
    // Auch in der Pause meldet sich der Lenker jede Minute.
    expect(says({ state: 'paused', received_at: ago(12) })).toContain('Letzte Nachricht');
  });

  it('kennt Pause, Ende und die Zeit davor', () => {
    expect(says({ state: 'paused', paused_since: ago(9) })).toBe(
      `Jo macht Pause. Seit ${clockTime(NOW - 9 * MIN)}, bei Erlenbach.`,
    );
    expect(says({ state: 'finished', ended_at: ago(5), received_at: ago(70) })).toBe(
      `Jo hat die Fahrt beendet. Um ${clockTime(NOW - 5 * MIN)}, nach 18,2 km und 45 min im Sattel.`,
    );
    expect(says({ state: 'waiting', received_at: null })).toContain('noch nicht losgefahren');
    expect(says({ state: 'waiting', every_ride: true })).toContain('Jo fährt gerade nicht');
  });

  it('setzt das Rad auf der Straße dorthin, wo es auf der Strecke ist', () => {
    expect(roadFigures(rideOf())).toEqual({ done: '18,2 km', left: '6,1 km', at: 0.75 });
    expect(roadFigures(rideOf({ remaining_m: null }))).toMatchObject({ left: null, at: null });
  });
});
