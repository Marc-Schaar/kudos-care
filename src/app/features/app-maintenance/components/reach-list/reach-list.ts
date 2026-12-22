import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { NextRideForecast } from '../../models/maintenance.models';
import { WarnClassPipe } from '../../pipes/warn-class/warn-class-pipe';
import { DueItem } from '../../shared/utils/utils';
import { DueRow } from '../due-row/due-row';
import { buildReach } from './reach';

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

  reach = computed(() => buildReach(this.items(), this.forecast()));
}
