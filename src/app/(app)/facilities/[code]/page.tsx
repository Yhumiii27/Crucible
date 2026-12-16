// Facility sheet, first tab (the sheet itself; the former `?tab=` links are still read): see ./sheet.tsx.
import { FacilitySheet } from './sheet';

export default async function FacilityPage({ params, searchParams }: PageProps<'/facilities/[code]'>) {
  const [{ code }, sp] = await Promise.all([params, searchParams]);
  return <FacilitySheet code={code} tab={typeof sp.tab === 'string' ? sp.tab : undefined} />;
}
