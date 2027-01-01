import { UnitPipe } from '../../../shared/units/measure-pipe';
import { convert, toMetric } from '../../../shared/units/units';
import { Component, computed, inject, Injector } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../../shared/components/icon/icon';
import { AudioFeedback } from '../../app-radcomputer/core/audio-feedback';
import { clamp } from '../../app-radcomputer/core/format';
import { BellSound, RoutingProvider } from '../../app-radcomputer/core/models';
import { RC } from '../../app-radcomputer/core/paths';
import { SettingsStore } from '../../app-radcomputer/core/settings-store';
import { SettingSwitch } from '../components/setting-switch/setting-switch';

const BELLS: { label: string; sounds: { value: BellSound; label: string; hint: string }[] }[] = [
  {
    label: 'Klingeln',
    sounds: [
      { value: 'classic', label: 'Klassisch', hint: 'Die Fahrradklingel mit Daumenhebel.' },
      { value: 'single', label: 'Einmal', hint: 'Ein kräftiger Anschlag, dezent.' },
      { value: 'ding_dong', label: 'Ding-Dong', hint: 'Hoch, dann tief.' },
      { value: 'triple', label: 'Dreifach', hint: 'Drei schnelle Anschläge, wenn es eilig ist.' },
      { value: 'brass', label: 'Messing', hint: 'Tiefe Glocke, die lange nachklingt.' },
      { value: 'rattle', label: 'Drehklingel', hint: 'Schnelles Rasseln wie am Hollandrad.' },
    ],
  },
  {
    label: 'Hupen und Spaß',
    sounds: [
      { value: 'ice_cream', label: 'Eiswagen', hint: 'Die ganze Melodie, nochmal tippen stoppt.' },
      { value: 'horn', label: 'Ballhupe', hint: 'Zweimal kräftig gedrückt.' },
      { value: 'tram', label: 'Straßenbahn', hint: 'Vier Schläge auf die Fußglocke.' },
      { value: 'truck', label: 'Lkw-Horn', hint: 'Tief und breit, für die ganz Tauben.' },
      { value: 'steam', label: 'Dampflok', hint: 'Ein langer Pfiff.' },
      { value: 'cowbell', label: 'Kuhglocke', hint: 'Wie am Streckenrand.' },
      { value: 'duck', label: 'Quietscheente', hint: 'Vier Quietscher.' },
      { value: 'laser', label: 'Laser', hint: 'Aus der Spielhalle.' },
    ],
  },
];

/**
 * Was man am Radcomputer einmal festlegt. Was man für eine Fahrt umstellt (Farben, Datenseiten,
 * Ton, Karte, Auto-Pause an/aus, Training), bleibt am Lenker: dort muss es auch ohne Netz gehen.
 * Jeder Wert hat genau einen Ort, beide Seiten schreiben in denselben `SettingsStore`.
 */
@Component({
  selector: 'app-radcomputer-page',
  imports: [Icon, RouterLink, SettingSwitch, UnitPipe],
  templateUrl: './radcomputer-page.html',
  styleUrls: ['../account.css', './radcomputer-page.css'],
})
export class RadcomputerPage {
  readonly store = inject(SettingsStore);
  private readonly injector = inject(Injector);
  readonly rc = RC;
  readonly bells = BELLS;
  /** In der eingestellten Einheit, auf halbe gerundet. */
  readonly pauseRange = { min: 0.5, max: Math.round(convert(20, 'speed')) };

  constructor() {
    void this.store.refresh();
  }

  readonly bellHint = computed(() => {
    const sound = this.store.value().bellSound;
    return BELLS.flatMap((group) => group.sounds).find((bell) => bell.value === sound)?.hint;
  });

  /** Wählen spielt den Klang gleich vor. */
  pickBell(event: Event) {
    this.store.patch({ bellSound: (event.target as HTMLSelectElement).value as BellSound });
    this.ring();
  }

  /** Den Ton erst beim ersten Tipp holen, die Seite kommt meist ohne aus. */
  ring() {
    void this.injector.get(AudioFeedback).bell();
  }

  readonly pauseSpeed = computed(
    () => Math.round(convert(this.store.autoPauseSpeed() * 3.6, 'speed') * 10) / 10,
  );

  setPause(event: Event) {
    const input = event.target as HTMLInputElement;
    const speed = clamp(input.valueAsNumber, this.pauseRange.min, this.pauseRange.max);
    if (Number.isFinite(speed)) {
      this.store.patch({ autoPauseKmh: Math.round(toMetric(speed, 'speed') * 10) / 10 });
    }
    input.value = String(this.pauseSpeed());
  }

  pickProvider(event: Event) {
    this.store.patch({
      routingProvider: (event.target as HTMLSelectElement).value as RoutingProvider,
    });
  }
}
