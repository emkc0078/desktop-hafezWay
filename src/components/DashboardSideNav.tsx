import { useEffect, useMemo, useState } from 'react';
import { useT } from '@/context/LocaleContext';

export type DashboardNavItem = {
  id: string;
  label: string;
  badge?: number;
  badgeTone?: 'amber' | 'red';
};

/** Parent that either selects its own tab and/or groups children. */
export type DashboardNavGroup = {
  id: string;
  label: string;
  /** When set, clicking the parent label switches to this tab. */
  tabId?: string;
  badge?: number;
  badgeTone?: 'amber' | 'red';
  children: readonly DashboardNavItem[];
};

export type DashboardNavEntry =
  | ({ kind: 'item' } & DashboardNavItem)
  | ({ kind: 'group' } & DashboardNavGroup);

type Props = {
  entries: readonly DashboardNavEntry[];
  activeId: string;
  onSelect: (id: string) => void;
  mobileOpen: boolean;
  onMobileOpenChange: (open: boolean) => void;
};

function Badge({
  count,
  tone,
  active,
}: {
  count: number;
  tone?: 'amber' | 'red';
  active: boolean;
}) {
  if (count <= 0) return null;
  return (
    <span
      className={`min-w-[1.25rem] shrink-0 rounded-full px-1.5 py-0.5 text-center text-[11px] font-bold leading-none ${
        active
          ? 'bg-brand-primary text-white'
          : tone === 'red'
            ? 'bg-red-500 text-white'
            : 'bg-amber-500 text-white'
      }`}
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}

function Chevron({ expanded }: { expanded: boolean }) {
  return (
    <svg
      className={`h-3.5 w-3.5 shrink-0 opacity-70 transition-transform duration-200 ${
        expanded ? 'rotate-90' : 'rtl:rotate-180'
      }`}
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden
    >
      <path
        fillRule="evenodd"
        d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function navItemClass(active: boolean, nested = false) {
  const base =
    'group relative flex w-full items-center justify-between gap-2 rounded-xl text-start transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/35';
  const pad = nested ? 'px-3 py-2 text-[13px]' : 'px-3 py-2.5 text-sm';
  if (active) {
    return `${base} ${pad} bg-brand-secondary font-semibold text-brand-primaryDark shadow-sm ring-1 ring-brand-primary/20 dark:bg-brand-primary/20 dark:text-brand-primaryLight dark:ring-brand-primary/30`;
  }
  return `${base} ${pad} font-medium text-text-secondary hover:bg-gray-100/90 hover:text-text-primary dark:text-gray-300 dark:hover:bg-gray-800/90 dark:hover:text-gray-50`;
}

function ActiveAccent({ active }: { active: boolean }) {
  if (!active) return null;
  return (
    <span
      className="absolute inset-y-1.5 start-0 w-1 rounded-full bg-brand-primary"
      aria-hidden
    />
  );
}

function findActiveLabel(entries: readonly DashboardNavEntry[], activeId: string): string {
  for (const entry of entries) {
    if (entry.kind === 'item' && entry.id === activeId) return entry.label;
    if (entry.kind === 'group') {
      if (entry.tabId === activeId) return entry.label;
      const child = entry.children.find((c) => c.id === activeId);
      if (child) return child.label;
    }
  }
  return '';
}

function groupContainsActive(group: DashboardNavGroup, activeId: string): boolean {
  if (group.tabId === activeId) return true;
  return group.children.some((c) => c.id === activeId);
}

function NavLeaf({
  item,
  active,
  nested,
  onClick,
}: {
  item: DashboardNavItem;
  active: boolean;
  nested?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={navItemClass(active, nested)}
      aria-current={active ? 'page' : undefined}
    >
      <ActiveAccent active={active} />
      <span className={`min-w-0 flex-1 truncate ${nested ? 'ps-1' : 'ps-1.5'}`}>
        {item.label}
      </span>
      <Badge count={item.badge ?? 0} tone={item.badgeTone} active={active} />
    </button>
  );
}

function NavTree({
  entries,
  activeId,
  onSelect,
  onAfterSelect,
  expandedIds,
  onToggleGroup,
}: {
  entries: readonly DashboardNavEntry[];
  activeId: string;
  onSelect: (id: string) => void;
  onAfterSelect?: () => void;
  expandedIds: ReadonlySet<string>;
  onToggleGroup: (groupId: string) => void;
}) {
  return (
    <ul className="flex flex-col gap-1 p-3">
      {entries.map((entry) => {
        if (entry.kind === 'item') {
          return (
            <li key={entry.id}>
              <NavLeaf
                item={entry}
                active={activeId === entry.id}
                onClick={() => {
                  onSelect(entry.id);
                  onAfterSelect?.();
                }}
              />
            </li>
          );
        }

        const expanded = expandedIds.has(entry.id);
        const parentActive = entry.tabId != null && activeId === entry.tabId;
        const hasOwnTab = entry.tabId != null;
        const sectionActive = groupContainsActive(entry, activeId);

        return (
          <li key={entry.id} className="mt-3 first:mt-0">
            {/* Section label — quiet hierarchy, not a competing nav button */}
            {!hasOwnTab ? (
              <div className="mb-1.5 flex items-center justify-between gap-2 px-2.5">
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-1.5 text-start"
                  onClick={() => onToggleGroup(entry.id)}
                  aria-expanded={expanded}
                >
                  <span className="truncate text-[11px] font-bold uppercase tracking-[0.08em] text-text-muted dark:text-gray-500">
                    {entry.label}
                  </span>
                  <Chevron expanded={expanded} />
                </button>
                <Badge
                  count={entry.badge ?? 0}
                  tone={entry.badgeTone}
                  active={false}
                />
              </div>
            ) : (
              <div
                className={`mb-1 flex items-stretch gap-1 rounded-xl ${
                  sectionActive && !parentActive
                    ? 'bg-gray-50/80 dark:bg-gray-900/40'
                    : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelect(entry.tabId!);
                    onAfterSelect?.();
                    if (!expanded) onToggleGroup(entry.id);
                  }}
                  className={`${navItemClass(parentActive)} min-w-0 flex-1`}
                  aria-current={parentActive ? 'page' : undefined}
                  aria-expanded={expanded}
                >
                  <ActiveAccent active={parentActive} />
                  <span className="min-w-0 flex-1 truncate ps-1.5 text-start">
                    {entry.label}
                  </span>
                  <Badge
                    count={entry.badge ?? 0}
                    tone={entry.badgeTone}
                    active={parentActive}
                  />
                </button>
                <button
                  type="button"
                  className={`inline-flex w-9 shrink-0 items-center justify-center rounded-xl text-text-muted transition hover:bg-gray-100 hover:text-text-primary dark:hover:bg-gray-800 dark:hover:text-gray-200 ${
                    parentActive ? 'text-brand-primaryDark dark:text-brand-primaryLight' : ''
                  }`}
                  onClick={() => onToggleGroup(entry.id)}
                  aria-label={entry.label}
                  aria-expanded={expanded}
                >
                  <Chevron expanded={expanded} />
                </button>
              </div>
            )}

            {expanded && entry.children.length > 0 ? (
              <ul
                className={`flex flex-col gap-0.5 ${
                  hasOwnTab
                    ? 'ms-2 border-s border-gray-200 ps-2 dark:border-gray-700'
                    : 'gap-0.5'
                }`}
              >
                {entry.children.map((child) => (
                  <li key={child.id}>
                    <NavLeaf
                      item={child}
                      active={activeId === child.id}
                      nested
                      onClick={() => {
                        onSelect(child.id);
                        onAfterSelect?.();
                      }}
                    />
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export function DashboardSideNav({
  entries,
  activeId,
  onSelect,
  mobileOpen,
  onMobileOpenChange,
}: Props) {
  const t = useT();
  const activeLabel = useMemo(() => findActiveLabel(entries, activeId), [entries, activeId]);

  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
    const initial = new Set<string>();
    for (const entry of entries) {
      if (entry.kind === 'group' && groupContainsActive(entry, activeId)) {
        initial.add(entry.id);
      }
    }
    return initial;
  });

  useEffect(() => {
    setExpandedIds((prev) => {
      let changed = false;
      const next = new Set(prev);
      for (const entry of entries) {
        if (entry.kind === 'group' && groupContainsActive(entry, activeId) && !next.has(entry.id)) {
          next.add(entry.id);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [activeId, entries]);

  const toggleGroup = (groupId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onMobileOpenChange(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, onMobileOpenChange]);

  useEffect(() => {
    if (!mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileOpen]);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = () => {
      if (mq.matches) onMobileOpenChange(false);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [onMobileOpenChange]);

  const closeMobile = () => onMobileOpenChange(false);

  return (
    <>
      {/* Mobile top bar */}
      <div className="flex items-center gap-3 border-b border-gray-200/90 bg-white/95 px-4 py-3 backdrop-blur dark:border-gray-800 dark:bg-gray-900/95 lg:hidden">
        <button
          type="button"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-white text-text-secondary shadow-sm hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
          onClick={() => onMobileOpenChange(true)}
          aria-label={t('dashboard.nav.openMenu')}
          aria-expanded={mobileOpen}
          aria-controls="dashboard-mobile-nav"
        >
          <svg
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden
          >
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-text-muted dark:text-gray-500">
            {t('dashboard.nav.menu')}
          </div>
          <div className="truncate text-sm font-semibold text-text-primary dark:text-gray-100">
            {activeLabel}
          </div>
        </div>
      </div>

      {/* Desktop sidebar */}
      <aside
        className="admin-side-nav sticky top-0 z-20 hidden max-h-[100dvh] w-64 shrink-0 flex-col overflow-hidden border-e border-gray-200/90 bg-white dark:border-gray-800 dark:bg-gray-950 lg:flex xl:w-72"
        aria-label={t('dashboard.nav.menu')}
      >
        <div className="shrink-0 border-b border-gray-100 px-4 py-4 dark:border-gray-800">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-1.5 rounded-full bg-brand-primary" aria-hidden />
            <div>
              <h2 className="text-sm font-semibold text-text-primary dark:text-gray-100">
                {t('dashboard.nav.menu')}
              </h2>
              <p className="text-[11px] text-text-muted dark:text-gray-500">
                {activeLabel || '—'}
              </p>
            </div>
          </div>
        </div>
        <div className="admin-side-nav-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <NavTree
            entries={entries}
            activeId={activeId}
            onSelect={onSelect}
            expandedIds={expandedIds}
            onToggleGroup={toggleGroup}
          />
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden" role="presentation">
          <button
            type="button"
            className="absolute inset-0 bg-black/45 backdrop-blur-[1px]"
            aria-label={t('dashboard.nav.closeMenu')}
            onClick={closeMobile}
          />
          <aside
            id="dashboard-mobile-nav"
            className="admin-side-nav absolute inset-y-0 start-0 flex w-[min(20rem,92vw)] flex-col border-e border-gray-200 bg-white shadow-2xl dark:border-gray-800 dark:bg-gray-950"
            role="dialog"
            aria-modal="true"
            aria-label={t('dashboard.nav.menu')}
          >
            <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-3.5 dark:border-gray-800">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="inline-flex h-7 w-1.5 rounded-full bg-brand-primary" aria-hidden />
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold text-text-primary dark:text-gray-100">
                    {t('dashboard.nav.menu')}
                  </h2>
                  <p className="truncate text-[11px] text-text-muted">{activeLabel}</p>
                </div>
              </div>
              <button
                type="button"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-xl leading-none text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-800 dark:hover:text-gray-200"
                onClick={closeMobile}
                aria-label={t('dashboard.nav.closeMenu')}
              >
                ×
              </button>
            </div>
            <div className="admin-side-nav-scroll min-h-0 flex-1 overflow-y-auto">
              <NavTree
                entries={entries}
                activeId={activeId}
                onSelect={onSelect}
                onAfterSelect={closeMobile}
                expandedIds={expandedIds}
                onToggleGroup={toggleGroup}
              />
            </div>
          </aside>
        </div>
      ) : null}
    </>
  );
}
