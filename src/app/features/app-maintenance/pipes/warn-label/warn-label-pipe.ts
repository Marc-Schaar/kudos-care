import { Pipe, PipeTransform } from '@angular/core';
import { WarnStatus } from '../../models/maintenance.models';

@Pipe({
  name: 'warnLabel',
  standalone: true,
})
export class WarnLabelPipe implements PipeTransform {
  transform(status: WarnStatus): string {
    const map: Record<WarnStatus, string> = {
      ok: $localize`In Ordnung`,
      warn: $localize`Bald fällig`,
      critical: $localize`Überfällig`,
      unknown: $localize`Keine Daten`,
    };
    return map[status] ?? $localize`Keine Daten`;
  }
}
