import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { map, switchMap } from 'rxjs';
import { environment } from './../../../../../environments/environment';
import { StravaService } from '../../../../shared/services/strava-service/strava-service';
import { Skeleton } from '../../../../shared/components/skeleton/skeleton';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';

import { WEATHER_CONSENT_STATE } from '../login/login';
import { RADCOMPUTER_GRANT_STATE } from '../../../app-radcomputer/core/paths';

@Component({
  selector: 'app-strava-callback',
  imports: [Skeleton],
  templateUrl: './strava-callback.html',
  styleUrl: './strava-callback.css',
})
export class StravaCallback {
  readonly nav = inject(NavigationService);
  private route = inject(ActivatedRoute);
  private http = inject(HttpClient);
  private stravaService = inject(StravaService);
  private baseUrl = environment.apiUrl;

  status = signal<'loading' | 'success' | 'error'>('loading');
  /** Strava an ein bestehendes Konto gehängt statt damit angemeldet. */
  connected = signal(false);
  private backToRadcomputer = false;
  private backToAccount = false;
  error = false;
  errorMessage = '';

  ngOnInit() {
    this.route.queryParams.subscribe((params) => {
      const code = params['code'];
      const error = params['error'];
      const scope = params['scope'];
      const weatherConsent = params['state'] === WEATHER_CONSENT_STATE;
      // Zurück aus „Upload freischalten“ im Radcomputer bzw. aus dem Konto: danach wieder dorthin.
      this.backToRadcomputer = params['state'] === RADCOMPUTER_GRANT_STATE;
      this.backToAccount = params['state'] === 'account';

      if (error) {
        this.status.set('error');
        this.errorMessage = 'Der Zugriff wurde von dir abgelehnt.';
        return;
      }

      if (!code) {
        this.status.set('error');
        this.errorMessage = 'Kein Autorisierungs-Code in der URL gefunden.';
        return;
      }

      // Wer schon angemeldet ist (per E-Mail oder Strava), verbindet Strava mit diesem
      // Konto. Sonst ist es die Anmeldung mit Strava.
      this.stravaService.fetchUser().subscribe({
        next: () => this.connect(code, scope),
        error: () => this.exchangeCodeWithBackend(code, scope, weatherConsent),
      });
    });
  }

  private connect(code: string, scope?: string) {
    this.stravaService.connectStrava(code, scope).subscribe({
      next: () => {
        this.connected.set(true);
        this.status.set('success');
        const target = this.backToRadcomputer ? this.nav.to.radcomputer() : this.nav.to.account();
        setTimeout(() => this.nav.goTo(target), 1500);
      },
      error: (err) => this.showError(err),
    });
  }

  exchangeCodeWithBackend(code: string, scope?: string, weatherConsent = false) {
    const backendUrl = `${this.baseUrl}/strava/auth/`;

    this.http
      .post<any>(backendUrl, { code: code, scope: scope, weather_consent: weatherConsent })
      .pipe(
        // Erst den echten Stand laden (E-Mail, Einwilligungen, Upload-Recht), dann weiter.
        switchMap((res) =>
          this.stravaService.setLoggedInUser(res?.athlete?.firstname ?? '').pipe(map(() => res)),
        ),
      )
      .subscribe({
        next: () => {
          this.status.set('success');
          const fallback = this.backToRadcomputer
            ? this.nav.to.radcomputer()
            : this.backToAccount
              ? this.nav.to.account()
              : this.nav.to.dashboard();
          // Radcomputer-Freigabe hat Vorrang vor einem gemerkten Ziel aus einer Mail.
          setTimeout(
            () =>
              this.backToRadcomputer ? this.nav.goTo(fallback) : this.nav.goToAfterLogin(fallback),
            2000,
          );
        },
        error: (err) => this.showError(err),
      });
  }

  private showError(err: any) {
    this.status.set('error');
    const code = err?.error?.code ?? err?.error?.error;
    if (code === 'scope_insufficient') {
      this.errorMessage =
        'Bitte erlaube beim Verbinden mit Strava auch den Zugriff auf private Aktivitäten.';
    } else if (code === 'strava_account_in_use') {
      this.errorMessage =
        'Dieses Strava-Konto gehört schon zu einem anderen Kudos-Care-Konto. Melde dich dort an, oder melde dich bei Strava ab und verbinde ein anderes.';
    } else if (code === 'strava_already_connected') {
      this.errorMessage =
        'Dein Konto ist schon mit einem anderen Strava-Konto verbunden. Trenne es zuerst im Konto.';
    } else {
      this.errorMessage = 'Dein Server konnte den Code nicht bei Strava verifizieren.';
    }
    console.error(err);
  }

  retry() {
    this.nav.goTo(this.stravaService.user() ? this.nav.to.account() : this.nav.to.login());
  }
}
