import { inject, Injectable, signal } from '@angular/core';

import { NavigationService } from '../navigation-service/navigation-service';

const ARCHIVE = /\.zip$/i;
const GPX = /<gpx[\s>]/i;
/** Ein Punkt mit Uhrzeit: diese Strecke ist jemand gefahren. */
const TIMED_POINT = /<(?:\w+:)?trkpt[\s\S]*?<(?:\w+:)?time>/;

/** Eine einzelne Fahrt, kein Archiv und kein ganzer Schwung. */
export const isOneRide = (files: File[]): boolean =>
  files.length === 1 && !ARCHIVE.test(files[0].name);

/**
 * Dateien, die gerade hereinkommen, aus einem Formular oder aus einer anderen App. Jede geht an die
 * Seite, die etwas damit anfangen kann: eine geplante Strecke in den Radcomputer, eine einzelne
 * Fahrt auf „Fahrt hinzufügen“, alles andere auf „Alte Fahrten mitbringen“. Sie warten hier, auch
 * über eine Anmeldung hinweg, bis die Seite sie abholt.
 */
@Injectable({ providedIn: 'root' })
export class IncomingFiles {
  private readonly nav = inject(NavigationService);
  private readonly waitingRides = signal<File[]>([]);
  private readonly waitingRoute = signal<File | null>(null);
  readonly rides = this.waitingRides.asReadonly();
  readonly route = this.waitingRoute.asReadonly();

  async offer(files: File[]): Promise<void> {
    if (files.length === 0) return;
    if (!isOneRide(files)) {
      this.waitingRides.set(files);
      void this.nav.goTo(this.nav.to.bringRides());
    } else if (await isPlanned(files[0])) {
      this.offerRoute(files[0]);
    } else {
      this.waitingRides.set(files);
      void this.nav.goTo(this.nav.to.addRide());
    }
  }

  offerRoute(file: File): void {
    this.waitingRoute.set(file);
    void this.nav.goTo(this.nav.to.radcomputerRoute());
  }

  takeRides(): File[] {
    const files = this.waitingRides();
    this.waitingRides.set([]);
    return files;
  }

  takeRoute(): File | null {
    const file = this.waitingRoute();
    this.waitingRoute.set(null);
    return file;
  }
}

/** GPX ohne Uhrzeiten: geplant, nicht gefahren. Manche Planer schreiben trotzdem welche hinein. */
export async function isPlanned(file: File): Promise<boolean> {
  const text = await file.text();
  return GPX.test(text.slice(0, 2048)) && !TIMED_POINT.test(text);
}
