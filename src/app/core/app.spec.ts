import { Component } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { App } from './app';

@Component({ template: '' })
class Page {}

describe('App', () => {
  async function open(url: string): Promise<HTMLElement> {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', component: Page }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    const fixture = TestBed.createComponent(App);
    await TestBed.inject(Router).navigateByUrl(url);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('fragt in der App nach der E-Mail-Adresse, aber nie über dem Radcomputer', async () => {
    expect((await open('/app/dashboard')).querySelector('app-email-prompt-dialog')).not.toBeNull();
    TestBed.resetTestingModule();
    expect(
      (await open('/app/radcomputer/fahrt')).querySelector('app-email-prompt-dialog'),
    ).toBeNull();
  });

  it('fragt auf einer geteilten Seite nichts und zeigt dort kein Strava-Logo', async () => {
    for (const url of ['/live/abc', '/pass/abc']) {
      const page = await open(url);
      expect(page.querySelector('app-email-prompt-dialog')).toBeNull();
      expect(page.querySelector('app-legal-links')!.innerHTML).not.toContain('strava');
      TestBed.resetTestingModule();
    }
    expect((await open('/app/dashboard')).querySelector('app-legal-links')!.innerHTML).toContain(
      'strava',
    );
  });
});
