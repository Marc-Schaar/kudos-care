import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../../../shared/components/icon/icon';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { BikeAssembly, BikeBrakes, BikeType, defaultBrakes } from '../../models/maintenance.models';
import { WarnClassPipe } from '../../pipes/warn-class/warn-class-pipe';
import { buildCallouts } from '../../shared/utils/blueprint';
import { buildDueList, needsFirstCheck } from '../../shared/utils/utils';

/**
 * Die Liste zur Werkstattzeichnung (`BikeBlueprint`), wenn neben dem Rad kein Platz für die
 * Beschriftung ist: dieselben Nummern, darunter die Namen. Eigene Komponente, weil die Zeichnung
 * auf der Bühne steht und die Liste darunter auf der Seite. Breit genug blendet sie sich aus.
 */
@Component({
  selector: 'app-blueprint-legend',
  imports: [Icon, RouterLink, WarnClassPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ol class="legend">
      @for (callout of legendRows(); track callout.id) {
        <li>
          <a class="legend-row" [routerLink]="nav.to.assembly(bikeId(), callout.id)">
            <span class="legend-number g-num" aria-hidden="true">{{ callout.number ?? '·' }}</span>
            <span class="legend-text">
              <span class="legend-name">
                <span class="g-dot" [class]="callout.status | warnClass"></span>
                {{ callout.name }}
              </span>
              <span class="legend-note" [title]="callout.note">{{ callout.note }}</span>
            </span>
            <app-icon class="g-chevron" name="chevron-right" [size]="16" />
          </a>
        </li>
      }
    </ol>
    @if (quietCount() > 0) {
      <div class="legend-toggle">
        <button type="button" class="g-link-btn quiet" (click)="showAll.set(!showAll())">
          @if (showAll()) {
            <ng-container i18n>Nur Auffälliges zeigen</ng-container>
          } @else {
            @if (anyUnknown()) {
              <ng-container i18n>{{ quietCount() }} weitere, dort ist nichts fällig</ng-container>
            } @else {
              <ng-container i18n>{{ quietCount() }} weitere in Ordnung</ng-container>
            }
          }
        </button>
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
      container-type: inline-size;
    }

    .legend {
      list-style: none;
    }

    .legend-toggle {
      border-top: 1px solid var(--border);
    }

    .legend li + li {
      border-top: 1px solid var(--border);
    }

    .legend-row {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      min-height: 3rem;
      padding: 0.5rem 0;
      color: var(--text);
      text-decoration: none;
      transition: background-color 0.12s var(--ease-out);
    }

    .legend-row:hover {
      background: var(--surface2);
    }

    .legend-row:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: -2px;
    }

    .legend-number {
      flex: none;
      width: 1.25rem;
      font-size: var(--t-xs);
      text-align: center;
      color: var(--muted);
    }

    .legend-text {
      flex: 1;
      min-width: 0;
    }

    .legend-name {
      display: flex;
      align-items: center;
      gap: 0.4rem;
      font-weight: 500;
      line-height: 1.3;
    }

    /* Bricht um statt abzuschneiden: am Telefon fehlte sonst, welches Teil fällig ist. */
    .legend-note {
      display: block;
      font-size: var(--t-sm);
      line-height: 1.3;
      overflow-wrap: break-word;
      color: var(--muted);
    }

    /* Ab hier steht die Beschriftung in der Zeichnung selbst, siehe bike-blueprint.css. */
    @container (min-width: 860px) {
      .legend,
      .legend-toggle {
        display: none;
      }
    }
  `,
})
export class BlueprintLegend {
  readonly nav = inject(NavigationService);

  bikeId = input.required<number>();
  bikeType = input.required<BikeType>();
  brakes = input<BikeBrakes | undefined>();
  assemblies = input.required<BikeAssembly[]>();

  /** Aufgeklappt oder nur mit dem, was ansteht. */
  showAll = signal(false);

  private callouts = computed(() =>
    buildCallouts(
      this.assemblies(),
      this.bikeType(),
      this.brakes() ?? defaultBrakes(this.bikeType()),
    ),
  );
  private attention = computed(() =>
    this.callouts().filter((callout) => callout.status === 'warn' || callout.status === 'critical'),
  );
  legendRows = computed(() => {
    if (this.showAll() || this.attention().length === 0) return this.callouts();
    return this.attention();
  });
  /** Fehlt irgendwo der Stand (Rad-Pass), ist „in Ordnung“ zu viel gesagt. */
  anyUnknown = computed(() =>
    buildDueList(this.assemblies()).some((item) => needsFirstCheck(item)),
  );
  quietCount = computed(() =>
    this.attention().length === 0 ? 0 : this.callouts().length - this.attention().length,
  );
}
