import { Component, computed, inject, signal } from '@angular/core';

import { Sensors } from '../core/sensors';
import { Toasts } from '../core/toasts';
import { Buzz } from '../core/watch-face';
import { WatchLink } from '../core/watch-link';
import { CueArrow } from '../nav/cue-arrow';
import { CueKind } from '../nav/nav-models';
import { SubHeader } from './sub-header';

interface Rhythm {
  kind: CueKind;
  buzz: Buzz;
  name: string;
  /** Impulse je Gruppe, wie in `Haptics.swift`. */
  taps: readonly number[];
  text: string;
}

/** Nach derselben Regel wie Apples Karten: links und rechts unterscheiden sich im Takt. */
const RHYTHMS: readonly Rhythm[] = [
  {
    kind: 'left',
    buzz: 'left',
    name: $localize`Links`,
    taps: [2, 2, 2],
    text: $localize`dreimal kurz doppelt`,
  },
  {
    kind: 'right',
    buzz: 'right',
    name: $localize`Rechts`,
    taps: [1, 1, 1, 1, 1, 1],
    text: $localize`sechsmal im gleichen Takt`,
  },
];

/** Hört die Uhr zu, und was macht sie unterwegs? */
@Component({
  selector: 'rc-watch-page',
  imports: [SubHeader, CueArrow],
  templateUrl: './watch-page.html',
  styleUrl: './watch-page.css',
})
export class WatchPage {
  protected readonly watch = inject(WatchLink);
  private readonly sensors = inject(Sensors);
  private readonly toasts = inject(Toasts);

  protected readonly rhythms = RHYTHMS;
  protected readonly opening = signal(false);

  protected readonly headline = computed(() => {
    if (!this.watch.paired()) return $localize`Keine Uhr gefunden`;
    if (!this.watch.installed()) return $localize`Noch nicht auf deiner Uhr`;
    return this.watch.connected() ? $localize`Deine Uhr hört zu` : $localize`Deine Uhr ist bereit`;
  });
  protected readonly lead = computed(() => {
    if (!this.watch.paired())
      return $localize`Das geht in der iPhone-App, sobald eine Apple Watch mit dem iPhone gekoppelt ist.`;
    if (!this.watch.installed())
      return $localize`Öffne auf dem iPhone die App „Watch“ und installiere dort Kudos Care. Du findest es ganz unten unter den verfügbaren Apps.`;
    if (!this.watch.connected())
      return $localize`Öffne Kudos Care auf der Uhr. Beim ersten Mal fragt sie, ob sie deinen Puls messen darf.`;
    return this.sensors.hrFromWatch()
      ? $localize`Dein Puls gerade: ${this.sensors.hr()}:pulse:`
      : $localize`Den Puls misst sie, sobald du losfährst.`;
  });

  protected async open(): Promise<void> {
    if (this.opening()) return;
    this.opening.set(true);
    try {
      await this.watch.open();
    } catch {
      this.toasts.show(
        $localize`Die Uhr antwortet nicht. Ist sie am Arm und entsperrt? Sonst öffne Kudos Care dort selbst.`,
        6000,
      );
    } finally {
      this.opening.set(false);
    }
  }

  protected tryLabel(name: string): string {
    return $localize`${name}:name: am Handgelenk spüren`;
  }

  protected setWake(event: Event): void {
    this.watch.setWake((event.target as HTMLInputElement).checked);
  }

  protected setKeep(event: Event): void {
    this.watch.setKeep((event.target as HTMLInputElement).checked);
  }
}
