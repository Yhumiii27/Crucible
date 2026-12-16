import 'server-only';
// The facilities of the facility switcher (header of a facility sheet, Norma 3.4) and of the sidebar's Facilities section:
// those the viewer sees, the ones they manage or coordinate first, with their resources in service. Read once per request.
import { inArray } from 'drizzle-orm';
import { cache } from 'react';
import type { FacilityOption } from '@/components/app/shell/facility-switcher';
import { canSee } from '@/config/screens';
import { operatedFacilities } from '@/domain/rights';
import { dataText } from '@/i18n/data-text';
import { getDb } from '@/server/db/client';
import { resources } from '@/server/db/schema';
import { visibleFacilities } from '@/server/dal/visibility';
import { getI18n, getViewer } from '@/server/session';

export const facilityOptions = cache(async (): Promise<FacilityOption[]> => {
  const [viewer, { t, lang }] = await Promise.all([getViewer(), getI18n()]);
  const facs = canSee(viewer.role, 'facility') ? await visibleFacilities(viewer) : [];
  if (!facs.length) return [];
  const counts = new Map<string, number>();
  const db = await getDb();
  for (const r of await db.select({ f: resources.facilityCode, status: resources.status }).from(resources).where(inArray(resources.facilityCode, facs.map((f) => f.code)))) {
    if (r.status !== 'retired') counts.set(r.f, (counts.get(r.f) ?? 0) + 1);
  }
  const mine = operatedFacilities(viewer.role, viewer.assignments);
  return facs
    .map((f) => ({ code: f.code, name: dataText(f.name, lang), sub: `${f.operatorEntityCode} · ${counts.get(f.code) ?? 0} ${t('resources')}`, mine: mine.includes(f.code) }))
    .sort((a, b) => Number(b.mine) - Number(a.mine));
});
