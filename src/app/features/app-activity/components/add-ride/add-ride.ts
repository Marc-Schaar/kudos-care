import { UnitPipe } from '../../../../shared/units/measure-pipe';
import { toMetric } from '../../../../shared/units/units';
import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { environment } from '../../../../../environments/environment';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/error-interceptor/error-interceptor';
import { Icon } from '../../../../shared/components/icon/icon';
import { Stage } from '../../../../shared/components/stage/stage';
import {
  IncomingFiles,
  isOneRide,
} from '../../../../shared/services/incoming-files/incoming-files';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import {
  RideCreated,
  StravaService,
} from '../../../../shared/services/strava-service/strava-service';
import { RideDrop } from '../ride-drop/ride-drop';

interface BikeChoice {
  id: number;
  name: string;
  retired: boolean;
}

type Tab = 'file' | 'manual';

/** Bis zu so vielen Rädern stehen alle als Platten da, darüber ein Auswahlfeld. */
const MAX_BIKE_PLATES = 4;
const MAX_FILE_BYTES = 25 * 1024 * 1024;
/** Was schiefging, steht über dem Knopf, nicht noch einmal als Hinweis am Rand. */
const OWN_MESSAGE = new HttpContext().set(SKIP_ERROR_TOAST, true);

/**
 * Eine Fahrt ohne Strava: als GPX/FIT/TCX-Datei vom Gerät oder von Hand.
 *
 * Das Rad steht sichtbar zur Wahl statt hinter einem Dropdown, weil es entscheidet, welche
 * Teile die Kilometer bekommen. Die `external_id` entsteht einmal je Seite: schickt jemand
 * dieselbe Fahrt doppelt ab, legt das Backend keine zweite an. Ein Archiv oder mehrere Dateien
 * gehen weiter an „Alte Fahrten mitbringen“.
 */
@Component({
  selector: 'app-add-ride',
  imports: [FormsModule, Icon, RideDrop, RouterLink, Stage, UnitPipe],
  templateUrl: './add-ride.html',
  styleUrl: './add-ride.css',
})
export class AddRide implements OnInit {
  readonly nav = inject(NavigationService);
  private readonly http = inject(HttpClient);
  private readonly kudos = inject(StravaService);
  private readonly incoming = inject(IncomingFiles);

  readonly user = this.kudos.user;
  readonly tab = signal<Tab>('file');
  readonly bikes = signal<BikeChoice[]>([]);
  readonly bikeId = signal<number | null>(null);
  readonly maxPlates = MAX_BIKE_PLATES;
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly duplicateId = signal<number | null>(null);
  /** Die Datei ist laut eigener Angabe keine Radfahrt. Wer es besser weiß, speichert trotzdem. */
  readonly otherSport = signal(false);
  readonly file = signal<File | null>(null);
  readonly uploadToStrava = signal(false);

  /** Upload zu Strava ist eine Wahl, wenn Strava verbunden ist. */
  readonly stravaChoice = computed(() => this.user()?.strava_connected === true);
  readonly canUpload = computed(() => this.user()?.can_upload === true);

  name = '';
  date = todayIso();
  time = '';
  /** In der eingestellten Einheit, geschickt werden Kilometer. */
  distance: number | null = null;
  duration = '';

  private readonly externalId = crypto.randomUUID();
  private readonly zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  constructor() {
    effect(() => {
      if (this.incoming.rides().length) untracked(() => this.pick(this.incoming.takeRides()));
    });
  }

  ngOnInit() {
    this.uploadToStrava.set(
      !!this.user()?.strava_connected && !!this.user()?.auto_upload_to_strava,
    );
    this.http.get<{ bikes: BikeChoice[] }>(`${environment.apiUrl}/maintenance/bikes/`).subscribe({
      next: (res) => {
        const active = res.bikes.filter((b) => !b.retired);
        this.bikes.set(active);
        if (active.length === 1) this.bikeId.set(active[0].id);
      },
      error: () => this.bikes.set([]),
    });
  }

  setTab(tab: Tab) {
    this.tab.set(tab);
    this.clearProblem();
  }

  pick(files: File[]) {
    if (!isOneRide(files)) {
      void this.incoming.offer(files);
      return;
    }
    const [file] = files;
    this.setTab('file');
    if (file.size > MAX_FILE_BYTES) {
      this.error.set($localize`Die Datei ist größer als 25 MB.`);
      this.file.set(null);
      return;
    }
    this.file.set(file);
  }

  private clearProblem() {
    this.error.set(null);
    this.duplicateId.set(null);
    this.otherSport.set(false);
  }

  /** Eine GPX-Datei kann auch eine geplante Strecke sein. Die gehört in den Radcomputer. */
  readonly maybeRoute = computed(() => /\.gpx$/i.test(this.file()?.name ?? ''));

  openAsRoute() {
    const file = this.file();
    if (file) this.incoming.offerRoute(file);
  }

  pickBike(event: Event) {
    const value = (event.target as HTMLSelectElement).value;
    this.bikeId.set(value ? Number(value) : null);
  }

  save() {
    if (this.busy()) return;
    this.clearProblem();
    if (this.tab() === 'file') this.saveFile();
    else this.saveManual();
  }

  saveAnyway() {
    if (this.busy()) return;
    this.clearProblem();
    this.saveFile(true);
  }

  private saveFile(anySport = false) {
    const file = this.file();
    if (!file) {
      this.error.set($localize`Bitte eine GPX-, FIT- oder TCX-Datei wählen.`);
      return;
    }
    const form = new FormData();
    form.append('file', file, file.name);
    form.append('source', 'file');
    form.append('external_id', this.externalId);
    form.append('timezone', this.zone);
    form.append('upload_to_strava', String(this.uploadToStrava()));
    if (anySport) form.append('any_sport', 'true');
    if (this.name.trim()) form.append('name', this.name.trim());
    if (this.bikeId() != null) form.append('bike', String(this.bikeId()));
    this.busy.set(true);
    this.kudos.importRide(form, OWN_MESSAGE).subscribe({
      next: (res) => this.done(res),
      error: (err) => this.failed(err),
    });
  }

  private saveManual() {
    const seconds = parseDuration(this.duration);
    if (!this.date || !this.time || !this.distance || seconds == null) {
      this.error.set($localize`Bitte Datum, Startzeit, Strecke und Dauer (z. B. 0:45) angeben.`);
      return;
    }
    this.busy.set(true);
    this.kudos
      .addManualRide(
        {
          name: this.name.trim(),
          start_date: `${this.date}T${this.time}`,
          elapsed_time: seconds,
          distance_km: toMetric(this.distance, 'distance'),
          bike: this.bikeId(),
          external_id: this.externalId,
          timezone: this.zone,
          upload_to_strava: this.uploadToStrava(),
        },
        OWN_MESSAGE,
      )
      .subscribe({
        next: (res) => this.done(res),
        error: (err) => this.failed(err),
      });
  }

  private done(res: RideCreated) {
    this.busy.set(false);
    this.nav.goTo(this.nav.to.activity(res.id));
  }

  private failed(err: HttpErrorResponse) {
    this.busy.set(false);
    const body = err.error as { error?: string; code?: string; ride_id?: number } | null;
    if (body?.code === 'duplicate_ride' && body.ride_id) {
      this.duplicateId.set(body.ride_id);
      this.error.set(
        $localize`Diese Fahrt ist schon da, etwa weil dein Gerät sie zu Strava geschickt hat.`,
      );
      return;
    }
    this.otherSport.set(body?.code === 'not_cycling');
    this.error.set(body?.error ?? $localize`Die Fahrt konnte nicht gespeichert werden.`);
  }
}

function todayIso(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** „1:42“ → 6120 s, „45“ → 2700 s (Minuten). `null`, wenn es nicht passt. */
export function parseDuration(value: string): number | null {
  const text = value.trim();
  const hm = /^(\d{1,3}):([0-5]\d)$/.exec(text);
  if (hm) return Number(hm[1]) * 3600 + Number(hm[2]) * 60 || null;
  if (/^\d{1,4}$/.test(text)) return Number(text) * 60 || null;
  return null;
}
