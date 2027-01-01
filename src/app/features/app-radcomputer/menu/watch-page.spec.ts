import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Sensors } from '../core/sensors';
import { Toasts } from '../core/toasts';
import { WatchLink } from '../core/watch-link';
import { WatchPage } from './watch-page';

describe('Seite zur Apple Watch', () => {
  let fixture: ComponentFixture<WatchPage>;
  const watch = {
    paired: signal(true),
    installed: signal(true),
    connected: signal(true),
    wakes: signal(false),
    keep: signal(true),
    open: vi.fn<() => Promise<void>>(),
    preview: vi.fn(),
    setWake: vi.fn(),
    setKeep: vi.fn(),
  };
  const sensors = { hr: signal<number | null>(null), hrFromWatch: signal(false) };

  const el = (): HTMLElement => fixture.nativeElement;
  const text = (): string => el().textContent!.replace(/\s+/g, ' ');
  const button = (label: string) =>
    [...el().querySelectorAll('button')].find((b) => b.textContent!.trim() === label);

  function open(paired: boolean, installed: boolean, connected: boolean): void {
    watch.paired.set(paired);
    watch.installed.set(installed);
    watch.connected.set(connected);
    fixture = TestBed.createComponent(WatchPage);
    fixture.detectChanges();
  }

  beforeEach(() => {
    vi.clearAllMocks();
    sensors.hr.set(null);
    sensors.hrFromWatch.set(false);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: WatchLink, useValue: watch },
        { provide: Sensors, useValue: sensors },
      ],
    });
  });

  it('sagt, was fehlt, und bietet nur an, was geht', () => {
    open(false, false, false);
    expect(text()).toContain('Keine Uhr gefunden');
    open(true, false, false);
    expect(text()).toContain('Noch nicht auf deiner Uhr');
    expect(button('Auf der Uhr öffnen')).toBeUndefined();
    expect(el().querySelectorAll('input')).toHaveLength(0);
    open(true, true, false);
    expect(button('Auf der Uhr öffnen')).toBeDefined();
    expect(button('Spüren')).toBeUndefined();
  });

  it('zeigt den Puls, sobald die Uhr ihn misst', () => {
    open(true, true, true);
    expect(text()).toContain('Den Puls misst sie, sobald du losfährst.');
    sensors.hr.set(132);
    sensors.hrFromWatch.set(true);
    fixture.detectChanges();
    expect(text()).toContain('Dein Puls gerade: 132');
  });

  it('lässt links und rechts vorab spüren', () => {
    open(true, true, true);
    const tries = el().querySelectorAll<HTMLButtonElement>('.try');
    expect([...tries].map((b) => b.getAttribute('aria-label'))).toEqual([
      'Links am Handgelenk spüren',
      'Rechts am Handgelenk spüren',
    ]);
    tries[1].click();
    expect(watch.preview).toHaveBeenCalledExactlyOnceWith('right');
  });

  it('hilft weiter, wenn sich die Uhr nicht öffnen lässt', async () => {
    open(true, true, false);
    watch.open.mockRejectedValueOnce(new Error('weg'));
    button('Auf der Uhr öffnen')!.click();
    await fixture.whenStable();
    expect(TestBed.inject(Toasts).message()).toContain('Die Uhr antwortet nicht');
    fixture.detectChanges();
    expect(button('Auf der Uhr öffnen')!.disabled).toBe(false);
  });

  it('merkt sich die Schalter', () => {
    open(true, true, true);
    const [wake, keep] = el().querySelectorAll<HTMLInputElement>('input[type=checkbox]');
    wake.click();
    keep.click();
    expect(watch.setWake).toHaveBeenCalledWith(true);
    expect(watch.setKeep).toHaveBeenCalledWith(false);
  });
});
