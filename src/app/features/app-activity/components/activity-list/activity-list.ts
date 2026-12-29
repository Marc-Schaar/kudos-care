import { DecimalPipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../../../shared/components/icon/icon';
import { LoadError } from '../../../../shared/components/load-error/load-error';
import { Skeleton } from '../../../../shared/components/skeleton/skeleton';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { StravaService } from '../../../../shared/services/strava-service/strava-service';
import { groupByMonth } from '../../models/ride-insights';
import { RideRow } from '../ride-row/ride-row';
import { RideTally } from '../ride-tally/ride-tally';

/** Alle Fahrten: oben die Strichliste der letzten Monate, darunter nach Monaten gegliedert. */
@Component({
  selector: 'app-activity-list',
  imports: [DecimalPipe, Icon, LoadError, RideRow, RideTally, RouterLink, Skeleton],
  templateUrl: './activity-list.html',
  styleUrl: './activity-list.css',
})
export class ActivityList implements OnInit {
  private stravaService = inject(StravaService);
  readonly nav = inject(NavigationService);

  public loading = signal(true);
  public failed = signal(false);
  public activities = this.stravaService.activities;
  public months = computed(() => groupByMonth(this.activities()));

  ngOnInit() {
    this.load();
  }

  load() {
    this.loading.set(true);
    this.stravaService.fetchActivities().subscribe({
      next: () => {
        this.failed.set(false);
        this.loading.set(false);
      },
      error: () => {
        this.failed.set(true);
        this.loading.set(false);
      },
    });
  }
}
