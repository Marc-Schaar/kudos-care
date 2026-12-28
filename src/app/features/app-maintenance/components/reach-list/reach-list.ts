import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { NextRideForecast } from '../../models/maintenance.models';
import { WarnClassPipe } from '../../pipes/warn-class/warn-class-pipe';
import { DueItem } from '../../shared/utils/utils';
import { DueRow } from '../due-row/due-row';
import { buildReach } from './reach';

/** So viele Posten stehen sofort da. Einer mehr wird nicht versteckt, der Knopf wäre ebenso hoch. */
const COLLAPSED = 5;

/**
 * "Als Nächstes dran" auf einer gemeinsamen Achse: wie weit komme ich mit jedem Teil noch? Links
 * von "jetzt" das Überfällige, gestrichelt die nächste Fahrt. Was nach Tagen fällig wird, steht
 * getrennt darunter: Tage werden nicht in km umgerechnet.
 */
@Component({
  selector: 'app-reach-list',
  imports: [DecimalPipe, DueRow, WarnClassPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './reach-list.html',
  styleUrl: './reach-list.css',
})
export class ReachList {
  items = input.required<DueItem[]>();
  forecast = input<NextRideForecast | null>(null);
  opened = output<DueItem>();
  done = output<DueItem>();

  expanded = signal(false);
  collapsible = computed(() => this.items().length > COLLAPSED + 1);

  /** Die Posten kommen nach Dringlichkeit sortiert, eingeklappt bleiben also die dringendsten. */
  private visible = computed(() =>
    this.collapsible() && !this.expanded() ? this.items().slice(0, COLLAPSED) : this.items(),
  );

  /** Nur wenn mehreres überfällig ist: bei einem Posten ist die Reihenfolge klar. */
  first = computed(() => {
    const overdue = this.items().filter((item) => item.status === 'critical');
    return overdue.length > 1 ? overdue[0] : null;
  });

  reach = computed(() => buildReach(this.visible(), this.forecast()));
}
