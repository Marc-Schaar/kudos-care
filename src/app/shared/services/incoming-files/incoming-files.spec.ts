import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeGpx } from '../../../features/app-activity/models/archive-samples';
import { IncomingFiles } from './incoming-files';

const ridden = new File([makeGpx('2024-05-02T08:00:00Z')], 'fahrt.gpx');
const planned = new File([makeGpx(null)], 'ahrtal.gpx');

describe('IncomingFiles', () => {
  let incoming: IncomingFiles;
  let went: string[];

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    went = [];
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockImplementation(async (commands) => {
      went.push(router.createUrlTree([...commands]).toString());
      return true;
    });
    incoming = TestBed.inject(IncomingFiles);
  });

  it('bringt eine Fahrt auf „Fahrt hinzufügen“ und gibt sie dort einmal her', async () => {
    await incoming.offer([ridden]);
    expect(went).toEqual(['/app/activities/neu']);
    expect(incoming.takeRides()).toEqual([ridden]);
    expect(incoming.rides()).toEqual([]);
  });

  it('bringt Archive und mehrere Dateien auf „Alte Fahrten mitbringen“', async () => {
    await incoming.offer([new File(['x'], 'Export.ZIP')]);
    await incoming.offer([ridden, planned]);
    expect(went).toEqual(['/app/activities/mitbringen', '/app/activities/mitbringen']);
    expect(incoming.rides()).toHaveLength(2);
  });

  it('bringt eine geplante Strecke in den Radcomputer', async () => {
    await incoming.offer([planned]);
    expect(went).toEqual(['/app/radcomputer/menue/route']);
    expect(incoming.rides()).toEqual([]);
    expect(incoming.takeRoute()).toBe(planned);
    expect(incoming.route()).toBeNull();
  });
});
