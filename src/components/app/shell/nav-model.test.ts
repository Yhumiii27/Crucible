import { describe, expect, it } from 'vitest';
import { baseNav, baseNavProblems } from '@norma/charte/ds/base-nav';
import { railProblem, railRows } from '@norma/charte/ds/coque-rules';
import { ROLE_KEYS } from '@/config/roles';
import { buildNav, facilityCodeOf, facilityTabOf, hiddenBaseEntries, swapFacilityInPath } from './nav-model';

const keys = (es: { key: string }[]) => es.map((e) => e.key);

describe('sidebar model (Norma 3.4: one icon per section, the facility sheet as one object)', () => {
  it('a project lead: the incidents, the facilities with the current one, the projects', () => {
    const home = buildNav('project_lead', '/', 'LAB67');
    expect(home.sections.map((s) => [s.key, keys(s.entries)])).toEqual([
      ['planning', ['incidents']],
      ['facility', ['facilities', 'facility']],
      ['reference', ['projects']],
    ]);
    expect(buildNav('project_lead', '/projects').sections[2].entries.find((e) => e.active)?.key).toBe('projects');
  });

  it('the coordinator: My schedule and "To decide" in Planning; on a facility sheet, its entry is active (its tabs are on the sheet)', () => {
    const nav = buildNav('coordinator', '/facilities/PDE/inspections', 'LAB67');
    expect(keys(nav.sections[0].entries)).toEqual(['my-schedule', 'load', 'decide', 'propose', 'conflicts', 'incidents']);
    expect(buildNav('coordinator', '/my/decisions').sections[0].entries.find((e) => e.active)?.key).toBe('decide');
    expect(nav.facility).toBe('PDE');
    const fac = nav.sections.find((s) => s.key === 'facility')!;
    expect(fac.active).toBe(true);
    expect(fac.entries.map((e) => [e.key, e.label, e.href, e.active])).toEqual([
      ['facilities', 'Facilities', '/facilities', false],
      ['facility', 'PDE', '/facilities/PDE', true],
    ]);
    // Elsewhere, the entry opens the last facility used; without one, the list only.
    expect(buildNav('coordinator', '/load', 'LAB67').sections.find((s) => s.key === 'facility')!.entries[1].href).toBe('/facilities/LAB67');
    expect(keys(buildNav('coordinator', '/load').sections.find((s) => s.key === 'facility')!.entries)).toEqual(['facilities']);
    expect(buildNav('coordinator', '/facilities').sections.find((s) => s.key === 'facility')!.entries[0].active).toBe(true);
  });

  it('the R&D director: planning, facilities, reference, steering and the organisation', () => {
    const nav = buildNav('rd_director', '/admin/organisation');
    expect(nav.sections.map((s) => s.key)).toEqual(['planning', 'facility', 'reference', 'steering', 'admin']);
    expect(keys(nav.sections[2].entries)).toEqual(['projects', 'people', 'rules']);
    expect(keys(nav.sections[4].entries)).toEqual(['admin-org']);
    expect(nav.sections[4].active).toBe(true);
  });

  it('the administrator: the common block and the administration only', () => {
    const nav = buildNav('admin', '/admin/users');
    expect(nav.sections.map((s) => s.key)).toEqual(['admin']);
    expect(nav.sections[0].entries.find((e) => e.active)?.key).toBe('admin-users');
  });

  it('the facility tabs are paths; the switcher keeps the tab of a facility sheet, and opens the first tab from elsewhere', () => {
    expect(facilityCodeOf('/facilities/LAB%2067')).toBe('LAB 67');
    expect(facilityCodeOf('/planning')).toBeNull();
    expect(facilityTabOf('/facilities/PDE/calendar')).toBe('calendar');
    expect(facilityTabOf('/facilities/PDE', 'rates')).toBe('rates');
    expect(facilityTabOf('/facilities/PDE')).toBe('resources');
    expect(swapFacilityInPath('/facilities/PDE/calendar', null, 'LAB67')).toBe('/facilities/LAB67/calendar');
    expect(swapFacilityInPath('/facilities/PDE', 'calendar', 'LAB67')).toBe('/facilities/LAB67/calendar');
    expect(swapFacilityInPath('/facilities/PDE', 'nope', 'LAB67')).toBe('/facilities/LAB67');
    expect(swapFacilityInPath('/load', 'calendar', 'LAB67')).toBe('/facilities/LAB67');
  });

  it('the common block of the suite (Norma 2.4): Home, My tasks, My approvals, then the planning and the needs by right', () => {
    const ids = (role: Parameters<typeof hiddenBaseEntries>[0]) => baseNav('crucible', { hidden: hiddenBaseEntries(role) }).map((e) => [e.id, e.href]);
    expect(ids('project_lead')).toEqual([['home', '/'], ['tasks', '/my/tasks'], ['approvals', '/my/approvals'], ['planning', '/planning'], ['myneeds', '/my/needs']]);
    expect(ids('coordinator').map(([id]) => id)).toEqual(['home', 'tasks', 'approvals', 'planning']);
    expect(ids('admin').map(([id]) => id)).toEqual(['home', 'tasks', 'approvals']);
    for (const role of ['project_lead', 'coordinator', 'admin'] as const) expect(baseNavProblems(baseNav('crucible', { hidden: hiddenBaseEntries(role) }))).toEqual([]);
  });

  it('the rail of every profile fits a 1366 × 768 screen (COQUE.md § 2 quater: 5 sections, 12 rows at most)', () => {
    const rows: Record<string, number> = {};
    for (const role of ROLE_KEYS) {
      const shape = { base: baseNav('crucible', { hidden: hiddenBaseEntries(role) }).length, sections: buildNav(role, '/', 'PDE').sections.length };
      expect(railProblem(shape), role).toBeNull();
      rows[role] = railRows(shape);
    }
    // The R&D director has no « My test needs » (project lead, partner): 4 + 5 sections + the person.
    expect(rows.rd_director).toBe(10);
    expect(rows.admin).toBe(5);
  });
});
