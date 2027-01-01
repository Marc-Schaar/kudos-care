import { TestBed } from '@angular/core/testing';
import { QrCode } from './qr-code';

it('zeichnet den Code schwarz auf weiß, mit Rand und Beschriftung', () => {
  const fixture = TestBed.createComponent(QrCode);
  fixture.componentRef.setInput('text', 'https://example.com/pass/abc#geheim');
  fixture.componentRef.setInput('label', 'Code für die Übergabe');
  fixture.detectChanges();
  const svg: SVGElement = fixture.nativeElement.querySelector('svg');
  expect(svg.getAttribute('aria-label')).toBe('Code für die Übergabe');
  expect(svg.querySelector('rect')?.getAttribute('fill')).toBe('#fff');
  // Die linke obere Ecke des ersten Suchmusters sitzt hinter drei Feldern Rand.
  expect(svg.querySelector('path')?.getAttribute('d')?.startsWith('M3 3h1v1h-1z')).toBe(true);
});
