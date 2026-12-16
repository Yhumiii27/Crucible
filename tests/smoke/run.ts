// Smoke test of a running Crucible (production build, demo data set): health, the pages of each profile, the visibility rules
// over HTTP (U-3: a partner sees laboratoire 67 only, a confidential project stays in its team), the security headers and the
// French rendering.
//   CRUCIBLE_SMOKE_URL=http://127.0.0.1:3510 npx tsx tests/smoke/run.ts
const BASE = (process.env.CRUCIBLE_SMOKE_URL || 'http://127.0.0.1:3510').replace(/\/+$/, '');

let failures = 0;
function check(ok: boolean, what: string): void {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failures++;
}

async function get(path: string, role?: string): Promise<{ status: number; body: string; headers: Headers }> {
  const r = await fetch(BASE + path, { headers: role ? { cookie: `crucible-role=${role}` } : {}, redirect: 'manual' });
  return { status: r.status, body: await r.text(), headers: r.headers };
}

const facilityCodes = (html: string) => [...new Set(html.match(/\b(LAB67|PDE)\b(?=<)/g) ?? [])].sort();
const projectCodes = (html: string) => [...new Set(html.match(/\b(RD|FR)-[A-Z]+\b/g) ?? [])].sort();

async function main(): Promise<void> {
  const health = await get('/api/health');
  check(health.status === 200 && JSON.parse(health.body).status === 'ok', 'GET /api/health → 200 ok');

  const home = await get('/', 'rd_director');
  check(home.status === 200 && home.body.includes('Bonjour, Hélène'), 'Home in French for the R&D director');
  check(!!home.headers.get('content-security-policy')?.includes("'nonce-"), 'per-request Content-Security-Policy with a nonce');
  check(home.headers.get('x-frame-options') === 'DENY', 'X-Frame-Options: DENY');

  const facilities: Record<string, string[]> = { rd_director: ['LAB67', 'PDE'], technician: ['LAB67', 'PDE'], partner: ['LAB67'] };
  for (const [role, want] of Object.entries(facilities)) {
    const r = await get('/facilities', role);
    check(r.status === 200 && JSON.stringify(facilityCodes(r.body)) === JSON.stringify(want), `facilities of ${role}: ${want.join(', ')}`);
  }
  const projects: Record<string, string[]> = {
    rd_director: ['FR-LYRA', 'RD-CASSIOPEE', 'RD-ORION', 'RD-VEGA'],
    coordinator: ['FR-LYRA', 'RD-ORION', 'RD-VEGA'],
    project_lead: ['RD-CASSIOPEE', 'RD-ORION'],
    partner: ['FR-LYRA'],
  };
  for (const [role, want] of Object.entries(projects)) {
    const r = await get('/projects', role);
    check(r.status === 200 && JSON.stringify(projectCodes(r.body)) === JSON.stringify(want), `projects of ${role}: ${want.join(', ')}`);
  }
  check((await get('/projects', 'technician')).status === 404, 'the project register is not in a technician’s workspace (404)');
  check((await get('/admin/users', 'rd_director')).status === 404, 'user administration refused to the R&D director (404)');
  check((await get('/admin/users', 'admin')).status === 200, 'user administration open to the administrator');
  const org = await get('/admin/organisation', 'rd_director');
  check(org.status === 200 && org.body.includes('Classe de priorité'), 'the R&D director records projects and their priority class');
  // CR-060: the Keystone project of each project (its name follows Keystone once pub_projets is granted).
  check(org.body.includes('Projet Keystone'), 'projects: the linked Keystone project is shown');
  check((await get('/facilities', 'admin')).status === 404, 'the administrator sees no business screen');

  // Delivery 2: resources, rules, bookings, utilisation.
  const plan = await get('/planning?week=2026-10-26', 'coordinator');
  check(plan.status === 200 && plan.body.includes('PDE-ONE-ZONE · PDE-PIL') && plan.body.includes('B-2026-0011'), 'planning: the PDE zones blocked by the pilot (P-2), the bookings of the week');
  const partnerPlan = await get('/planning?week=2026-10-26', 'partner');
  check(partnerPlan.status === 200 && partnerPlan.body.includes('Réservé · GROUPE') && !partnerPlan.body.includes('RD-ORION') && !partnerPlan.body.includes('PDE-PIL'), 'planning of Filiale partenaire: laboratoire 67 only, other entities’ tests masked (U-3)');
  check((await get('/facilities/LAB67', 'partner')).status === 200 && (await get('/facilities/PDE', 'partner')).status === 404, 'facility sheet: laboratoire 67 for the partner, the PDE does not exist for it');
  const sheet = await get('/facilities/PDE', 'facility_manager');
  check(sheet.status === 200 && sheet.body.includes('Vérification périodique des installations électriques'), 'facility sheet of the PDE: zones, rule, inspections');
  const rules = await get('/rules', 'safety');
  check(rules.status === 200 && rules.body.includes('PDE-ONE-ZONE') && rules.body.includes('Validée'), 'rules: the validated PDE rule for the safety officer');
  check((await get('/rules', 'partner')).status === 404, 'rules are not in the partner’s workspace');
  const dash = await get('/dashboard?from=2026-09-28&to=2026-10-22', 'rd_director');
  check(dash.status === 200 && dash.body.includes('Occupation par moyen') && dash.body.includes('Bloqué par une règle'), 'utilisation dashboard: rates per resource, blocked by a rule');
  const mine = await get('/my/schedule', 'technician');
  check(mine.status === 200 && mine.body.includes('B-2026-0010'), 'my schedule: today’s test of the PDE for its technician');
  // Delivery 3: milestones, needs, load forecast, connectors.
  const load = await get('/load', 'coordinator');
  check(load.status === 200 && load.body.includes('Goulots') && load.body.includes('PDE-ONE-ZONE') && load.body.includes('PDE-ONE-ZONE · Semaine du 14/12/2026 · dans 8 semaines'), 'load forecast: the PDE bottleneck 8 weeks ahead');
  check((await get('/load', 'project_lead')).status === 404, 'the load forecast is not in a project lead’s workspace');
  const needs = await get('/my/needs', 'project_lead');
  check(needs.status === 200 && needs.body.includes('N-2026-0001') && needs.body.includes('RD-CASSIOPEE'), 'my test needs: the needs of the project lead’s projects');
  const lyra = await get('/my/needs', 'partner');
  check(lyra.status === 200 && lyra.body.includes('N-2026-0005') && !lyra.body.includes('N-2026-0001'), 'my test needs of Filiale partenaire: its projects only');
  const orion = await get('/projects/RD-ORION', 'rd_director');
  check(orion.status === 200 && orion.body.includes('Revue de qualification') && orion.body.includes('N-2026-0004'), 'project sheet: milestones and needs');
  // CR-081: a done test of the project offers to record its result.
  check(orion.body.includes('Résultat') && orion.body.includes('Saisir le résultat'), 'project sheet: results of the tests, recorded from the sheet');
  check((await get('/projects/RD-ORION', 'partner')).status === 404 && (await get('/projects/RD-CASSIOPEE', 'coordinator')).status === 404, 'project sheet: outside the visibility, the project does not exist (U-3)');
  const conn = await get('/admin/connectors', 'admin');
  check(conn.status === 200 && conn.body.includes('crucible.pub_reservations') && conn.body.includes('Pas encore publiée'), 'connectors: published views and the views not published yet');
  // Delivery 4: people, engine, conflicts, substitutions, priority rules.
  const propose = await get('/propose', 'coordinator');
  check(propose.status === 200 && propose.body.includes('R-2026-0001') && propose.body.includes('Lancer le moteur') && propose.body.includes('Un contrôle, une maintenance ou un étalonnage arrive à échéance'), 'proposals: the demo run, its proposals and the need blocked by the inspection');
  // Delivery 10: the maintenance tab of a facility, with its plan form for the manager.
  const maintTab = await get('/facilities/PDE?tab=maintenance', 'facility_manager');
  check(maintTab.status === 200 && maintTab.body.includes('Maintenance et étalonnage') && maintTab.body.includes('Ajouter un plan de maintenance'), 'facility: the maintenance and calibration tab');
  // Delivery 12: the booking forms of a facility, with the template forms for the manager.
  const formsTab = await get('/facilities/PDE?tab=forms', 'facility_manager');
  check(formsTab.status === 200 && formsTab.body.includes('Check-list sécurité') && formsTab.body.includes('Créer le formulaire'), 'facility: the booking forms tab');
  // Delivery 14: the monthly report, its print button and its JSON export.
  const report = await get('/reports?month=2026-10', 'rd_director');
  check(report.status === 200 && report.body.includes('Rapport mensuel') && report.body.includes('Imprimer ou enregistrer en PDF') && report.body.includes('PDE-PIL'), 'report: the monthly report of the R&D director');
  // CR-074: the chargeback statement of the month and the rates of a facility.
  const charges = await get('/reports?month=2026-10&view=charges', 'rd_director');
  check(charges.status === 200 && charges.body.includes('Relevé de refacturation'), 'chargeback: the statement of the month');
  const rates = await get('/facilities/LAB67?tab=rates', 'coordinator');
  check(rates.status === 200 && rates.body.includes('Tarifs de refacturation') && rates.body.includes('Ajouter un tarif'), 'chargeback: the rates of laboratoire 67, the coordinator adds one');
  // CR-076: the consumables of a facility.
  const stockTab = await get('/facilities/PDE?tab=consumables', 'facility_manager');
  check(stockTab.status === 200 && stockTab.body.includes('Mouvements du stock') && stockTab.body.includes('Ajouter un consommable'), 'consumables: stock of the PDE, the manager adds one');
  check((await get('/reports', 'project_lead')).status === 404, 'the monthly report is not in a project lead’s workspace');
  const conflictsPage = await get('/conflicts', 'coordinator');
  check(conflictsPage.status === 200 && conflictsPage.body.includes('C-2026-0001') && conflictsPage.body.includes('Recommandée') && conflictsPage.body.includes('Essai de sécurité ou réglementaire'), 'conflicts: the PDE sheet, its recommendation and the rule cited');
  check((await get('/conflicts', 'project_lead')).status === 404, 'conflicts are not in a project lead’s workspace');
  const peoplePage = await get('/people', 'facility_manager');
  check(peoplePage.status === 200 && peoplePage.body.includes('Karim Benali') && peoplePage.body.includes('PYRO'), 'people and skills of the PDE');
  const rulesPage = await get('/rules', 'rd_director');
  check(rulesPage.status === 200 && rulesPage.body.includes('NT-RD-0142') && rulesPage.body.includes('Règles de priorité'), 'rules: the validated substitution and the priority rules');
  // Delivery 5: incidents and scenarios, notifications, steering complements.
  const inc = await get('/incidents', 'coordinator');
  check(inc.status === 200 && inc.body.includes('Déclarer un aléa') && inc.body.includes('Simuler « et si ? »') && inc.body.includes('Déclarer une urgence'), 'incidents: declare, what-if and urgency for the coordinator');
  const techInc = await get('/incidents', 'technician');
  check(techInc.status === 200 && techInc.body.includes('Déclarer un aléa') && !techInc.body.includes('Déclarer une urgence'), 'incidents: the technician declares, never an urgency');
  const bellPage = await get('/notifications', 'coordinator');
  check(bellPage.status === 200 && bellPage.body.includes('Aucune notification.'), 'notifications: the coordinator’s bell (the demo run was the coordinator’s own: nothing to notify)');
  check((await get('/notifications', 'admin')).status === 404, 'the administrator has no bell');
  const steer = await get('/dashboard?from=2026-09-28&to=2026-10-22', 'rd_director');
  check(steer.status === 200 && steer.body.includes('Tendance hebdomadaire') && steer.body.includes('Valeur de la capacité inoccupée') && steer.body.includes('Retards imputables aux moyens'), 'dashboard: weekly trend, value of the unused capacity, delays due to the resources');
  // Delivery 5b: Keystone's shell — page search, header tools, "To decide", facility tabs, CSV export. Norma 3.4: one icon per
  // section (no theme headings any more), the current page's section open.
  const shell = await get('/load', 'coordinator');
  check(shell.status === 200 && shell.body.includes('Aller à une page…') && shell.body.includes('Date d’état') && shell.body.includes('Sections du menu') && shell.body.includes('Planification') && shell.body.includes('Plan de charge'), 'shell: page search, status date, menu sections');
  const objTabs = await get('/facilities/PDE/calendar', 'coordinator');
  check(objTabs.status === 200 && objTabs.body.includes('Sections de l’installation') && objTabs.body.includes('Contrôles et entretien') && objTabs.body.includes('Changer d’installation'), 'facility sheet: object tabs by path, switcher in the header');
  check((await get('/facilities/PDE/nope', 'coordinator')).status === 404, 'facility sheet: an unknown tab is not found');
  const decide = await get('/my/decisions', 'coordinator');
  check(decide.status === 200 && decide.body.includes('C-2026-0001') && decide.body.includes('R-2026-0001') && decide.body.includes('Arbitrer'), 'to decide: the conflict and the proposals of the coordinator');
  check((await get('/my/decisions', 'project_lead')).status === 404, '"To decide" is not in a project lead’s workspace');
  const tab = await get('/facilities/PDE?tab=inspections', 'facility_manager');
  check(tab.status === 200 && tab.body.includes('Vérification périodique des installations électriques') && tab.body.includes('Prochaine étape'), 'facility sheet: inspections tab and next step');
  check((await get('/load?from=8', 'coordinator')).status === 200 && (await get('/load?view=quarters', 'coordinator')).body.includes('Enveloppes par trimestre'), 'load forecast: window navigation and quarters');
  const csv = await get('/api/export/propose', 'coordinator');
  check(csv.status === 200 && (csv.headers.get('content-type') ?? '').startsWith('text/csv') && csv.body.includes('N-2026-0006'), 'export: CSV of the proposals');
  check((await get('/api/export/propose', 'partner')).status === 404, 'export: refused outside the workspace');
  // Delivery 6: the assistant — its button on every screen, the "Why?" and "Explain" shortcuts, drafts that do not belong to the
  // viewer are ignored (the forms open empty).
  const why = await get('/propose', 'coordinator');
  check(why.status === 200 && why.body.includes('Assistant IA') && why.body.includes('Pourquoi ?'), 'assistant: the header button and the "Why?" of the proposals');
  const explain = await get('/conflicts?ref=C-2026-0001&turn=00000000-0000-0000-0000-000000000000', 'coordinator');
  check(explain.status === 200 && explain.body.includes('Expliquer') && !explain.body.includes('Rédigé par l’assistant'), 'assistant: "Explain" on a conflict; an unknown exchange prefills nothing');
  check((await get('/my/needs?draft=not-a-uuid', 'project_lead')).status === 200, 'assistant: a bad draft reference opens the needs page as usual');
  check(!(await get('/admin/users', 'admin')).body.includes('Assistant IA'), 'assistant: no assistant for the administrator');
  // The pilot: its checklist and, for the R&D director, the form that sets it.
  const pilot = await get('/pilot', 'rd_director');
  check(pilot.status === 200 && pilot.body.includes('Liste de contrôle du démarrage') && pilot.body.includes('Définir le pilote'), 'pilot: checklist of the start and the form of the R&D director');
  const pilotCoord = await get('/pilot', 'coordinator');
  check(pilotCoord.status === 200 && !pilotCoord.body.includes('Définir le pilote'), 'pilot: the coordinator reads it, does not set it');
  check((await get('/pilot', 'project_lead')).status === 404, 'pilot: not in a project lead’s workspace');
  // CR-071: the occupancy measurement tab; the device and kiosk routes need their token (no session needed, nothing opened without it).
  const measure = await get('/facilities/PDE?tab=measurement', 'facility_manager');
  check(measure.status === 200 && measure.body.includes('Bornes et capteurs') && measure.body.includes('Ajouter une borne ou un capteur'), 'measurement: kiosks and sensors of the PDE, the manager adds one');
  const measureTech = await get('/facilities/PDE?tab=measurement', 'technician');
  check(measureTech.status === 200 && !measureTech.body.includes('Ajouter une borne ou un capteur'), 'measurement: the technician reads it, adds nothing');
  const event = await fetch(`${BASE}/api/occupancy`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"event":"start"}' });
  check(event.status === 401, 'POST /api/occupancy without a device token → 401');
  check((await get(`/kiosk/crd_${'x'.repeat(43)}`)).status === 404, 'a kiosk with an unknown token is not found');
  // CR-072: calendar subscriptions from the bell page; an unknown address is not found.
  const agenda = await get('/notifications', 'project_lead');
  check(agenda.status === 200 && agenda.body.includes('Agendas Outlook et Teams') && agenda.body.includes('S’abonner depuis Outlook'), 'calendars: the Outlook and Teams subscriptions of the bell page');
  check((await get(`/api/calendar/crc_${'x'.repeat(43)}.ics`)).status === 404, 'a calendar address with an unknown token is not found');
  // CR-083: the bench systems tab; the REST API needs its token (no session needed, nothing opened without it).
  const apiTab = await get('/facilities/PDE?tab=api', 'facility_manager');
  check(apiTab.status === 200 && apiTab.body.includes('Systèmes de bancs') && apiTab.body.includes('Ajouter un système de banc'), 'API: bench systems of the PDE, the manager adds one');
  const apiTabTech = await get('/facilities/PDE?tab=api', 'technician');
  check(apiTabTech.status === 200 && !apiTabTech.body.includes('Ajouter un système de banc'), 'API: the technician reads the tab, adds nothing');
  const api = await fetch(`${BASE}/api/v1/bookings`);
  check(api.status === 401 && (api.headers.get('content-type') ?? '').includes('application/json'), 'GET /api/v1/bookings without an API token → 401 (JSON)');
  check((await get('/propose', 'partner')).status === 404, 'a screen outside the profile’s workspace is not found');
  check((await get('/nowhere', 'rd_director')).status === 404, 'an unknown path is not found');

  if (failures) {
    console.error(`${failures} smoke check(s) failed`);
    process.exit(1);
  }
  console.log('All smoke checks passed');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
