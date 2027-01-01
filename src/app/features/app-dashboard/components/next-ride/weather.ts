import { figure, formatNumber, measureRain, unitOf } from '../../../../shared/units/units';
import { RideDayWeather } from '../../../app-maintenance/models/maintenance.models';

/** Ein Messwert für die Anzeige: "Regenrisiko", 70, "%", dazu "3,4 mm". */
export interface WeatherFigure {
  label: string;
  value: string;
  unit: string;
  note: string | null;
}

/**
 * Der kurze Wetterbericht für den Fahrtag, als Messwerte. Die Rechnung macht
 * der Server (`ride_day_weather`), hier wird nur formuliert. Gleiche Wortwahl wie die
 * Vorhersage-Mail (`app_notifications/presentation.py::weather_note`) — Änderungen dort
 * nachziehen, damit App und Mail dasselbe sagen.
 */
export type WeatherView =
  | { kind: 'none' }
  | { kind: 'consent' }
  | {
      kind: 'ready';
      condition: string | null;
      figures: WeatherFigure[];
      /** Es regnet wahrscheinlich: dann regnet es auch auf dem Bild. */
      wet: boolean;
      wear: string;
      /** Mit Wetteraufschlag "warn", sonst "ok": färbt nur den Verschleiß-Satz. */
      tone: 'ok' | 'warn';
    };

const temp = (value: number): string => figure(value, 'temperature').replace('-', '−');

export function buildWeather(weather: RideDayWeather | undefined): WeatherView {
  if (!weather) return { kind: 'none' };
  if (weather.status === 'consent_required') return { kind: 'consent' };
  const r = weather.report;
  if (weather.status !== 'ok' || !r) return { kind: 'none' };

  const low = temp(r.temp_min);
  const high = temp(r.temp_max);

  const figures: WeatherFigure[] = [
    {
      label: $localize`Temperatur`,
      value: low === high ? low : $localize`${low}:low: bis ${high}:high:`,
      unit: unitOf('temperature'),
      note: null,
    },
  ];
  if (r.precipitation_probability !== null) {
    figures.push({
      label: $localize`Regenrisiko`,
      value: formatNumber(r.precipitation_probability),
      unit: '%',
      note: r.precipitation_mm >= 0.5 ? measureRain(r.precipitation_mm) : null,
    });
  }
  figures.push({
    label: r.wind_from ? $localize`Wind aus ${r.wind_from}:wind_from:` : $localize`Wind`,
    value: figure(r.wind_kmh, 'speed'),
    unit: unitOf('speed'),
    note: r.gusts_kmh ? $localize`Böen ${figure(r.gusts_kmh, 'speed')}:gusts_kmh:` : null,
  });

  return {
    kind: 'ready',
    condition: r.condition,
    figures,
    wet: (r.precipitation_probability ?? 0) >= 50 && r.precipitation_mm >= 0.5,
    wear: r.wear.text,
    tone: r.wear.driver ? 'warn' : 'ok',
  };
}
