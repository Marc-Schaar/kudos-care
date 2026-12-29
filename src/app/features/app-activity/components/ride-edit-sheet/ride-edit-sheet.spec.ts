import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationService } from '../../../../shared/services/notification-service/notification-service';
import { StravaService } from '../../../../shared/services/strava-service/strava-service';
import { BikeService } from '../../../app-maintenance/services/bike-service/bike-service';
import { ActivityDetailModel, StravaUpdate } from '../../models/activity-detail-model';
import { ActivityService } from '../../services/activity-service/activity-service';
import { RideEditSheet } from './ride-edit-sheet';

const updateRide = vi.fn();
const show = vi.fn();
const bikes = signal([
  { id: 1, name: 'Grizl', retired: false },
  { id: 2, name: 'Altes Rad', retired: true },
]);

function sheet(ride: Partial<ActivityDetailModel> = {}, answer: StravaUpdate = null) {
  updateRide.mockReturnValue(of({ strava_update: answer }));
  const fixture = TestBed.createComponent(RideEditSheet);
  fixture.componentRef.setInput('rideId', 7);
  fixture.componentRef.setInput('ride', {
    name: 'Runde',
    bike: 1,
    bike_name: 'Grizl',
    indoor: '',
    source: 'recorder',
    ...ride,
  });
  fixture.componentInstance.ngOnInit();
  return fixture.componentInstance;
}

describe('RideEditSheet', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: ActivityService, useValue: { updateRide } },
        { provide: BikeService, useValue: { bikes, fetchBikes: () => of([]) } },
        { provide: StravaService, useValue: { user: signal({ can_upload: true }) } },
        { provide: NotificationService, useValue: { show } },
      ],
    });
  });

  it('schickt nur, was sich geändert hat', () => {
    const form = sheet();
    form.bike.set(null);
    form.save();
    expect(updateRide).toHaveBeenCalledExactlyOnceWith(7, { bike: null });
    expect(show).toHaveBeenCalledWith('Gespeichert.', 'success');
  });

  it('schließt ohne Anfrage, wenn nichts geändert ist, und speichert keinen leeren Namen', () => {
    const form = sheet();
    const closed = vi.fn();
    form.closed.subscribe(closed);
    form.save();
    expect(closed).toHaveBeenCalled();
    form.name.set('  ');
    form.save();
    expect(updateRide).not.toHaveBeenCalled();
  });

  it('bietet Räder im Ruhestand nur an, wenn die Fahrt daran hängt', () => {
    expect(
      sheet()
        .bikes()
        .map((b) => b.id),
    ).toEqual([1]);
    expect(
      sheet({ bike: 2 })
        .bikes()
        .map((b) => b.id),
    ).toEqual([1, 2]);
  });

  it('meldet, wenn Strava die Änderung nicht hat, und schickt sie auf Wunsch noch einmal', () => {
    const form = sheet({ strava_id: 5 }, 'failed');
    form.name.set('Neu');
    form.save();
    const action = show.mock.calls[0][2];
    expect(action.label).toBe('Nochmal versuchen');
    updateRide.mockReturnValue(of({ strava_update: 'done' }));
    action.run();
    expect(updateRide).toHaveBeenLastCalledWith(7, { name: 'Neu' });
    expect(show).toHaveBeenLastCalledWith('Gespeichert, auch auf Strava.', 'success');
  });

  it('löscht nur Fahrten, die nicht aus Strava stammen', () => {
    expect(sheet().deletable()).toBe(true);
    expect(sheet({ source: 'strava' }).deletable()).toBe(false);
    expect(sheet({ source: undefined }).deletable()).toBe(false);
  });
});
