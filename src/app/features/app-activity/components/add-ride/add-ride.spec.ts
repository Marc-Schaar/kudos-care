import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { IncomingFiles } from '../../../../shared/services/incoming-files/incoming-files';
import { AddRide } from './add-ride';

const run = new File(['x'], 'lauf.fit');

describe('AddRide', () => {
  let fixture: ComponentFixture<AddRide>;
  let page: AddRide;
  let http: HttpTestingController;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [AddRide],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AddRide);
    page = fixture.componentInstance;
    await fixture.whenStable();
  });

  const button = (text: string) =>
    [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find((b) =>
      b.textContent?.includes(text),
    );
  const upload = () => http.expectOne((req) => req.url.endsWith('/activities/import/'));

  it('speichert etwas, das laut Datei keine Radfahrt ist, erst auf Nachfrage', async () => {
    page.pick([run]);
    page.save();
    const first = upload();
    expect((first.request.body as FormData).get('any_sport')).toBeNull();
    first.flush(
      { error: 'Laut Datei war das keine Radfahrt.', code: 'not_cycling' },
      { status: 400, statusText: 'Bad Request' },
    );
    await fixture.whenStable();

    button('Trotzdem')?.click();
    expect((upload().request.body as FormData).get('any_sport')).toBe('true');
  });

  it('gibt Archive und mehrere Dateien weiter', () => {
    const offer = vi.spyOn(TestBed.inject(IncomingFiles), 'offer').mockResolvedValue();
    const zip = [new File(['x'], 'export.zip')];
    page.pick(zip);
    page.pick([run, run]);
    expect(offer.mock.calls).toEqual([[zip], [[run, run]]]);
    expect(page.file()).toBeNull();
  });

  it('übernimmt eine Datei, die aus einer anderen App kommt', async () => {
    await TestBed.inject(IncomingFiles).offer([run]);
    await fixture.whenStable();
    expect(page.file()).toBe(run);
  });

  it('bietet für GPX den Weg in den Radcomputer an', async () => {
    const offerRoute = vi.spyOn(TestBed.inject(IncomingFiles), 'offerRoute');
    const route = new File(['<gpx></gpx>'], 'Ahrtal.gpx');
    page.pick([run]);
    await fixture.whenStable();
    expect(button('Als Route')).toBeUndefined();
    page.pick([route]);
    await fixture.whenStable();
    button('Als Route')?.click();
    expect(offerRoute).toHaveBeenCalledWith(route);
  });
});
