import { Component, effect, inject, input, output, signal } from '@angular/core';

import { BottomSheet } from '../../../../shared/components/bottom-sheet/bottom-sheet';
import { Icon } from '../../../../shared/components/icon/icon';
import {
  LoadError,
  LoadFailure,
  loadFailure,
} from '../../../../shared/components/load-error/load-error';
import { PictureDesk } from '../../services/picture-desk';
import { RidePictures } from '../../services/ride-pictures';
import { PictureCanvas } from '../picture-canvas/picture-canvas';

/** Das Bild der Fahrt aussuchen und teilen, über der Seite der Fahrt. */
@Component({
  selector: 'app-picture-sheet',
  imports: [BottomSheet, Icon, LoadError, PictureCanvas],
  templateUrl: './picture-sheet.html',
  styleUrl: './picture-sheet.css',
  providers: [PictureDesk],
})
export class PictureSheet {
  readonly rideId = input.required<number>();
  readonly closed = output<void>();

  protected readonly desk = inject(PictureDesk);
  private readonly pictures = inject(RidePictures);
  protected readonly failure = signal<LoadFailure | null>(null);
  protected readonly attempt = signal(0);

  constructor() {
    effect((onCleanup) => {
      this.attempt();
      const loading = this.pictures.load(this.rideId()).subscribe({
        next: (ride) => {
          this.failure.set(null);
          this.desk.ride.set(ride);
        },
        error: (err) => this.failure.set(loadFailure(err)),
      });
      onCleanup(() => loading.unsubscribe());
    });
  }

  protected retry(): void {
    this.attempt.update((n) => n + 1);
  }

  protected setTitle(event: Event): void {
    this.desk.title.set((event.target as HTMLInputElement).value);
  }
}
