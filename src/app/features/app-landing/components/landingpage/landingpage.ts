import { UnitPipe } from '../../../../shared/units/measure-pipe';
import { exampleDistance, formatNumber, measure } from '../../../../shared/units/units';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LanguageSelect } from '../../../../shared/components/language-select/language-select';
import { LegalLinks } from '../../../../shared/components/legal-links/legal-links';
import {
  CameraPan,
  isPlainClick,
  NearPlane,
} from '../../../../shared/services/camera-pan/camera-pan';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import {
  DRY_KM,
  SAMPLE_RIDES,
  SEASON_KM,
  TRACKED_PARTS,
  seasonAt,
} from '../../models/sample-season';
import {
  MAX_MULTIPLIER,
  WARN_RATIO,
  Weather,
  WeatherDriver,
  WearCategory,
  rainTier,
  rideMultiplier,
  warnStatus,
} from '../../models/wear-formula';
import {
  CHAIN_PITCH,
  GEAR_RATIO,
  GROUND_Y,
  RING_R,
  VIEW_H,
  VIEW_W,
  WHEEL_R,
} from '../landing-scene/bike-geometry';
import { LAND_TILE, LandingScene } from '../landing-scene/landing-scene';
import { Meter, METER_LAMPS, runMeter } from './level-meter';
import { BikePose, PhotoBike } from './photo-bike';
import { RainLayer } from './rain-layer';

/** Bühnenzeit in Viewport-Höhen. Die Scroll-Strecke der Bühne ist genau `END`. */
const ROLL_START = 0.25;
const DRY_END = 1.9;
const RAIN_START = 2.5;
const RAIN_END = 5.5;
const CONTROL_START = 6.3;
const COMPARE_START = 7.7;
const COMPARE_END = 9.0;
const COLLAPSE_END = 10.2;
const END = 10.5;
/** Ab hier ist die Kette neu: erst wenn das Papier weg ist und ihr Wert kurz zu lesen war. */
const CHAIN_NEW_AT = COLLAPSE_END - 0.15;
/** Die Stückliste unter dem Rad zählt beim Erscheinen hoch. */
const PARTS_START = 9.75;
const PARTS_DONE = 10.3;
const SHELF_GAP = 18;
/** Höhe des Rads bis zum Lenker, in Bildbreiten. */
const BIKE_TALL = 0.53;
/** Lampen je Skala in der Stückliste. */
const PART_LAMPS = 10;
/** Kurz davor wird das Rad geputzt, damit beides zusammen kommt. */
const WASH_START = CHAIN_NEW_AT - 0.4;
/** Die Skalen der beiden Zähler enden hinter der Grenze, damit man sieht, wie weit die Kette drüber ist. */
const SCALE_END = 1.2;
/** Ab diesem Regen (mm/h) steht Wasser auf der Straße und das Rad spiegelt sich voll darin. */
const WET_ROAD_MM_H = 2.5;

/** Radumdrehungen je Bühnenzeit, auf Sicht abgestimmt, nicht auf die echten Kilometer. */
const WHEEL_DEG_PER_T = 1500;
/** Weg des Reifens auf der Straße je Grad, in Zeichnungseinheiten. */
const ROLLED_PER_DEG = (Math.PI * WHEEL_R) / 180;

/**
 * Tiefe der Landschaft. `pace`: wie schnell die Ebene im Verhältnis zur Straße vorbeizieht, `zoom`:
 * wie viel sie von der Kamerafahrt mitmacht. Beides wird mit der Entfernung kleiner.
 */
const LAND_DEPTH: Record<string, { pace: number; zoom: number }> = {
  far: { pace: 0.014, zoom: 0.06 },
  wood: { pace: 0.045, zoom: 0.13 },
  trees: { pace: 0.17, zoom: 0.3 },
};
/** Die Leitpfosten stehen näher als das Rad und ziehen deshalb schneller vorbei als die Straße. */
const NEAR_PACE = 1.15;
/** Abstand der Leitpfosten in Bühnenbreiten, wie `.near__gap`: nie zwei zugleich im Bild. */
const POST_GAP = 1.1;

/** Mit den Reglern gehen die Anzeigen an und steuern von null aus hoch. */
const METERS_ON = 6.25;
/** Ab hier gilt in der Hälfte das eingestellte Wetter statt der laufenden Beispielfahrt. */
const CONTROL_WEATHER_FROM = 5.9;

const CATEGORY_LABELS: readonly { label: string; category: WearCategory }[] = [
  { label: $localize`Kette`, category: 'drivetrain' },
  { label: $localize`Federung`, category: 'suspension' },
  { label: $localize`Bremsen`, category: 'brakes' },
  { label: $localize`Reifen`, category: 'wheels' },
  { label: $localize`Griffe`, category: 'cockpit' },
];

const DRIVER_LABELS: Record<WeatherDriver, string> = {
  rain: $localize`Regen`,
  heat: $localize`Hitze`,
  cold: $localize`Kälte`,
  wind: $localize`Wind`,
};

/** Die Regenstufen der Formel in Worten: mm/h sagt kaum jemandem etwas. */
const RAIN_WORDS = {
  1: {
    bare: $localize`leicht`,
    ride: $localize`leichter Regen`,
    at: $localize`Bei leichtem Regen`,
  },
  1.5: { bare: $localize`mäßig`, ride: $localize`mäßiger Regen`, at: $localize`Bei mäßigem Regen` },
  2: { bare: $localize`stark`, ride: $localize`starker Regen`, at: $localize`Bei starkem Regen` },
} as const;
const rainWords = (precipitation: number) => {
  const tier = rainTier(precipitation);
  return tier === 0
    ? null
    : tier === 1
      ? RAIN_WORDS[1]
      : tier === 1.5
        ? RAIN_WORDS[1.5]
        : RAIN_WORDS[2];
};

/** Dieselben Wörter wie `WarnLabelPipe` in der App. */
const STATUS_LABELS = {
  ok: $localize`In Ordnung`,
  warn: $localize`Bald fällig`,
  critical: $localize`Überfällig`,
} as const;
const STATUS_COLORS = { ok: '#c8f060', warn: '#f59e0b', critical: '#f43f5e' } as const;

/** Dieselbe Breite wie in `landingpage.responsive.css`: dieselben zwei Spalten, nur schmal. */
const PHONE_QUERY = '(max-width: 760px)';
/**
 * Hier gibt es keine gepinnte Bühne, sondern normalen Seitenfluss, wie in `landingpage.reduced.css`.
 * In flachen Fenstern passt der Text nicht auf eine Bühne, und was unten übersteht, ist nicht zu
 * erscrollen. Nur quer: im Hochformat ließe die Adressleiste die Seite beim Scrollen umspringen.
 */
const STILL_QUERY =
  '(prefers-reduced-motion: reduce), (max-height: 520px) and (orientation: landscape)';
/**
 * Länger wartet der Rückweg von der Anmeldung nicht auf das Foto. Dann kommt die Zeichnung herein,
 * und das Foto wischt darüber wie beim ersten Besuch.
 */
const PHOTO_PATIENCE = 350;
/** Bis hier gibt es noch etwas zu scrollen. Danach schrumpft das Papier, auf dem der Hinweis steht. */
const HINT_END = 9.0;

interface Cue {
  el: HTMLElement;
  from: number;
  to: number | null;
  rampIn: number;
  rampOut: number;
  last: number;
  /** 1 links, -1 rechts der Trennlinie: von dort gleitet der Text herein. 0 hebt sich nur an. */
  side: number;
}

interface Key {
  t: number;
  value: number;
}

/** Kamera-Stützpunkt: Punkt (u, v) der Zeichnung landet bei (x, y) der Bühne, Maßstab s. */
interface Shot {
  t: number;
  s: number;
  u: number;
  v: number;
  x: number;
  y: number;
}

interface ResolvedShot {
  t: number;
  s: number;
  tx: number;
  ty: number;
}

const GROUND_V = GROUND_Y / VIEW_H;

const SHOTS_SPLIT: readonly Shot[] = [
  { t: 0, s: 1, u: 0.51, v: GROUND_V, x: 0.5, y: 0.91 },
  { t: DRY_END, s: 1.08, u: 0.51, v: GROUND_V, x: 0.5, y: 0.91 },
  { t: RAIN_START, s: 1.45, u: 0.37, v: 0.68, x: 0.34, y: 0.66 },
  // So nah wie möglich, aber mit Straße im Bild: die Spiegelung gehört zum Regen.
  { t: 3.6, s: 1.8, u: 0.33, v: 0.68, x: 0.3, y: 0.67 },
  { t: 6.05, s: 1.8, u: 0.33, v: 0.68, x: 0.3, y: 0.67 },
  { t: 6.8, s: 1.3, u: 0.45, v: 0.7, x: 0.42, y: 0.74 },
  { t: COMPARE_END, s: 1.3, u: 0.45, v: 0.7, x: 0.42, y: 0.74 },
  { t: COLLAPSE_END, s: 1.02, u: 0.5, v: GROUND_V, x: 0.655, y: 0.855 },
];

/** Am Telefon bleibt das Hinterrad mit der ganzen Kette in der schmalen dunklen Hälfte. */
const SHOTS_PHONE: readonly Shot[] = [
  { t: 0, s: 1, u: 0.51, v: GROUND_V, x: 0.5, y: 0.8 },
  { t: DRY_END, s: 1.04, u: 0.51, v: GROUND_V, x: 0.5, y: 0.82 },
  { t: RAIN_START, s: 1.2, u: 0.46, v: GROUND_V, x: 0.5, y: 0.87 },
  { t: 3.6, s: 1.3, u: 0.45, v: GROUND_V, x: 0.53, y: 0.89 },
  { t: 6.05, s: 1.3, u: 0.45, v: GROUND_V, x: 0.53, y: 0.89 },
  { t: 6.8, s: 1.1, u: 0.45, v: GROUND_V, x: 0.5, y: 0.87 },
  { t: COMPARE_END, s: 1.1, u: 0.45, v: GROUND_V, x: 0.5, y: 0.87 },
  { t: COLLAPSE_END, s: 1, u: 0.5, v: GROUND_V, x: 0.5, y: 0.69 },
];

/**
 * Das Rad tritt zurück, bevor die Regler da sind, nicht erst mit der Kamerafahrt: sonst liegen
 * die noch kräftigen Linien für einen Moment unter dem Text.
 */
const DIM_SPLIT: readonly Key[] = [
  { t: 5.9, value: 1 },
  { t: 6.25, value: 0.2 },
  { t: COMPARE_END, value: 0.2 },
  { t: COLLAPSE_END, value: 1 },
];

/** So viel davon macht die Landschaft mit. */
const BACKDROP_DIM = 0.75;

const DIM_PHONE: readonly Key[] = [
  { t: 5.9, value: 1 },
  { t: 6.25, value: 0.1 },
  { t: COMPARE_END, value: 0.1 },
  { t: COLLAPSE_END, value: 1 },
];

const DIVIDER_SPLIT: readonly Key[] = [
  { t: RAIN_START, value: 0.5 },
  { t: RAIN_END, value: 0.585 },
  { t: COMPARE_START, value: 0.585 },
  { t: COMPARE_END, value: 0.8 },
  { t: COLLAPSE_END - 0.2, value: 1.002 },
];

/** Wie am großen Bildschirm, nur weiter: die Regler brauchen am Telefon zwei Drittel der Breite. */
const DIVIDER_PHONE: readonly Key[] = [
  { t: RAIN_START, value: 0.5 },
  { t: RAIN_END, value: 0.54 },
  { t: CONTROL_START - 0.2, value: 0.54 },
  { t: CONTROL_START + 0.2, value: 0.64 },
  { t: COMPARE_END, value: 0.64 },
  { t: COLLAPSE_END - 0.2, value: 1.002 },
];

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function smooth(value: number): number {
  const x = clamp01(value);
  return x * x * (3 - 2 * x);
}

function sample(keys: readonly Key[], t: number): number {
  if (t <= keys[0].t) return keys[0].value;
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i].t) {
      const span = keys[i].t - keys[i - 1].t;
      return (
        keys[i - 1].value + (keys[i].value - keys[i - 1].value) * smooth((t - keys[i - 1].t) / span)
      );
    }
  }
  return keys[keys.length - 1].value;
}

/**
 * Öffentliche Landing-Page. Grammatik "Split Stage": zwei Hälften halten über die ganze Seite
 * dagegen, am Ende wandert die Trennlinie zum Rand und die dunkle Seite gewinnt. Die Gründe
 * dahinter stehen in `scrollcraft/builds/kudos-care/BRIEF.md`.
 *
 * Alle Bewegung hängt an einer Zahl, der Bühnenzeit `t`, und läuft über direkte DOM-Zugriffe in
 * einem rAF-Loop, der nur läuft, solange sich etwas bewegt. Signals gibt es nur für das, was
 * selten wechselt (Regler). Bewusst ohne die Scrollcraft-Engine: sie hat kein Teardown, in einer
 * SPA liefen ihre Listener und ihr rAF-Loop nach dem Routenwechsel weiter.
 */
@Component({
  selector: 'app-landingpage',
  imports: [LandingScene, LanguageSelect, LegalLinks, RouterLink, UnitPipe],
  templateUrl: './landingpage.html',
  styleUrls: [
    './landingpage.css',
    './landingpage.panels.css',
    './landingpage.control.css',
    './landingpage.parts.css',
    './landingpage.responsive.css',
    './landingpage.reduced.css',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Landingpage implements AfterViewInit, OnDestroy {
  readonly nav = inject(NavigationService);
  private readonly router = inject(Router);
  private readonly pan = inject(CameraPan);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly ctaLabel = $localize`Kostenlos starten`;
  readonly registerUrl = this.router.serializeUrl(
    this.router.createUrlTree(this.nav.to.register()),
  );
  readonly rides = SAMPLE_RIDES;
  readonly endOfStage = END;

  private readonly seasonEnd = seasonAt(SEASON_KM);
  private readonly chainWarnKm = TRACKED_PARTS[0].warnKm;

  readonly wearAtEnd = formatNumber(this.seasonEnd.wear.drivetrain);
  readonly kmAtEnd = formatNumber(SEASON_KM);
  readonly kmLeft = formatNumber(this.chainWarnKm - SEASON_KM);
  readonly chainOver = formatNumber(this.seasonEnd.wear.drivetrain - this.chainWarnKm);
  readonly warnKm = formatNumber(this.chainWarnKm * WARN_RATIO);
  readonly limitKm = formatNumber(this.chainWarnKm);

  /** Zählwerk des Tachos: Tausender bis Einer, jede Rolle mit einer zweiten Null zum Weiterrollen. */
  readonly odometer = [1000, 100, 10, 1];
  readonly digits = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0];

  readonly comparisons = [
    {
      head: $localize`Kennt jedes Teil einzeln.`,
      detail: $localize`Jedes zählt ab dem Tag, an dem du es einbaust.`,
      right: $localize`Eine Zahl fürs ganze Rad.`,
    },
    {
      head: $localize`Zählt auch die Zeit.`,
      detail: $localize`Dichtmilch im Reifen trocknet in etwa vier Monaten ein, auch wenn das Rad nur steht.`,
      right: $localize`Steht das Rad, steht der Tacho.`,
    },
    {
      head: $localize`Kennt deine Laufräder.`,
      detail: $localize`Zwei Laufradsätze? Nur der am Rad sammelt Kilometer.`,
      right: $localize`Weiß nicht, welche dran sind.`,
    },
    {
      head: $localize`Schreibt dir rechtzeitig.`,
      detail: $localize`Per E-Mail, bevor ein Teil fällig wird.`,
      right: $localize`Schweigt.`,
    },
    {
      head: $localize`Denkt an deine nächste Fahrt.`,
      detail: $localize`Und sagt dir, was du vorher prüfen solltest.`,
      right: $localize`Weiß nicht, wann du wieder fährst.`,
    },
  ].map((row, i, all) => {
    const start = COMPARE_START + 0.08 + (i * (COMPARE_END - COMPARE_START - 0.2)) / all.length;
    return {
      ...row,
      cue: `${start.toFixed(2)} ${(COMPARE_END + 0.25).toFixed(2)} 0.1 0.08`,
    };
  });

  readonly parts = TRACKED_PARTS.map((part) => {
    const wear = this.seasonEnd.wear[part.category];
    const ratio = wear / part.warnKm;
    // Die Kette ist am Schluss gewechselt, ihr bleibt die volle Strecke.
    const left = part.id === 'chain' ? part.warnKm : part.warnKm - wear;
    return {
      id: part.id,
      name: part.name,
      status: warnStatus(ratio),
      ratio,
      percent: formatNumber(ratio * 100),
      lamps: Math.min(PART_LAMPS, Math.round(ratio * PART_LAMPS)),
      left: $localize`noch ${exampleDistance(left)}:left:`,
    };
  });

  readonly weather = signal<Weather>({ precipitation: 4, temperature: 9, windSpeed: 18 });
  private readonly weatherTouched = signal(false);

  readonly rainLabel = computed(
    () => rainWords(this.weather().precipitation)?.bare ?? $localize`keiner`,
  );
  readonly tempLabel = computed(() => measure(this.weather().temperature, 'temperature'));
  readonly windLabel = computed(() => measure(this.weather().windSpeed, 'speed'));

  readonly multipliers = computed(() =>
    CATEGORY_LABELS.map(({ label, category }) => {
      const { multiplier, driver } = rideMultiplier(this.weather(), category);
      return {
        label,
        driver: driver ? DRIVER_LABELS[driver] : '',
        factor: `×${formatNumber(multiplier, 1, 1)}`,
        fill: (multiplier - 1) / (MAX_MULTIPLIER - 1),
      };
    }),
  );

  /** Das eingestellte Wetter reist bis in den Abschluss mit. */
  readonly closingLine = computed(() => {
    const weather = this.weather();
    const { multiplier } = rideMultiplier(weather, 'drivetrain');
    const lead = this.weatherTouched()
      ? $localize`Bei deinem Wetter`
      : (rainWords(weather.precipitation)?.at ?? $localize`Bei Trockenheit`);
    if (multiplier <= 1) return $localize`${lead}:lead: zählt jeder Kilometer nur einmal.`;
    return $localize`${lead}:lead: zählen ${exampleDistance(100)}:x: für die Kette wie ${exampleDistance(100 * multiplier)}:multiplier:.`;
  });

  private stage!: HTMLElement;
  private track!: HTMLElement;
  private rain: RainLayer | null = null;
  private phoneQuery!: MediaQueryList;
  private stillQuery?: MediaQueryList;
  private still = false;

  private cues: Cue[] = [];
  private frames: HTMLElement[] = [];
  private wheels: Element[] = [];
  private pulleys: Element[] = [];
  private cranks: Element[] = [];
  private pedals: Element[] = [];
  private chains: Element[] = [];
  private rolling: { el: SVGElement; period: number }[] = [];
  private lands: { el: HTMLElement; layer: string }[] = [];
  private lifts: HTMLElement[] = [];
  private wets: HTMLElement[] = [];
  private sceneLayers: HTMLElement[] = [];
  private landRoots: HTMLElement[] = [];
  private ground!: HTMLElement;
  private roadSharp: HTMLElement | null = null;
  private roadRush: HTMLElement | null = null;
  private nears: HTMLElement[] = [];
  private marks: HTMLElement[] = [];
  private ticks: HTMLElement[] = [];
  private partEls: {
    el: HTMLElement;
    scale: HTMLElement;
    count: HTMLElement | null;
    ratio: number;
    u: number;
    v: number;
  }[] = [];
  private partsShown = 1;
  private divider!: HTMLElement;
  private tint!: HTMLElement;
  private rainCanvas: HTMLCanvasElement | null = null;
  private photo: PhotoBike | null = null;
  private photoCanvas: HTMLCanvasElement | null = null;
  private out: Record<string, HTMLElement> = {};
  private barWear!: HTMLElement;
  private barsKm: HTMLElement[] = [];
  private digitEls: HTMLElement[] = [];
  private meters: (Meter & { el: HTMLElement })[] = [];
  private chainOld: HTMLElement[] = [];
  private chainNew: HTMLElement[] = [];
  private hint: HTMLElement | null = null;
  private hintGone = false;
  /** Ab hier läge der Hinweis auf der dunklen Hälfte. */
  private hintLeft = Infinity;

  private phoneNow = false;
  private shots: ResolvedShot[] = [];
  private stageW = 0;
  private stageH = 0;
  /** Höhe des Bilds. Reicht auf dem Telefon unter die Bühne, dorthin, wo die Adressleiste einklappt. */
  private sceneH = 0;
  private travel = 1;
  private groundPx = 0;
  /** Lage der Zeichnung ohne Kamera, und wo die Kamera sie gerade hinstellt. */
  private frameBox = { left: 0, top: 0, width: 0, height: 0 };
  private camera = { x: 0, y: 0, scale: 1 };
  private groundShift = 0;
  private markInset = 0;

  private tCurrent = 0;
  private tTarget = 0;
  private rainNow = 0;
  private windNow = 0;
  private pointerX = 0;
  private pointerY = 0;
  private pointerNowX = 0;
  private pointerNowY = 0;

  private rafId = 0;
  private lastFrame = 0;
  private visible = true;
  private destroyed = false;
  private observer?: IntersectionObserver;

  private seenTick = -1;
  private lastStatus = '';
  private lastChainColor = '';
  private lastDiv = -1;
  private lastRolled = -1;
  private written: Record<string, string> = {};
  /** Auf dem Rückweg von der Anmeldung: was beim ersten fertigen Foto zu tun ist. */
  private photoFirst: (() => void) | null = null;

  ngAfterViewInit(): void {
    const root = this.host.nativeElement;
    this.stage = root.querySelector<HTMLElement>('[data-stage]')!;
    this.track = root.querySelector<HTMLElement>('.kc-track')!;
    this.divider = root.querySelector<HTMLElement>('[data-divider]')!;
    this.tint = root.querySelector<HTMLElement>('[data-tint]')!;

    const all = <T extends Element = HTMLElement>(selector: string): T[] =>
      Array.from(root.querySelectorAll<T>(selector));

    this.frames = all('[data-frame]');
    this.wheels = all<Element>('[data-wheel]');
    this.pulleys = all<Element>('[data-pulley]');
    this.cranks = all<Element>('[data-crank]');
    this.pedals = all<Element>('[data-pedal]');
    this.chains = all<Element>('[data-chain]');
    this.rolling = all<SVGElement>('[data-roll]').map((el) => ({
      el,
      period: Number(el.dataset['roll']),
    }));
    this.lands = all('[data-land]').map((el) => ({ el, layer: el.dataset['land']! }));
    this.landRoots = all('.land');
    this.lifts = all('[data-lift]');
    this.wets = all('[data-wet]');
    this.ground = root.querySelector<HTMLElement>('[data-ground]')!;
    this.roadSharp = root.querySelector<HTMLElement>('[data-road-sharp]');
    this.roadRush = root.querySelector<HTMLElement>('[data-road-rush]');
    this.nears = all('[data-near]');
    this.marks = all('[data-mark]');
    this.ticks = all('[data-tick]');
    this.chainOld = [...root.querySelectorAll<HTMLElement>('[data-chain-old]')];
    this.chainNew = [...root.querySelectorAll<HTMLElement>('[data-chain-new]')];
    this.barWear = root.querySelector<HTMLElement>('[data-bar="wear"]')!;
    this.barsKm = all('[data-bar="km"]');
    this.digitEls = all('[data-digit]');
    this.meters = all('[data-meter]').map((el) => ({ el, level: 0, peak: 0, hold: 0 }));
    for (const el of all('[data-out]')) this.out[el.dataset['out']!] = el;

    // Wo die Hinweislinie ansetzt. Alle Punkte liegen so, dass die Linien senkrecht auf die
    // Stückliste treffen, ohne sich zu überholen.
    const anchors: Record<string, { u: number; v: number }> = {
      'rear-tyre': { u: 0.082, v: 0.86 },
      cassette: { u: 0.223, v: 0.69 },
      chain: { u: 0.4, v: 0.818 },
      pads: { u: 0.737, v: 0.594 },
      'front-tyre': { u: 0.918, v: 0.86 },
    };
    this.partEls = all('[data-part]').map((el, i) => ({
      el,
      scale: el.querySelector<HTMLElement>('[data-part-scale]')!,
      count: el.querySelector<HTMLElement>('[data-part-count]'),
      ratio: this.parts[i].ratio,
      ...anchors[el.dataset['part']!],
    }));

    const canvas = root.querySelector<HTMLCanvasElement>('[data-rain]');
    if (canvas) this.rain = new RainLayer(canvas);
    this.hint = root.querySelector<HTMLElement>('[data-hint]');
    this.rainCanvas = canvas;

    this.phoneQuery = window.matchMedia(PHONE_QUERY);
    this.photoCanvas = root.querySelector<HTMLCanvasElement>('[data-photo]');
    if (this.photoCanvas) {
      const drawn = all('.kc-plane--dark [data-drawn]');
      const photo = all('[data-photo-layer]');
      this.sceneLayers = [...drawn, ...photo];
      this.photo = new PhotoBike(this.photoCanvas, { drawn, photo });
      void this.photo.load(this.phoneQuery.matches, this.onPhotoReady);
    }
    this.stillQuery = window.matchMedia(STILL_QUERY);
    this.stillQuery.addEventListener('change', this.onStillChange);

    // Marker für den Prüf-Harness, sonst wartet er vergeblich auf die Engine.
    document.documentElement.classList.add('sc-ready');

    this.start();
    if (this.pan.returning) this.arrive();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.stillQuery?.removeEventListener('change', this.onStillChange);
    this.stop();
    document.documentElement.classList.remove('sc-ready');
  }

  private start(): void {
    this.still = this.stillQuery!.matches;
    if (this.still) {
      this.renderStill();
      window.addEventListener('resize', this.onResize, { passive: true });
      return;
    }

    const root = this.host.nativeElement;
    this.layout();
    this.renderAt(this.scrollToT());
    this.tCurrent = this.tTarget = this.scrollToT();

    window.addEventListener('scroll', this.onScroll, { passive: true });
    window.addEventListener('resize', this.onResize, { passive: true });
    root.addEventListener('focusin', this.onFocusIn);
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      window.addEventListener('pointermove', this.onPointer, { passive: true });
    }
    this.observer = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      if (this.visible) this.wake();
    });
    this.observer.observe(this.stage);
    document.addEventListener('visibilitychange', this.wake);
    void document.fonts?.ready.then(() => {
      if (this.still) return;
      this.layout();
      this.wake();
    });
  }

  private stop(): void {
    window.removeEventListener('scroll', this.onScroll);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('pointermove', this.onPointer);
    document.removeEventListener('visibilitychange', this.wake);
    this.host.nativeElement.removeEventListener('focusin', this.onFocusIn);
    this.observer?.disconnect();
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = 0;
  }

  /** Telefon gedreht oder gezoomt: Spuren der einen Fassung entfernen, die andere aufbauen. */
  private readonly onStillChange = (): void => {
    this.stop();
    const styled = [
      this.stage,
      this.tint,
      this.barWear,
      ...this.barsKm,
      ...this.digitEls,
      this.rainCanvas,
      this.photoCanvas,
      this.roadSharp,
      this.roadRush,
      ...this.frames,
      ...this.lifts,
      ...this.wets,
      ...this.nears,
      ...this.marks,
      ...this.partEls.map((part) => part.el),
      ...this.host.nativeElement.querySelectorAll<HTMLElement>('[data-sc-cue]'),
    ];
    for (const el of styled) el?.removeAttribute('style');
    // Diese tragen auch Maße aus dem Template, also nur das Eigene wegnehmen.
    for (const { el } of this.lands) el.style.transform = '';
    for (const el of this.landRoots) el.style.opacity = '';
    for (const { style } of this.sceneLayers) style.visibility = style.clipPath = '';
    this.written = {};
    this.lastStatus = this.lastChainColor = '';
    this.lastDiv = this.lastRolled = -1;
    this.seenTick = -2;
    this.start();
  };

  /** Kameraschwenk in die Werkstatt. Neuer Tab, ruhige Fassung: der Link bleibt ein Link. */
  openRegister(event: MouseEvent): void {
    if (!isPlainClick(event)) return;
    event.preventDefault();
    const navigate = () => this.nav.goTo(this.nav.to.register());
    if (this.still) void navigate();
    else void this.pan.to(this.stage, this.nearPlanes(), navigate);
  }

  /** Rückweg von der Anmeldung: mit fertigem Foto, sonst wischte es mitten im Schwenk herein. */
  private arrive(): void {
    if (this.still) {
      this.pan.arrive(null);
      return;
    }
    const arrive = (): void => this.pan.arrive(this.stage, this.nearPlanes());
    this.photoFirst = () => {
      this.photo?.skipReveal();
      this.wake();
      // Erst zeichnen lassen, dann drehen.
      requestAnimationFrame(() => requestAnimationFrame(arrive));
    };
    setTimeout(() => {
      if (!this.photoFirst) return;
      this.photoFirst = null;
      arrive();
    }, PHOTO_PATIENCE);
  }

  /** Was beim Schwenk vor der Wand steht. */
  private nearPlanes(): NearPlane[] {
    // Steht die Trennlinie im Rad, bleibt es an der Wand: Foto und Zeichnung enden an ihr, und beim
    // Vorziehen ginge dort ein Spalt auf.
    const whole = this.lastDiv > 0.97;
    const bike = whole ? [...this.frames, this.photoCanvas, ...this.stageEls('.kc-parts')] : [];
    // Kinder statt `.kc-hero__l`: ein `translate` darauf würde am Handy zum Bezug des Knopfs, der
    // unten an der Bühne hängt, und er spränge nach oben.
    const text = this.stageEls('.kc-hero__title, .kc-hero__l > *, .kc-close');
    const near = (els: (HTMLElement | null)[], shift: number): NearPlane[] =>
      els.filter((el) => el !== null).map((el) => ({ el, shift }));
    return [...near(bike, 7), ...near(text, 13)];
  }

  private stageEls(selector: string): HTMLElement[] {
    return [...this.stage.querySelectorAll<HTMLElement>(selector)];
  }

  setWeather(key: keyof Weather, event: Event): void {
    const value = Number((event.target as HTMLInputElement).value);
    this.weather.update((current) => ({ ...current, [key]: value }));
    this.weatherTouched.set(true);
    if (this.still) {
      this.paintWeather(this.weather().precipitation, this.weather().windSpeed);
      this.applyTint(this.weather().temperature);
      this.paintStillPhoto();
      this.runMeters(Infinity, true);
      return;
    }
    this.wake();
  }

  // ── Maße ──────────────────────────────────────────────────────────────────

  private layout(): void {
    this.phoneNow = this.phoneQuery.matches;
    this.stageW = this.stage.clientWidth;
    this.stageH = this.stage.clientHeight;
    this.travel = Math.max(this.track.offsetHeight - this.stageH, 1);
    this.sceneH = this.stage.querySelector<HTMLElement>('.kc-planes')!.clientHeight;
    this.rain?.resize(this.stageW, this.sceneH);
    this.photo?.resize(this.stageW, this.sceneH);

    this.cues = Array.from(
      this.host.nativeElement.querySelectorAll<HTMLElement>('[data-sc-cue]'),
    ).map((el) => this.parseCue(el));

    const frame = this.frames[0];
    const w = frame.offsetWidth;
    const h = frame.offsetHeight;
    const left = frame.offsetLeft;
    const top = frame.offsetTop;
    this.frameBox = { left, top, width: w, height: h };
    const shots = this.phoneNow ? SHOTS_PHONE : SHOTS_SPLIT;
    this.shots = shots.map((base, i) => {
      const isLast = i === shots.length - 1;
      const shot = isLast && this.phoneNow ? this.closingPhone(base, w) : base;
      const s = isLast && !this.phoneNow ? this.closingScale(shot, w, h, left, top) : shot.s;
      // Das Schlussbild zeigt das ganze Rad: auf schmalen Bühnen nach innen schieben.
      const halfWidth = (w * s) / 2 / this.stageW;
      const x = isLast ? Math.min(shot.x, 0.985 - halfWidth) : shot.x;
      return {
        t: shot.t,
        s,
        tx: x * this.stageW - (left + shot.u * w * s),
        ty: shot.y * this.stageH - (top + shot.v * h * s),
      };
    });

    for (const side of ['l', 'r'] as const) {
      const read = this.host.nativeElement.querySelector<HTMLElement>(`.kc-read.kc-${side}`);
      if (read) {
        this.stage.style.setProperty(
          `--read-bottom-${side}`,
          `${read.offsetTop + read.offsetHeight}px`,
        );
      }
    }

    const last = this.shots[this.shots.length - 1];
    // Die Stückliste steht auf der Straße, unter den Reifen.
    const shelf = top + GROUND_V * h * last.s + last.ty + SHELF_GAP;
    for (const part of this.partEls) {
      part.el.style.left = `${left + part.u * w * last.s + last.tx}px`;
      part.el.style.top = `${shelf}px`;
      part.el.style.setProperty('--lead', `${shelf - (top + part.v * h * last.s + last.ty)}px`);
    }

    this.groundPx = this.ground.offsetTop;
    this.hintLeft = this.hint?.offsetLeft ?? Infinity;

    const care = this.marks[0]?.querySelector('b:last-child') as HTMLElement | null;
    this.markInset = care ? care.offsetWidth : 0;
  }

  /** Am Telefon steht das Rad zwischen Text und Knopf: so tief und so groß, wie dort Platz ist. */
  private closingPhone(shot: Shot, w: number): Shot {
    const close = this.host.nativeElement.querySelector<HTMLElement>('.kc-close');
    const cta = close?.querySelector<HTMLElement>('.kc-cta');
    if (!close || !cta) return shot;
    const text = close.querySelectorAll<HTMLElement>('.kc-close__weather, .kc-steps');
    const textBottom = Math.max(...Array.from(text, (el) => el.offsetTop + el.offsetHeight));
    const labels = Math.max(0, ...this.partEls.map((part) => part.el.offsetHeight));
    const ctaTop = close.offsetTop + cta.offsetTop;
    const ground = Math.min(shot.y * this.stageH, ctaTop - labels - SHELF_GAP - 8);
    const room = ground - (close.offsetTop + textBottom) - 8;
    // Das Etikett am Hinterreifen steht am weitesten außen und muss noch ins Bild passen.
    const rear = this.partEls.find((part) => part.el.dataset['part'] === 'rear-tyre');
    const reach = rear
      ? (shot.x * this.stageW - rear.el.offsetWidth / 2 - 6) / ((shot.u - rear.u) * w)
      : shot.s;
    return {
      ...shot,
      s: Math.max(0.5, Math.min(shot.s, reach, room / (BIKE_TALL * w))),
      y: ground / this.stageH,
    };
  }

  /**
   * Maßstab fürs Schlussbild: das Rad steht rechtsbündig neben dem Abschlusstext. Auf Bühnen
   * zwischen Tablet und Laptop (900×700, 1024×768) lief es bei festem Maßstab unter Text und CTA,
   * das Etikett "Reifen hinten" lag direkt auf dem Button. Dann wird es kleiner statt
   * darunterzurutschen. Steht es ohnehin unter dem Text (Hochformat), bleibt der Maßstab.
   */
  private closingScale(shot: Shot, w: number, h: number, left: number, top: number): number {
    const close = this.host.nativeElement.querySelector<HTMLElement>('.kc-close');
    if (!close) return shot.s;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const gap = 1.5 * rem;
    const textRight = close.offsetLeft + close.offsetWidth + gap;
    const textBottom = close.offsetTop + close.offsetHeight + gap;

    const rear = this.partEls.find((p) => p.el.dataset['part'] === 'rear-tyre');
    const labelHalf = rear ? rear.el.offsetWidth / 2 : 0;

    const fits = (s: number): boolean => {
      const ty = shot.y * this.stageH - (top + shot.v * h * s);
      if (top + ty >= textBottom) return true;
      const x = Math.min(shot.x, 0.985 - (w * s) / 2 / this.stageW);
      const bikeLeft = x * this.stageW - shot.u * w * s;
      const labelLeft = bikeLeft + (rear?.u ?? 0) * w * s - labelHalf;
      return Math.min(bikeLeft, labelLeft) >= textRight;
    };

    // Schrittweise verkleinern, bis es passt; unter 0,6 wird das Rad zu klein für die Etiketten.
    let s = shot.s;
    while (s > 0.6 && !fits(s)) s -= 0.01;
    return s;
  }

  private parseCue(el: HTMLElement): Cue {
    const spec = (this.phoneNow && el.dataset['cuePhone']) || el.getAttribute('data-sc-cue') || '';
    const [from = 0, to, rampIn, rampOut] = spec.trim().split(/\s+/).map(Number);
    // Am Telefon kommt der Text von der Trennlinie her, quer zum Scrollen: senkrecht las sich die
    // kleine Bewegung dort wie ein Ruckeln.
    const side = el.matches('.on-paper') ? -1 : el.matches('.kc-l, .kc-row__l, .on-dark') ? 1 : 0;
    return {
      el,
      from,
      to: to ?? null,
      rampIn: rampIn ?? 0.3,
      rampOut: rampOut ?? 0.3,
      last: -1,
      side: this.phoneNow ? side : 0,
    };
  }

  private scrollToT(): number {
    const top = this.track.getBoundingClientRect().top;
    return clamp01(-top / this.travel) * END;
  }

  // ── Ereignisse ────────────────────────────────────────────────────────────

  private readonly onScroll = (): void => {
    this.tTarget = this.scrollToT();
    this.wake();
  };

  private readonly onResize = (): void => {
    if (this.still) {
      if (this.rainCanvas?.clientWidth !== this.stageW) this.renderStill();
      return;
    }
    // Reine Höhenänderung am Telefon ist die Adressleiste, kein neues Layout.
    if (this.phoneQuery.matches && this.stage.clientWidth === this.stageW) return;
    this.layout();
    this.tTarget = this.scrollToT();
    this.wake();
  };

  private readonly onPointer = (event: PointerEvent): void => {
    this.pointerX = event.clientX / window.innerWidth - 0.5;
    this.pointerY = event.clientY / window.innerHeight - 0.5;
    this.wake();
  };

  /**
   * Fokus auf einem Element, das gerade ausgeblendet ist: die Bühne an die Stelle fahren, an der
   * es sichtbar ist. Der Browser scrollt es sonst nur irgendwie ins Bild, und in einer gepinnten
   * Bühne ändert das gar nichts an seiner Deckkraft.
   */
  private readonly onFocusIn = (event: FocusEvent): void => {
    const at = (event.target as HTMLElement).dataset?.['focusAt'];
    if (at === undefined) return;
    const top = this.track.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + (Number(at) / END) * this.travel, behavior: 'instant' });
  };

  private readonly onPhotoReady = (): void => {
    this.photoFirst?.();
    this.photoFirst = null;
    if (!this.still) void this.pan.prepare();
    if (this.still) this.paintStillPhoto();
    else this.wake();
  };

  private readonly wake = (): void => {
    if (this.rafId || document.hidden || !this.visible || this.destroyed) return;
    this.lastFrame = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  };

  private readonly tick = (now: number): void => {
    this.rafId = 0;
    const dt = Math.max(0, Math.min(now - this.lastFrame, 64));
    this.lastFrame = now;

    const ease = 1 - Math.exp(-dt / 70);
    this.tCurrent += (this.tTarget - this.tCurrent) * ease;
    if (Math.abs(this.tTarget - this.tCurrent) < 0.0005) this.tCurrent = this.tTarget;
    this.pointerNowX += (this.pointerX - this.pointerNowX) * ease;
    this.pointerNowY += (this.pointerY - this.pointerNowY) * ease;

    const weather = this.weatherAt(this.tCurrent);
    this.rainNow += (weather.precipitation - this.rainNow) * (1 - Math.exp(-dt / 260));
    this.windNow += (weather.windSpeed - this.windNow) * (1 - Math.exp(-dt / 260));
    if (Math.abs(weather.precipitation - this.rainNow) < 0.01) this.rainNow = weather.precipitation;

    this.renderAt(this.tCurrent);
    this.applyTint(weather.temperature);
    this.drawRain(dt);
    const photoMoving = this.drawPhoto(dt);
    this.applySurface();
    const metersMoving = this.runMeters(
      dt,
      this.tCurrent > METERS_ON && this.tCurrent < COMPARE_START,
    );

    const moving =
      photoMoving ||
      metersMoving ||
      this.tCurrent !== this.tTarget ||
      Math.abs(this.pointerX - this.pointerNowX) > 0.001 ||
      Math.abs(this.pointerY - this.pointerNowY) > 0.001 ||
      this.rainNow > 0.01;
    if (moving) this.wake();
  };

  // ── Die Bühne zu einem Zeitpunkt ──────────────────────────────────────────

  private kmAt(t: number): number {
    if (t <= ROLL_START) return 0;
    if (t <= DRY_END) return (DRY_KM * (t - ROLL_START)) / (DRY_END - ROLL_START);
    if (t <= RAIN_START) return DRY_KM;
    if (t <= RAIN_END)
      return DRY_KM + ((SEASON_KM - DRY_KM) * (t - RAIN_START)) / (RAIN_END - RAIN_START);
    return SEASON_KM;
  }

  /** Gefahrene Strecke in Bühnenzeit: Räder stehen in der Stille und ab dem Urteil. */
  private rolledAt(t: number): number {
    const dry = Math.max(0, Math.min(t, DRY_END) - ROLL_START);
    const wet = Math.max(0, Math.min(t, RAIN_END) - RAIN_START);
    return dry + wet;
  }

  private weatherAt(t: number): Weather {
    if (t >= CONTROL_WEATHER_FROM) {
      const fade = 1 - smooth((t - (COLLAPSE_END - 1.1)) / 0.8);
      const chosen = this.weather();
      return { ...chosen, precipitation: chosen.precipitation * fade };
    }
    if (t < RAIN_START) {
      const drops = smooth((t - 2.05) / 0.4) * 0.5;
      return { precipitation: drops, temperature: 16, windSpeed: 8 };
    }
    return SAMPLE_RIDES[seasonAt(this.kmAt(t)).ride];
  }

  private renderAt(t: number): void {
    const div = sample(this.phoneNow ? DIVIDER_PHONE : DIVIDER_SPLIT, t);
    if (div !== this.lastDiv) {
      // Vererbt sich auf die ganze Bühne, also nur schreiben, wenn sie sich wirklich bewegt.
      this.lastDiv = div;
      this.stage.style.setProperty('--div', div.toFixed(4));
    }

    // Der Hinweis bleibt stehen, bis das Papier schrumpft oder die Trennlinie bei ihm ankommt.
    const hintGone = t > HINT_END || div * this.stageW > this.hintLeft;
    if (this.hint && hintGone !== this.hintGone) {
      this.hintGone = hintGone;
      this.hint.classList.toggle('is-gone', hintGone);
    }

    this.applyCamera(t);
    this.applyMotion(t);
    this.applyCues(t);
    this.applyReadouts(t);
    this.applyMark(div);
    if (this.rainCanvas) {
      // Hinter die Regler und Sätze treten, im Peak und im Abschluss voll.
      const behindText = smooth((t - 5.9) / 0.4) * (1 - smooth((t - COMPARE_END) / 0.4));
      this.rainCanvas.style.opacity = (1 - behindText * 0.55).toFixed(3);
    }

    this.countParts(smooth((t - PARTS_START) / (PARTS_DONE - PARTS_START)));

    // Wechsel der Kette auf "neu" am Ende: Erleichterung statt Rot auf dem letzten Bild.
    this.showNewChain(t > CHAIN_NEW_AT);

    this.stage.setAttribute(
      'data-sc-verify-state',
      `${div.toFixed(3)}|${this.kmAt(t).toFixed(0)}|${t.toFixed(2)}`,
    );
    this.stage.setAttribute('data-sc-verify-hold', String(t >= COLLAPSE_END));
  }

  private applyCamera(t: number): void {
    const shots = this.shots;
    let i = shots.length - 1;
    for (let k = 1; k < shots.length; k++) {
      if (t <= shots[k].t) {
        i = k;
        break;
      }
    }
    const a = shots[Math.max(i - 1, 0)];
    const b = shots[i];
    const mix = b.t > a.t ? smooth((t - a.t) / (b.t - a.t)) : 1;
    const s = a.s + (b.s - a.s) * mix;
    const tx = a.tx + (b.tx - a.tx) * mix + this.pointerNowX * -6;
    const ty = a.ty + (b.ty - a.ty) * mix + this.pointerNowY * -3;
    const dim = sample(this.phoneNow ? DIM_PHONE : DIM_SPLIT, t);

    const transform = `translate3d(${tx.toFixed(1)}px,${ty.toFixed(1)}px,0) scale(${s.toFixed(4)})`;
    for (const frame of this.frames) {
      frame.style.transform = transform;
      frame.style.opacity = dim.toFixed(3);
    }
    if (this.photoCanvas) this.photoCanvas.style.opacity = dim.toFixed(3);
    // Die Landschaft tritt mit zurück, aber nicht so weit wie das Rad: sie liegt ruhiger da.
    const backdrop = (1 - (1 - dim) * BACKDROP_DIM).toFixed(3);
    for (const el of this.landRoots) el.style.opacity = backdrop;

    this.camera = {
      x: this.frameBox.left + tx,
      y: this.frameBox.top + ty,
      scale: (this.frameBox.width * s) / VIEW_W,
    };
    // Die Fahrbahn bleibt unter den Reifen, auch wenn die Kamera auf die Kette geht.
    this.groundShift = this.camera.y + GROUND_Y * this.camera.scale - this.groundPx;
  }

  private applyMotion(t: number): void {
    const rolled = this.rolledAt(t);
    if (rolled !== this.lastRolled) {
      this.lastRolled = rolled;
      const wheelDeg = rolled * WHEEL_DEG_PER_T;
      const crankDeg = wheelDeg / GEAR_RATIO;
      const chainTravel = this.chainTravel(crankDeg);

      for (const el of this.wheels) this.spin(el, wheelDeg);
      for (const [i, el] of this.pulleys.entries()) this.spin(el, wheelDeg * (i % 2 ? 2.7 : -2.7));
      for (const el of this.cranks) this.spin(el, crankDeg);
      for (const el of this.pedals) this.spin(el, -crankDeg);
      const offset = (-chainTravel % CHAIN_PITCH).toFixed(2);
      for (const el of this.chains) el.setAttribute('stroke-dashoffset', offset);
      for (const { el, period } of this.rolling) {
        el.setAttribute(
          'transform',
          `translate(${(-(wheelDeg * ROLLED_PER_DEG) % period).toFixed(1)} 0)`,
        );
      }
    }

    const distance = rolled * WHEEL_DEG_PER_T * ROLLED_PER_DEG;
    this.placeLand(distance);
    this.placePosts(distance);
  }

  /**
   * Leitpfosten. Wenn das Rad nach den trockenen Kilometern steht, ist der
   * letzte durch: danach liefen sie durch Urteil und Regler.
   */
  private placePosts(distance: number): void {
    const width = this.stageW * POST_GAP;
    const perUnit = ((this.frameBox.width / VIEW_W) * NEAR_PACE) / width;
    const passed = distance * perUnit;
    const dryEnd = this.rolledAt(DRY_END) * WHEEL_DEG_PER_T * ROLLED_PER_DEG * perUnit;
    const first = Math.min(Math.floor(passed), Math.floor(dryEnd) - 2);
    const x = Math.max(first - passed, -3) + this.pointerNowX * -0.024;
    for (const el of this.nears) {
      el.style.transform = `translate3d(${(x * width).toFixed(1)}px,0,0)`;
    }
  }

  /**
   * Hügel, Bäume und Straße nach `distance` Zeichnungseinheiten Fahrt. Die Straße liegt in der Ebene
   * des Rads und macht jede Kamerafahrt voll mit, sonst rutschten die Reifen über sie hinweg.
   */
  private placeLand(distance: number): void {
    const { x: cameraX, scale } = this.camera;
    const { left, width } = this.frameBox;
    const unit = width / VIEW_W;
    const zoomed = scale / unit;
    const lift = this.groundShift.toFixed(1);
    const tile = LAND_TILE * unit;
    // Um diesen Punkt wächst die Landschaft, wenn die Kamera näher kommt.
    const focus = this.stageW * (this.phoneNow ? 0.5 : 0.34);
    const pan = cameraX + (width * zoomed) / 2 - (left + width / 2);

    for (const { el, layer } of this.lands) {
      const depth = LAND_DEPTH[layer];
      let x: number;
      let grown: number;
      if (depth) {
        grown = 1 + (zoomed - 1) * depth.zoom;
        const gone = (distance * unit - pan) * depth.pace;
        x = focus * (1 - grown) - (((gone % tile) + tile) % tile) * grown;
      } else {
        grown = zoomed;
        x = cameraX - (LAND_TILE + (distance % LAND_TILE)) * scale;
      }
      el.style.transform = `translate3d(${x.toFixed(1)}px,${lift}px,0) scale(${grown.toFixed(4)})`;
    }
    for (const el of this.lifts) el.style.transform = `translate3d(0,${lift}px,0)`;
  }

  /** Straße in Fahrt und bei Nässe, im selben Takt wie Räder und Spiegelung. */
  private applySurface(): void {
    const { rush, wetness } = this.photo ?? { rush: 0, wetness: 0 };
    if (this.roadSharp) this.roadSharp.style.opacity = Math.min(1, 2 - rush * 2).toFixed(3);
    if (this.roadRush) this.roadRush.style.opacity = Math.min(1, rush * 2).toFixed(3);
    for (const el of this.wets) el.style.opacity = wetness.toFixed(3);
  }

  private chainTravel(crankDeg: number): number {
    return (crankDeg * Math.PI * RING_R) / 180;
  }

  private spin(el: Element, deg: number): void {
    const data = (el as SVGElement).dataset;
    el.setAttribute('transform', `rotate(${deg.toFixed(1)} ${data['cx']} ${data['cy']})`);
  }

  private applyCues(t: number): void {
    for (const cue of this.cues) {
      let vis: number;
      if (cue.to === null) {
        vis = smooth((t - cue.from) / 0.3);
      } else {
        const win = Math.max(cue.to - cue.from, 0.001);
        const inEnd = cue.from + win * cue.rampIn;
        const outStart = cue.to - win * cue.rampOut;
        if (t < cue.from) vis = 0;
        else if (t < inEnd) vis = smooth((t - cue.from) / Math.max(inEnd - cue.from, 0.001));
        else if (t <= outStart) vis = 1;
        else vis = smooth(1 - (t - outStart) / Math.max(cue.to - outStart, 0.001));
      }
      // Bewusst nur Deckkraft: `visibility: hidden` nähme Regler und CTA aus der Tab-Reihenfolge
      // und den Text aus dem, was ein Screenreader vorliest.
      if (vis === cue.last) continue;
      cue.last = vis;
      cue.el.style.opacity = vis.toFixed(3);
      cue.el.style.pointerEvents = vis > 0.5 ? 'auto' : 'none';
      // Bei voller Deckkraft räumen, sonst überschreibt der Inline-Wert den Hover-Lift des CTA.
      const away = 1 - vis;
      cue.el.style.transform =
        vis === 1
          ? ''
          : cue.side
            ? `translate3d(${(cue.side * away * 1.4).toFixed(2)}rem,0,0)`
            : `translate3d(0,${(away * 1.2).toFixed(2)}svh,0)`;
    }
  }

  private applyReadouts(t: number): void {
    const km = this.kmAt(t);
    const point = seasonAt(km);
    const wear = point.wear.drivetrain;
    const ratio = wear / this.chainWarnKm;
    const status = warnStatus(ratio);
    const ride = SAMPLE_RIDES[point.ride];
    const factor = rideMultiplier(ride, 'drivetrain').multiplier;

    this.write('wear', formatNumber(wear));
    this.write('extra', `+${exampleDistance(Math.max(0, wear - km))}`);
    this.rollOdometer(km);
    this.write('factor', `×${formatNumber(t < RAIN_START ? 1 : factor, 1, 1)}`);
    this.fillBars(wear, km);

    if (status !== this.lastStatus) {
      this.lastStatus = status;
      this.write('status', STATUS_LABELS[status]);
      this.stage.dataset['chain'] = status;
    }

    // Kette in der Zeichnung: Ampel, zum Schluss neu und wieder Lime.
    const color = t > CHAIN_NEW_AT ? STATUS_COLORS.ok : STATUS_COLORS[status];
    if (color !== this.lastChainColor) {
      this.lastChainColor = color;
      this.stage.style.setProperty('--chain-live', color);
    }

    const label =
      t < ROLL_START
        ? ''
        : ride.precipitation > 0
          ? $localize`Fahrt ${point.ride + 1}:ride:: ${exampleDistance(ride.km)}:km:, ${rainWords(ride.precipitation)?.ride}:ride2:`
          : $localize`Fahrt ${point.ride + 1}:ride:: ${exampleDistance(ride.km)}:km:, trocken`;
    this.write('ride', label);

    const seen = t < ROLL_START ? -1 : point.ride;
    if (seen !== this.seenTick) {
      this.ticks.forEach((tick, i) => tick.classList.toggle('is-seen', i <= seen));
      this.seenTick = seen;
    }
  }

  private fillBars(wear: number, km: number): void {
    const end = this.chainWarnKm * SCALE_END;
    this.barWear.style.setProperty('--fill', (wear / end).toFixed(4));
    for (const bar of this.barsKm) bar.style.setProperty('--fill', (km / end).toFixed(4));
  }

  /** Zieht die Lampen zum eingestellten Wetter nach. `true`, solange noch etwas läuft. */
  private runMeters(dt: number, on: boolean): boolean {
    const rows = this.multipliers();
    // Am Telefon sind die Lampen doppelt so breit, also gehen sie paarweise an.
    const step = this.phoneNow ? 2 : 1;
    let moving = false;
    this.meters.forEach((meter, i) => {
      if (runMeter(meter, on ? rows[i].fill * METER_LAMPS : 0, dt)) moving = true;
      this.lamp(meter.el, '--lit', step * Math.round(meter.level / step));
      this.lamp(meter.el, '--peak', step * Math.round(meter.peak / step));
    });
    return moving;
  }

  private showNewChain(fresh: boolean): void {
    for (const el of this.chainOld) el.hidden = fresh;
    for (const el of this.chainNew) el.hidden = !fresh;
  }

  /** Zählt die Stückliste hoch, `shown` von 0 bis 1. Die Kette steht schon auf ihrem Wert. */
  private countParts(shown: number): void {
    if (shown === this.partsShown) return;
    this.partsShown = shown;
    for (const { el, scale, count, ratio } of this.partEls) {
      const isChain = el.dataset['part'] === 'chain';
      const now = isChain ? ratio * (this.tCurrent > CHAIN_NEW_AT ? 0 : 1) : ratio * shown;
      if (count) count.textContent = formatNumber(now * 100);
      this.lamp(scale, '--lit', Math.min(PART_LAMPS, Math.round(now * PART_LAMPS)));
    }
  }

  private lamp(el: HTMLElement, name: string, count: number): void {
    const value = String(count);
    if (el.style.getPropertyValue(name) !== value) el.style.setProperty(name, value);
  }

  /** Wie im echten Zählwerk rollt eine Stelle erst weiter, wenn die rechts davon über die 9 geht. */
  private rollOdometer(km: number): void {
    let carry = smooth((km % 1) / 0.3 - 7 / 3);
    for (let i = this.digitEls.length - 1; i >= 0; i--) {
      const digit = Math.floor(km / this.odometer[i]) % 10;
      const el = this.digitEls[i];
      el.style.transform = `translateY(${(-(digit + carry)).toFixed(3)}em)`;
      el.classList.toggle('is-lead', km < this.odometer[i] && i < this.digitEls.length - 1);
      carry = digit === 9 ? carry : 0;
    }
  }

  /** `textContent` löst auch beim gleichen Wert ein Layout aus, deshalb der Vergleich. */
  private write(key: string, value: string): void {
    if (this.written[key] === value) return;
    this.written[key] = value;
    this.out[key].textContent = value;
  }

  private applyMark(div: number): void {
    const x = Math.min(div * this.stageW, this.stageW - this.markInset - 16);
    for (const mark of this.marks) mark.style.transform = `translate3d(${x.toFixed(1)}px,0,0)`;
  }

  private applyTint(temperature: number): void {
    const cold = clamp01((5 - temperature) / 15);
    const heat = clamp01((temperature - 28) / 12);
    this.tint.style.background =
      cold > 0
        ? `rgba(56, 132, 220, ${(cold * 0.2).toFixed(3)})`
        : `rgba(240, 130, 40, ${(heat * 0.17).toFixed(3)})`;
  }

  private drawRain(dt: number): void {
    const div = Number(this.stage.style.getPropertyValue('--div'));
    this.rain?.draw(dt, {
      rain: this.rainNow,
      wind: this.windNow,
      edgeX: div * this.stageW,
      edgeY: this.sceneH,
      groundY: this.groundPx + this.groundShift,
      camera: this.camera,
    });
  }

  /** Das fotografierte Rad zum selben Zeitpunkt wie die Zeichnung. */
  private drawPhoto(dt: number): boolean {
    if (!this.photo) return false;
    const t = this.tCurrent;
    const wheelDeg = this.rolledAt(t) * WHEEL_DEG_PER_T;
    const crankDeg = wheelDeg / GEAR_RATIO;
    // Ab den Reglern bleibt die Straße nass wie eingestellt, auch wenn der Regen zum Schluss aufhört.
    const rain = t >= CONTROL_WEATHER_FROM ? this.weather().precipitation : this.rainNow;
    const wetShare = (this.kmAt(t) - DRY_KM) / (SEASON_KM - DRY_KM);
    const pose: BikePose = {
      ...this.camera,
      edgeX: this.lastDiv * this.stageW,
      wheelDeg,
      crankDeg,
      chainTravel: this.chainTravel(crankDeg),
      dirt: smooth(wetShare) * (1 - smooth((t - WASH_START) / 0.6)),
      chainColor: this.lastChainColor,
      wet: clamp01(rain / WET_ROAD_MM_H),
    };
    return this.photo.draw(dt, pose);
  }

  // ── Ohne Bühne: alles liegt im normalen Fluss, Endstände sofort ──

  private renderStill(): void {
    const root = this.host.nativeElement;
    root.querySelectorAll<HTMLElement>('[data-sc-cue]').forEach((el) => {
      el.style.opacity = '1';
    });
    this.stage.style.setProperty('--div', this.phoneQuery.matches ? '1' : '0.5');
    this.stage.style.setProperty('--chain-live', STATUS_COLORS.critical);
    this.stage.dataset['chain'] = 'critical';
    this.out['wear'].textContent = this.wearAtEnd;
    this.out['extra'].textContent =
      `+${exampleDistance(this.seasonEnd.wear.drivetrain - SEASON_KM)}`;
    this.rollOdometer(SEASON_KM);
    this.out['status'].textContent = STATUS_LABELS.critical;
    const lastRide = SAMPLE_RIDES[SAMPLE_RIDES.length - 1];
    this.out['factor'].textContent =
      `×${formatNumber(rideMultiplier(lastRide, 'drivetrain').multiplier, 1, 1)}`;
    this.out['ride'].textContent =
      $localize`${SAMPLE_RIDES.length}:SAMPLE_RIDESCount: Beispielfahrten`;
    this.fillBars(this.seasonEnd.wear.drivetrain, SEASON_KM);
    this.phoneNow = this.phoneQuery.matches;
    this.runMeters(Infinity, true);
    this.ticks.forEach((tick) => tick.classList.add('is-seen'));
    this.showNewChain(false);
    this.tCurrent = 0;
    this.partsShown = -1;
    this.countParts(1);
    for (const el of this.chains) el.setAttribute('stroke-dashoffset', '0');

    const canvas = root.querySelector<HTMLCanvasElement>('[data-rain]');
    if (canvas && this.rain) {
      this.stageW = canvas.clientWidth;
      this.stageH = canvas.clientHeight;
      this.rain.resize(this.stageW, this.stageH);
      this.photo?.resize(this.stageW, this.stageH);
      this.paintStillPhoto();
      this.paintWeather(this.weather().precipitation, this.weather().windSpeed);
    }
  }

  /** Das Rad am Ende der Saison, so wie die Zahlen darunter es beschreiben. */
  private paintStillPhoto(): void {
    const stacked = this.phoneQuery.matches;
    const frame = this.frames[0];
    this.frameBox = {
      left: frame.offsetLeft,
      top: frame.offsetTop,
      width: frame.offsetWidth,
      height: frame.offsetHeight,
    };
    this.camera = {
      x: frame.offsetLeft,
      y: frame.offsetTop,
      scale: frame.offsetWidth / VIEW_W,
    };
    this.groundShift = 0;
    this.phoneNow = stacked;
    this.placeLand(0);
    this.photo?.draw(Infinity, {
      ...this.camera,
      edgeX: this.stageW * (stacked ? 1 : 0.5),
      wheelDeg: 0,
      crankDeg: 0,
      chainTravel: 0,
      dirt: 1,
      chainColor: STATUS_COLORS.critical,
      wet: stacked ? 0 : clamp01(this.weather().precipitation / WET_ROAD_MM_H),
    });
    this.applySurface();
  }

  private paintWeather(precipitation: number, wind: number): void {
    this.rain?.draw(0, {
      rain: precipitation,
      wind,
      edgeX: this.phoneQuery.matches ? this.stageW : this.stageW * 0.5,
      edgeY: this.stageH,
      groundY: this.camera.y + GROUND_Y * this.camera.scale,
      camera: this.camera,
    });
  }
}
