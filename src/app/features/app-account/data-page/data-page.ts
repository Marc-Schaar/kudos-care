import { Component, inject, signal } from '@angular/core';
import { StravaService } from '../../../shared/services/strava-service/strava-service';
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
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `kudos-care-export-${new Date().toISOString().slice(0, 10)}.json`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      error: () => this.exporting.set(false),
    });
  }
}
