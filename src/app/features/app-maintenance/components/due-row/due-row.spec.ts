import { TestBed } from '@angular/core/testing';
import { BikeAssembly } from '../../models/maintenance.models';
import { DueItem } from '../../shared/utils/utils';
import { DueRow } from './due-row';

const item = (left: DueItem['left'], status: DueItem['status'] = 'critical'): DueItem => ({
  key: 'interval-1',
  title: 'Kette ölen',
  where: 'Antrieb',
  detail: '330 von 300 km',
  remaining: 'jetzt fällig',
  ratio: 1.1,
  status,
  left,
  assembly: { id: 1 } as BikeAssembly,
});

describe('DueRow', () => {
  function render(due: DueItem, lead = false) {
    TestBed.configureTestingModule({ imports: [DueRow] });
    const fixture = TestBed.createComponent(DueRow);
    fixture.componentRef.setInput('item', due);
    fixture.componentRef.setInput('lead', lead);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return {
      el,
      figure: el.querySelector('.figure')!.textContent!.replace(/\s+/g, ' ').trim(),
    };
  }

  it('macht aus dem Rest die große Zahl, drüber wie davor', () => {
    expect(render(item({ value: -1153.4, unit: 'km' })).figure).toBe('1.153 km drüber');
    TestBed.resetTestingModule();
    expect(render(item({ value: 1, unit: 'days' }, 'warn')).figure).toBe('noch 1 Tag');
    TestBed.resetTestingModule();
    expect(render(item({ value: 18, unit: 'days' }, 'warn')).figure).toBe('noch 18 Tage');
  });

  it('sagt es in Worten, wenn die Zahl null wäre', () => {
    expect(render(item({ value: -0.3, unit: 'km' })).figure).toBe('jetzt fällig');
  });

  it('färbt nur an der ersten Zeile den Knopf', () => {
    expect(render(item({ value: -30, unit: 'km' })).el.querySelector('.act.primary')).toBeNull();
    TestBed.resetTestingModule();
    const { el } = render(item({ value: -30, unit: 'km' }), true);
    expect(el.querySelector('.act.primary')).not.toBeNull();
  });
});
