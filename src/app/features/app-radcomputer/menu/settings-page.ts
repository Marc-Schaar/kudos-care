import { UnitPipe } from '../../../shared/units/measure-pipe';
import { measure } from '../../../shared/units/units';
import { Component, computed, inject } from '@angular/core';
import { FormField, form, max, min, required } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';

import { NavigationService } from '../../../shared/services/navigation-service/navigation-service';
import { AeroLive } from '../core/aero';
import { AeroTest, blockSeconds, testSequence } from '../core/aero-test';
import { AudioFeedback } from '../core/audio-feedback';
import { clamp } from '../core/format';
import { Heading } from '../core/heading';
import { AudioMode, MapStyle, RoutingProfile, Settings } from '../core/models';
import { RC } from '../core/paths';
import { effectivePositions } from '../core/positions';
import { ScreenWake } from '../core/screen-wake';
import { Sensors } from '../core/sensors';
import { DEFAULT_SETTINGS, SettingsStore } from '../core/settings-store';
import { Strava } from '../core/strava';
import { Toasts } from '../core/toasts';
import { Wind } from '../core/wind';
import { MAX_PAGES, effectivePages } from '../ride/fields';
import { SubHeader } from './sub-header';

/** Eine Option einer Schildleiste: kurzer Name auf der Taste, Erklärung darunter. */
interface Choice<T extends string> {
  value: T;
  label: string;
  hint: string;
}

/** Zahlenfeld mit Stepper: Grenzen wie im Formular, Schritt je Tipp. */
interface Range {
  min: number;
  max: number;
  step: number;
}

const FTP: Range = { min: 50, max: 600, step: 5 };

@Component({
  selector: 'rc-settings-page',
  imports: [FormField, SubHeader, RouterLink, UnitPipe],
  templateUrl: './settings-page.html',
  styleUrl: './settings-page.css',
})
export class SettingsPage {
  protected readonly settings = inject(SettingsStore);
  protected readonly strava = inject(Strava);
  protected readonly wake = inject(ScreenWake);
  protected readonly sensors = inject(Sensors);
  protected readonly audio = inject(AudioFeedback);
  private readonly toasts = inject(Toasts);
  protected readonly nav = inject(NavigationService);
  protected readonly wind = inject(Wind);
  protected readonly heading = inject(Heading);
  private readonly aeroTest = inject(AeroTest);
  protected readonly aeroLocked = inject(AeroLive).locked;
  private readonly router = inject(Router);
  protected readonly rc = RC;

  // Je Leiste steht nur die Erklärung der gewählten Option da, nicht alle drei auf einmal.
  protected readonly audioChoices: Choice<AudioMode>[] = [
    { value: 'speech', label: 'Sprache', hint: 'Abbiegen, Runden und Ziele werden angesagt.' },
    { value: 'beep', label: 'Töne', hint: 'Nur Signaltöne, keine Ansagen.' },
    { value: 'off', label: 'Aus', hint: 'Kein Ton. Hinweise erscheinen nur auf dem Display.' },
  ];
  protected readonly mapStyleChoices: Choice<MapStyle>[] = [
    { value: 'cyclosm', label: 'CyclOSM', hint: 'Zeigt Radwege, Belag und Radinfrastruktur.' },
    { value: 'topo', label: 'Topo', hint: 'Mit Höhenlinien, für Gravel und Gelände.' },
    { value: 'osm', label: 'OSM', hint: 'Die Standardkarte von OpenStreetMap.' },
  ];
  protected readonly profileChoices: Choice<RoutingProfile>[] = [
    { value: 'trekking', label: 'Trekking', hint: 'Ruhige Wege, auch unbefestigt.' },
    { value: 'fastbike', label: 'Rennrad', hint: 'Schnell und auf Asphalt.' },
  ];

  protected readonly pagesText = computed(() => {
    const pages = effectivePages(this.settings.value().dataPages);
    const names = pages.map((p) => p.name).join(', ');
    return this.settings.value().dataPages.length ? names : `Standard: ${names}`;
  });

  /** Das Formular schreibt direkt in die Einstellungen; der Speicher sichert jede Änderung. */
  protected readonly form = form(this.settings.value, (path) => {
    required(path.ftp, { message: 'Bitte deine FTP eintragen.' });
    min(path.ftp, FTP.min, { message: `Mindestens ${FTP.min} W.` });
    max(path.ftp, FTP.max, { message: `Höchstens ${FTP.max} W.` });
  });

  protected hintFor<T extends string>(choices: Choice<T>[], value: T): string {
    return choices.find((c) => c.value === value)?.hint ?? '';
  }

  protected pick<K extends keyof Settings>(key: K, value: Settings[K]): void {
    this.settings.patch({ [key]: value } as Partial<Settings>);
  }

  /**
   * Stepper neben den Zahlenfeldern: mit Handschuhen trifft man die Tasten, nicht die
   * Bildschirmtastatur. Ein leeres Feld startet beim Standardwert, ein krummer Wert rastet
   * auf den nächsten Schritt ein.
   */
  protected step(direction: 1 | -1): void {
    const current = this.settings.value().ftp ?? DEFAULT_SETTINGS.ftp ?? FTP.min;
    const snapped = Math.round(current / FTP.step) * FTP.step;
    const next = snapped === current ? current + direction * FTP.step : snapped;
    this.pick('ftp', clamp(next, FTP.min, FTP.max));
  }

  protected atLimit(direction: 1 | -1): boolean {
    const v = this.settings.value().ftp;
    if (v == null) return false;
    return direction < 0 ? v <= FTP.min : v >= FTP.max;
  }

  protected readonly autoPauseText = computed(() =>
    measure(this.settings.autoPauseSpeed() * 3.6, 'speed', 1),
  );

  /** Was man einmal festlegt, mit seinem Stand: fehlt eine Erlaubnis, soll man es hier sehen. */
  protected readonly accountLinks = computed(() => [
    {
      name: 'Radcomputer einrichten',
      sub: 'Klingel, Pausenschwelle, Routendienst',
      to: this.nav.to.radcomputerSettings(),
    },
    { name: 'Fahrer', sub: 'Sitzpositionen, Gewicht', to: this.nav.to.riderSettings() },
    {
      name: 'Strava',
      sub: this.strava.canUpload() ? 'Hochladen erlaubt' : 'Hochladen nicht erlaubt',
      to: this.nav.to.stravaSettings(),
    },
    {
      name: 'Wetterdaten',
      sub: this.wind.consent() ? 'Erlaubt' : 'Nicht erlaubt, kein Wind',
      to: this.nav.to.dataSettings(),
    },
  ]);

  // ── Aerodynamik ────────────────────────────────────────────────────────────

  protected readonly hasAeroPage = computed(() =>
    effectivePages(this.settings.value().dataPages).some((p) => p.fields.includes('position')),
  );

  protected readonly aeroTestMinutes = computed(() => {
    const positions = effectivePositions(this.settings.value().aeroPositions);
    return Math.round((testSequence(positions).length * blockSeconds(positions.length)) / 60);
  });

  protected addAeroPage(): void {
    const pages = effectivePages(this.settings.value().dataPages);
    if (pages.length >= MAX_PAGES) {
      this.toasts.show(`Es gibt schon ${MAX_PAGES} Datenseiten.`);
      return;
    }
    this.settings.patch({
      dataPages: [...pages, { name: 'Aero', fields: ['position', 'aero', 'power3s', 'speed'] }],
    });
    this.toasts.show('Datenseite „Aero“ angelegt.');
  }

  protected startAeroTest(): void {
    if (!this.aeroTest.start()) return;
    if (!this.hasAeroPage()) this.addAeroPage();
    void this.router.navigateByUrl(this.rc.ride);
  }

  protected testAudio(): void {
    this.audio.unlock();
    if (this.settings.value().audio === 'off') this.toasts.show('Der Ton ist ausgeschaltet.');
    else this.audio.say('So klingen die Ansagen.');
  }
}
