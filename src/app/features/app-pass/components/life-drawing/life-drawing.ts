import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { formatDay } from '../../../../core/i18n/day-pipe';
import { measure } from '../../../../shared/units/units';
import { BikeArt } from '../../../app-maintenance/components/bike-art/bike-art';
import { WarnClassPipe } from '../../../app-maintenance/pipes/warn-class/warn-class-pipe';
import { PassSheet } from '../../models/pass.models';
import { buildMonths, mileage, monthLabel } from '../../utils/pass-text';
import { Bar, buildTimeline, NumberedPlace, numberPlaces, Thread } from '../../utils/timeline';

/** Ab hier haben die Spuren Platz für Namen und Kilometer. */
const ROOMY = 680;
/** Höhe eines Monats, schmal und breit. Lange Geschichten werden enger gezeichnet. */
const MONTH_PX = { compact: 30, roomy: 42 };
const TAPE_PX = { min: 300, max: { compact: 1500, roomy: 2100 } };
/** Breite eines Zeichens in den senkrechten Maßen. */
const CHAR_PX = 6.6;
/** Platz für das Zeichen an einem fälligen Teil, und Luft vor dem Text im Stück. */
const FLAG_PX = 19;
const TEXT_GAP_PX = 9;
/** Abstand vom Rad bis zu den Nummern, in dem sich die Linien auffächern. */
const FAN_PX = { compact: 30, roomy: 44 };
/** Rand links für die Jahreszahlen. */
const AXIS_PX = { compact: 34, roomy: 52 };
/** Breiter werden die Spuren nicht, auch wenn Platz wäre. */
const MAX_PITCH_PX = 28;
/** Streifen für die Maßlinie unter den Rädern. */
const DIMENSION_PX = 34;

const isFlagged = (thread: Thread): boolean =>
  thread.status === 'warn' || thread.status === 'critical';

/**
 * Das Rad steht auf seiner Geschichte: oben der heutige Tag, und von jeder Stelle läuft eine Spur
 * nach unten in die Zeit. Beim Scrollen bleibt das Rad stehen, die Spuren ziehen darunter durch,
 * und daneben steht, was in dem Monat geschah, der gerade am Rad anliegt.
 *
 * Für Vorleseprogramme ist es ein Bild; derselbe Inhalt steht als Text im Verlauf und in der
 * Stückliste.
 */
@Component({
  selector: 'app-life-drawing',
  imports: [BikeArt, NgTemplateOutlet, WarnClassPipe],
  templateUrl: './life-drawing.html',
  styleUrl: './life-drawing.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.roomy]': 'roomy()',
    '[class.drawn]': 'width() > 0',
    '[style.--axis.px]': 'axis()',
    '[style.--pitch.px]': 'pitch()',
  },
})
export class LifeDrawing {
  readonly sheet = input.required<PassSheet>();
  /** Tipp auf eine Nummer: die Stelle in der Stückliste zeigen. */
  readonly show = output<NumberedPlace>();

  protected readonly restTitle = $localize`Weitere Teile`;
  protected readonly places = computed(() => numberPlaces(this.sheet()));
  protected readonly timeline = computed(() => buildTimeline(this.sheet(), this.places()));
  protected readonly months = computed(() => buildMonths(this.sheet()));
  protected readonly mileage = computed(() => mileage(this.sheet()));

  private readonly head = viewChild.required<ElementRef<HTMLElement>>('head');
  private readonly bike = viewChild.required<ElementRef<HTMLElement>>('bike');
  private readonly tape = viewChild<ElementRef<HTMLElement>>('tape');

  protected readonly width = signal(0);
  private readonly bikeWidth = signal(0);
  protected readonly roomy = computed(() => this.width() >= ROOMY);

  private readonly size = computed(() => (this.roomy() ? 'roomy' : 'compact'));
  protected readonly axis = computed(() => (this.timeline() ? AXIS_PX[this.size()] : 0));
  /** Abstand zweier Spuren, von Mitte zu Mitte. */
  protected readonly pitch = computed(() => {
    const lanes = this.timeline()?.lanes ?? [];
    const room = this.width() - this.axis();
    const narrowest = lanes.map((lane) => (lane.width * room) / (lane.threads.length + 1));
    return Math.min(MAX_PITCH_PX, ...narrowest);
  });

  /** Welcher Monat gerade am Rad anliegt. */
  private readonly monthKey = signal<string | null>(null);
  /** Ein angetipptes Teil geht vor, bis weitergescrollt wird. */
  protected readonly picked = signal<Bar | null>(null);

  protected readonly tapeHeight = computed(() => {
    const months = this.timeline()?.months ?? 0;
    const size = this.size();
    return Math.min(TAPE_PX.max[size], Math.max(TAPE_PX.min, months * MONTH_PX[size]));
  });

  /** Der Monat unter dem Rad, auch wenn darin nichts geschah. */
  protected readonly now = computed(() => {
    const today = this.sheet().as_of.slice(0, 7);
    const key = this.monthKey() ?? today;
    const month = this.months().find((entry) => entry.key === key);
    return {
      key,
      label: key === today ? $localize`Heute` : monthLabel(key),
      isToday: key === today,
      entries: month?.entries ?? [],
      places: month?.places ?? new Set<string>(),
    };
  });

  /** Nummern über den Spuren. Ohne Zeitachse stehen sie gleichmäßig unter dem Rad. */
  protected readonly marks = computed(() => {
    const lanes = this.timeline()?.lanes;
    if (lanes) {
      return lanes.map(({ place, left, width }) => ({ place, center: left + width / 2, width }));
    }
    const onBike = this.places().filter((place) => !place.in_cellar);
    return onBike.map((place, index) => ({
      place,
      center: (index + 0.5) / onBike.length,
      width: 1 / onBike.length,
    }));
  });

  protected readonly markColumns = computed(() =>
    this.marks()
      .map(({ width }) => `minmax(0, ${width}fr)`)
      .join(' '),
  );

  /** Von der Stelle am Rad senkrecht hinunter und dann zur Spur. */
  protected readonly leaders = computed(() => {
    const [width, bike] = [this.width(), this.bikeWidth()];
    if (!width || !bike) return null;
    const scale = bike / 400;
    const floor = bike / 2 + (this.mileage() ? DIMENSION_PX : 6);
    const height = floor + this.fan();
    const axis = this.axis();
    return {
      width,
      height,
      lines: this.marks().flatMap(({ place, center }) => {
        if (!place.anchor) return [];
        const x = (width - bike) / 2 + place.anchor.x * scale;
        const y = place.anchor.y * scale;
        const target = axis + center * (width - axis);
        return [{ place, x, y, path: `M${x} ${y} V${floor} L${target} ${height}` }];
      }),
    };
  });

  protected readonly fan = computed(() => FAN_PX[this.size()]);
  protected readonly number = computed(
    () => new Map(this.places().map((place) => [place.key, place.number])),
  );

  protected readonly summary = computed(() => {
    const { title, since } = this.sheet();
    return $localize`Zeichnung: ${title}:title: und darunter seine Geschichte seit ${formatDay(since, 'long')}:since:. Alles darin steht auch in der Stückliste und im Verlauf.`;
  });

  constructor() {
    const destroyed = inject(DestroyRef);
    afterNextRender(() => {
      const measureSize = () => {
        this.width.set(this.head().nativeElement.clientWidth);
        this.bikeWidth.set(this.bike().nativeElement.clientWidth);
      };
      measureSize();
      if (typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver(measureSize);
        observer.observe(this.head().nativeElement);
        observer.observe(this.bike().nativeElement);
        destroyed.onDestroy(() => observer.disconnect());
      }

      let frame = 0;
      const onScroll = () => {
        frame ||= requestAnimationFrame(() => {
          frame = 0;
          this.readPosition();
        });
      };
      addEventListener('scroll', onScroll, { passive: true });
      destroyed.onDestroy(() => {
        removeEventListener('scroll', onScroll);
        cancelAnimationFrame(frame);
      });
    });
  }

  /** Wie viel vom Band ist schon unter dem Rad verschwunden? */
  private readPosition(): void {
    const tape = this.tape()?.nativeElement;
    const timeline = this.timeline();
    if (!tape || !timeline) return;
    const line = this.head().nativeElement.getBoundingClientRect().bottom;
    const box = tape.getBoundingClientRect();
    const key = timeline.monthAt((line - box.top) / box.height);
    if (key === (this.monthKey() ?? key)) {
      this.monthKey.set(key);
      return;
    }
    this.monthKey.set(key);
    this.picked.set(null);
  }

  /**
   * Was senkrecht in ein Stück passt, erst mit Namen, sonst nur die Zahl. `offset` rückt den Text
   * unter die Kerben der Prüfungen, sonst schnitten sie ihn durch.
   */
  protected barText(thread: Thread, bar: Bar): { text: string; offset: number } | null {
    if (!this.roomy()) return null;
    const km = bar.km !== null && bar.km >= 1 ? measure(bar.km, 'distance') : '';
    const candidates =
      thread.kind === 'quiet'
        ? [thread.name]
        : [
            [bar.name, bar.product, km].filter(Boolean).join(', '),
            [bar.product || bar.name, km].filter(Boolean).join(', '),
            km,
          ];
    const tape = this.tapeHeight();
    const first = isFlagged(thread) && bar.top === 0 ? FLAG_PX : 0;
    const notches = thread.marks.map((mark) => (mark.at - bar.top) * tape);
    for (const text of candidates) {
      const length = text.length * CHAR_PX;
      for (const start of [first, ...notches.filter((at) => at > first).sort((a, b) => a - b)]) {
        const [from, to] = [start + TEXT_GAP_PX, start + TEXT_GAP_PX + length];
        const isCut = notches.some((at) => at > from - 4 && at < to + 4);
        if (text && !isCut && to + 6 <= bar.height * tape) return { text, offset: from };
      }
    }
    return null;
  }

  protected readonly isFlagged = isFlagged;

  /** „7. September 2024 bis 3. Mai 2025, 2.685 km“ */
  protected lifeOf(bar: Bar): string {
    const start = formatDay(bar.start, 'medium');
    const time = bar.end
      ? $localize`${start}:start: bis ${formatDay(bar.end, 'medium')}:end:`
      : $localize`seit ${start}:start:`;
    return bar.km === null ? time : `${time}, ${measure(bar.km, 'distance')}`;
  }
}
