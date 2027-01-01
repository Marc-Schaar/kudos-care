import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { AssembliesResponse } from '../../app-maintenance/models/maintenance.models';
import { BikeService } from '../../app-maintenance/services/bike-service/bike-service';
import { garageDue, needsAttention, sortByUrgency } from '../../app-maintenance/shared/utils/utils';
import { store } from './storage';

/** Der letzte Stand je Gerät: im Fahrradkeller ist selten Netz. */
const KEY = 'radcomputer.bikeCheck.v1';

/** Eine fällige Sache am Rad, knapp genug für den Gerätespeicher. */
export interface BikeNeed {
  title: string;
  /** „398 km drüber“, leer ohne Grenze. */
  remaining: string;
  overdue: boolean;
}

/** Stand eines Rads: die fälligen Dinge und wie viele Teile überhaupt beobachtet werden. */
export interface BikeState {
  needs: BikeNeed[];
  /** Teile und Pflegen mit bekanntem Zustand. */
  tracked: number;
  /** Teile und Pflegen insgesamt. */
  total: number;
}

interface SavedCheck extends BikeState {
  bikeId: number;
  /** Wann der Server das gesagt hat (ms). */
  at: number;
}

/** Aus der Antwort der Werkstatt nur das, was die Startseite sagt. */
export function bikeState(garage: AssembliesResponse): BikeState {
  const due = garageDue(garage);
  return {
    needs: sortByUrgency(due.filter(needsAttention), 0).map((item) => ({
      title: item.title,
      remaining: item.remaining,
      overdue: item.status === 'critical',
    })),
    tracked: due.filter((item) => item.status !== 'unknown').length,
    total: due.length,
  };
}

/**
 * Was am gewählten Rad ansteht, vor dem Losfahren. Dieselbe Quelle wie die Tafel der Werkstatt
 * (`assemblies/`), damit Lenker und App nie Verschiedenes sagen. Ohne Netz gilt der letzte
 * bekannte Stand, dann mit Datum.
 */
@Injectable({ providedIn: 'root' })
export class BikeCheck {
  private readonly garage = inject(BikeService);
  private readonly saved = signal(store.get<SavedCheck>(KEY));
  private readonly bikeId = signal<number | null>(null);
  private readonly failed = signal(false);

  /** Der Stand des geladenen Rads, `null` solange keiner bekannt ist. */
  readonly state = computed<BikeState | null>(() => {
    const saved = this.saved();
    return saved && saved.bikeId === this.bikeId() ? saved : null;
  });
  /** Gesetzt, wenn der Server nicht zu erreichen war und ein älterer Stand dasteht. */
  readonly staleSince = computed(() =>
    this.failed() && this.state() ? (this.saved()?.at ?? null) : null,
  );
  /** Nichts geladen und nichts gemerkt. */
  readonly unknown = computed(() => this.failed() && !this.state());

  async load(bikeId: number): Promise<void> {
    this.bikeId.set(bikeId);
    this.failed.set(false);
    try {
      const garage = await firstValueFrom(this.garage.fetchAssemblies(bikeId));
      // Inzwischen ein anderes Rad gewählt: dessen Antwort kommt noch.
      if (this.bikeId() !== bikeId) return;
      const check: SavedCheck = { bikeId, at: Date.now(), ...bikeState(garage) };
      this.saved.set(check);
      store.set(KEY, check);
    } catch {
      if (this.bikeId() === bikeId) this.failed.set(true);
    }
  }
}
