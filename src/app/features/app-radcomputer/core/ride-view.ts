import { Injectable, signal } from '@angular/core';

import type { MapCamera } from '../nav/map-camera';

/**
 * `start` ist die Seite vor der Fahrt. Datenseiten heißen `data`, `data-1` …, dahinter die Karte und
 * das Training. `climb` gibt es nur, solange man in einem Anstieg steckt.
 */
export type RidePageKey = 'start' | 'data' | `data-${number}` | 'map' | 'workout' | 'climb';

/**
 * So lange bleibt die ausgeblendete Bedienleiste nach einem Tipp sichtbar (ms). Kurz, weil
 * die Leiste den Datenfeldern Platz nimmt; wer sie bedient, verlängert sie mit jedem Tipp.
 */
const REVEAL_MS = 3000;

/**
 * Zustand der Fahrtansicht, geteilt zwischen Rahmen, Fahrtseiten und Menü:
 * welche Seite offen ist und ob die Bedienleiste gerade eingeblendet wurde.
 */
@Injectable({ providedIn: 'root' })
export class RideView {
  private timer: ReturnType<typeof setTimeout> | undefined;

  /** `start` gibt es nur vor der Fahrt; läuft sie, zeigt die Fahrtseite dafür die erste Datenseite. */
  readonly page = signal<RidePageKey>('start');
  /**
   * Kartenseite, bleibt beim Blättern erhalten. Ohne Eingriff folgt die Karte dem Standort
   * und zoomt nach Tempo. `mapZoom` ist ein Zoom von Hand (Tasten) beim Mitfahren,
   * `mapFree` eine verschobene oder gedrehte Karte, die nicht mehr mitfährt.
   */
  readonly mapZoom = signal<number | null>(null);
  readonly mapFree = signal<MapCamera | null>(null);
  /** Letzter Eingriff in die Karte (ms), für die Rückkehr zum Standort. */
  mapTouchedAt = 0;
  /**
   * Eigener Timer statt des Sekundentakts: Am Ticker hinge das Ausblenden bis zu einer
   * Sekunde länger, als eingestellt ist.
   */
  readonly revealed = signal(false);

  show(page: RidePageKey): void {
    this.page.set(page);
  }

  /** Zurück zum Standort, Zoom wieder nach Tempo. */
  recenterMap(): void {
    this.mapFree.set(null);
    this.mapZoom.set(null);
  }

  reveal(): void {
    clearTimeout(this.timer);
    this.revealed.set(true);
    this.timer = setTimeout(() => this.revealed.set(false), REVEAL_MS);
  }

  hide(): void {
    clearTimeout(this.timer);
    this.revealed.set(false);
  }

  /** Tipp auf die Fahrtseite: einblenden, oder sofort wieder weg, wenn sie schon steht. */
  toggle(): void {
    if (this.revealed()) this.hide();
    else this.reveal();
  }
}
