import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';

import { isNativeApp } from '../../../../core/native/native';
import { NotificationService } from '../../../../shared/services/notification-service/notification-service';
import { downloadFile, shareFile } from '../../../../shared/utils/share-file';
import { PassSheet } from '../../models/pass.models';

/** Der Rad-Pass als PDF. Die Werkzeuge dafür lädt erst der Tipp. */
@Component({
  selector: 'app-pdf-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" class="g-btn" [disabled]="working()" (click)="save()">
      @if (working()) {
        <ng-container i18n>PDF entsteht …</ng-container>
      } @else {
        <ng-container i18n>Als PDF sichern</ng-container>
      }
    </button>
  `,
  styles: `
    :host {
      display: contents;
    }
  `,
})
export class PdfButton {
  readonly sheet = input.required<PassSheet>();
  /** Öffentliche Adresse des Passes für den Code auf dem Blatt, leer ohne Link. */
  readonly link = input('');
  private readonly notifications = inject(NotificationService);

  protected readonly working = signal(false);

  protected async save(): Promise<void> {
    this.working.set(true);
    try {
      const { passPdf } = await import('../../pdf/pass-pdf');
      const file = await passPdf(this.sheet(), this.link());
      // Am Rechner gehört ein Blatt zum Drucken in die Downloads, nicht ins Teilen-Menü.
      const phone = isNativeApp() || matchMedia('(pointer: coarse)').matches;
      if (!phone) downloadFile(file);
      const result = phone ? await shareFile(file) : 'downloaded';
      if (result === 'downloaded') {
        this.notifications.show($localize`PDF heruntergeladen.`, 'success');
      }
      if (result === 'failed') throw new Error(result);
    } catch {
      this.notifications.show($localize`Das PDF ließ sich nicht erstellen.`, 'error');
    } finally {
      this.working.set(false);
    }
  }
}
