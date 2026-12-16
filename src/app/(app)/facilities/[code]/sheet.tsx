// Facility sheet (docs/spec/05 "Fiche moyen"): its resources, opening hours and closures, unavailabilities, periodic
// inspections (R-6), the exclusion rules that concern it, its mobile equipment (R-8) and its sharing agreements. A facility outside the viewer's
// visibility does not exist (404). The facility's managers (coordinator, facility manager) edit it here. Delivery 5b (Keystone's
// project sheet): the tab's actions in the header opening side panels, the next step when an inspection is due. Norma 3.4
// (COQUE.md § 2 quater): the ten tabs are the object tabs under the header, in three groups (`FACILITY_TAB_GROUPS`, each a
// path `/facilities/[code]/[tab]`, the former `?tab=` still read), the facility switcher right of the title. Rendered by the
// two routes `/facilities/[code]` and `/facilities/[code]/[tab]`.
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Folded } from '@/components/app/ActionForm';
import { EmptyState } from '@/components/app/EmptyState';
import { SectionCard } from '@/components/app/SectionCard';
import { PageHeader } from '@/components/app/shell/page-header';
import { Tag } from '@/components/ds/Tag';
import { Table, Td, Th } from '@/components/ds/Table';
import { ObjectTabs } from '@norma/charte/ds/RailNav';
import { FacilitySwitcher } from '@/components/app/shell/facility-switcher';
import { FACILITY_TAB_GROUPS, FACILITY_TAB_LABEL, facilityTabHref, isFacilityTab } from '@/config/facility-tabs';
import { facilityOptions } from '@/server/facility-options';
import { canSee } from '@/config/screens';
import { GRANULARITY_LABEL, RESOURCE_KIND_LABEL, RESOURCE_STATUS_LABEL, RULE_STATUS_LABEL, UNAVAILABILITY_KIND_LABEL } from '@/domain/resources';
import { managedFacilities } from '@/domain/rights';
import {
  AcquisitionForm, ClosureForm, HoursForm, InspectionForm, LimitsForm, NewResourceForm, RemoveUnavailabilityButton, ResourceStatusSelect, UnavailabilityForm, VigieZonesForm,
} from '@/features/resources/forms';
import { EquipmentForm } from '@/features/planning/forms';
import { DeviceForm, RevokeDeviceButton } from '@/features/measure/forms';
import { ApiClientForm, RenewSecretButton, RevokeApiClientButton } from '@/features/api/forms';
import { facilityApiClients } from '@/server/api';
import { RateForm, WithdrawRateButton } from '@/features/charges/forms';
import { euros } from '@/domain/charges';
import { facilityRates } from '@/server/dal/charges';
import { ConsumableForm, CorrectStockForm, ReceiveLotForm, RequirementForm } from '@/features/consumables/forms';
import { ALERT_LABEL, MOVE_KIND_LABEL } from '@/domain/consumables';
import { facilityConsumables } from '@/server/consumables';
import { MaintenancePlanForm, MaintenanceRecordForm, WithdrawPlanButton } from '@/features/maintenance/forms';
import { MAINTENANCE_KIND_LABEL } from '@/domain/maintenance';
import { FORM_STAGES, FORM_STAGE_LABEL } from '@/domain/booking-forms';
import { FormTemplateForm } from '@/features/forms/forms';
import { DEVICE_KIND_LABEL, OCCUPANCY_OUTCOME_LABEL, type DeviceKind, type OccupancyOutcome } from '@/domain/occupancy';
import { dataText } from '@/i18n/data-text';
import { addDaysIso } from '@/lib/dates';
import { fmtDate, fmtInstant } from '@/lib/format';
import { businessNow, businessToday } from '@/server/clock';
import { facilityMeasurement } from '@/server/occupancy';
import { facilityForms } from '@/server/dal/forms';
import { facilityMaintenance } from '@/server/dal/maintenance';
import { facilityEquipment } from '@/server/dal/planning';
import { facilitySheet } from '@/server/dal/resources';
import { vigieZones } from '@/server/integrations/vigie/read';
import { getI18n, getViewer } from '@/server/session';
import st from './facility.module.css';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export async function FacilitySheet({ code, tab: tabParam }: { code: string; tab: string | undefined }) {
  const [{ t, lang }, viewer, today, now] = await Promise.all([getI18n(), getViewer(), businessToday(), businessNow()]);
  if (!canSee(viewer.role, 'facility')) notFound();
  const sheet = await facilitySheet(viewer, decodeURIComponent(code), today);
  if (!sheet) notFound();
  const { facility } = sheet;
  const tab = isFacilityTab(tabParam) ? tabParam : 'resources';
  const [equipment, measure, maint] = await Promise.all([facilityEquipment(viewer, facility.code), tab === 'measurement' ? facilityMeasurement(viewer, facility.code, now) : null, facilityMaintenance(facility.code, today)]);
  const manager = managedFacilities(viewer.role, viewer.assignments).includes(facility.code);
  const apiList = tab === 'api' ? await facilityApiClients(facility.code) : null;
  const rates = tab === 'rates' ? await facilityRates(facility.code) : null;
  const zones = tab === 'calendar' ? await vigieZones() : null;
  const stock = tab === 'consumables' ? await facilityConsumables(facility.code, today) : null;
  const switcher = await facilityOptions();
  const rateEntities = [facility.operatorEntityCode, ...facility.partnerEntityCodes];
  const forms = tab === 'forms' ? await facilityForms(facility.code, new Date(now.getTime() - 30 * 86_400_000)) : null;
  const resRefs = sheet.resources.filter((r) => r.status !== 'retired').map((r) => ({ id: r.id, code: r.code }));
  const inService = sheet.resources.filter((r) => r.status === 'in_service').length;
  const validated = sheet.rules.filter((r) => r.status === 'validated');
  // Next step: the earliest inspection overdue or due within 30 days (R-10: a slot ending after it is refused).
  const dueSoon = [...sheet.inspections].filter((i) => i.dueOn <= addDaysIso(today, 30)).sort((a, b) => a.dueOn.localeCompare(b.dueOn))[0] ?? null;
  const unavailableNow = sheet.unavailabilities.filter((u) => u.endsAt > new Date()).length;
  const badge: Partial<Record<string, number>> = {
    inspections: sheet.inspections.filter((i) => i.dueOn <= addDaysIso(today, 30)).length, maintenance: maint.plans.filter((p) => p.state !== 'ok').length, equipment: equipment.length, calendar: unavailableNow,
  };

  const primary = (
    <>
      {tab === 'resources' && viewer.role === 'rd_director' && (
        <Folded summary="Change the acquisition cost">
          <p className="text-muted">{t('Base of the value of the unused capacity in the steering (P-8).')}</p>
          <AcquisitionForm facilityCode={facility.code} value={facility.acquisitionKeur} />
        </Folded>
      )}
      {tab === 'resources' && manager && (
        <Folded summary="Add a resource" variant="primary"><NewResourceForm facilityCode={facility.code} /></Folded>
      )}
      {tab === 'calendar' && manager && (
        <>
          <Folded summary="Change the opening hours"><HoursForm facilityCode={facility.code} hours={sheet.hours} /></Folded>
          <Folded summary="Add a closure"><ClosureForm facilityCode={facility.code} /></Folded>
          {resRefs.length > 0 && <Folded summary="Vigie zones"><VigieZonesForm resources={resRefs} zones={zones} /></Folded>}
          {resRefs.length > 0 && <Folded summary="Add an unavailability" variant="primary"><UnavailabilityForm resources={resRefs} /></Folded>}
        </>
      )}
      {tab === 'inspections' && manager && resRefs.length > 0 && (
        <Folded summary="Record an inspection" variant="primary"><InspectionForm resources={resRefs} today={today} /></Folded>
      )}
      {tab === 'maintenance' && manager && resRefs.length > 0 && (
        <Folded summary="Add a maintenance or calibration plan" variant="primary"><MaintenancePlanForm resources={resRefs} today={today} /></Folded>
      )}
      {tab === 'equipment' && manager && (
        <Folded summary="Add mobile equipment" variant="primary"><EquipmentForm facilityCode={facility.code} /></Folded>
      )}
      {tab === 'measurement' && manager && resRefs.length > 0 && (
        <Folded summary="Add a kiosk or a sensor" variant="primary">
          <p className="text-muted">{t('Start and stop events of the device start and end the booking of the resource; without a booking they are kept as a use without a booking (X-8).')}</p>
          <DeviceForm facilityCode={facility.code} resources={resRefs.map((r) => ({ value: r.id, label: r.code }))} />
        </Folded>
      )}
      {tab === 'consumables' && manager && (
        <Folded summary="Add a consumable" variant="primary"><ConsumableForm facilityCode={facility.code} /></Folded>
      )}
      {tab === 'consumables' && manager && stock && stock.items.some((c) => c.active) && (
        <Folded summary="Needs of a test type">
          <p className="text-muted">{t('What a test of this type uses: taken from the stock when it ends (the lots that expire first); a booking to come is flagged when the stock cannot cover it (X-20).')}</p>
          <RequirementForm consumables={stock.items.filter((c) => c.active).map((c) => ({ value: c.id, label: `${c.name} (${c.unit})` }))} testTypes={stock.testTypes.map((x) => ({ value: x.code, label: `${x.code} · ${x.name}` }))} />
        </Folded>
      )}
      {tab === 'rates' && manager && resRefs.length > 0 && (
        <Folded summary="Add a rate" variant="primary">
          <RateForm resources={resRefs.map((r) => ({ value: r.id, label: r.code }))} entities={rateEntities} today={today} />
        </Folded>
      )}
      {tab === 'api' && manager && (
        <Folded summary="Add a bench system" variant="primary">
          <p className="text-muted">{t('The system reads the resources, bookings and events of this facility only, and writes nothing; a confidential project stays masked (X-17).')}</p>
          <ApiClientForm facilityCode={facility.code} />
        </Folded>
      )}
    </>
  );

  return (
    <>
      <PageHeader
        screen="facility"
        title={dataText(facility.name, lang)}
        crumbs={['Facilities']}
        crumbData={facility.code}
        aside={
          <span className={st.tags}>
            <FacilitySwitcher options={switcher} current={facility.code} />
            <Tag tone="accent" size="sm">{`${inService} ${t('in service')}`}</Tag>
            {validated.map((r) => <Tag key={r.id} tone="outline" size="sm">{`${r.code} · ${t('validated')}`}</Tag>)}
            {facility.acquisitionKeur != null && <Tag tone="neutral" size="sm">{`${t('Acquisition')} ${facility.acquisitionKeur.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-GB')} k€`}</Tag>}
          </span>
        }
        primary={primary}
      />
      <ObjectTabs
        label={t('Sections of the facility')}
        pathname={facilityTabHref(facility.code, tab)}
        groups={FACILITY_TAB_GROUPS.map((g) => ({ label: t(g.label), pages: g.tabs.map((x) => ({ href: facilityTabHref(facility.code, x), label: t(FACILITY_TAB_LABEL[x]), badge: badge[x] || undefined })) }))}
      />
      <div className={st.meta}>{[facility.operatorName, dataText(facility.siteName, lang), facility.partnerEntityCodes.length ? `${t('shared with')} ${facility.partnerEntityCodes.join(', ')}` : null].filter(Boolean).join(' · ')}</div>

      {dueSoon && (
        <div className={st.next}>
          <span className={st.nextText}>
            <strong>{t('Next step:')}</strong> {t(dueSoon.source === 'vigie' ? 'record in Vigie the inspection' : 'record the inspection')} « {dataText(dueSoon.label, lang)} » {t('of')} {dueSoon.resourceCode} ({t('due')} {fmtDate(dueSoon.dueOn, lang)}). {t('Until then, no slot of this resource can end after that date.')}
          </span>
          {tab !== 'inspections' && <Link className="btn btn-secondary" href={facilityTabHref(facility.code, 'inspections')}>{t('Periodic inspections')}</Link>}
        </div>
      )}


      {tab === 'resources' && (
        <div className={st.layout}>
          <SectionCard title={t('Resources')} hint={String(sheet.resources.length)} subtitle={facility.description ? dataText(facility.description, lang) : undefined} scroll flex="999 1 620px">
            {sheet.resources.length ? (
              <Table>
                <thead>
                  <tr>
                    <Th>{t('Resource')}</Th>
                    <Th>{t('Kind')}</Th>
                    <Th>{t('Booked by')}</Th>
                    <Th align="right">{t('Capacity')}</Th>
                    <Th align="right">{t('Preparation · restoring (min)')}</Th>
                    <Th>{t('Booking limits')}</Th>
                    <Th>{t('Status')}</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody>
                  {sheet.resources.map((r) => (
                    <tr key={r.id}>
                      <Td><div className={st.cell}><span>{r.code}</span><span className={st.cellSub}>{dataText(r.name, lang)}</span></div></Td>
                      <Td>{t(RESOURCE_KIND_LABEL[r.kind])}</Td>
                      <Td>{t(GRANULARITY_LABEL[r.granularity])}</Td>
                      <Td align="right" numeric>{r.capacity}</Td>
                      <Td align="right" numeric>{r.setupMinutes} · {r.teardownMinutes}</Td>
                      <Td>
                        {r.bufferMinutes || r.minNoticeHours || r.maxDays ? (
                          <div className={st.cellSub}>
                            {[r.bufferMinutes ? `${t('Free time')} ${r.bufferMinutes} min` : null, r.minNoticeHours ? `${t('Notice')} ${r.minNoticeHours} h` : null, r.maxDays ? `${t('At most')} ${r.maxDays} ${t('d')}` : null].filter(Boolean).join(' · ')}
                          </div>
                        ) : <span className="text-muted">—</span>}
                        {manager && <Folded summary="Change the limits" size="xs" variant="ghost"><LimitsForm resourceId={r.id} limits={{ bufferMinutes: r.bufferMinutes, minNoticeHours: r.minNoticeHours, maxDays: r.maxDays }} /></Folded>}
                      </Td>
                      <Td>{manager ? <ResourceStatusSelect resourceId={r.id} status={r.status} /> : t(RESOURCE_STATUS_LABEL[r.status])}</Td>
                      <Td align="right"><Link href={`/planning?facility=${encodeURIComponent(facility.code)}`}>{t('Planning')}</Link></Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <EmptyState>{t('No resource yet.')}</EmptyState>
            )}
          </SectionCard>
          <div className={st.side}>
            <SectionCard title={t('Exclusion rules')} subtitle={t('Resources that cannot work at the same time; a rule applies once the safety officer validates it.')}>
              {sheet.rules.length ? (
                sheet.rules.map((r) => (
                  <div key={r.id} className={st.rule}>
                    <span><strong>{r.code}</strong> · {dataText(r.label, lang)} <Tag tone={r.status === 'validated' ? 'accent' : r.status === 'proposed' ? 'outline' : 'neutral'} size="xs">{t(RULE_STATUS_LABEL[r.status])}</Tag></span>
                    <span className="text-muted">{r.resourceCodes.join(', ')} · {t('at most')} {r.maxActive}</span>
                  </div>
                ))
              ) : (
                <EmptyState>{t('No exclusion rule.')}</EmptyState>
              )}
              <Link href="/rules">{t('All rules')}</Link>
            </SectionCard>
            <SectionCard title={t('Opening hours')}>
              <span className="text-muted">{sheet.hours.length ? sheet.hours.map((h) => `${t(WEEKDAYS[h.weekday - 1])} ${h.opensAt}–${h.closesAt}`).join(' · ') : t('No opening hours: the default hours apply (Monday–Friday, 07:00–17:00).')}</span>
              {sheet.closures.length > 0 && <span className="text-muted">{`${t('Closures')} : ${sheet.closures.map((c) => `${fmtDate(c.fromOn, lang)}${c.toOn !== c.fromOn ? ` → ${fmtDate(c.toOn, lang)}` : ''} (${dataText(c.label, lang)})`).join(' · ')}`}</span>}
              <Link href={facilityTabHref(facility.code, 'calendar')}>{t('Calendar & unavailabilities')}</Link>
            </SectionCard>
            {sheet.agreements.length > 0 && (
              <SectionCard title={t('Sharing agreements')}>
                {sheet.agreements.map((a) => (
                  <span key={a.entityCode} className="text-muted">
                    {dataText(a.entityName, lang)} · {a.quotaDaysPerMonth != null ? `${t('quota')} ${a.quotaDaysPerMonth} ${t('days per month')}` : t('no quota')} · {t('notice')} {a.noticeWorkdays} {t('working days')}
                  </span>
                ))}
              </SectionCard>
            )}
          </div>
        </div>
      )}

      {tab === 'calendar' && (
        <>
          <SectionCard title={t('Opening hours')} subtitle={sheet.closures.length ? `${t('Closures')} : ${sheet.closures.map((c) => `${fmtDate(c.fromOn, lang)}${c.toOn !== c.fromOn ? ` → ${fmtDate(c.toOn, lang)}` : ''} (${dataText(c.label, lang)})`).join(' · ')}` : undefined}>
            <span className="text-muted">{sheet.hours.length ? sheet.hours.map((h) => `${t(WEEKDAYS[h.weekday - 1])} ${h.opensAt}–${h.closesAt}`).join(' · ') : t('No opening hours: the default hours apply (Monday–Friday, 07:00–17:00).')}</span>
          </SectionCard>
          <SectionCard title={t('Unavailabilities')} hint={String(sheet.unavailabilities.length)} scroll>
            {sheet.unavailabilities.length ? (
              <Table>
                <thead>
                  <tr>
                    <Th>{t('Resource')}</Th>
                    <Th>{t('Kind')}</Th>
                    <Th>{t('Description')}</Th>
                    <Th>{t('From')}</Th>
                    <Th>{t('To')}</Th>
                    {manager && <Th />}
                  </tr>
                </thead>
                <tbody>
                  {sheet.unavailabilities.map((u) => (
                    <tr key={u.id}>
                      <Td>{u.resourceCode}</Td>
                      <Td>{t(UNAVAILABILITY_KIND_LABEL[u.kind])}</Td>
                      <Td>{dataText(u.label, lang)}{u.source === 'vigie' && <Tag tone="outline" size="sm" style={{ marginLeft: 8 }}>Vigie</Tag>}</Td>
                      <Td>{fmtDate(u.startsAt, lang)}</Td>
                      <Td>{fmtDate(new Date(u.endsAt.getTime() - 1), lang)}</Td>
                      {manager && <Td>{u.source !== 'vigie' && <RemoveUnavailabilityButton id={u.id} />}</Td>}
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <EmptyState>{t('No unavailability in the last 30 days or ahead.')}</EmptyState>
            )}
          </SectionCard>
          <SectionCard title={t('Vigie zones')} subtitle={t('An outside intervention Vigie publishes on a zone makes its resources unavailable; the bookings it covers are flagged, never moved.')}>
            {sheet.vigieZones.length ? (
              sheet.vigieZones.map((z) => (
                <span key={z.resourceCode} className="text-muted">
                  <strong>{z.resourceCode}</strong> · {z.zoneIds.map((id) => { const known = zones?.find((x) => x.id === id); return known ? `${id} (${known.name})` : String(id); }).join(', ')}
                </span>
              ))
            ) : (
              <EmptyState>{t('No resource is in a Vigie zone.')}</EmptyState>
            )}
            {zones == null && <span className="text-muted">{t('The test suspensions of Vigie are not readable yet.')}</span>}
          </SectionCard>
        </>
      )}

      {tab === 'inspections' && (
        <SectionCard title={t('Periodic inspections')} subtitle={t('An inspection due before the end of a slot blocks the booking until the new inspection is recorded.')} scroll>
          {sheet.inspections.length ? (
            <Table>
              <thead>
                <tr>
                  <Th>{t('Resource')}</Th>
                  <Th>{t('Inspection')}</Th>
                  <Th>{t('Last inspection')}</Th>
                  <Th>{t('Due')}</Th>
                </tr>
              </thead>
              <tbody>
                {sheet.inspections.map((i) => (
                  <tr key={i.id}>
                    <Td>{i.resourceCode}</Td>
                    <Td>{dataText(i.label, lang)}{i.source === 'vigie' && <Tag tone="outline" size="sm" style={{ marginLeft: 8 }}>Vigie</Tag>}</Td>
                    <Td>{fmtDate(i.lastOn, lang)}</Td>
                    <Td>
                      {fmtDate(i.dueOn, lang)}
                      {i.dueOn < today ? <Tag tone="accent" size="sm" style={{ marginLeft: 8 }}>{t('Overdue')}</Tag> : i.dueOn <= addDaysIso(today, 30) ? <Tag tone="outline" size="sm" style={{ marginLeft: 8 }}>{t('Due within 30 days')}</Tag> : null}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <EmptyState>{t('No inspection recorded.')}</EmptyState>
          )}
        </SectionCard>
      )}

      {tab === 'maintenance' && (
        <>
          <SectionCard title={t('Maintenance & calibration')} hint={String(maint.plans.length)} subtitle={t('A blocking plan past its due date forbids any slot ending after it; the managers are told 14 days before.')} scroll>
            {maint.plans.length ? (
              <Table>
                <thead>
                  <tr>
                    <Th>{t('Resource')}</Th>
                    <Th>{t('Intervention')}</Th>
                    <Th align="right">{t('Every (months)')}</Th>
                    <Th>{t('Last intervention')}</Th>
                    <Th>{t('Due')}</Th>
                    <Th>{t('Provider')}</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody>
                  {maint.plans.map((p) => (
                    <tr key={p.id}>
                      <Td valign="top">{p.resourceCode}</Td>
                      <Td valign="top">
                        {dataText(p.label, lang)}
                        <div className="text-muted">{t(MAINTENANCE_KIND_LABEL[p.kind])}{p.blocking ? ` · ${t('Blocks the bookings')}` : ` · ${t('Alert only')}`}</div>
                      </Td>
                      <Td valign="top" align="right" numeric>{p.periodMonths}</Td>
                      <Td valign="top">{fmtDate(p.lastOn, lang)}</Td>
                      <Td valign="top">
                        {fmtDate(p.dueOn, lang)}
                        {p.state === 'overdue' ? <Tag tone="accent" size="sm" style={{ marginLeft: 8 }}>{t('Overdue')}</Tag> : p.state === 'soon' ? <Tag tone="outline" size="sm" style={{ marginLeft: 8 }}>{t('Due within 14 days')}</Tag> : null}
                      </Td>
                      <Td valign="top">{p.provider ? dataText(p.provider, lang) : <span className="text-muted">—</span>}</Td>
                      <Td valign="top" align="right">
                        {manager && (
                          <>
                            <Folded summary="Record an intervention" size="xs" variant="ghost"><MaintenanceRecordForm planId={p.id} today={today} /></Folded>
                            <WithdrawPlanButton planId={p.id} />
                          </>
                        )}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <EmptyState>{t('No maintenance or calibration plan.')}</EmptyState>
            )}
          </SectionCard>
          <SectionCard title={t('Interventions of the last 12 months')} hint={String(maint.records.length)} subtitle={t('Kept as recorded: an intervention is never changed.')} scroll>
            {maint.records.length ? (
              <Table>
                <thead>
                  <tr>
                    <Th>{t('Done on')}</Th>
                    <Th>{t('Resource')}</Th>
                    <Th>{t('Intervention')}</Th>
                    <Th>{t('Provider')}</Th>
                    <Th>{t('Recorded by')}</Th>
                  </tr>
                </thead>
                <tbody>
                  {maint.records.map((r) => (
                    <tr key={r.id}>
                      <Td valign="top">{fmtDate(r.doneOn, lang)}</Td>
                      <Td valign="top">{r.resourceCode}</Td>
                      <Td valign="top">
                        {dataText(r.label, lang)}
                        {r.codexRef && <div className="text-muted">Codex {r.codexRef}</div>}
                        {r.note && <div className="text-muted">{dataText(r.note, lang)}</div>}
                      </Td>
                      <Td valign="top">{r.provider ? dataText(r.provider, lang) : '—'}</Td>
                      <Td valign="top">{r.recordedByName}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <EmptyState>{t('No intervention recorded.')}</EmptyState>
            )}
          </SectionCard>
        </>
      )}

      {tab === 'forms' && forms && (
        <>
          {FORM_STAGES.map((stage) => {
            const tpl = forms.templates.find((x) => x.stage === stage) ?? null;
            return (
              <SectionCard key={stage} title={t(FORM_STAGE_LABEL[stage])} hint={tpl ? `v${tpl.version}` : undefined}
                subtitle={t(stage === 'before' ? 'Filled before the start: a test cannot be started on screen without it.' : stage === 'after' ? 'Filled once the test has started or is over.' : 'Filled while the test runs; the managers of the facility are told.')}>
                {tpl ? (
                  <>
                    {!tpl.active && <Tag tone="outline" size="sm">{t('Not asked')}</Tag>}
                    <ul>
                      {tpl.items.map((it) => <li key={it.key}>{it.label}{it.kind === 'text' && <span className="text-muted"> · {t('written answer')}</span>}</li>)}
                    </ul>
                  </>
                ) : <EmptyState>{t('No form asked.')}</EmptyState>}
                {manager && (
                  <Folded summary={tpl ? 'Change the form' : 'Create the form'} size="xs" variant="ghost" title={FORM_STAGE_LABEL[stage]}>
                    <FormTemplateForm facilityCode={facility.code} stage={stage} items={tpl?.items ?? null} active={tpl?.active ?? true} />
                  </Folded>
                )}
              </SectionCard>
            );
          })}
          <SectionCard title={t('Forms filled over the last 30 days')} hint={String(forms.filled.length)} subtitle={t('Kept as filled: a form is never changed.')} scroll>
            {forms.filled.length ? (
              <Table>
                <thead>
                  <tr>
                    <Th>{t('Date')}</Th>
                    <Th>{t('Booking')}</Th>
                    <Th>{t('Form')}</Th>
                    <Th>{t('Answers')}</Th>
                    <Th>{t('Filled by')}</Th>
                  </tr>
                </thead>
                <tbody>
                  {forms.filled.map((f) => (
                    <tr key={f.id}>
                      <Td valign="top" nowrap>{fmtInstant(f.createdAt, lang)}</Td>
                      <Td valign="top">{f.ref}<div className="text-muted">{f.resourceCode}</div></Td>
                      <Td valign="top">{t(FORM_STAGE_LABEL[f.stage])} <span className="text-muted">v{f.version}</span></Td>
                      <Td valign="top">
                        {f.items.filter((it) => it.kind === 'text').map((it) => <div key={it.key}><span className="text-muted">{it.label} :</span> {dataText(String(f.answers[it.key] ?? ''), lang)}</div>)}
                        {f.items.some((it) => it.kind === 'check') && <div className="text-muted">{f.items.filter((it) => it.kind === 'check').length} {t('items ticked')}</div>}
                      </Td>
                      <Td valign="top">{f.filledByName}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : <EmptyState>{t('No form filled over the last 30 days.')}</EmptyState>}
          </SectionCard>
        </>
      )}

      {tab === 'equipment' && (
        <SectionCard title={t('Mobile equipment')} hint={String(equipment.length)} subtitle={t('Shared movable equipment kept by the facility: booked with the test that needs it (R-8).')} scroll>
          {equipment.length ? (
            <Table>
              <thead>
                <tr>
                  <Th>{t('Code')}</Th>
                  <Th>{t('Name')}</Th>
                </tr>
              </thead>
              <tbody>
                {equipment.map((e) => (
                  <tr key={e.code}>
                    <Td>{e.code}</Td>
                    <Td>{dataText(e.name, lang)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <EmptyState>{t('No mobile equipment.')}</EmptyState>
          )}
        </SectionCard>
      )}

      {tab === 'consumables' && stock && (
        <>
          <SectionCard title={t('Consumables')} hint={String(stock.items.filter((c) => c.active).length)}
            subtitle={t('Stock = receipts less uses, adjustments and discards, kept as recorded. A lot expired is never used.')} scroll>
            {stock.items.length ? (
              <Table>
                <thead>
                  <tr>
                    <Th>{t('Consumable')}</Th>
                    <Th align="right">{t('Stock')}</Th>
                    <Th align="right">{t('Alert threshold')}</Th>
                    <Th>{t('Lots')}</Th>
                    <Th>{t('Alerts')}</Th>
                    {manager && <Th />}
                  </tr>
                </thead>
                <tbody>
                  {stock.items.map((c) => (
                    <tr key={c.id}>
                      <Td valign="top">{dataText(c.name, lang)}{!c.active && <div className="text-muted">{t('Set aside')}</div>}</Td>
                      <Td valign="top" align="right" numeric>{`${c.stock.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-GB')} ${c.unit}`}</Td>
                      <Td valign="top" align="right" numeric>{c.threshold == null ? '—' : `${c.threshold.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-GB')} ${c.unit}`}</Td>
                      <Td valign="top">
                        {c.lots.length ? c.lots.map((l) => (
                          <div key={l.id}>{`${dataText(l.lotRef, lang)} · ${l.left.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-GB')} ${c.unit}`}{l.expiresOn && <span className="text-muted">{` · ${t('expires')} ${fmtDate(l.expiresOn, lang)}`}</span>}</div>
                        )) : '—'}
                      </Td>
                      <Td valign="top">{c.alerts.length ? c.alerts.map((a, i) => <Tag key={i} tone="accent" size="sm">{`${t(ALERT_LABEL[a.kind])}${a.lotRef ? ` · ${a.lotRef}` : ''}`}</Tag>) : '—'}</Td>
                      {manager && (
                        <Td valign="top">
                          {c.active && <ReceiveLotForm consumableId={c.id} today={today} />}
                          <CorrectStockForm consumableId={c.id} lots={c.lots.map((l) => ({ value: l.id, label: l.lotRef }))} />
                          <Folded summary="Change" size="xs" variant="ghost"><ConsumableForm facilityCode={facility.code} current={c} /></Folded>
                        </Td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <EmptyState>{t('No consumable followed in this facility.')}</EmptyState>
            )}
          </SectionCard>
          <SectionCard title={t('Needs per test type')} hint={String(stock.requirements.length)}>
            {stock.requirements.length ? (
              <Table>
                <thead><tr><Th>{t('Test type')}</Th><Th>{t('Consumable')}</Th><Th align="right">{t('Quantity per test')}</Th></tr></thead>
                <tbody>
                  {stock.requirements.map((r) => (
                    <tr key={`${r.testTypeCode}-${r.consumableId}`}><Td>{r.testTypeCode}</Td><Td>{dataText(r.consumable, lang)}</Td><Td align="right" numeric>{`${r.quantity.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-GB')} ${r.unit}`}</Td></tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <EmptyState>{t('No test type uses these consumables yet.')}</EmptyState>
            )}
          </SectionCard>
          <SectionCard title={t('Moves of the stock')} hint={String(stock.moves.length)} subtitle={t('Last 30 days, newest first; kept as recorded.')} scroll>
            {stock.moves.length ? (
              <Table>
                <thead><tr><Th>{t('When')}</Th><Th>{t('Consumable')}</Th><Th>{t('Move')}</Th><Th align="right">{t('Quantity')}</Th><Th>{t('Lot')}</Th><Th>{t('By')}</Th></tr></thead>
                <tbody>
                  {stock.moves.map((m) => (
                    <tr key={m.id}>
                      <Td>{fmtInstant(m.at, lang)}</Td>
                      <Td>{dataText(m.consumable, lang)}</Td>
                      <Td>{t(MOVE_KIND_LABEL[m.kind])}{m.bookingRef ? ` · ${m.bookingRef}` : ''}{m.reason ? <div className="text-muted">{dataText(m.reason, lang)}</div> : null}</Td>
                      <Td align="right" numeric>{`${m.quantity > 0 ? '+' : ''}${m.quantity.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-GB')} ${m.unit}`}</Td>
                      <Td>{m.lotRef ? dataText(m.lotRef, lang) : '—'}</Td>
                      <Td>{dataText(m.byName, lang)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <EmptyState>{t('No move over the last 30 days.')}</EmptyState>
            )}
          </SectionCard>
        </>
      )}

      {tab === 'rates' && rates && (
        <SectionCard title={t('Chargeback rates')} hint={String(rates.filter((r) => !r.withdrawn).length)}
          subtitle={t('Hours billed: the realised time of a test done, the booked slot of a booking not held (X-19). The statement of the month is in the monthly report.')} scroll>
          {rates.length ? (
            <Table>
              <thead>
                <tr>
                  <Th>{t('Resource')}</Th>
                  <Th>{t('Entity')}</Th>
                  <Th align="right">{t('Rate (€ per hour)')}</Th>
                  <Th>{t('From')}</Th>
                  <Th>{t('Entered by')}</Th>
                  <Th>{t('Status')}</Th>
                </tr>
              </thead>
              <tbody>
                {rates.map((r) => (
                  <tr key={r.id}>
                    <Td>{r.resourceCode}</Td>
                    <Td>{r.entityCode ?? t('Every entity')}</Td>
                    <Td align="right" numeric>{euros(r.centsPerHour).toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-GB', { minimumFractionDigits: 2 })} €</Td>
                    <Td>{fmtDate(r.validFrom, lang)}</Td>
                    <Td>{dataText(r.createdByName, lang)}</Td>
                    <Td>{r.withdrawn ? t('Withdrawn') : manager ? <WithdrawRateButton id={r.id} /> : t('In force')}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <EmptyState>{t('No rate: the bookings of this facility are not charged.')}</EmptyState>
          )}
        </SectionCard>
      )}

      {tab === 'api' && apiList && (
        <SectionCard title={t('Bench systems')} hint={String(apiList.filter((c) => !c.revoked).length)}
          subtitle={t('Supervision of a bench, LIMS or acquisition PC reading /api/v1 with its token; its webhook receives each event of the facility, signed (docs/API.md).')} scroll>
          {apiList.length ? (
            <Table>
              <thead>
                <tr>
                  <Th>{t('Name')}</Th>
                  <Th>{t('Webhook')}</Th>
                  <Th>{t('Last read')}</Th>
                  <Th>{t('Last delivery')}</Th>
                  <Th>{t('Status')}</Th>
                </tr>
              </thead>
              <tbody>
                {apiList.map((c) => (
                  <tr key={c.id}>
                    <Td>{dataText(c.label, lang)}</Td>
                    <Td>{c.webhookUrl ? (manager ? dataText(c.webhookUrl, lang) : t('Yes')) : '—'}</Td>
                    <Td>{c.lastSeenAt ? fmtInstant(new Date(c.lastSeenAt), lang) : '—'}</Td>
                    <Td>
                      {c.lastDeliveryAt ? fmtInstant(new Date(c.lastDeliveryAt), lang) : '—'}
                      {c.lastError ? ` · ${t('Failing')} (${c.failures}) · ${c.lastError}` : ''}
                    </Td>
                    <Td>
                      {c.revoked ? t('Revoked') : manager ? (
                        <>
                          {c.webhookUrl && <RenewSecretButton id={c.id} />}
                          <RevokeApiClientButton id={c.id} />
                        </>
                      ) : t('Active')}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <EmptyState>{t('No bench system reads this facility.')}</EmptyState>
          )}
        </SectionCard>
      )}

      {tab === 'measurement' && measure && (
        <>
          <SectionCard title={t('Kiosks and sensors')} hint={String(measure.devices.filter((d) => !d.revoked).length)}
            subtitle={t('Real occupancy measured without a declaration: a kiosk at the entrance, an agent on the bench PC, an interlock or a badge reader (X-8).')} scroll>
            {measure.devices.length ? (
              <Table>
                <thead>
                  <tr>
                    <Th>{t('Resource')}</Th>
                    <Th>{t('Kind')}</Th>
                    <Th>{t('Name')}</Th>
                    <Th>{t('Last event')}</Th>
                    <Th>{t('Status')}</Th>
                  </tr>
                </thead>
                <tbody>
                  {measure.devices.map((d) => (
                    <tr key={d.id}>
                      <Td>{d.resourceCode}</Td>
                      <Td>{t(DEVICE_KIND_LABEL[d.kind as DeviceKind] ?? d.kind)}</Td>
                      <Td>{dataText(d.label, lang)}</Td>
                      <Td>{d.lastSeenAt ? fmtInstant(new Date(d.lastSeenAt), lang) : '—'}</Td>
                      <Td>{d.revoked ? t('Revoked') : manager ? <RevokeDeviceButton id={d.id} /> : t('Active')}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <EmptyState>{t('No kiosk or sensor: tests are started and ended in My schedule.')}</EmptyState>
            )}
          </SectionCard>
          <SectionCard title={t('Uses without a booking')} hint={String(measure.unbooked.length)} subtitle={t('Last 30 days. Not counted in the utilisation: book the slot, or ask the users of the resource to.')} scroll>
            {measure.unbooked.length ? (
              <Table>
                <thead>
                  <tr>
                    <Th>{t('Resource')}</Th>
                    <Th>{t('From')}</Th>
                    <Th>{t('To')}</Th>
                    <Th>{t('Device')}</Th>
                  </tr>
                </thead>
                <tbody>
                  {measure.unbooked.map((u) => (
                    <tr key={`${u.resourceCode}-${u.from}`}>
                      <Td>{u.resourceCode}</Td>
                      <Td>{fmtInstant(new Date(u.from), lang)}</Td>
                      <Td>{u.to ? fmtInstant(new Date(u.to), lang) : t('In progress')}</Td>
                      <Td>{dataText(u.deviceLabel, lang)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <EmptyState>{t('No use without a booking.')}</EmptyState>
            )}
          </SectionCard>
          <SectionCard title={t('Events received')} hint={String(measure.events.length)} subtitle={t('Last 30 days, newest first; kept as received.')} scroll>
            {measure.events.length ? (
              <Table>
                <thead>
                  <tr>
                    <Th>{t('When')}</Th>
                    <Th>{t('Resource')}</Th>
                    <Th>{t('Device')}</Th>
                    <Th>{t('Event')}</Th>
                    <Th>{t('Outcome')}</Th>
                  </tr>
                </thead>
                <tbody>
                  {measure.events.map((e) => (
                    <tr key={e.id}>
                      <Td>{fmtInstant(new Date(e.at), lang)}</Td>
                      <Td>{e.resourceCode}</Td>
                      <Td>{dataText(e.device, lang)}</Td>
                      <Td>{t(e.kind === 'start' ? 'Start' : 'Stop')}</Td>
                      <Td>
                        {t(OCCUPANCY_OUTCOME_LABEL[e.outcome as OccupancyOutcome] ?? e.outcome)}
                        {e.bookingRef ? ` · ${e.bookingRef}${e.project ? ` · ${e.project}` : ''}` : ''}
                        {e.note ? ` · ${t(e.note)}` : ''}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <EmptyState>{t('No event received.')}</EmptyState>
            )}
          </SectionCard>
        </>
      )}
    </>
  );
}
