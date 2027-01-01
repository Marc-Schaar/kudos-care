import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { CurrentUser, StravaService } from '../strava-service/strava-service';
import { RideOutbox } from './ride-outbox';
import { KeptRide, RideStore } from './ride-store';

/** Die Ablage ohne IndexedDB, das kennt jsdom nicht. */
class MemoryStore {
  readonly rides = new Map<string, KeptRide>();
  all = async () => [...this.rides.values()];
  put = async (ride: KeptRide) => void this.rides.set(ride.id, ride);
  remove = async (id: string) => void this.rides.delete(id);
}

const ride = (id: string, startedAt: number): KeptRide => ({
  id,
  name: `Fahrt ${id}`,
  startedAt,
  distanceKm: 21.4,
  movingMs: 3_600_000,
  fields: [
    ['source', 'recorder'],
    ['external_id', id],
  ],
  fileName: `${id}.tcx`,
  tcx: '<tcx/>',
  problem: '',
});

const created = (id: number, name: string) => ({
  id,
  name,
  created: true,
  source: 'recorder',
  strava_id: null,
  strava_upload: { status: 'off' },
});

describe('RideOutbox', () => {
  let http: HttpTestingController;
  let store: MemoryStore;
  let outbox: RideOutbox;

  const settle = async () => {
    TestBed.tick();
    for (let i = 0; i < 20; i++) await Promise.resolve();
  };
  const signIn = async () => {
    TestBed.inject(StravaService).user.set({ email: 'a@example.com' } as CurrentUser);
    await settle();
  };
  const nextUpload = () => http.expectOne((r) => r.url.endsWith('/activities/import/'));

  beforeEach(() => {
    localStorage.clear();
    store = new MemoryStore();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RideStore, useValue: store },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    outbox = TestBed.inject(RideOutbox);
  });
  afterEach(() => localStorage.clear());

  it('schickt nichts, solange niemand angemeldet ist', async () => {
    await outbox.keep(ride('a', 1));
    await settle();
    http.expectNone((r) => r.url.endsWith('/activities/import/'));
    expect(outbox.count()).toBe(1);
  });

  it('lädt nach dem Anmelden alles hoch, die älteste Fahrt zuerst', async () => {
    await outbox.keep(ride('a', 1));
    await outbox.keep(ride('b', 2));
    await signIn();

    const first = nextUpload();
    const body = first.request.body as FormData;
    expect(body.get('external_id')).toBe('a');
    expect((body.get('file') as File).name).toBe('a.tcx');
    first.flush(created(11, 'Fahrt a'));
    await settle();
    nextUpload().flush(created(12, 'Fahrt b'));
    await settle();

    expect(outbox.count()).toBe(0);
    expect(store.rides.size).toBe(0);
    expect(outbox.sent().map((s) => s.ride?.id)).toEqual([12, 11]);
  });

  it('behält alles, wenn das Netz fehlt, und versucht es mit dem nächsten Empfang', async () => {
    await outbox.keep(ride('a', 1));
    await signIn();
    nextUpload().error(new ProgressEvent('error'));
    await settle();
    expect(store.rides.size).toBe(1);
    expect(outbox.kept()[0].problem).toBe('');

    window.dispatchEvent(new Event('online'));
    await settle();
    nextUpload().flush(created(11, 'Fahrt a'));
    await settle();
    expect(store.rides.size).toBe(0);
  });

  it('räumt eine Fahrt weg, die es im Konto schon gibt', async () => {
    await outbox.keep(ride('a', 1));
    await signIn();
    nextUpload().flush(
      { error: 'Gibt es schon', code: 'duplicate_ride' },
      { status: 409, statusText: 'Conflict' },
    );
    await settle();
    expect(store.rides.size).toBe(0);
    expect(outbox.sent()).toEqual([{ id: 'a', name: 'Fahrt a', ride: null }]);
  });

  it('merkt sich, warum der Server eine Fahrt ablehnt, und macht mit der nächsten weiter', async () => {
    await outbox.keep(ride('a', 1));
    await outbox.keep(ride('b', 2));
    await signIn();
    nextUpload().flush({ error: 'Datei kaputt' }, { status: 400, statusText: 'Bad Request' });
    await settle();
    nextUpload().flush(created(12, 'Fahrt b'));
    await settle();
    expect(outbox.kept().map((r) => [r.id, r.problem])).toEqual([['a', 'Datei kaputt']]);
  });

  it('merkt, dass ein zweites Fenster hochgeladen hat', async () => {
    await outbox.keep(ride('a', 1));
    store.rides.clear();
    await outbox.refresh();
    expect(outbox.count()).toBe(0);
    expect(outbox.sent()[0]).toEqual({ id: 'a', name: 'Fahrt a', ride: null });
  });
});
