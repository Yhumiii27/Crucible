// A tab of a facility sheet (`/facilities/[code]/[tab]`, Norma 3.4 object tabs): see ../sheet.tsx.
import { notFound } from 'next/navigation';
import { isFacilityTab } from '@/config/facility-tabs';
import { FacilitySheet } from '../sheet';

export default async function FacilityTabPage({ params }: PageProps<'/facilities/[code]/[tab]'>) {
  const { code, tab } = await params;
  if (!isFacilityTab(tab)) notFound();
  return <FacilitySheet code={code} tab={tab} />;
}
