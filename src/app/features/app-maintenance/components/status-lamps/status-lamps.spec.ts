import { TestBed } from '@angular/core/testing';
import { WarnStatus } from '../../models/maintenance.models';
import { lampGroups, StatusLamps } from './status-lamps';

describe('lampGroups', () => {
  it('sortiert von grün nach rot und lässt leere Gruppen weg', () => {
    const groups = lampGroups(['critical', 'ok', 'ok', 'critical', 'unknown']);
    expect(groups.map((group) => [group.status, group.lamps.length])).toEqual([
      ['unknown', 1],
      ['ok', 2],
      ['critical', 2],
    ]);
  });
});

describe('StatusLamps', () => {
  function render(statuses: WarnStatus[], labels: boolean) {
    TestBed.configureTestingModule({ imports: [StatusLamps] });
    const fixture = TestBed.createComponent(StatusLamps);
    fixture.componentRef.setInput('statuses', statuses);
    fixture.componentRef.setInput('labels', labels);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('zeigt eine Lampe je Teil und nennt die Zahlen in Worten', () => {
    const el = render(['ok', 'warn', 'ok'], true);
    expect(el.querySelectorAll('i')).toHaveLength(3);
    expect([...el.querySelectorAll('.label')].map((label) => label.textContent)).toEqual([
      '2 in Ordnung',
      '1 bald fällig',
    ]);
  });

  it('ist ohne Beschriftung nur Schmuck', () => {
    const el = render(['ok', 'critical'], false);
    expect(el.textContent).toBe('');
    expect(el.querySelector('.lamps')!.getAttribute('aria-hidden')).toBe('true');
  });
});
