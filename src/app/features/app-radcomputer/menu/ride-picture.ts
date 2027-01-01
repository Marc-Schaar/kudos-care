import {
  AfterViewInit,
  Component,
  ElementRef,
  effect,
  inject,
  input,
  output,
  untracked,
  viewChild,
} from '@angular/core';

import { returnFocus } from '../../../shared/utils/return-focus';
import { PictureCanvas } from '../../app-picture/components/picture-canvas/picture-canvas';
import { PictureRide } from '../../app-picture/models/ride-picture';
import { PictureDesk } from '../../app-picture/services/picture-desk';
import { RidePictures } from '../../app-picture/services/ride-pictures';

/**
 * Das Bild der Fahrt, gleich nach dem Speichern. Dieselbe Zeichnung wie auf der Seite der Fahrt, aber
 * in der Bedienung des Radcomputers und aus dem, was auf dem Gerät liegt: geht also ohne Konto und
 * ohne Netz. Ist die Fahrt schon im Konto, kommt das Wetter nach.
 */
@Component({
  selector: 'rc-ride-picture',
  imports: [PictureCanvas],
  templateUrl: './ride-picture.html',
  styleUrl: './ride-picture.css',
  providers: [PictureDesk],
})
export class RidePictureView implements AfterViewInit {
  readonly ride = input.required<PictureRide>();
  readonly rideId = input<number | null>(null);
  readonly closed = output<void>();

  protected readonly desk = inject(PictureDesk);
  private readonly pictures = inject(RidePictures);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    returnFocus();
    effect((onCleanup) => {
      const id = this.rideId();
      untracked(() => this.desk.ride.set(this.ride()));
      if (id == null) return;
      // Ohne Antwort bleibt das Bild, wie es ist.
      const loading = this.pictures
        .load(id)
        .subscribe({ next: (ride) => this.desk.ride.set(ride), error: () => undefined });
      onCleanup(() => loading.unsubscribe());
    });
  }

  ngAfterViewInit(): void {
    this.dialog().nativeElement.showModal();
  }

  protected setTitle(event: Event): void {
    this.desk.title.set((event.target as HTMLInputElement).value);
  }

  /** „Fertig“ auf der Tastatur schließt nur sie. */
  protected closeKeyboard(event: Event): void {
    event.preventDefault();
    (event.target as HTMLElement).blur();
  }

  protected onCancel(event: Event): void {
    event.preventDefault();
    this.closed.emit();
  }
}
