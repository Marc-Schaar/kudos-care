import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/error-interceptor/error-interceptor';
import { StravaService } from '../../../shared/services/strava-service/strava-service';
import { syncWithAccount } from '../core/account-sync';
import { store } from '../core/storage';

const KEY = 'radcomputer.workouts.v1';
/** Grenze des Backends (`MAX_WORKOUT_CHARS`). */
const MAX_CHARS = 100_000;

/** Eine Trainingsdatei, wie sie geladen wurde. `id` fehlt, bis das Konto sie hat. */
export interface SavedWorkout {
  id: number | null;
  name: string;
  file_name: string;
  content: string;
}

/**
 * Einmal geladene Trainings, zuletzt benutzte zuerst. Sie liegen im Konto
 * (`/api/radcomputer/workouts/`) und als Kopie auf dem Gerät, damit das Training im Keller
 * auch ohne Netz startet. Ohne Netz Geladenes wandert beim nächsten Öffnen ins Konto.
 */
@Injectable({ providedIn: 'root' })
export class WorkoutLibrary {
  private readonly http = inject(HttpClient);
  private readonly kudos = inject(StravaService);
  private readonly url = `${environment.apiUrl}/radcomputer/workouts/`;
  private readonly context = new HttpContext().set(SKIP_ERROR_TOAST, true);

  readonly list = signal<SavedWorkout[]>(store.get<SavedWorkout[]>(KEY) ?? []);

  constructor() {
    // Ohne Konto bleibt die Liste auf dem Gerät; mit der Anmeldung holt `load` das Hochladen nach.
    syncWithAccount(() => void this.load());
  }

  /** Merkt sich eine Datei; dieselbe Datei wird ersetzt und rückt nach oben. */
  async remember(fileName: string, name: string, content: string): Promise<void> {
    if (content.length > MAX_CHARS) return;
    const entry: SavedWorkout = {
      id: null,
      name: name.slice(0, 120),
      file_name: fileName.slice(-160),
      content,
    };
    this.put(entry);
    if (this.kudos.signedOut()) return;
    try {
      this.put(await this.post(entry));
    } catch {
      // Bleibt ohne Id auf dem Gerät; `load` holt das Hochladen nach.
    }
  }

  async remove(entry: SavedWorkout): Promise<boolean> {
    try {
      if (entry.id != null)
        await firstValueFrom(
          this.http.delete(`${this.url}${entry.id}/`, { context: this.context }),
        );
      this.update(this.list().filter((w) => w.file_name !== entry.file_name));
      return true;
    } catch {
      return false;
    }
  }

  private async load(): Promise<void> {
    try {
      const stored = await firstValueFrom(
        this.http.get<SavedWorkout[]>(this.url, { context: this.context }),
      );
      const pending = this.list().filter((w) => w.id == null);
      const names = new Set(pending.map((w) => w.file_name));
      this.update([...pending, ...stored.filter((w) => !names.has(w.file_name))]);
      for (const entry of pending) {
        const saved = await this.post(entry);
        this.update(this.list().map((w) => (w.file_name === saved.file_name ? saved : w)));
      }
    } catch {
      // Offline: die Kopie auf dem Gerät reicht.
    }
  }

  private put(entry: SavedWorkout): void {
    this.update([entry, ...this.list().filter((w) => w.file_name !== entry.file_name)]);
  }

  private update(list: SavedWorkout[]): void {
    this.list.set(list);
    store.set(KEY, list);
  }

  private post(entry: SavedWorkout): Promise<SavedWorkout> {
    const { name, file_name, content } = entry;
    return firstValueFrom(
      this.http.post<SavedWorkout>(
        this.url,
        { name, file_name, content },
        { context: this.context },
      ),
    );
  }
}
