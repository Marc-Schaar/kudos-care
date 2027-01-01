import { DayPipe, clockTime } from '../../../../core/i18n/day-pipe';
import { MeasurePipe } from '../../../../shared/units/measure-pipe';
import { convert, measureRain, unitOf } from '../../../../shared/units/units';
import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  OnInit,
  signal,
  ViewChild,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { pageTitle } from '../../../../core/page-title/page-title';
import { ActivityService } from '../../services/activity-service/activity-service';
import {
  Chart,
  ChartOptions,
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Tooltip,
} from 'chart.js';
import { ActivityDetailModel } from '../../models/activity-detail-model';
import { WearImpactResponse } from '../../models/wear-impact';
import { WeatherTimeline } from '../../models/weather-timeline';
import { Map } from '../map/map';
import { Icon } from '../../../../shared/components/icon/icon';
import {
  averageSpeed,
  formatDuration,
  mean,
  weatherSentence,
  WET_MM_PER_HOUR,
} from '../../models/ride-insights';
import {
  hasProfileData,
  profileSegments,
  RAIN_SCALE_FLOOR_MM,
  verdictSentence,
  windVerdict,
} from '../../models/wind-profile';
import { WindProfile } from '../wind-profile/wind-profile';
import { WearImpact } from '../wear-impact/wear-impact';
import { WearTrace } from '../wear-trace/wear-trace';
import { AeroCard } from '../aero-card/aero-card';
import { DecimalPipe } from '@angular/common';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { StravaService } from '../../../../shared/services/strava-service/strava-service';
import {
  LoadError,
  LoadFailure,
  loadFailure,
} from '../../../../shared/components/load-error/load-error';
import { Stage, StageScene } from '../../../../shared/components/stage/stage';
import { RideEditSheet } from '../ride-edit-sheet/ride-edit-sheet';

Chart.register(LineController, LineElement, PointElement, LinearScale, CategoryScale, Tooltip);

type MapMode = 'wind' | 'rain';

const SOURCE_TEXT: Record<string, string> = {
  strava: $localize`von Strava`,
  recorder: $localize`mit dem Radcomputer aufgezeichnet`,
  file: $localize`aus einer Datei importiert`,
  manual: $localize`von Hand eingetragen`,
};

/** Warum statt der Zahlen zum Verschleiß etwas anderes dasteht. */
type WearProblem = 'pro' | 'no_parts' | 'failed';

@Component({
  selector: 'app-activity-detail',
  imports: [
    DayPipe,
    RideEditSheet,
    LoadError,
    Map,
    WindProfile,
    WearImpact,
    WearTrace,
    AeroCard,
    DecimalPipe,
    Icon,
    RouterLink,
    Stage,
    MeasurePipe,
  ],
  templateUrl: './activity-detail.html',
  styleUrl: './activity-detail.css',
})
export class ActivityDetail implements OnInit {
  protected readonly failureTitle = {
    missing: $localize`Diese Fahrt gibt es nicht.`,
    error: $localize`Die Fahrt ließ sich nicht laden.`,
  };

  readonly nav = inject(NavigationService);
  private route = inject(ActivatedRoute);
  private injector = inject(Injector);
  public activityService = inject(ActivityService);

  @ViewChild('climateChart') climateChartRef?: ElementRef;

  public loading = signal(false);
  public error = signal<LoadFailure | null>(null);
  public mapMode = signal<MapMode>('wind');
  /** Abschnitt, auf den gerade gezeigt wird, geteilt zwischen Karte und Windprofil. */
  public activeSegment = signal<number | null>(null);

  /**
   * Bezugsgrößen der relativen Farbskala. Bewusst aus den Karten-Abschnitten und
   * nicht aus den Stundenwerten abgeleitet: die Karte zeigt die feinere Auflösung,
   * und Chart, Karte und Legende müssen dieselbe Skala benutzen.
   */
  public windSegments = computed(() => this.activityService.activityData()?.wind_segments ?? null);

  public windSource = computed(() => this.windSegments()?.wind_source ?? 'none');

  private rideKm = computed(() => this.activityService.activityData()?.distance_km ?? null);

  private profileRows = computed(() => profileSegments(this.windSegments(), this.rideKm()));

  public hasProfile = computed(() => hasProfileData(this.profileRows(), this.mapMode()));

  /**
   * Wie viel der Strecke gegen den Wind ging, für die Wetterzeile. Nur bei abschnittsgenauen Daten: die grobe
   * Start-Ziel-Schätzung kennt nur eine Richtung und würde "42 von 42 km" behaupten.
   */
  private verdict = computed(() => {
    if (this.windSource() !== 'stream') return null;
    const verdict = windVerdict(this.profileRows());
    return verdict ? verdictSentence(verdict) : null;
  });

  public maxAbsHeadwind = computed(() =>
    (this.windSegments()?.features ?? []).reduce(
      (max, f) => Math.max(max, Math.abs(f.properties.headwind ?? 0)),
      0,
    ),
  );

  public maxPrecipitation = computed(() =>
    (this.windSegments()?.features ?? []).reduce(
      (max, f) => Math.max(max, f.properties.precipitation ?? 0),
      RAIN_SCALE_FLOOR_MM,
    ),
  );

  private precipitation = computed(() => {
    const data = this.activityService.activityData();
    return data?.ride_precipitation ?? mean(data?.weather_timeline?.precipitation);
  });

  public wet = computed(() => (this.precipitation() ?? 0) >= WET_MM_PER_HOUR);

  /** Auf der Rolle steht das Rad in der Werkstatt. Solange die Fahrt lädt, ist es dunkel. */
  public scene = computed<StageScene | null>(() => {
    const data = this.activityService.activityData();
    if (!data) return null;
    return data.indoor ? 'room' : 'road';
  });

  /** Das Wetter in einem Satz; `null` auf der Rolle und ohne Wetterdaten. */
  public weather = computed(() => {
    const data = this.activityService.activityData();
    if (!data || data.indoor) return null;
    return weatherSentence({
      precipitation: this.precipitation(),
      temperature: mean(data.weather_timeline?.temperature_2m),
      windSentence: this.verdict(),
      avgHeadwind: data.weather_timeline?.avg_headwind,
    });
  });

  public speed = computed(() => {
    const data = this.activityService.activityData();
    return averageSpeed(data?.distance_km, data?.moving_time, data?.elapsed_time);
  });

  /** Gesamtdauer, wenn sie mindestens eine Minute über der Fahrzeit liegt. */
  public withPauses = computed(() => {
    const data = this.activityService.activityData();
    const { moving_time: moving, elapsed_time: elapsed } = data ?? {};
    return moving && elapsed && elapsed - moving >= 60 ? elapsed : null;
  });

  private activityId: number | null = null;
  /** Für Karten, die selbst laden (Aerodynamik). */
  public readonly rideId = signal<number | null>(null);
  public wearImpact = signal<WearImpactResponse | null>(null);
  public wearImpactLoading = signal(false);
  public wearProblem = signal<WearProblem | null>(null);
  /** Alle Bereiche und der Verlauf, eingeklappt bis jemand danach fragt. */
  public allParts = signal(false);

  /** Kudo schreibt gerade bzw. ist an dieser Fahrt gescheitert. Die Zahlen bleiben stehen. */
  public explaining = signal(false);
  public explainFailed = signal(false);

  public editing = signal(false);

  private climateChart: Chart | undefined;

  private readonly muted = getComputedStyle(document.documentElement)
    .getPropertyValue('--muted')
    .trim();
  private readonly border = getComputedStyle(document.documentElement)
    .getPropertyValue('--border')
    .trim();
  private readonly text = getComputedStyle(document.documentElement)
    .getPropertyValue('--text')
    .trim();
  private readonly surface2 = getComputedStyle(document.documentElement)
    .getPropertyValue('--surface2')
    .trim();

  constructor() {
    pageTitle(() => this.activityService.activityData()?.name);
  }

  ngOnInit(): void {
    Chart.defaults.font.family = "'DM Mono', monospace";
    Chart.defaults.font.size = 11;
    Chart.defaults.color = this.muted;
    Chart.defaults.borderColor = this.border;

    this.route.params.subscribe((params) => {
      const id = +params['id'];
      this.activityId = id;
      this.rideId.set(id);
      this.error.set(null);
      // Der Dienst hält die zuletzt geöffnete Fahrt: lädt diese nicht, stünde sonst die alte da.
      this.activityService.activityData.set(null);
      this.allParts.set(false);
      this.editing.set(false);
      this.activeSegment.set(null);
      this.getActivityDetail(id);
      this.loadWearNumbers(id);
    });
  }

  // ── Herkunft, Upload zu Strava, Bearbeiten ──────────────────────────────────
  private readonly kudos = inject(StravaService);
  public uploadBusy = signal(false);

  public sourceText(source: string | undefined): string {
    return SOURCE_TEXT[source ?? 'strava'] ?? $localize`von Strava`;
  }

  /** Stravas API Policy §5.3: keine KI auf Strava-Daten, auch nicht mit Einwilligung. */
  public readonly stravaNoAi = $localize`Für Fahrten aus Strava schreibt Kudo keine Texte: Stravas Regeln erlauben keine KI auf Strava-Daten. Die Zahlen rechnet die App selbst, die bleiben.`;

  /** Stravas API Policy §4.4: Daten von Garmin-Geräten als solche kennzeichnen. */
  public garminDevice(data: ActivityDetailModel): string | null {
    const device = data.device_name?.trim();
    return device && /^garmin\b/i.test(device) ? device : null;
  }

  /** Name, Rad oder Rolle geändert: Kennzahlen, Wetter und Verschleiß können andere sein. */
  public onEdited() {
    this.editing.set(false);
    this.reload();
  }

  public onDeleted() {
    this.editing.set(false);
    this.nav.goTo(this.nav.to.activities());
  }

  public showsUpload(data: ActivityDetailModel): boolean {
    return ['pending', 'processing', 'failed'].includes(data.strava_upload?.status ?? '');
  }

  public retryUpload() {
    if (this.activityId == null) return;
    const id = this.activityId;
    this.uploadBusy.set(true);
    this.kudos.retryStravaUpload(id).subscribe({
      next: () => {
        this.uploadBusy.set(false);
        this.activityService.activityData.update((d) =>
          d ? { ...d, strava_upload: { status: 'pending' } } : d,
        );
      },
      error: () => this.uploadBusy.set(false),
    });
  }

  /** Kudos Text zur Fahrt und ihrem Verschleiß; die Zahlen darüber stehen schon. */
  public explain(refresh = false) {
    const id = this.activityId;
    if (id == null || this.explaining()) return;
    this.explaining.set(true);
    this.explainFailed.set(false);
    this.activityService.getWearImpact(id, refresh).subscribe({
      next: (res) => {
        if (this.activityId !== id) return;
        this.explaining.set(false);
        this.wearImpact.set(res);
      },
      error: () => {
        if (this.activityId !== id) return;
        this.explaining.set(false);
        this.explainFailed.set(true);
      },
    });
  }

  /** Die Zahlen laden von selbst. Fehlen sie, steht der Grund da und was man tun kann. */
  public loadWearNumbers(id = this.activityId) {
    if (id == null) return;
    this.wearImpact.set(null);
    this.wearProblem.set(null);
    this.explaining.set(false);
    this.explainFailed.set(false);
    this.wearImpactLoading.set(true);
    this.activityService.getWearNumbers(id).subscribe({
      next: (res) => {
        if (this.activityId !== id) return;
        this.wearImpactLoading.set(false);
        this.wearImpact.set(res);
      },
      error: (err) => {
        if (this.activityId !== id) return;
        this.wearImpactLoading.set(false);
        const code = err?.error?.code;
        this.wearProblem.set(
          code === 'pro_required' ? 'pro' : code === 'no_data' ? 'no_parts' : 'failed',
        );
      },
    });
  }

  public reload() {
    if (this.activityId == null) return;
    this.getActivityDetail(this.activityId);
    this.loadWearNumbers(this.activityId);
  }

  getActivityDetail(id: number) {
    this.loading.set(true);
    this.activityService.getActivityDetail(id).subscribe({
      next: (data: ActivityDetailModel) => {
        this.loading.set(false);
        this.error.set(null);
        afterNextRender(() => this.renderCharts(data.weather_timeline), {
          injector: this.injector,
        });
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(loadFailure(err));
      },
    });
  }

  private renderCharts(weatherData: Partial<WeatherTimeline>) {
    if (!weatherData.time?.length || !this.climateChartRef) return;
    this.renderTemperatureChart(weatherData);
  }

  private timeLabels(times: string[] | undefined): string[] {
    return (times ?? []).map((t) => clockTime(t));
  }

  public setMapMode(mode: MapMode) {
    this.mapMode.set(mode);
  }

  /**
   * Nur noch die Temperatur über die Zeit. Gegenwind und Regen zeigt das Windprofil über die
   * Distanz, aus denselben Abschnitten wie die Karte; ein zweites Diagramm über Stunden
   * erzählte dasselbe in einer anderen Achse und lief optisch auseinander.
   */
  private renderTemperatureChart(weatherData: Partial<WeatherTimeline>) {
    this.climateChart?.destroy();
    this.climateChart = new Chart(this.climateChartRef!.nativeElement, {
      type: 'line',
      data: {
        labels: this.timeLabels(weatherData.time),
        datasets: [
          {
            label: $localize`Temperatur (${unitOf('temperature')}:unitOf:)`,
            data: (weatherData.temperature_2m ?? []).map((t) => convert(t, 'temperature')),
            borderColor: this.text,
            backgroundColor: this.text,
            borderWidth: 2,
            pointRadius: 0,
            tension: 0.2,
          },
        ],
      },
      options: this.chartOptions(),
    });
  }

  /** Dünne Linie, waagerechtes Raster im Hintergrund, Fadenkreuz mit Tooltip über die volle Höhe. */
  private chartOptions(): ChartOptions<'line'> {
    return {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      animation: matchMedia('(prefers-reduced-motion: reduce)').matches ? false : { duration: 240 },
      scales: {
        x: {
          grid: { display: false },
          border: { color: this.border },
          ticks: { color: this.muted, maxTicksLimit: 6 },
        },
        y: {
          grid: { color: this.border },
          border: { display: false },
          ticks: { color: this.muted, maxTicksLimit: 5, callback: (value) => `${value} °` },
        },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: this.surface2,
          titleColor: this.text,
          bodyColor: this.text,
          borderColor: this.border,
          borderWidth: 1,
          cornerRadius: 4,
          padding: 8,
          displayColors: false,
        },
      },
    };
  }

  public allPartsLabel(count: number): string {
    return count === 1
      ? $localize`Das eine Teil im Einzelnen`
      : $localize`Alle ${count}:count: Teile`;
  }

  public formatDuration = formatDuration;
  protected readonly measureRain = measureRain;
}
