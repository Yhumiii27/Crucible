// Tabs of a facility sheet (delivery 5b; Norma 3.4, COQUE.md § 2 quater): the object tabs at the top of the sheet, in three
// groups, each tab a path `/facilities/[code]/[tab]` (the first tab is the sheet itself; the former `?tab=` links are still
// read). The sidebar holds one icon for the facilities, never the tabs. Pure: loaded by the nav model and the page.
export const FACILITY_TABS = ['resources', 'calendar', 'inspections', 'maintenance', 'forms', 'equipment', 'measurement', 'api', 'rates', 'consumables'] as const;
export type FacilityTab = (typeof FACILITY_TABS)[number];

/** EN source strings. */
export const FACILITY_TAB_LABEL: Record<FacilityTab, string> = {
  resources: 'Resources & zones',
  calendar: 'Calendar & unavailabilities',
  inspections: 'Periodic inspections',
  /** CR-073: preventive maintenance and calibration plans, their interventions. */
  maintenance: 'Maintenance & calibration',
  /** CR-075: safety checklist, test sheet and incident report of the bookings. */
  forms: 'Booking forms',
  equipment: 'Mobile equipment',
  /** CR-071: kiosks and sensors, their events, uses without a booking. */
  measurement: 'Occupancy measurement',
  /** CR-083: the bench systems reading the facility through the REST API, their webhooks. */
  api: 'Bench systems (API)',
  /** CR-074: the chargeback rates of the resources, per entity. */
  rates: 'Rates',
  /** CR-076: consumables, lots and stock, what each test type needs. */
  consumables: 'Consumables',
};

export const isFacilityTab = (v: unknown): v is FacilityTab => typeof v === 'string' && (FACILITY_TABS as readonly string[]).includes(v);

/** Groups of the object tabs (EN source strings), in the order of FACILITY_TABS. */
export const FACILITY_TAB_GROUPS: readonly { label: string; tabs: readonly FacilityTab[] }[] = [
  { label: 'Resources & calendar', tabs: ['resources', 'calendar', 'equipment'] },
  { label: 'Inspections & upkeep', tabs: ['inspections', 'maintenance', 'measurement'] },
  { label: 'Operation', tabs: ['forms', 'consumables', 'rates', 'api'] },
];

/** URL of a tab of a facility sheet (the first tab is the sheet itself). */
export function facilityTabHref(code: string, tab: FacilityTab): string {
  const base = `/facilities/${encodeURIComponent(code)}`;
  return tab === 'resources' ? base : `${base}/${tab}`;
}
