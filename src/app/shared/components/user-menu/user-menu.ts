import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { Icon } from '../icon/icon';
import { NavigationService } from '../../services/navigation-service/navigation-service';
import { StravaService } from '../../services/strava-service/strava-service';

/**
 * Der Zugang zum Konto, im Chrome der App (`main-nav`).
 *
 * War ein Dropdown mit allen Einstellungen; seit Konten ohne Strava (Adresse bestätigen,
 * Passwort, Strava verbinden und trennen) ist das Konto eine eigene Seite und das hier nur
 * noch der Weg dorthin. Der Punkt zeigt, dass dort etwas zu erledigen ist.
 */
@Component({
  selector: 'app-user-menu',
  imports: [Icon, RouterLink, RouterLinkActive],
  templateUrl: './user-menu.html',
  styleUrl: './user-menu.css',
})
export class UserMenu {
  readonly nav = inject(NavigationService);
  private readonly stravaService = inject(StravaService);

  user = this.stravaService.user;

  initial = computed(() => {
    const name = this.user()?.firstname?.trim();
    return name ? name.charAt(0).toUpperCase() : '·';
  });

  /** Keine Adresse (keine Warnungen) oder eine unbestätigte (keine Anmeldung damit). */
  attention = computed(() => {
    const u = this.user();
    return !!u && (u.needs_email || (!!u.email && !u.email_verified));
  });
}
