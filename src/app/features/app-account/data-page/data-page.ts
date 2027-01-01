import { Component, inject, signal } from '@angular/core';
import { isNativeApp } from '../../../core/native/native';
import { StravaService } from '../../../shared/services/strava-service/strava-service';
import { downloadFile, shareFile } from '../../../shared/utils/share-file';
import { AccountSettings } from '../account-settings';
import { SettingSwitch } from '../components/setting-switch/setting-switch';

/**
 * Was mit den Daten passiert: Einwilligungen (Wetter, KI, Verschleiß-Rechnung) und der Export.
 */
@Component({
  selector: 'app-data-page',
  imports: [SettingSwitch],
  templateUrl: './data-page.html',
  styleUrl: '../account.css',
})
export class DataPage {
  private readonly kudos = inject(StravaService);
  readonly settings = inject(AccountSettings);

  readonly user = this.kudos.user;

  /** Datenexport (Art. 20 DSGVO): die Datei kommt vom Backend, hier wird sie nur gespeichert. */
  readonly exporting = signal(false);

  exportData() {
    this.exporting.set(true);
    this.kudos.exportData().subscribe({
      next: (blob) => {
        this.exporting.set(false);
        const day = new Date().toISOString().slice(0, 10);
        const file = new File([blob], `kudos-care-export-${day}.json`, { type: blob.type });
        if (isNativeApp()) void shareFile(file);
        else downloadFile(file);
      },
      error: () => this.exporting.set(false),
    });
  }
}
