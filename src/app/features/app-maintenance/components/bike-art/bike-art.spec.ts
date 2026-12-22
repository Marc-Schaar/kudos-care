import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { BikeBrakes, BikeType } from '../../models/maintenance.models';
import { BikeArt } from './bike-art';

function images(type: BikeType, brakes?: BikeBrakes): string[] {
  const fixture = TestBed.createComponent(BikeArt);
  fixture.componentRef.setInput('type', type);
  fixture.componentRef.setInput('brakes', brakes);
  fixture.detectChanges();
  const host = fixture.nativeElement as HTMLElement;
  return [...host.querySelectorAll('img')].map((img) => img.getAttribute('src')!);
}

describe('BikeArt', () => {
  it('setzt das Zeitfahrrad mit der Bremse am Tretlager zusammen', () => {
    expect(images('triathlon', { front: 'rim', rear: 'rim_bb' })).toEqual([
      'bike-illustrations/triathlon-rear-rim_bb.webp',
      'bike-illustrations/triathlon-front-rim.webp',
    ]);
  });

  it('zeigt für Scheiben mit Zug das Scheibenbild', () => {
    expect(images('gravel', { front: 'disc_cable', rear: 'disc' })).toEqual([
      'bike-illustrations/gravel-rear-disc.webp',
      'bike-illustrations/gravel-front-disc.webp',
    ]);
  });

  it('nimmt ohne Angabe die übliche Bremse der Radart', () => {
    expect(images('road')[0]).toContain('rear-disc');
    expect(images('other')[0]).toContain('rear-rim');
  });
});
