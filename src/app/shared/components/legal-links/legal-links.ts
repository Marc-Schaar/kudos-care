import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LANGUAGE, LANGUAGES } from '../../../core/i18n/language';
import { RegionSettings } from '../../../core/i18n/region-settings';
import { NavigationService } from '../../services/navigation-service/navigation-service';

/**
 * Impressum, Datenschutz und die Sprache, auf Wunsch mit dem offiziellen "Powered by Strava"-Logo. Das Logo ist
 * Pflicht-Material aus Stravas Brand Guidelines und darf nicht verändert werden.
 */
@Component({
  selector: 'app-legal-links',
  imports: [RouterLink],
  templateUrl: './legal-links.html',
  styleUrl: './legal-links.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LegalLinks {
  readonly nav = inject(NavigationService);
  /** Dort zeigen, wo Strava-Daten zu sehen sind. Die Landing-Page zeigt nur Beispieldaten. */
  readonly attribution = input(false);

  /** Wer die falsche Sprache vor sich hat, sucht sie am Seitenende, nicht im Konto. */
  protected readonly region = inject(RegionSettings);
  protected readonly languages = LANGUAGES;
  protected readonly current = LANGUAGE;
}
