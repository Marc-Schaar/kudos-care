import {
  afterRenderEffect,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { DayPipe } from '../../../../core/i18n/day-pipe';
import { Icon } from '../../../../shared/components/icon/icon';
import { Stage } from '../../../../shared/components/stage/stage';
import { IncomingFiles } from '../../../../shared/services/incoming-files/incoming-files';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { StravaService } from '../../../../shared/services/strava-service/strava-service';
import { CountPipe, MeasurePipe } from '../../../../shared/units/measure-pipe';
import { canUnpack } from '../../../../shared/utils/read-zip';
import {
  BIKE_TYPE_LABELS,
  BikeType,
  defaultBrakes,
} from '../../../app-maintenance/models/maintenance.models';
import { BikeService } from '../../../app-maintenance/services/bike-service/bike-service';
import { baseName } from '../../models/archive-notes';
import { FoundRide, RideArchive } from '../../services/ride-archive/ride-archive';
import { RideDrop } from '../ride-drop/ride-drop';
import { RideYears } from '../ride-years/ride-years';

/** Auf welches Rad: ein vorhandenes, keins, oder eins, das dabei angelegt wird. Leer: noch offen. */
interface BikeChoice {
  bike: number | 'none' | 'new' | '';
  name: string;
  type: BikeType;
}

interface GearGroup {
  /** Name des Rads laut Archiv, leer = ohne Angabe. */
  gear: string;
  rides: number;
  km: number;
}

/**
 * Alte Fahrten mitbringen. Vier Schritte auf einer Seite: Dateien wählen, ansehen, was darin ist,
 * hochladen, fertig. Das Bild der Jahre bleibt dabei stehen und füllt sich (`ride-years`).
 */
@Component({
  selector: 'app-bring-rides',
  imports: [
    CountPipe,
    DayPipe,
    FormsModule,
    Icon,
    MeasurePipe,
    RideDrop,
    RideYears,
    RouterLink,
    Stage,
  ],
  templateUrl: './bring-rides.html',
  styleUrl: './bring-rides.css',
})
export class BringRides {
  readonly nav = inject(NavigationService);
  readonly archive = inject(RideArchive);
  private readonly bikeService = inject(BikeService);
  private readonly kudos = inject(StravaService);

  readonly canUnpack = canUnpack();
  readonly types = Object.entries(BIKE_TYPE_LABELS) as [BikeType, string][];
  readonly baseName = baseName;

  /** Erst wenn die Räder da sind, lässt sich etwas Sinnvolles vorschlagen. */
  readonly bikesLoaded = signal(false);
  readonly preparing = signal(false);
  readonly error = signal<string | null>(null);
  private readonly chosen = signal<Record<string, BikeChoice>>({});

  /** Aktive zuerst; auf stillgelegten Rädern wurde früher auch gefahren. */
  readonly bikes = computed(() =>
    [...this.bikeService.bikes()].sort((a, b) => Number(a.retired) - Number(b.retired)),
  );

  readonly pictured = computed(() =>
    this.archive.rides().map((ride) => {
      const state = this.archive.stateOf(ride);
      return { start: ride.start, km: ride.km, here: state === 'here' || state === 'brought' };
    }),
  );
  readonly since = computed(() => this.archive.rides()[0]?.start ?? null);
  readonly toBring = computed(() => this.archive.missing().length);
  readonly withWeather = computed(() => this.kudos.user()?.weather_consent === true);

  /** Räder laut Archiv, das meistgefahrene zuerst. */
  readonly groups = computed<GearGroup[]>(() => {
    const groups = new Map<string, GearGroup>();
    for (const ride of this.archive.missing()) {
      const group = groups.get(ride.gear) ?? { gear: ride.gear, rides: 0, km: 0 };
      group.rides++;
      group.km += ride.km;
      groups.set(ride.gear, group);
    }
    return [...groups.values()].sort((a, b) => b.km - a.km);
  });

  readonly refused = computed(() => {
    const why = this.archive.refused();
    return this.archive
      .rides()
      .filter((ride) => why.has(ride.id))
      .map((ride) => ({ file: baseName(ride.file), why: why.get(ride.id)! }));
  });

  /** Das Rad mit den meisten mitgebrachten Kilometern: dort geht es danach weiter. */
  readonly mainBike = signal<number | null>(null);

  private readonly headline = viewChild<ElementRef<HTMLElement>>('headline');

  constructor() {
    this.archive.watched.set(true);
    inject(DestroyRef).onDestroy(() => this.archive.watched.set(false));
    if (this.archive.phase() === 'done') this.archive.reset();

    this.bikeService.fetchBikes().subscribe({
      next: () => this.bikesLoaded.set(true),
      error: () => this.bikesLoaded.set(true),
    });
    const incoming = inject(IncomingFiles);
    effect(() => {
      // Was gerade läuft, geht vor.
      if (!incoming.rides().length || this.archive.phase() === 'bringing') return;
      untracked(() => this.open(incoming.takeRides()));
    });

    // Mit jedem Schritt verschwindet der Knopf, der ihn ausgelöst hat. Die Tastatur stünde sonst
    // wieder am Anfang der Seite, und am Telefon bliebe das Bild oben außer Sicht.
    let last = this.archive.phase();
    afterRenderEffect(() => {
      const phase = this.archive.phase();
      const element = this.headline()?.nativeElement;
      if (phase === last) return;
      last = phase;
      const active = element?.ownerDocument.activeElement;
      if (!active || active.tagName === 'BODY') element?.focus();
    });
  }

  open(files: File[]) {
    this.chosen.set({});
    this.error.set(null);
    void this.archive.open(files);
  }

  choice(group: GearGroup): BikeChoice {
    return this.chosen()[group.gear] ?? this.proposal(group);
  }

  choose(group: GearGroup, change: Partial<BikeChoice>) {
    this.error.set(null);
    this.chosen.update((all) => ({
      ...all,
      [group.gear]: { ...this.choice(group), ...change },
    }));
  }

  async start() {
    if (this.preparing()) return;
    const choices = this.groups().map((group) => ({ group, choice: this.choice(group) }));
    if (choices.some(({ choice }) => choice.bike === '')) {
      this.error.set($localize`Wähl zuerst ein Rad, oder „Kein Rad“.`);
      return;
    }
    if (choices.some(({ choice }) => choice.bike === 'new' && !choice.name.trim())) {
      this.error.set($localize`Gib dem neuen Rad einen Namen.`);
      return;
    }
    this.preparing.set(true);
    try {
      const bikeOf = new Map<string, number | null>();
      for (const { group, choice } of choices) {
        bikeOf.set(group.gear, await this.bikeFor(choice));
        // Scheitert danach etwas, soll ein zweiter Versuch es nicht noch einmal anlegen.
        const id = bikeOf.get(group.gear);
        if (choice.bike === 'new' && id != null) this.choose(group, { bike: id });
      }
      this.mainBike.set(choices.map(({ group }) => bikeOf.get(group.gear)).find(Boolean) ?? null);
      void this.archive.bring((ride: FoundRide) => bikeOf.get(ride.gear) ?? null);
    } catch {
      this.error.set($localize`Das Rad ließ sich nicht anlegen. Versuch es noch einmal.`);
    } finally {
      this.preparing.set(false);
    }
  }

  resume() {
    void this.start();
  }

  private async bikeFor(choice: BikeChoice): Promise<number | null> {
    if (choice.bike === 'none' || choice.bike === '') return null;
    if (choice.bike !== 'new') return choice.bike;
    const { front, rear } = defaultBrakes(choice.type);
    const bike = await firstValueFrom(
      this.bikeService.createBike({
        name: choice.name.trim(),
        bike_type: choice.type,
        front_brake: front,
        rear_brake: rear,
      }),
    );
    await firstValueFrom(this.bikeService.fetchBikes());
    return bike.id;
  }

  /**
   * Nennt das Archiv ein Rad, ist es das mit demselben Namen, sonst ein neues. Nennt es keins,
   * kommt nur das einzige Rad infrage. Bei mehreren wäre jede Wahl geraten, und „Kein Rad“ wäre
   * es auch: hinterher ließe sich das nur Fahrt für Fahrt ändern.
   */
  private proposal({ gear }: GearGroup): BikeChoice {
    const bikes = this.bikes();
    const active = bikes.filter((bike) => !bike.retired);
    const same = gear ? bikes.find((bike) => sameName(bike.name, gear)) : undefined;
    const only = !gear && active.length === 1 ? active[0] : undefined;
    const unknown = gear || bikes.length === 0 ? 'new' : '';
    return {
      bike: same?.id ?? only?.id ?? unknown,
      name: gear,
      type: this.types.find(([, label]) => normal(gear).includes(normal(label)))?.[0] ?? 'road',
    };
  }
}

const normal = (name: string) => name.trim().toLowerCase();

/** „Grail“ und „Canyon Grail“ sind dasselbe Rad. */
const sameName = (a: string, b: string) =>
  normal(a).includes(normal(b)) || normal(b).includes(normal(a));
