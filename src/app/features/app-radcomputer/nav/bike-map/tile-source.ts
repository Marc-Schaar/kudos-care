import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';

import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/error-interceptor/error-interceptor';
import { TileId, tileKey } from './tile-grid';

/**
 * Die Kartendaten von OpenFreeMap: dieselben OpenStreetMap-Daten wie in der Fahrtkarte der App,
 * aber als Linien und Flächen statt als Bild. Anders als die Bilddienste erlaubt OpenFreeMap das
 * Mitnehmen ausdrücklich, je Ausschnitt bis 3.000 Kacheln und 50 MB mit höchstens vier Anfragen
 * zugleich (openfreemap.org/tos, Stand Dezember 2026). `map-packs.ts` hält sich daran.
 */
const TILES_URL = 'https://tiles.openfreemap.org/planet/latest';
export const BIKE_MAP_ATTRIBUTION = 'OpenFreeMap · © OpenMapTiles · © OpenStreetMap';

const PATIENCE_MS = 20_000;

@Injectable({ providedIn: 'root' })
export class TileSource {
  private readonly http = inject(HttpClient);

  /** Wirft ohne Netz. Eine Kachel, die es nicht gibt, ist leer. */
  async load(id: TileId): Promise<ArrayBuffer> {
    try {
      return await firstValueFrom(
        this.http
          .get(`${TILES_URL}/${tileKey(id)}.pbf`, {
            responseType: 'arraybuffer',
            context: new HttpContext().set(SKIP_ERROR_TOAST, true),
          })
          .pipe(timeout(PATIENCE_MS)),
      );
    } catch (err) {
      if (err instanceof HttpErrorResponse && (err.status === 404 || err.status === 204)) {
        return new ArrayBuffer(0);
      }
      throw err;
    }
  }
}
