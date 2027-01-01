import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { makeFit, makeGpx, makeZip, nodeBlob, pack } from '../../models/archive-samples';
import { FoundRide, inOrder, RideArchive } from './ride-archive';

const CHECK = '/activities/import/check/';
const IMPORT = '/activities/import/';

const fit = (start: string, more = {}) => makeFit({ start, sport: 2, ...more });
const file = (name: string, content: string | Uint8Array<ArrayBuffer>) => new File([content], name);

describe('RideArchive', () => {
  let http: HttpTestingController;
  let archive: RideArchive;

  const to = (path: string) => http.match((req) => req.url.endsWith(path));
  /** Wartet, bis so viele Anfragen an diese Adresse offen sind. */
  const requests = async (path: string, count = 1): Promise<TestRequest[]> => {
    const found: TestRequest[] = [];
    await vi.waitFor(() => {
      found.push(...to(path));
      expect(found.length).toBeGreaterThanOrEqual(count);
    });
    return found;
  };
  const read = async (files: File[], known: string[] = []) => {
    const done = archive.open(files);
    const [check] = await requests(CHECK);
    check.flush({ known });
    await done;
    return check;
  };
  const answer = (request: TestRequest, id = 1) => request.flush({ id, name: 'x', created: true });

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    archive = TestBed.inject(RideArchive);
    archive.watched.set(true);
  });

  afterEach(() => archive.reset());

  it('sucht die Radfahrten heraus, der Rest geht nirgendwohin', async () => {
    const check = await read([
      file('b.fit', fit('2024-05-02T08:00:00Z')),
      file('a.gpx', makeGpx('2023-05-02T08:00:00Z', { type: 'cycling' })),
      file('lauf.fit', fit('2024-05-03T08:00:00Z', { sport: 1 })),
      file('schlaf.fit', fit('2024-05-04T00:00:00Z', { type: 32, session: false })),
      file('foto.jpg', 'x'),
    ]);

    expect(archive.phase()).toBe('ready');
    expect(archive.rides().map((ride) => ride.file)).toEqual(['a.gpx', 'b.fit']);
    expect(archive.otherSports()).toBe(1);
    expect(archive.filesFound()).toBe(4);
    expect(check.request.body.rides[1]).toMatchObject({
      start: '2024-05-02T08:00:00.000Z',
      distance_m: 30_000,
    });
  });

  it('öffnet Archive im Archiv und nimmt Name und Rad aus Stravas Tabelle', async () => {
    const inner = await makeZip({ '7.fit': fit('2022-05-02T08:00:00Z') });
    const csv =
      'Activity ID,Activity Date,Activity Name,Activity Type,Activity Gear,Filename\n' +
      '8,x,"Ahr, hin und zurück",Ride,Grail,activities/8.fit.gz\n';
    const zip = await makeZip({
      'teile/innen.zip': inner,
      'activities/8.fit.gz': await pack(fit('2023-05-02T08:00:00Z'), 'gzip'),
      'activities.csv': csv,
      '__MACOSX/activities/._8.fit.gz': 'x',
    });
    await read([Object.assign(await nodeBlob(zip), { name: 'export.zip' }) as File]);

    expect(archive.broken()).toBe(0);
    expect(archive.rides().map(({ name, gear }) => [name, gear])).toEqual([
      ['', ''],
      ['Ahr, hin und zurück', 'Grail'],
    ]);
  });

  it('zählt kaputte Dateien und macht weiter', async () => {
    await read([file('x.zip', 'kein Archiv'), file('b.fit', fit('2024-05-02T08:00:00Z'))]);
    expect(archive.broken()).toBe(1);
    expect(archive.total()).toBe(1);
  });

  it('schickt nur, was fehlt, die älteste zuerst, und nie zu Strava', async () => {
    const files = ['2021', '2022', '2023'].map((year) =>
      file(`${year}.fit`, fit(`${year}-05-02T08:00:00Z`)),
    );
    await read(files);
    const ids = archive.rides().map((ride) => ride.id);
    await read(files, [ids[1]]);
    // Dieselbe Datei ergibt immer dieselbe Fahrt, sonst käme sie beim zweiten Mal doppelt an.
    expect(archive.rides().map((ride) => ride.id)).toEqual(ids);
    expect(archive.here()).toBe(1);

    const done = archive.bring(() => 5);
    const sent = await requests(IMPORT, 2);
    const forms = sent.map((request) => request.request.body as FormData);
    expect(forms.map((form) => form.get('external_id'))).toEqual([ids[0], ids[2]]);
    expect(forms[0].get('bulk')).toBe('true');
    expect(forms[0].get('bike')).toBe('5');
    expect(forms[0].get('upload_to_strava')).toBe('false');
    sent.forEach((request, i) => answer(request, i));
    await done;
    expect(archive.phase()).toBe('done');
    expect(archive.brought()).toBe(2);
  });

  it('merkt sich, was der Server nicht wollte, und was er schon kannte', async () => {
    await read([
      file('1.fit', fit('2021-05-02T08:00:00Z')),
      file('2.fit', fit('2022-05-02T08:00:00Z')),
    ]);
    const done = archive.bring(() => null);
    const [first, second] = await requests(IMPORT, 2);
    first.flush({ error: 'Zu kurz.' }, { status: 400, statusText: 'Bad Request' });
    second.flush({ code: 'duplicate_ride' }, { status: 409, statusText: 'Conflict' });
    await done;
    expect([...archive.refused().values()]).toEqual(['Zu kurz.']);
    expect(archive.here()).toBe(1);
    expect(archive.brought()).toBe(0);
  });

  it('wartet ein Funkloch ab und macht dort weiter', async () => {
    await read([file('1.fit', fit('2021-05-02T08:00:00Z'))]);
    void archive.bring(() => 3);
    const [lost] = await requests(IMPORT);
    lost.error(new ProgressEvent('error'));
    await vi.waitFor(() => expect(archive.phase()).toBe('paused'));
    expect(archive.pause()).toBe('offline');

    window.dispatchEvent(new Event('online'));
    const [again] = await requests(IMPORT);
    expect((again.request.body as FormData).get('bike')).toBe('3');
    answer(again);
    await vi.waitFor(() => expect(archive.phase()).toBe('done'));
  });

  it('hält an, wenn der Server gerade nicht kann, statt jede Fahrt als abgelehnt zu zählen', async () => {
    await read([file('1.fit', fit('2021-05-02T08:00:00Z'))]);
    void archive.bring(() => null);
    const [request] = await requests(IMPORT);
    request.flush('', { status: 502, statusText: 'Bad Gateway' });
    await vi.waitFor(() => expect(archive.pause()).toBe('server'));
    expect(archive.refused().size).toBe(0);
    expect(archive.missing()).toHaveLength(1);
  });

  it('fängt mit einem neuen Archiv sauber von vorn an', async () => {
    const first = archive.open([file('1.fit', fit('2021-05-02T08:00:00Z'))]);
    await read([file('2.fit', fit('2022-05-02T08:00:00Z'))]);
    await first;
    expect(archive.rides().map((ride) => ride.file)).toEqual(['2.fit']);
  });
});

describe('inOrder', () => {
  const ride = (start: string, km: number) => ({ start: new Date(start), km }) as FoundRide;

  it('nimmt dieselbe Fahrt aus zwei Dateien nur einmal', () => {
    const kept = inOrder([
      ride('2024-05-02T10:00:00Z', 20),
      ride('2024-05-02T08:00:30Z', 30.4),
      ride('2024-05-02T08:00:00Z', 30),
    ]);
    expect(kept.map((r) => r.km)).toEqual([30, 20]);
  });

  it('hält zwei verschieden lange Fahrten mit fast gleichem Start auseinander', () => {
    expect(
      inOrder([ride('2024-05-02T08:00:00Z', 30), ride('2024-05-02T08:01:00Z', 12)]),
    ).toHaveLength(2);
  });
});
