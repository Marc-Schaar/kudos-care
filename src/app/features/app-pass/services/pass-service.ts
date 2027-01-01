import { HttpClient, HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/error-interceptor/error-interceptor';
import { ClaimedBike, OwnPass, OwnPassPatch, PublicPass } from '../models/pass.models';

/** Fehler zeigen die Seiten selbst, dort gehört der Satz hin. */
const quiet = () => ({ context: new HttpContext().set(SKIP_ERROR_TOAST, true) });

@Injectable({ providedIn: 'root' })
export class PassService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  /** Der Pass, wie ihn jeder mit dem Link sieht. Ohne Anmeldung. */
  read(token: string): Observable<PublicPass> {
    return this.http.get<PublicPass>(`${this.api}/pass/${encodeURIComponent(token)}/`, quiet());
  }

  /** Das Rad samt Geschichte ins eigene Konto übernehmen. */
  claim(token: string, secret: string): Observable<ClaimedBike> {
    return this.http.post<ClaimedBike>(
      `${this.api}/pass/${encodeURIComponent(token)}/claim/`,
      { secret },
      quiet(),
    );
  }

  own(bikeId: number): Observable<OwnPass> {
    return this.http.get<OwnPass>(this.url(bikeId), quiet());
  }

  change(bikeId: number, patch: OwnPassPatch): Observable<OwnPass> {
    return this.http.patch<OwnPass>(this.url(bikeId), patch, quiet());
  }

  publish(bikeId: number): Observable<OwnPass> {
    return this.http.post<OwnPass>(this.url(bikeId, 'link/'), {}, quiet());
  }

  withdraw(bikeId: number): Observable<OwnPass> {
    return this.http.delete<OwnPass>(this.url(bikeId, 'link/'), quiet());
  }

  /** Zur Übergabe öffnen: ab jetzt kann übernehmen, wer den Link mit dem Geheimnis hat. */
  openHandover(bikeId: number): Observable<OwnPass> {
    return this.http.post<OwnPass>(this.url(bikeId, 'handover/'), {}, quiet());
  }

  closeHandover(bikeId: number): Observable<OwnPass> {
    return this.http.delete<OwnPass>(this.url(bikeId, 'handover/'), quiet());
  }

  private url(bikeId: number, tail = ''): string {
    return `${this.api}/maintenance/bikes/${bikeId}/pass/${tail}`;
  }
}
