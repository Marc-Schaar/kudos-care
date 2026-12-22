import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationService } from '../../../../shared/services/notification-service/notification-service';
import { BikeList, BrakeType, ComponentSlot } from '../../models/maintenance.models';
import { BikeService } from '../../services/bike-service/bike-service';
import { BrakeRow } from './brake-row';

const service = { updateBike: vi.fn(() => of({})) };

const slot = (name: string, fits: BrakeType[], mounted = true): ComponentSlot =>
  ({
    display_name: name,
    template_detail: { brake_types: fits },
    mounted_component: mounted ? {} : null,
  }) as unknown as ComponentSlot;

function row(side: 'front' | 'rear' | null, slots: ComponentSlot[] = []) {
  const fixture = TestBed.createComponent(BrakeRow);
  fixture.componentRef.setInput('bike', {
    id: 3,
    bike_type: 'triathlon',
    brakes: { front: 'rim', rear: 'rim_bb' },
  } as BikeList);
  fixture.componentRef.setInput('side', side);
  fixture.componentRef.setInput('slots', slots);
  fixture.detectChanges();
  return fixture;
}

describe('BrakeRow', () => {
  beforeAll(() => {
    // jsdom kennt den nativen Dialog nicht.
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
  });

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: BikeService, useValue: service },
        { provide: NotificationService, useValue: { show: vi.fn() } },
      ],
    });
  });

  it('nennt die montierten Teile, die nicht zur Bremse dieser Seite passen', () => {
    const text = row('rear', [
      slot('Scheibe', ['disc']),
      slot('Felgenbeläge', ['rim', 'rim_bb']),
      slot('Bremszug', []),
      slot('Alte Scheibe', ['disc'], false),
    ]).nativeElement.textContent;
    expect(text).toContain('Dazu passt nicht: Scheibe.');
  });

  it('speichert aus dem Blatt nur die Bremsen und meldet die Änderung', () => {
    const fixture = row(null);
    const changed = vi.fn();
    fixture.componentInstance.changed.subscribe(changed);
    const host = fixture.nativeElement as HTMLElement;
    host.querySelector('button')!.click();
    fixture.detectChanges();
    host.querySelector<HTMLButtonElement>('.g-btn.primary')!.click();
    fixture.detectChanges();

    expect(service.updateBike).toHaveBeenCalledWith(3, {
      front_brake: 'rim',
      rear_brake: 'rim_bb',
    });
    expect(changed).toHaveBeenCalledOnce();
    expect(host.querySelector('dialog')).toBeNull();
  });
});
