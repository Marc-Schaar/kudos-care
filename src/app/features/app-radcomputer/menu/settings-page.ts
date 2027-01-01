import { UnitPipe } from '../../../shared/units/measure-pipe';
import { measure } from '../../../shared/units/units';
import { Component, computed, inject } from '@angular/core';
import { FormField, form, max, min, required } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';

import { NavigationService } from '../../../shared/services/navigation-service/navigation-service';
import { RegionSettings } from '../../../core/i18n/region-settings';
import { AeroLive } from '../core/aero';
import { AeroTest, blockSeconds, testSequence } from '../core/aero-test';
import { AudioFeedback } from '../core/audio-feedback';
import { clamp } from '../core/format';
import { Heading } from '../core/heading';
import { AudioMode, MapStyle, RoutingProfile, Settings } from '../core/models';
import { RC } from '../core/paths';
import { effectivePositions } from '../core/positions';
import { RideRecorder } from '../core/ride-recorder';
import { ScreenWake } from '../core/screen-wake';
import { Sensors } from '../core/sensors';
import { DEFAULT_SETTINGS, SettingsStore } from '../core/settings-store';
import { Strava } from '../core/strava';
import { Toasts } from '../core/toasts';
import { Wind } from '../core/wind';
import { MAX_PAGES, effectivePages } from '../ride/fields';
import { OfflineMaps } from './offline-maps';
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
  imports: [FormField, OfflineMaps, SubHeader, RouterLink, UnitPipe],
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
  protected readonly region = inject(RegionSettings);
  /** Ein Sprachwechsel lädt die Seite neu, das wäre mitten in der Aufnahme eine Lücke. */
  protected readonly recording = computed(() => this.ride.status() !== 'idle');
  private readonly ride = inject(RideRecorder);
  private readonly aeroTest = inject(AeroTest);
  protected readonly aeroLocked = inject(AeroLive).locked;
  private readonly router = inject(Router);
  protected readonly rc = RC;

  // Je Leiste steht nur die Erklärung der gewählten Option da, nicht alle drei auf einmal.
  protected readonly audioChoices: Choice<AudioMode>[] = [
    {
      value: 'speech',
      label: $localize`:Ansagen|Ansagen:Sprache`,
      hint: $localize`Abbiegen, Runden und Ziele werden angesagt.`,
    },
    { value: 'beep', label: $localize`Töne`, hint: $localize`Nur Signaltöne, keine Ansagen.` },
    {
      value: 'off',
      label: $localize`Aus`,
      hint: $localize`Kein Ton. Hinweise erscheinen nur auf dem Display.`,
    },
  ];
  protected readonly mapStyleChoices: Choice<MapStyle>[] = [
    {
      value: 'kudos',
      label: 'Kudos',
      hint: $localize`Radwege treten hervor, Tropfen sind Trinkbrunnen. Liegt auf dem Handy und geht ohne Netz.`,
    },
    {
      value: 'cyclosm',
      label: 'CyclOSM',
      hint: $localize`Zeigt Radwege, Belag und Radinfrastruktur. Braucht Internet.`,
    },
    {
      value: 'topo',
      label: $localize`Topo`,
      hint: $localize`Mit Höhenlinien, für Gravel und Gelände. Braucht Internet.`,
    },
    {
      value: 'osm',
      label: 'OSM',
      hint: $localize`Die Standardkarte von OpenStreetMap. Braucht Internet.`,
    },
  ];
  protected readonly profileChoices: Choice<RoutingProfile>[] = [
    {
      value: 'trekking',
      label: $localize`Trekking`,
      hint: $localize`Ruhige Wege, auch unbefestigt.`,
    },
    { value: 'fastbike', label: $localize`Rennrad`, hint: $localize`Schnell und auf Asphalt.` },
  ];

  protected readonly pagesText = computed(() => {
    const pages = effectivePages(this.settings.value().dataPages);
    const names = pages.map((p) => p.name).join(', ');
    return this.settings.value().dataPages.length ? names : $localize`Standard: ${names}:names:`;
  });

  /** Das Formular schreibt direkt in die Einstellungen; der Speicher sichert jede Änderung. */
  protected readonly form = form(this.settings.value, (path) => {
    required(path.ftp, { message: $localize`Bitte deine FTP eintragen.` });
    min(path.ftp, FTP.min, { message: $localize`Mindestens ${FTP.min}:min: W.` });
    max(path.ftp, FTP.max, { message: $localize`Höchstens ${FTP.max}:max: W.` });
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
      name: $localize`Radcomputer einrichten`,
      sub: $localize`Klingel, Pausenschwelle, Routendienst`,
      to: this.nav.to.radcomputerSettings(),
    },
    {
      name: $localize`Fahrer`,
      sub: $localize`Sitzpositionen, Gewicht`,
      to: this.nav.to.riderSettings(),
    },
    {
      name: 'Strava',
      sub: this.strava.canUpload()
        ? $localize`Hochladen erlaubt`
        : $localize`Hochladen nicht erlaubt`,
      to: this.nav.to.stravaSettings(),
    },
    {
      name: $localize`Wetterdaten`,
      sub: this.wind.consent() ? $localize`Erlaubt` : $localize`Nicht erlaubt, kein Wind`,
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
      this.toasts.show($localize`Es gibt schon ${MAX_PAGES}:MAX_PAGES: Datenseiten.`);
      return;
    }
    this.settings.patch({
      dataPages: [
        ...pages,
        { name: $localize`Aero`, fields: ['position', 'aero', 'power3s', 'speed'] },
      ],
    });
    this.toasts.show($localize`Datenseite „Aero“ angelegt.`);
  }

  protected startAeroTest(): void {
    if (!this.aeroTest.start()) return;
    if (!this.hasAeroPage()) this.addAeroPage();
    void this.router.navigateByUrl(this.rc.ride);
  }

  protected testAudio(): void {
    this.audio.unlock();
    if (this.settings.value().audio === 'off')
      this.toasts.show($localize`Der Ton ist ausgeschaltet.`);
    else this.audio.say($localize`So klingen die Ansagen.`);
  }
}
