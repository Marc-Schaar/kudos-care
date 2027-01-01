import { Component, input, output, signal } from '@angular/core';
import { Icon } from '../../../../shared/components/icon/icon';

/** Die Fläche, auf die Dateien kommen: antippen zum Auswählen oder hineinziehen. */
@Component({
  selector: 'app-ride-drop',
  imports: [Icon],
  template: `
    <label
      class="drop g-card"
      [class.over]="over()"
      (dragover)="hover($event)"
      (dragleave)="over.set(false)"
      (drop)="drop($event)"
    >
      <app-icon name="file" [size]="26" />
      <span class="text"><ng-content /></span>
      <input
        class="g-visually-hidden"
        type="file"
        multiple
        [attr.accept]="accept"
        [attr.aria-describedby]="describedBy() || null"
        (change)="pick($event)"
      />
    </label>
  `,
  styles: `
    :host {
      display: block;
    }

    .drop {
      position: relative;
      display: flex;
      align-items: center;
      gap: 0.9rem;
      padding: 1rem;
      border-style: dashed;
      border-color: var(--border-strong);
      cursor: pointer;
    }

    app-icon {
      flex: none;
      color: var(--accent);
    }

    .drop:focus-within {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }

    .over {
      border-style: solid;
      border-color: var(--accent);
    }

    .text {
      display: flex;
      flex-direction: column;
      gap: 0.15rem;
      min-width: 0;
      overflow-wrap: anywhere;
    }
  `,
})
export class RideDrop {
  describedBy = input('');
  readonly picked = output<File[]>();
  readonly over = signal(false);

  /** Manche Geräte kennen die Typen nicht und gehen nach der Endung, andere umgekehrt. */
  readonly accept =
    '.gpx,.fit,.tcx,.gz,.zip,application/gpx+xml,application/vnd.garmin.tcx+xml,application/zip';

  pick(event: Event) {
    const input = event.target as HTMLInputElement;
    const files = [...(input.files ?? [])];
    // Sonst meldet sich dieselbe Datei beim zweiten Mal nicht mehr.
    input.value = '';
    if (files.length) this.picked.emit(files);
  }

  hover(event: DragEvent) {
    event.preventDefault();
    this.over.set(true);
  }

  drop(event: DragEvent) {
    event.preventDefault();
    this.over.set(false);
    const files = [...(event.dataTransfer?.files ?? [])];
    if (files.length) this.picked.emit(files);
  }
}
