import { answerOf, rideOf } from './live.fixture';
import { merge } from './live.models';

describe('merge', () => {
  it('hängt neue Punkte an die Spur, die schon da ist', () => {
    const ride = merge(rideOf(), answerOf({ track_from: 2, track: [[47.33, 8.57]] }));
    expect(ride.track).toEqual([
      [47.36, 8.54],
      [47.34, 8.56],
      [47.33, 8.57],
    ]);
  });

  it('beginnt bei einer neuen Fahrt von vorn', () => {
    const ride = merge(rideOf(), answerOf({ ride_id: 'fahrt-2', track: [[51, 7]], route: [] }));
    expect(ride.track).toEqual([[51, 7]]);
    expect(ride.route).toEqual([]);
  });

  it('behält die Route, solange der Server keine andere schickt', () => {
    const { route: _route, ...answer } = answerOf();
    expect(merge(rideOf(), answer).route).toHaveLength(3);
    expect(merge(null, answer).route).toEqual([]);
  });
});
