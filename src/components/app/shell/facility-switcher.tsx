'use client';
// Facility switcher (Keystone's project switcher): my facilities or all I see, search, the same tab of the chosen facility.
// Norma 3.4 (COQUE.md § 2 quater): in the page header of a facility sheet, right of the title, never in the sidebar.
import { Buildings, CaretDown, MagnifyingGlass } from '@phosphor-icons/react/dist/ssr';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { cx } from '@/components/ds/cx';
import { Segmented } from '@/components/ds/Segmented';
import { useI18n } from '@/i18n/client';
import { swapFacilityInPath } from './nav-model';
import picker from './header.module.css';
import styles from './facility-switcher.module.css';

/** A facility of the switcher, labels already displayed (typed text shown as typed). */
export interface FacilityOption {
  code: string;
  name: string;
  /** "GROUPE · 3 resources". */
  sub: string;
  /** A facility the viewer manages or coordinates. */
  mine: boolean;
}

const YEAR = 60 * 60 * 24 * 365;

export function FacilitySwitcher({ options, current }: { options: FacilityOption[]; current: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const tab = useSearchParams().get('tab');
  const [open, setOpen] = useState(false);
  const mineCount = options.filter((o) => o.mine).length;
  const [scope, setScope] = useState<'mine' | 'all'>(mineCount ? 'mine' : 'all');
  const [q, setQ] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<CSSProperties>({});
  // The facility of the sheet becomes the last one used (the sidebar's Facilities section opens it).
  useEffect(() => {
    document.cookie = `crucible-facility=${encodeURIComponent(current)}; path=/; max-age=${YEAR}; samesite=lax`;
  }, [current]);
  // The menu opens in a layer of the page, under the button.
  useEffect(() => {
    if (!open) return;
    const r = ref.current?.getBoundingClientRect();
    if (r) {
      const width = Math.min(400, window.innerWidth - 16);
      setPos({ position: 'fixed', top: r.bottom + 4, left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)), width, maxHeight: `calc(100vh - ${Math.round(r.bottom) + 16}px)`, overflow: 'auto' });
    }
    const onDown = (e: MouseEvent) => {
      const n = e.target as Node;
      if (!ref.current?.contains(n) && !menuRef.current?.contains(n)) setOpen(false);
    };
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  if (options.length < 2) return null;
  const query = q.trim().toLowerCase();
  const shown = options.filter((o) => (query ? `${o.code} ${o.name} ${o.sub}`.toLowerCase().includes(query) : scope === 'all' || o.mine));
  const pick = (code: string) => {
    setOpen(false);
    setQ('');
    if (code !== current) router.push(swapFacilityInPath(pathname, tab, code));
  };
  return (
    <div ref={ref} className={styles.facPick}>
      <button type="button" className={styles.facBtn} onClick={() => setOpen((o) => !o)} aria-haspopup="true" aria-expanded={open} title={t('Switch facility')}>
        <Buildings size={14} className={picker.accentIcon} aria-hidden />
        <span>{t('Switch facility')}</span>
        <CaretDown size={12} className={picker.mutedIcon} aria-hidden />
      </button>
      {open &&
        createPortal(
          <div ref={menuRef} className={cx('elev-md', picker.pickMenu, styles.facMenu)} style={pos}>
            <div className={picker.menuHead}>{t('Switch facility')}</div>
            {mineCount > 0 && mineCount < options.length && (
              <Segmented
                className={picker.pickSeg}
                fullWidth
                value={scope}
                onChange={(v) => {
                  setScope(v);
                  setQ('');
                }}
                options={[
                  { value: 'mine' as const, label: t('My facilities'), count: mineCount },
                  { value: 'all' as const, label: t('All I see'), count: options.length },
                ]}
              />
            )}
            <div className={picker.pickSearch}>
              <MagnifyingGlass size={13} className={picker.pickSearchIcon} />
              <input className={cx('input', picker.pickInput)} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search a code or a name…')} aria-label={t('Search a code or a name…')} autoFocus />
            </div>
            {shown.map((o) => (
              <button key={o.code} type="button" aria-current={o.code === current ? 'true' : undefined} className={cx(picker.pickOpt, o.code === current && picker.pickOptOn)} onClick={() => pick(o.code)}>
                <span className={picker.stack}>
                  <span className={picker.ellipsis}>{`${o.code} · ${o.name}`}</span>
                  <span className={picker.optSub}>{o.sub}</span>
                </span>
                <span className={picker.optRight}>{o.mine && <span className="tag tag-neutral">{t('I manage it')}</span>}</span>
              </button>
            ))}
            {!shown.length && <span className={picker.menuEmpty}>{t('No facility in this scope')}</span>}
          </div>,
          document.body,
        )}
    </div>
  );
}
