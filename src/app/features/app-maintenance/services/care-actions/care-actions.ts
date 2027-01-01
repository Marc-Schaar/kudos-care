import { inject, Injectable } from '@angular/core';
import { Subject } from 'rxjs';
import { NotificationService } from '../../../../shared/services/notification-service/notification-service';
import { MaintenanceInterval } from '../../models/maintenance.models';
import { BikeService } from '../bike-service/bike-service';

export interface Replacement {
  /** Wie das Teil heißt: "Kette". */
  title: string;
  newId: number;
  oldId: number;
  /** Laufräder, an die das alte Teil gekoppelt war. Das Ausmustern löst die Kopplung. */
  linkedAssemblyIds: number[];
}

/**
 * Aktionen, die der Toast mit "Rückgängig" zurücknimmt, für Startseite und Rad-Seiten gleich.
 * Der Toast überlebt das Blatt und die Seite, deshalb gehört das Zurücknehmen hierher: die gerade
 * offene Seite lädt über `undone$` neu.
 */
@Injectable({ providedIn: 'root' })
export class CareActions {
  private readonly bikeService = inject(BikeService);
  private readonly notifications = inject(NotificationService);

  /** Etwas wurde zurückgenommen, geladene Zahlen sind alt. */
  readonly undone$ = new Subject<void>();

  markDone(interval: MaintenanceInterval, done: () => void) {
    this.bikeService.logInterval(interval.id).subscribe(() => {
      this.notifications.show($localize`${interval.label}:label:: erledigt.`, 'success', {
        label: $localize`Rückgängig`,
        run: () => this.undoDone(interval),
      });
      done();
    });
  }

  /** Meldet das Ersetzen; ersetzt hat das Formular schon. */
  announceReplaced(replacement: Replacement) {
    this.notifications.show($localize`${replacement.title}:title: ersetzt.`, 'success', {
      label: $localize`Rückgängig`,
      run: () => this.undoReplace(replacement),
    });
  }

  private undoDone(interval: MaintenanceInterval) {
    this.bikeService.undoIntervalLog(interval.id).subscribe(() => {
      this.notifications.show($localize`${interval.label}:label:: zurückgenommen.`, 'success');
      this.undone$.next();
    });
  }

  private undoReplace({ title, newId, oldId, linkedAssemblyIds }: Replacement) {
    this.bikeService.undoReplace(newId, oldId, linkedAssemblyIds).subscribe(() => {
      this.notifications.show($localize`${title}:title:: Ersetzen zurückgenommen.`, 'success');
      this.undone$.next();
    });
  }
}
