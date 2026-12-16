'use client';
// Sidebar (derived from Keystone's shell through Arche's delivery 4b, docs/spec/05), one level (Norma 3.4, charte/COQUE.md
// § 2 quater, owner 16 Dec 2026): brand, page search (⌘K), the common block of the suite (Norma 2.4, § 2 bis: `BaseNav` —
// Home, My tasks, My approvals, Test planning, My test needs; badges of the person's open tasks and approvals in the whole
// suite), then one icon per section — Planning, Facilities, Reference, Steering, Administration — opening its pages in an
// accordion (expanded bar) or a flyout (rail), with counts (decisions waiting, open proposals and conflicts). The facility
// sheet is one entry of the Facilities section (the facility of the URL, else the last one used, cookie crucible-facility);
// its tabs are on the sheet and its switcher in the sheet's header. At the bottom the person alone: "View as" (demo mode) or
// the account menu (Entra mode). Rendered with the charte's components (Sidebar, PageSearch, BaseNav, RailSections,
// RailSection, NavEntry). The language / display pair and the bell are in the page header.
import { Buildings, CalendarBlank, CaretUpDown, ChartBar, Check, Eye, GearSix, Stack, SignOut } from '@phosphor-icons/react/dist/ssr';
import type { Icon } from '@phosphor-icons/react';
import { BaseNav, BASE_ICONS } from '@norma/charte/ds/BaseNav';
import { baseNav } from '@norma/charte/ds/base-nav';
import { RailSection, RailSections } from '@norma/charte/ds/RailNav';
import { Sidebar as CoqueSidebar, NavEntry as NavEntryLink, PageSearch, type PageHit } from '@norma/charte/ds/Sidebar';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { cx } from '@/components/ds/cx';
import { ROLE_LABEL, type RoleKey } from '@/config/roles';
import { SCREEN_ICONS } from '@/config/screen-icons';
import type { Section } from '@/config/screens';
import { AUTH_PATHS } from '@/domain/auth';
import { useI18n } from '@/i18n/client';
import { setViewAs, switchRole } from '@/server/actions/preferences';
import type { FacilityOption } from './facility-switcher';
import { buildNav, hiddenBaseEntries, type NavEntry, type NavSection } from './nav-model';
import styles from './sidebar.module.css';
import { ToolLogo } from '@norma/charte/ds/ToolLogo';

export type { FacilityOption };

export interface SidebarPersona {
  role: RoleKey;
  name: string;
  initials: string;
}

export interface SidebarAccount {
  name: string;
  initials: string;
  role: RoleKey;
  roles: RoleKey[];
}

export interface SidebarProps {
  role: RoleKey;
  /** Demo mode: one persona per profile. */
  personas: SidebarPersona[];
  /** Entra mode: the signed-in user. */
  account: SidebarAccount | null;
  /** The facilities the viewer sees. */
  facilities: FacilityOption[];
  /** Last facility used (cookie crucible-facility), if still visible. */
  lastFacility: string | null;
  /** Counts next to an entry, by entry key. */
  badges?: Partial<Record<string, number>>;
  /** Badges of the common block: open tasks and approvals of the person in the whole suite (`baseCounts`). */
  counts?: { tasks: number; approvals: number };
}

/** Icon of each section in the rail (COQUE.md § 2 quater: required). */
const SECTION_ICONS: Record<Exclude<Section, 'fixed'>, Icon> = { planning: CalendarBlank, facility: Buildings, reference: Stack, steering: ChartBar, admin: GearSix };

/** Closes a popover on an outside click and on Escape. */
function useDismiss(open: boolean, setOpen: (v: boolean) => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, setOpen]);
  return ref;
}

export function Sidebar({ role, personas, account, facilities, lastFacility, badges = {}, counts }: SidebarProps) {
  const { t } = useI18n();
  const pathname = usePathname();
  const known = new Map(facilities.map((c) => [c.code, c]));
  // Without a facility in the URL: the last one used, else the viewer's first own facility, else the first one they see.
  const fallback = (lastFacility && known.has(lastFacility) ? lastFacility : null) ?? facilities.find((c) => c.mine)?.code ?? facilities[0]?.code ?? null;
  const nav = buildNav(role, pathname, fallback);

  const iconOf = (n: NavEntry): Icon => SCREEN_ICONS[n.icon] ?? Eye;
  // The current facility's entry: its typed name (or its code), shown as typed.
  const labelOf = (n: NavEntry) => (n.key === 'facility' ? (known.get(n.label)?.name ?? n.label) : t(n.label));
  // Every page the viewer may open, for the ⌘K page search.
  const hidden = hiddenBaseEntries(role);
  const pages: PageHit[] = useMemo(
    () => [
      ...baseNav('crucible', { counts, hidden: hiddenBaseEntries(role) }).map((e) => ({ href: e.href, label: t(e.label), icon: BASE_ICONS[e.icon], badge: e.badge || undefined })),
      ...nav.sections.flatMap((sec) =>
        sec.entries.map((e) => ({ href: e.href, label: e.key === 'facility' ? (known.get(e.label)?.name ?? e.label) : t(e.label), section: t(sec.label), icon: SCREEN_ICONS[e.icon] ?? Eye, badge: badges[e.key] || undefined })),
      ),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [nav, t, badges, counts, role, facilities],
  );
  const sectionBadge = (sec: NavSection) => sec.entries.reduce((n, e) => n + (badges[e.key] ?? 0), 0);

  return (
    <CoqueSidebar name="Crucible" logo={<ToolLogo code="crucible" />} footer={account ? <AccountMenu account={account} /> : <ViewAs role={role} personas={personas} />}>
      <PageSearch pages={pages}>
        <BaseNav tool="crucible" counts={counts} hidden={hidden} />
        <RailSections>
          {nav.sections.map((sec) => (
            <RailSection key={sec.key} label={t(sec.label)} icon={SECTION_ICONS[sec.key]} active={sec.active} badge={sectionBadge(sec) || undefined}>
              {sec.entries.map((n) => (
                <NavEntryLink key={n.key} href={n.href} label={labelOf(n)} icon={iconOf(n)} active={n.active} badge={badges[n.key] || undefined} item />
              ))}
            </RailSection>
          ))}
        </RailSections>
      </PageSearch>
    </CoqueSidebar>
  );
}

/** "View as" profile switcher of the demo mode. */
function ViewAs({ role, personas }: { role: RoleKey; personas: SidebarPersona[] }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [, startTransition] = useTransition();
  const ref = useDismiss(open, setOpen);
  const viewer = personas.find((p) => p.role === role) ?? personas[0];
  if (!viewer) return null;
  return (
    <div ref={ref} className={styles.viewAs}>
      {open && (
        <div className={cx('elev-md', styles.menu)} role="menu">
          <div className={styles.menuHead}>{t('View as')}</div>
          {personas.map((p) => (
            <button
              key={p.role}
              type="button"
              role="menuitemradio"
              aria-checked={p.role === role}
              className={cx(styles.persona, p.role === role && styles.personaOn)}
              onClick={() => {
                setOpen(false);
                startTransition(async () => {
                  await setViewAs(p.role);
                });
              }}
            >
              <span className={styles.avatarSm}>{p.initials}</span>
              <span className={styles.who}>
                <span className={styles.whoName}>{p.name}</span>
                <span className={styles.whoRole}>{t(ROLE_LABEL[p.role])}</span>
              </span>
            </button>
          ))}
        </div>
      )}
      <button type="button" className="coque-user" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}>
        <span className="coque-avatar">{viewer.initials}</span>
        <span className="coque-who">
          <span className="coque-who-name">{viewer.name}</span>
          <span className="coque-who-role">{t(ROLE_LABEL[viewer.role])}</span>
        </span>
        <CaretUpDown className="coque-user-caret" aria-hidden />
      </button>
    </div>
  );
}

/** Account menu of the signed-in user: active role among the roles held, sign out. */
function AccountMenu({ account }: { account: SidebarAccount }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [, startTransition] = useTransition();
  const ref = useDismiss(open, setOpen);
  return (
    <div ref={ref} className={styles.viewAs}>
      {open && (
        <div className={cx('elev-md', styles.menu)} role="menu">
          {account.roles.length > 1 && <div className={styles.menuHead}>{t('Active role')}</div>}
          {account.roles.length > 1 &&
            account.roles.map((r) => (
              <button
                key={r}
                type="button"
                role="menuitemradio"
                aria-checked={r === account.role}
                className={cx(styles.persona, r === account.role && styles.personaOn)}
                onClick={() => {
                  setOpen(false);
                  startTransition(async () => {
                    await switchRole(r);
                  });
                }}
              >
                <span className={styles.who}>
                  <span className={styles.whoName}>{t(ROLE_LABEL[r])}</span>
                </span>
                {r === account.role && <Check size={14} className={styles.roleCheck} />}
              </button>
            ))}
          {account.roles.length > 1 && <div className={styles.menuSep} />}
          <form method="post" action={AUTH_PATHS.signOut} className={styles.signOutForm}>
            <button type="submit" className={styles.persona}>
              <SignOut size={14} />
              <span className={styles.whoName}>{t('Sign out')}</span>
            </button>
          </form>
        </div>
      )}
      <button type="button" className="coque-user" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}>
        <span className="coque-avatar">{account.initials}</span>
        <span className="coque-who">
          <span className="coque-who-name">{account.name}</span>
          <span className="coque-who-role">{t(ROLE_LABEL[account.role])}</span>
        </span>
        <CaretUpDown className="coque-user-caret" aria-hidden />
      </button>
    </div>
  );
}
