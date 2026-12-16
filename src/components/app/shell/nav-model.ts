// Sidebar model (pure): the entries a profile sees, by section, with the active one (derived from Arche's delivery 4b, itself
// Keystone's shell). Norma 3.4 (charte/COQUE.md § 2 quater, owner 16 Dec 2026): after the common block of the suite (Home,
// My tasks, My approvals, Test planning, My test needs: `BaseNav`), one icon per section — Planning, Facilities, Reference,
// Steering, Administration — whose pages open in an accordion (expanded bar) or a flyout (rail). The facility sheet is one
// object: its ten tabs are the object tabs at the top of the sheet (`FACILITY_TAB_GROUPS`), never sidebar entries; the
// Facilities section holds the list and the current facility (the one of the URL, else the last one used). Screens of one
// object other than the facility (a project) and screens reached from the header (the bell) are not listed.
import { FACILITY_TABS, facilityTabHref, isFacilityTab, type FacilityTab } from '@/config/facility-tabs';
import type { RoleKey } from '@/config/roles';
import { BASE_SCREENS, SCREENS, SECTION_LABEL, canSee, matchScreen, screenHref, type ScreenId, type Section } from '@/config/screens';

export interface NavEntry {
  /** Screen id. */
  key: string;
  /** Icon: the screen's. */
  icon: ScreenId;
  /** EN source string (the current facility: its code, shown with its typed name). */
  label: string;
  href: string;
  active: boolean;
}

export interface NavSection {
  key: Exclude<Section, 'fixed'>;
  /** EN source string. */
  label: string;
  /** The section holds the active entry. */
  active: boolean;
  entries: NavEntry[];
}

/** The facility code of a facility path ("/facilities/PDE" → "PDE"), else null. */
export function facilityCodeOf(pathname: string): string | null {
  const m = /^\/facilities\/([^/?]+)/.exec(pathname);
  return m ? decodeURIComponent(m[1]) : null;
}

/** The tab of a facility path (`/facilities/PDE/calendar`), else the former `?tab=` parameter, else the first tab. */
export function facilityTabOf(pathname: string, tab: string | null = null): FacilityTab {
  const seg = /^\/facilities\/[^/?]+\/([^/?]+)/.exec(pathname)?.[1];
  return isFacilityTab(seg) ? seg : isFacilityTab(tab) ? tab : FACILITY_TABS[0];
}

/** Same tab of another facility; outside a facility sheet, its first tab. */
export function swapFacilityInPath(pathname: string, tab: string | null, code: string): string {
  return facilityTabHref(code, facilityCodeOf(pathname) ? facilityTabOf(pathname, tab) : 'resources');
}

const SECTION_ORDER = ['planning', 'facility', 'reference', 'steering', 'admin'] as const;

export function buildNav(role: RoleKey, pathname: string, current: string | null = null): { sections: NavSection[]; facility: string | null } {
  const active = matchScreen(pathname)?.id ?? null;
  const code = facilityCodeOf(pathname) ?? current;
  const entry = (id: ScreenId, label: string): NavEntry => ({ key: id, icon: id, label, href: screenHref(id), active: id === active });
  const listed = SCREENS.filter((s) => canSee(role, s.id) && s.nav !== false && !s.path.includes('[code]') && !BASE_SCREENS.includes(s.id));
  const sections: NavSection[] = [];
  for (const key of SECTION_ORDER) {
    const entries = listed.filter((s) => s.section === key).map((s) => entry(s.id, s.title));
    if (key === 'facility' && code && canSee(role, 'facility')) {
      // The sheet of the current facility: one entry; its tabs are on the sheet.
      entries.push({ key: 'facility', icon: 'facility', label: code, href: facilityTabHref(code, 'resources'), active: active === 'facility' });
      if (active === 'facility') entries.forEach((e) => (e.active = e.key === 'facility'));
    }
    if (!entries.length) continue;
    sections.push({ key, label: SECTION_LABEL[key], active: entries.some((e) => e.active), entries });
  }
  return { sections, facility: code };
}

/** The business entries of the common block a profile may not open (« Test planning », « My test needs » follow the screens' rights). */
export function hiddenBaseEntries(role: RoleKey): string[] {
  return [...(canSee(role, 'planning') ? [] : ['planning']), ...(canSee(role, 'my-needs') ? [] : ['myneeds'])];
}
