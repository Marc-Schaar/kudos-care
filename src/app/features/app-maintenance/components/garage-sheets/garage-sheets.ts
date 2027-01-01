import { Component, inject } from '@angular/core';
import { BikeGarage } from '../../services/bike-garage/bike-garage';
import { AddAssemblySheet } from '../add-assembly-sheet/add-assembly-sheet';
import { BikeFormSheet } from '../bike-form-sheet/bike-form-sheet';
import { IntervalSheet } from '../interval-sheet/interval-sheet';
import { LinksSheet } from '../links-sheet/links-sheet';
import { PartSheet } from '../part-sheet/part-sheet';
import { SwitchSheet } from '../switch-sheet/switch-sheet';
import { WheelsetSheet } from '../wheelset-sheet/wheelset-sheet';

/**
 * Alle Blätter eines Rads an einer Stelle. Welches offen ist, steht in `BikeGarage`; jede Seite
 * des Rads hängt diese Komponente einmal ans Ende, damit ein Teil oder ein Wechsel auf jeder
 * Seite gleich aufgeht.
 */
@Component({
  selector: 'app-garage-sheets',
  imports: [
    AddAssemblySheet,
    BikeFormSheet,
    IntervalSheet,
    LinksSheet,
    PartSheet,
    SwitchSheet,
    WheelsetSheet,
  ],
  template: `
    @if (g.editingBike() && g.bike(); as current) {
      <app-bike-form-sheet
        [bike]="current"
        (closed)="g.editingBike.set(false)"
        (saved)="g.afterChange()"
        (deleted)="g.onBikeDeleted()"
      />
    }

    @if (g.garage(); as data) {
      @if (g.addingSet()) {
        <app-wheelset-sheet
          [bikeId]="g.bikeId()"
          [garage]="data"
          (closed)="g.addingSet.set(false)"
          (created)="g.onSetCreated($event)"
        />
      }

      @if (g.addingAssembly()) {
        <app-add-assembly-sheet
          [bikeId]="g.bikeId()"
          [garage]="data"
          (closed)="g.addingAssembly.set(false)"
          (created)="g.afterChange()"
        />
      }

      @if (g.openPart(); as part) {
        <app-part-sheet
          [component]="part.component"
          [slot]="part.slot"
          [assembly]="part.assembly"
          [garage]="data"
          [start]="part.start ?? 'main'"
          (closed)="g.openPart.set(null)"
          (changed)="g.afterChange()"
        />
      }

      @if (g.switching(); as entry) {
        <app-switch-sheet
          [target]="entry.target"
          title="{{ entry.name }} aufziehen"
          i18n-title
          (closed)="g.switching.set(null)"
          (switched)="g.afterChange()"
          (editLinks)="g.onSwitchWantsLinks(entry)"
        />
      }

      @if (g.linkingWheels(); as wheels) {
        <app-links-sheet
          [wheels]="wheels"
          [garage]="data"
          (closed)="g.linkingWheels.set(null)"
          (changed)="g.afterChange()"
        />
      }

      @if (g.editingInterval(); as interval) {
        <app-interval-sheet
          [bikeId]="g.bikeId()"
          [interval]="interval"
          (closed)="g.editingInterval.set(null)"
          (changed)="g.afterChange()"
        />
      }
    }
  `,
})
export class GarageSheets {
  readonly g = inject(BikeGarage);
}
