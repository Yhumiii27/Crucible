// Screen registry (docs/spec/05-ecrans.md): id, route, title (EN source string), section and theme of the sidebar, the
// profiles that see it, and the delivery that builds it (a screen not built yet opens the "coming soon" page). Pure: no
// component, no server import, so server code, the proxy and scripts can load it. Icons are in ./screen-icons.ts. Delivery
// 5b (Keystone's shell): entries grouped by theme, an "Facility" section with the facility switcher (built by the nav model),
// the bell in the page header instead of the menu.
import type { RoleKey } from './roles';

export type ScreenId =
  | 'home' | 'tasks' | 'approvals' | 'notifications' | 'my-schedule' | 'my-needs' | 'decide'
  | 'planning' | 'load' | 'propose' | 'conflicts' | 'incidents'
  | 'facilities' | 'facility' | 'projects' | 'project' | 'people' | 'rules'
  | 'dashboard' | 'pilot' | 'report'
  | 'admin-org' | 'admin-users' | 'admin-connectors';

export type Section = 'fixed' | 'planning' | 'facility' | 'reference' | 'steering' | 'admin';

/** `N2.4`: the common block of the suite (Norma 2.4, charte/COQUE.md § 2 bis). */
export type Delivery = 'L1' | 'L2' | 'L3' | 'L4' | 'L5' | 'L6' | 'Pilot' | 'L14' | 'N2.4';

export interface ScreenDef {
  id: ScreenId;
  /** Route pattern; `[code]` is an object code. */
  path: string;
  title: string;
  section: Section;
  /** Profiles that see it; the others get nothing. */
  roles: readonly RoleKey[] | 'all';
  /** Delivery that builds it (docs/PLAN.md). */
  delivery: Delivery;
  /** Theme of the section (EN source string) the entry is grouped under. */
  group?: string;
  /** False: reached from the page header or another screen, not listed in the menu. */
  nav?: boolean;
}

/** Every business profile (all but the administrator, who sees no business data). */
const BUSINESS: readonly RoleKey[] = ['rd_director', 'coordinator', 'safety', 'facility_manager', 'project_lead', 'technician', 'partner', 'viewer'];
const PLANNERS: readonly RoleKey[] = ['rd_director', 'coordinator', 'facility_manager', 'safety'];
/** Who has decisions to take: conflicts and scenarios to decide, proposals to accept (R&D director, coordinator), the safety veto. */
export const DECIDERS: readonly RoleKey[] = ['rd_director', 'coordinator', 'safety'];
const PLAN = 'Schedule & load';
const ARBITRATION = 'Proposals & arbitration';

export const SCREENS: readonly ScreenDef[] = [
  { id: 'home', path: '/', title: 'Home', section: 'fixed', roles: 'all', delivery: 'L1' },
  { id: 'notifications', path: '/notifications', title: 'Notifications', section: 'fixed', roles: BUSINESS, delivery: 'L5', nav: false },
  // The common block of the suite (Norma 2.4): Home, My tasks, My approvals, then « Test planning » and « My test needs ».
  { id: 'tasks', path: '/my/tasks', title: 'My tasks', section: 'fixed', roles: 'all', delivery: 'N2.4' },
  { id: 'approvals', path: '/my/approvals', title: 'My approvals', section: 'fixed', roles: 'all', delivery: 'N2.4' },
  { id: 'my-needs', path: '/my/needs', title: 'My test needs', section: 'fixed', roles: ['project_lead', 'partner'], delivery: 'L3' },
  { id: 'planning', group: PLAN, path: '/planning', title: 'Resource planning', section: 'planning', roles: BUSINESS, delivery: 'L2' },
  // « My schedule » and « To decide » left the fixed entries for the Planning section (COQUE.md § 2 bis.1): « To decide » is
  // Crucible's own share of « My approvals », kept as the screen where its decisions are taken.
  { id: 'my-schedule', group: PLAN, path: '/my/schedule', title: 'My schedule', section: 'planning', roles: ['coordinator', 'facility_manager', 'technician'], delivery: 'L2' },
  { id: 'load', group: PLAN, path: '/load', title: 'Load forecast', section: 'planning', roles: PLANNERS, delivery: 'L3' },
  { id: 'decide', group: ARBITRATION, path: '/my/decisions', title: 'To decide', section: 'planning', roles: DECIDERS, delivery: 'L5' },
  { id: 'propose', group: ARBITRATION, path: '/propose', title: 'Slot proposals', section: 'planning', roles: ['rd_director', 'coordinator'], delivery: 'L4' },
  { id: 'conflicts', group: ARBITRATION, path: '/conflicts', title: 'Conflicts & arbitration', section: 'planning', roles: ['rd_director', 'coordinator', 'safety'], delivery: 'L4' },
  { id: 'incidents', group: ARBITRATION, path: '/incidents', title: 'Incidents & scenarios', section: 'planning', roles: BUSINESS, delivery: 'L5' },
  { id: 'facilities', path: '/facilities', title: 'Facilities', section: 'reference', roles: BUSINESS, delivery: 'L1' },
  { id: 'facility', path: '/facilities/[code]', title: 'Facility', section: 'reference', roles: BUSINESS, delivery: 'L2' },
  { id: 'projects', path: '/projects', title: 'Projects', section: 'reference', roles: ['rd_director', 'coordinator', 'safety', 'facility_manager', 'project_lead', 'partner', 'viewer'], delivery: 'L1' },
  { id: 'project', path: '/projects/[code]', title: 'Project', section: 'reference', roles: ['rd_director', 'coordinator', 'safety', 'facility_manager', 'project_lead', 'partner', 'viewer'], delivery: 'L3' },
  { id: 'people', path: '/people', title: 'People & skills', section: 'reference', roles: ['rd_director', 'coordinator', 'facility_manager', 'safety'], delivery: 'L4' },
  { id: 'rules', path: '/rules', title: 'Rules', section: 'reference', roles: PLANNERS, delivery: 'L2' },
  { id: 'dashboard', path: '/dashboard', title: 'Utilisation dashboard', section: 'steering', roles: [...PLANNERS, 'partner'], delivery: 'L2' },
  { id: 'pilot', path: '/pilot', title: 'Pilot', section: 'steering', roles: PLANNERS, delivery: 'Pilot' },
  { id: 'report', path: '/reports', title: 'Monthly report', section: 'steering', roles: [...PLANNERS, 'partner'], delivery: 'L14' },
  { id: 'admin-org', path: '/admin/organisation', title: 'Entities, sites, facilities, projects', section: 'admin', roles: ['admin', 'rd_director'], delivery: 'L1' },
  { id: 'admin-users', path: '/admin/users', title: 'Users & roles', section: 'admin', roles: ['admin'], delivery: 'L1' },
  { id: 'admin-connectors', path: '/admin/connectors', title: 'Connectors', section: 'admin', roles: ['admin'], delivery: 'L3' },
];

export const SCREEN_BY_ID = Object.fromEntries(SCREENS.map((s) => [s.id, s])) as Record<ScreenId, ScreenDef>;

/** Section titles (EN source strings). */
export const SECTION_LABEL: Record<Exclude<Section, 'fixed'>, string> = {
  planning: 'Planning',
  facility: 'Facility',
  reference: 'Reference',
  steering: 'Steering',
  admin: 'Administration',
};

/** Screens built so far (the others open the "coming soon" page). */
export const BUILT: ReadonlySet<ScreenId> = new Set(SCREENS.filter((s) => s.delivery !== 'L6').map((s) => s.id));

/** True when the profile has the screen in its workspace. */
export function canSee(role: RoleKey, id: ScreenId): boolean {
  const r = SCREEN_BY_ID[id].roles;
  return r === 'all' || r.includes(role);
}

/** Screens shown by the common block of the sidebar (Norma 2.4, `BaseNav`), not repeated in the sections. */
export const BASE_SCREENS: readonly ScreenId[] = ['home', 'tasks', 'approvals', 'planning', 'my-needs'];

/** The URL of a screen (`code` for the screens of one object). */
export function screenHref(id: ScreenId, params: { code?: string } = {}): string {
  const p = SCREEN_BY_ID[id].path;
  if (!p.includes('[code]')) return p;
  if (!params.code) throw new Error(`screenHref(${id}) needs a code`);
  return p.replace('[code]', encodeURIComponent(params.code));
}

/** The screen a path shows (most specific pattern first), or null. */
export function matchScreen(pathname: string): ScreenDef | null {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const byLength = [...SCREENS].sort((a, b) => b.path.length - a.path.length);
  for (const s of byLength) {
    const re = new RegExp('^' + s.path.replace(/\[code\]/, '[^/]+').replace(/\//g, '\\/') + '(\\/.*)?$');
    if (s.path === '/' ? clean === '/' : re.test(clean)) return s;
  }
  return null;
}
