import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { WorkoutLibrary } from './workout-library';

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));
const isList = (r: { url: string }): boolean => r.url.endsWith('/radcomputer/workouts/');

describe('Gespeicherte Trainings', () => {
  let http: HttpTestingController;
  let library: WorkoutLibrary;

  function open(): void {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    library = TestBed.inject(WorkoutLibrary);
  }

  beforeEach(() => {
    localStorage.clear();
    open();
  });

  it('merkt sich ein Training auch ohne Netz und lädt es später hoch', async () => {
    http.expectOne(isList).error(new ProgressEvent('offline'));
    const saving = library.remember('a.zwo', 'Sweetspot', '<x/>');
    http.expectOne((r) => r.method === 'POST').error(new ProgressEvent('offline'));
    await saving;

    open();
    expect(library.list().map((w) => w.name)).toEqual(['Sweetspot']);
    http
      .expectOne((r) => r.method === 'GET')
      .flush([{ id: 7, name: 'Alt', file_name: 'b.erg', content: '' }]);
    await settle();
    const post = http.expectOne((r) => r.method === 'POST');
    post.flush({ id: 8, ...post.request.body });
    await settle();
    expect(library.list().map((w) => w.id)).toEqual([8, 7]);
  });

  it('löscht nur, wenn das Konto es bestätigt', async () => {
    const entry = { id: 7, name: 'Alt', file_name: 'b.erg', content: '' };
    http.expectOne(isList).flush([entry]);
    await settle();
    const failing = library.remove(entry);
    http.expectOne((r) => r.method === 'DELETE').error(new ProgressEvent('offline'));
    expect(await failing).toBe(false);
    expect(library.list()).toHaveLength(1);
  });
});
