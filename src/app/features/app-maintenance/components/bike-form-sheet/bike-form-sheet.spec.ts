import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationService } from '../../../../shared/services/notification-service/notification-service';
import { BikeList } from '../../models/maintenance.models';
import { BikeService } from '../../services/bike-service/bike-service';
import { BikeFormSheet } from './bike-form-sheet';

const service = {
  createBike: vi.fn(() => of({ id: 5 })),
  updateBike: vi.fn(() => of({})),
};

function sheet(bike: Partial<BikeList> | null = null): BikeFormSheet {
  const fixture = TestBed.createComponent(BikeFormSheet);
  fixture.componentRef.setInput('bike', bike);
  fixture.componentInstance.ngOnInit();
  return fixture.componentInstance;
}

describe('BikeFormSheet: Bremsen', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: BikeService, useValue: service },
        { provide: NotificationService, useValue: { show: vi.fn() } },
      ],
    });
  });

  it('legt das Rad mit den gewählten Bremsen an', () => {
    const form = sheet();
    form.name.set('TT');
    form.setType('triathlon');
    form.chooseBrakes({ front: 'rim', rear: 'rim_bb' });
    form.save();
    expect(service.createBike).toHaveBeenCalledWith({
      name: 'TT',
      bike_type: 'triathlon',
      front_brake: 'rim',
      rear_brake: 'rim_bb',
    });
  });

  it('schlägt die übliche Bremse der Radart vor, bis man selbst wählt', () => {
    const form = sheet();
    form.setType('other');
    expect(form.brakes()).toEqual({ front: 'rim', rear: 'rim' });
    form.chooseBrakes({ front: 'rim', rear: 'rim' });
    form.setType('road');
    expect(form.brakes()).toEqual({ front: 'rim', rear: 'rim' });
  });

  it('zeigt beim Bearbeiten die Bremsen des Rads und lässt sie beim Artwechsel stehen', () => {
    const form = sheet({
      id: 3,
      name: 'Alt',
      bike_type: 'road',
      retired: false,
      brakes: { front: 'rim', rear: 'rim' },
    });
    form.setType('triathlon');
    form.chooseBrakes({ front: 'rim', rear: 'rim_bb' });
    form.save();
    expect(service.updateBike).toHaveBeenCalledWith(
      3,
      expect.objectContaining({ front_brake: 'rim', rear_brake: 'rim_bb' }),
    );
  });
});
