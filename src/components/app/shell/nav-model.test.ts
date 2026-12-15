import { describe, expect, it } from 'vitest';
import { baseNav, baseNavProblems } from '@norma/charte/ds/base-nav';
import { buildNav, facilityCodeOf, hiddenBaseEntries, swapFacilityInPath } from './nav-model';

const keys = (es: { key: string }[]) => es.map((e) => e.key);

describe('sidebar model (delivery 5b: themes, Facility section)', () => {
  it('a project lead: the common block holds Home, the planning and their needs; the arbitration theme, the facility tabs, reference', () => {
    const home = buildNav('project_lead', '/');
    expect(keys(home.fixed)).toEqual([]);
    expect(home.sections.map((s) => s.key)).toEqual(['planning', 'facility', 'reference']);
    expect(home.sections[0].groups.map((g) => [g.label, keys(g.entries)])).toEqual([['Proposals & arbitration', ['incidents']]]);
    expect(buildNav('project_lead', '/projects').sections[2].groups[0].entries.find((e) => e.active)?.key).toBe('projects');
  });

  it('the coordinator: My schedule and "To decide" in the Planning section, the tabs of the facility of the URL with the active one', () => {
    const nav = buildNav('coordinator', '/facilities/PDE', 'inspections', 'LAB67');
    expect(keys(nav.fixed)).toEqual([]);
    expect(nav.sections[0].groups.map((g) => [g.label, keys(g.entries)])).toEqual([
      ['Schedule & load', ['my-schedule', 'load']],
      ['Proposals & arbitration', ['decide', 'propose', 'conflicts', 'incidents']],
    ]);
    expect(buildNav('coordinator', '/my/decisions').sections[0].groups[1].entries[0].active).toBe(true);
    expect(nav.facility).toBe('PDE');
    const fac = nav.sections.find((s) => s.key === 'facility')!;
    expect(fac.active).toBe(true);
    expect(fac.groups[0].entries.map((e) => [e.key, e.href, e.active])).toEqual([
      ['facility:resources', '/facilities/PDE', false],
      ['facility:calendar', '/facilities/PDE?tab=calendar', false],
      ['facility:inspections', '/facilities/PDE?tab=inspections', true],
      ['facility:maintenance', '/facilities/PDE?tab=maintenance', false],
      ['facility:forms', '/facilities/PDE?tab=forms', false],
      ['facility:equipment', '/facilities/PDE?tab=equipment', false],
      ['facility:measurement', '/facilities/PDE?tab=measurement', false],
      ['facility:api', '/facilities/PDE?tab=api', false],
      ['facility:rates', '/facilities/PDE?tab=rates', false],
      ['facility:consumables', '/facilities/PDE?tab=consumables', false],
    ]);
    // Elsewhere, the tabs point at the last facility used.
    expect(buildNav('coordinator', '/load', null, 'LAB67').sections.find((s) => s.key === 'facility')!.groups[0].entries[0].href).toBe('/facilities/LAB67');
    // Without one, they wait for a facility to be chosen.
    expect(buildNav('coordinator', '/load').sections.find((s) => s.key === 'facility')!.groups[0].entries[0].href).toBeNull();
  });

  it('the R&D director: planning, facility, reference, steering and the organisation', () => {
    const nav = buildNav('rd_director', '/admin/organisation');
    expect(nav.sections.map((s) => s.key)).toEqual(['planning', 'facility', 'reference', 'steering', 'admin']);
    expect(keys(nav.sections[4].groups[0].entries)).toEqual(['admin-org']);
    expect(nav.sections[4].active).toBe(true);
  });

  it('the administrator: the common block and the administration only', () => {
    const nav = buildNav('admin', '/admin/users');
    expect(keys(nav.fixed)).toEqual([]);
    expect(nav.sections.map((s) => s.key)).toEqual(['admin']);
    expect(nav.sections[0].groups[0].entries.find((e) => e.active)?.key).toBe('admin-users');
  });

  it('the facility switcher keeps the tab of a facility sheet, and opens the first tab from elsewhere', () => {
    expect(facilityCodeOf('/facilities/LAB%2067')).toBe('LAB 67');
    expect(facilityCodeOf('/planning')).toBeNull();
    expect(swapFacilityInPath('/facilities/PDE', 'calendar', 'LAB67')).toBe('/facilities/LAB67?tab=calendar');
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
});
