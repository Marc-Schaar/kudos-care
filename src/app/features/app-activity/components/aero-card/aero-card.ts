import { DayPipe } from '../../../../core/i18n/day-pipe';
import { MeasurePipe } from '../../../../shared/units/measure-pipe';
import { compassPoint } from '../../../../shared/units/compass';
import { formatNumber, measure, percent } from '../../../../shared/units/units';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { NotificationService } from '../../../../shared/services/notification-service/notification-service';
import {
  AERO_POSITION_NAMES,
  AeroComparison,
  AeroHistoryEntry,
  AeroResult,
} from '../../models/aero';
import { ActivityService } from '../../services/activity-service/activity-service';

/** Bis zu dieser Abweichung reicht der Balken; mehr ist selten und wäre Ausreißer. */
const FULL_PCT = 20;
/** Farben der Strecke je Position; die Grundposition bleibt neutral. */
const TRACK_COLORS = ['var(--muted)', 'var(--accent)', 'var(--rain)', 'var(--warn)'];

interface ComparisonRow {
  name: string;
  minutes: number;
  comparison: AeroComparison;
  /** Balken: Breite in % einer Hälfte, Richtung. */
  width: number;
  better: boolean;
}

const de = (value: number, digits = 0): string => formatNumber(value, digits, digits);

export function signedPct(pct: number): string {
  const r = Math.round(pct);
  return r === 0 ? `±${percent(0)}` : `${r < 0 ? '−' : '+'}${percent(Math.abs(r))}`;
}

export function mmss(seconds: number): string {
  const s = Math.round(Math.abs(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rest = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${rest}` : `${m}:${rest}`;
}

/**
 * Aerodynamik einer Fahrt: welche Sitzposition wie viel bringt. Die Hauptaussage ist der
 * Vergleich mit der Grundposition, gerechnet nur aus Abschnitten gleicher Richtung (der
 * Fehler des Wettermodells kürzt sich dort heraus). Der absolute CdA steht nur da, wenn die
 * Fahrt mehrere Richtungen hatte. Fahrten ohne Leistungsmesser zeigen die Karte gar nicht.
 */
@Component({
  selector: 'app-aero-card',
  imports: [DayPipe, FormsModule, RouterLink, MeasurePipe],
  templateUrl: './aero-card.html',
  styleUrl: './aero-card.css',
})
export class AeroCard {
  rideId = input.required<number>();
  bikeId = input<number | null>(null);

  readonly nav = inject(NavigationService);
  private readonly activities = inject(ActivityService);
  private readonly notifications = inject(NotificationService);

  readonly result = signal<AeroResult | null>(null);
  readonly loading = signal(false);
  readonly failed = signal(false);
  readonly history = signal<AeroHistoryEntry[]>([]);
  readonly saving = signal(false);

  readonly positionChoices = Object.entries(AERO_POSITION_NAMES);
  /** Zuordnung der erkannten Wechsel: Index 0 = ab Start, danach je Vorschlag. */
  assignments: string[] = [];

  /** Keine Karte, wo es nichts zu sagen gibt (die meisten Fahrten ohne Leistungsmesser). */
  readonly hidden = computed(() => {
    const status = this.result()?.status;
    return status === 'no_power' || status === 'no_stream';
  });

  readonly comparisons = computed<ComparisonRow[]>(() =>
    (this.result()?.positions ?? [])
      .filter((p) => !p.is_base && p.comparison)
      .map((p) => {
        const pct = p.comparison!.pct ?? 0;
        return {
          name: p.name,
          minutes: p.minutes,
          comparison: p.comparison!,
          width: Math.min(100, (Math.abs(pct) / FULL_PCT) * 100),
          better: pct < 0,
        };
      }),
  );

  readonly basePosition = computed(() => this.result()?.positions?.find((p) => p.is_base) ?? null);

  readonly windErrorText = computed(() => {
    const w = this.result()?.wind_error;
    if (!w) return null;
    return $localize`${measure(w.speed_ms * 3.6, 'speed')}:speed_ms: aus ${compassPoint(w.from_deg)}:compassPoint:`;
  });

  /** Strecke nach Position, auf eine kleine Fläche projiziert. */
  readonly track = computed(() => {
    const fc = this.result()?.position_track;
    if (!fc?.features.length) return null;
    const all = fc.features.flatMap((f) => f.geometry.coordinates);
    const lons = all.map((c) => c[0]);
    const lats = all.map((c) => c[1]);
    const [minLon, maxLon, minLat, maxLat] = [
      Math.min(...lons),
      Math.max(...lons),
      Math.min(...lats),
      Math.max(...lats),
    ];
    const kx = Math.cos(((minLat + maxLat) / 2) * (Math.PI / 180));
    const w = (maxLon - minLon) * kx || 1e-6;
    const h = maxLat - minLat || 1e-6;
    const scale = 280 / Math.max(w, h);
    const order = (this.result()?.positions ?? []).map((p) => p.key);
    const keys = [...new Set(fc.features.map((f) => f.properties.key))];
    return {
      width: Math.max(40, w * scale + 20),
      height: Math.max(40, h * scale + 20),
      paths: fc.features.map((f) => ({
        d: f.geometry.coordinates
          .map(
            ([lon, lat], i) =>
              `${i ? 'L' : 'M'}${(10 + (lon - minLon) * kx * scale).toFixed(1)} ${(10 + (maxLat - lat) * scale).toFixed(1)}`,
          )
          .join(''),
        color: TRACK_COLORS[Math.max(0, order.indexOf(f.properties.key)) % TRACK_COLORS.length],
      })),
      legend: keys.map((key) => ({
        name: fc.features.find((f) => f.properties.key === key)!.properties.name,
        color: TRACK_COLORS[Math.max(0, order.indexOf(key)) % TRACK_COLORS.length],
      })),
    };
  });

  constructor() {
    effect(() => {
      const id = this.rideId();
      untracked(() => this.load(id));
    });
  }

  load(id = this.rideId(), refresh = false) {
    this.loading.set(true);
    this.failed.set(false);
    this.activities.getAero(id, refresh).subscribe({
      next: (res) => {
        this.loading.set(false);
        this.result.set(res);
        this.assignments = [
          'hoods',
          ...(res.suggestions ?? []).map((s) => (s.change_pct < 0 ? 'drops' : 'hoods')),
        ];
        const bike = this.bikeId();
        if (res.status === 'ok' && bike != null) this.loadHistory(bike);
      },
      error: () => {
        this.loading.set(false);
        this.failed.set(true);
      },
    });
  }

  private loadHistory(bikeId: number) {
    this.activities.getAeroHistory(bikeId).subscribe({
      next: (res) => this.history.set(res.rides.filter((r) => r.cda != null)),
      error: () => this.history.set([]),
    });
  }

  /** Erkannte Wechsel übernehmen: aus den Vorschlägen werden Positionsmarken. */
  saveAssignments() {
    const suggestions = this.result()?.suggestions ?? [];
    const markers = [
      { t: 0, key: this.assignments[0] },
      ...suggestions.map((s, i) => ({ t: s.t, key: this.assignments[i + 1] })),
    ].filter((m, i, all) => i === 0 || m.key !== all[i - 1].key);
    this.saving.set(true);
    this.activities.setAeroPositions(this.rideId(), markers).subscribe({
      next: () => {
        this.saving.set(false);
        this.notifications.show($localize`Positionen übernommen.`, 'success');
        this.load(this.rideId());
      },
      error: () => this.saving.set(false),
    });
  }

  readonly de = de;
  readonly signedPct = signedPct;
  readonly mmss = mmss;

  savingText(c: AeroComparison, speedKmh: number | undefined): string {
    const parts: string[] = [];
    if (c.watts != null && speedKmh) {
      const w = Math.abs(c.watts);
      const speed = measure(speedKmh, 'speed');
      parts.push(
        c.watts <= 0
          ? $localize`${w}:w: W weniger bei ${speed}:speed:`
          : $localize`${w}:w: W mehr bei ${speed}:speed:`,
      );
    }
    if (c.time_s != null && Math.abs(c.time_s) >= 5) {
      parts.push(
        c.time_s > 0
          ? $localize`die ganze Fahrt so: etwa ${mmss(c.time_s)}:time_s: min schneller`
          : $localize`die ganze Fahrt so: etwa ${mmss(c.time_s)}:time_s: min langsamer`,
      );
    }
    return parts.join(' · ');
  }
}
