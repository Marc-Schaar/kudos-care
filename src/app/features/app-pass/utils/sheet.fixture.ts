import { PassCare, PassEvent, PassPart, PassPlace, PassSheet } from '../models/pass.models';

/** Bausteine für die Tests: ein Gravelrad, dokumentiert vom 1. Januar 2026 bis 1. Januar 2027. */
export const part = (name: string, patch: Partial<PassPart> = {}): PassPart => ({
  key: name.toLowerCase(),
  name,
  category: 'drivetrain',
  position: '',
  mounted: {
    product: `Marke ${name}`,
    since: '2026-01-01',
    status: 'ok',
    km: 1000,
    basis: null,
    last_check: null,
  },
  spares: [],
  segments: [{ product: `Marke ${name}`, start: '2026-01-01', end: null, km: 1000 }],
  checks: [],
  ...patch,
});

export const care = (name: string, patch: Partial<PassCare> = {}): PassCare => ({
  key: name,
  name,
  status: 'ok',
  last_done: null,
  interval_km: 500,
  interval_days: null,
  km_since: 100,
  done: [],
  ...patch,
});

export const place = (key: string, patch: Partial<PassPlace> = {}): PassPlace => ({
  key,
  title: key,
  label: '',
  category: 'drivetrain',
  position: '',
  in_cellar: false,
  parts: [],
  care: [],
  ...patch,
});

export const passEvent = (patch: Partial<PassEvent> = {}): PassEvent => ({
  date: '2026-06-15',
  kind: 'installed',
  place: 'antrieb',
  title: 'Kette',
  where: 'Antrieb',
  part: 'Kette',
  product: 'KMC X12',
  km: null,
  replaces: null,
  on_time: true,
  ...patch,
});

export const sheetOf = (patch: Partial<PassSheet> = {}): PassSheet => ({
  title: 'Canyon Grizl CF',
  bike_type: 'gravel',
  bike_type_display: 'Gravel',
  brakes: { front: 'disc', rear: 'disc' },
  frame_number_end: '4821',
  as_of: '2027-01-01',
  since: '2026-01-01',
  kept_since: '2026-01-01',
  declared_km: null,
  declared_at: null,
  recorded: { km: 5000, wet_km: 1000 },
  incomplete: false,
  places: [],
  events: [],
  entries: { total: 10, on_time: 10 },
  handovers: [],
  ...patch,
});
