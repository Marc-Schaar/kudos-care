import { TestBed } from '@angular/core/testing';

import { NotificationService } from './notification-service';

describe('NotificationService', () => {
  let service: NotificationService;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({});
    service = TestBed.inject(NotificationService);
  });

  afterEach(() => vi.useRealTimers());

  it('räumt einen Toast mit der eigenen Uhr ab, nicht mit der des vorigen', () => {
    service.show('Erster');
    vi.advanceTimersByTime(2000);
    service.show('Zweiter');
    vi.advanceTimersByTime(2000);
    expect(service.notification()?.message).toBe('Zweiter');
    vi.advanceTimersByTime(1000);
    expect(service.notification()).toBeNull();
  });

  it('lässt für "Rückgängig" mehr Zeit und führt es genau einmal aus', () => {
    const run = vi.fn();
    service.show('Kette ölen: erledigt.', 'success', { label: 'Rückgängig', run });
    vi.advanceTimersByTime(5000);
    service.runAction();
    service.runAction();
    expect(run).toHaveBeenCalledTimes(1);
    expect(service.notification()).toBeNull();
  });
});
