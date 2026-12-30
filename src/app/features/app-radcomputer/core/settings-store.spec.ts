import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsStore } from './settings-store';

const isSettings = (r: { url: string }) => r.url.endsWith('/radcomputer/settings/');

describe('SettingsStore', () => {
  let http: HttpTestingController;
  let store: SettingsStore;

  const settle = async () => {
    await vi.advanceTimersByTimeAsync(0);
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(1000);
  };
  const answer = async (body: object) => {
    http.expectOne((r) => isSettings(r) && r.method === 'GET').flush(body);
    await settle();
  };

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    store = TestBed.inject(SettingsStore);
  });
  afterEach(() => {
    http.verify();
    vi.useRealTimers();
    localStorage.clear();
  });

  it('schickt nur, was sich geändert hat, damit zwei Geräte sich nicht überschreiben', async () => {
    await answer({ stored: true, ftp: 250, bell_sound: 'horn' });
    store.patch({ ftp: 260 });
    await settle();
    const put = http.expectOne((r) => isSettings(r) && r.method === 'PUT');
    expect(put.request.body).toEqual({ ftp: 260 });
    put.flush({});
  });

  it('übernimmt beim Auffrischen, was woanders geändert wurde, ohne es zurückzuschicken', async () => {
    await answer({ stored: true, bell_sound: 'horn' });
    void store.refresh();
    await answer({ stored: true, bell_sound: 'duck' });
    expect(store.value().bellSound).toBe('duck');
  });

  it('behält beim Auffrischen, was hier noch nicht gespeichert ist', async () => {
    await answer({ stored: true, ftp: 250, bell_sound: 'horn' });
    store.patch({ ftp: 260 });
    TestBed.tick();
    void store.refresh();
    http
      .expectOne((r) => isSettings(r) && r.method === 'GET')
      .flush({ stored: true, ftp: 250, bell_sound: 'duck' });
    await settle();
    expect(store.value()).toMatchObject({ ftp: 260, bellSound: 'duck' });
    const put = http.expectOne((r) => isSettings(r) && r.method === 'PUT');
    expect(put.request.body).toEqual({ ftp: 260 });
    put.flush({});
  });

  it('lädt einmalig alles hoch, wenn das Konto noch nichts hat', async () => {
    await answer({ stored: false });
    const put = http.expectOne((r) => isSettings(r) && r.method === 'PUT');
    expect(Object.keys(put.request.body).length).toBeGreaterThan(15);
    put.flush({});
  });
});
