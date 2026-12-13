'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Show, UserButton } from '@clerk/nextjs';
import { useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';

type GlyphName =
  | 'centre'
  | 'missions'
  | 'assets'
  | 'evidence'
  | 'reasoning'
  | 'decisions'
  | 'interventions'
  | 'outcomes'
  | 'research'
  | 'scenarios'
  | 'learning';

type NavItem = {
  href: string;
  label: string;
  icon: GlyphName;
};

type NavGroup = {
  label: string;
  items: NavItem[];
};

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Aegis Centre',
    items: [{ href: '/', label: 'Command centre', icon: 'centre' }],
  },
  {
    label: 'Operations',
    items: [
      { href: '/missions', label: 'Missions', icon: 'missions' },
      { href: '/assets', label: 'Assets', icon: 'assets' },
      { href: '/evidence', label: 'Evidence', icon: 'evidence' },
    ],
  },
  {
    label: 'Intelligence',
    items: [{ href: '/reasoning', label: 'Reasoning', icon: 'reasoning' }],
  },
  {
    label: 'Decisions',
    items: [
      { href: '/decisions', label: 'Decisions', icon: 'decisions' },
      { href: '/interventions', label: 'Interventions', icon: 'interventions' },
      { href: '/outcomes', label: 'Outcomes', icon: 'outcomes' },
    ],
  },
  {
    label: 'Research',
    items: [
      { href: '/research', label: 'Research', icon: 'research' },
      { href: '/scenarios', label: 'Scenario Lab', icon: 'scenarios' },
    ],
  },
  {
    label: 'Learning',
    items: [{ href: '/learning', label: 'Learning', icon: 'learning' }],
  },
];

const ALL_ITEMS = NAV_GROUPS.flatMap((group) =>
  group.items.map((item) => ({ ...item, group: group.label }))
);

const DETAIL_LABELS: ReadonlyArray<readonly [string, string]> = [
  ['/workspace/', 'Decision workspace'],
  ['/assets/', 'Asset record'],
  ['/missions/', 'Mission record'],
  ['/decisions/', 'Decision record'],
  ['/interventions/', 'Intervention record'],
  ['/outcomes/', 'Outcome record'],
  ['/research/', 'Experiment record'],
  ['/learning/', 'Model record'],
];

function isActivePath(pathname: string, href: string): boolean {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}

function locationFor(pathname: string) {
  const section = [...ALL_ITEMS]
    .filter((item) => item.href !== '/')
    .sort((a, b) => b.href.length - a.href.length)
    .find((item) => isActivePath(pathname, item.href));

  if (!section) {
    return {
      group: 'Aegis Centre',
      label: 'Command centre',
      href: '/',
      detail: null as string | null,
    };
  }

  const detail = pathname !== section.href && pathname.startsWith(`${section.href}/`);
  const detailLabel =
    DETAIL_LABELS.find(([prefix]) => pathname.startsWith(prefix))?.[1] ?? 'Record';

  return {
    group: section.group,
    label: section.label,
    href: section.href,
    detail: detail ? detailLabel : null,
  };
}

function ShieldMark({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      className={className}
    >
      <path d="M12 2.5 20 6v6.2c0 4.4-3.1 7.8-8 9.3-4.9-1.5-8-4.9-8-9.3V6l8-3.5Z" />
      <path d="M12 7.2 16.5 17h-2.2l-.8-2H10.5l-.8 2H7.5L12 7.2Zm-1 6h2L12 10.5 11 13.2Z" />
    </svg>
  );
}

function NavGlyph({ name, className = 'h-4 w-4' }: { name: GlyphName; className?: string }) {
  const common = {
    'aria-hidden': true,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.6,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
  };

  switch (name) {
    case 'centre':
      return (
        <svg {...common}>
          <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />
        </svg>
      );
    case 'missions':
      return (
        <svg {...common}>
          <path d="M5 21V4m0 1h10l-2 3 2 3H5" />
          <path d="M3.5 21h3" />
        </svg>
      );
    case 'assets':
      return (
        <svg {...common}>
          <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
          <path d="m4 7.5 8 4.5 8-4.5M12 12v9" />
        </svg>
      );
    case 'evidence':
      return (
        <svg {...common}>
          <path d="M7 3h7l4 4v14H7z" />
          <path d="M14 3v5h5M10 12h5M10 16h5" />
        </svg>
      );
    case 'reasoning':
      return (
        <svg {...common}>
          <circle cx="6" cy="6" r="2" />
          <circle cx="18" cy="7" r="2" />
          <circle cx="12" cy="18" r="2" />
          <path d="M7.5 7.2 16 8.5M7.2 7.6 11 16.4M16.8 8.7l-3.6 7.7" />
        </svg>
      );
    case 'decisions':
      return (
        <svg {...common}>
          <path d="M12 3v18M5 7h14M7 7l-3 7h6L7 7Zm10 0-3 7h6l-3-7Z" />
          <path d="M8 21h8" />
        </svg>
      );
    case 'interventions':
      return (
        <svg {...common}>
          <path d="m14.5 4.5 5 5-2.5 2.5-5-5z" />
          <path d="m12.5 7.5-8 8V19h3.5l8-8" />
          <path d="M4 21h6" />
        </svg>
      );
    case 'outcomes':
      return (
        <svg {...common}>
          <path d="M4 20V4M4 20h16" />
          <path d="m7 15 3.5-4 3 2.5L19 7" />
        </svg>
      );
    case 'research':
      return (
        <svg {...common}>
          <path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4A2 2 0 0 0 19 18l-5-9V3" />
          <path d="M8 15h8" />
        </svg>
      );
    case 'scenarios':
      return (
        <svg {...common}>
          <path d="M4 7h16M7 4v6m10-6v6M6 11h12v9H6z" />
          <path d="m9 16 2 2 4-4" />
        </svg>
      );
    case 'learning':
      return (
        <svg {...common}>
          <path d="m3 8 9-4 9 4-9 4-9-4Z" />
          <path d="M7 10.2V15c0 1.7 2.2 3 5 3s5-1.3 5-3v-4.8M21 8v6" />
        </svg>
      );
  }
}

function OrganisationBadge() {
  const organisations = useQuery(api.organizations.listMine);
  if (organisations === undefined) {
    return <span aria-hidden className="h-6 w-28 animate-pulse rounded border border-zinc-200 bg-zinc-100" />;
  }
  if (organisations.length === 0) {
    return (
      <span className="rounded border border-amber-300/60 bg-amber-500/10 px-2 py-1 font-mono text-[10px] font-medium uppercase tracking-wider text-amber-800">
        No organisation
      </span>
    );
  }
  return (
    <span className="flex max-w-52 items-center gap-2 rounded border border-zinc-200 bg-zinc-100/70 px-2.5 py-1">
      <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-zinc-500">Org</span>
      <span className="truncate font-mono text-[10px] font-medium uppercase tracking-wider text-zinc-800">
        {organisations[0].name}
      </span>
      {organisations.length > 1 && (
        <span className="font-mono text-[9px] text-zinc-500">+{organisations.length - 1}</span>
      )}
    </span>
  );
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="group flex min-w-0 items-center gap-2.5">
      <span className="relative grid h-9 w-9 shrink-0 place-items-center border border-cyan-400/40 bg-cyan-400/10 text-cyan-300 shadow-[0_0_24px_rgba(53,214,232,0.15)]">
        <ShieldMark className="h-5 w-5" />
      </span>
      <span className="flex min-w-0 flex-col leading-none">
        <span className="font-mono text-sm font-semibold uppercase tracking-[0.24em] text-zinc-950">
          Aegis
        </span>
        <span className="mt-1 truncate font-mono text-[9px] uppercase tracking-[0.16em] text-zinc-500">
          {compact ? 'Mission control' : 'Engineering intelligence'}
        </span>
      </span>
    </Link>
  );
}

function NavLink({
  item,
  active,
  onNavigate,
}: {
  item: NavItem;
  active: boolean;
  onNavigate?: () => void;
}) {
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      className={`group flex items-center gap-2.5 rounded border px-2.5 py-2 text-[12px] transition-colors ${
        active
          ? 'border-cyan-400/25 bg-cyan-400/10 text-cyan-100 shadow-[inset_0_1px_0_rgba(103,232,249,0.12)]'
          : 'border-transparent text-zinc-500 hover:border-zinc-200 hover:bg-zinc-100/60 hover:text-zinc-900'
      }`}
    >
      <span className={active ? 'text-cyan-300' : 'text-zinc-500 group-hover:text-zinc-700'}>
        <NavGlyph name={item.icon} />
      </span>
      <span className="font-medium tracking-wide">{item.label}</span>
      {active && (
        <span
          aria-hidden
          className="ml-auto h-1.5 w-1.5 rounded-full bg-cyan-300 shadow-[0_0_8px_rgba(103,232,249,0.9)]"
        />
      )}
    </Link>
  );
}

function Breadcrumbs({ pathname }: { pathname: string }) {
  const location = locationFor(pathname);

  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em]">
        <li className="hidden text-zinc-500 sm:block">{location.group}</li>
        <li aria-hidden className="hidden text-zinc-400 sm:block">
          /
        </li>
        <li className="truncate">
          {location.detail ? (
            <Link href={location.href} className="text-zinc-500 transition-colors hover:text-cyan-200">
              {location.label}
            </Link>
          ) : (
            <span aria-current="page" className="text-cyan-200">
              {location.label}
            </span>
          )}
        </li>
        {location.detail && (
          <>
            <li aria-hidden className="text-zinc-400">
              /
            </li>
            <li aria-current="page" className="truncate text-zinc-700">
              {location.detail}
            </li>
          </>
        )}
      </ol>
    </nav>
  );
}

function MenuIcon({ open }: { open: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      className="h-5 w-5"
    >
      {open ? (
        <path d="m6 6 12 12M18 6 6 18" />
      ) : (
        <path d="M4 7h16M4 12h16M4 17h16" />
      )}
    </svg>
  );
}

function CommandPalette({
  onClose,
  pathname,
}: {
  onClose: () => void;
  pathname: string;
}) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const matches = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return ALL_ITEMS;
    return ALL_ITEMS.filter((item) =>
      `${item.label} ${item.group}`.toLowerCase().includes(normalized)
    );
  }, [query]);

  return (
    <div className="fixed inset-0 z-[70] grid place-items-start bg-[#020508]/70 px-4 pt-[12vh] backdrop-blur-sm">
      <button
        type="button"
        aria-label="Close command palette"
        className="absolute inset-0 cursor-default"
        onClick={onClose}
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="aegis-panel relative z-10 w-full max-w-2xl overflow-hidden shadow-[0_28px_100px_rgba(0,0,0,0.5)]"
      >
        <div className="flex items-center gap-3 border-b border-zinc-200 px-4 py-3">
          <span className="grid h-8 w-8 place-items-center border border-cyan-400/30 bg-cyan-400/10 text-cyan-200">
            <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4">
              <circle cx="11" cy="11" r="6" />
              <path d="m16 16 4 4" />
            </svg>
          </span>
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') onClose();
            }}
            placeholder="Jump to a workspace…"
            className="min-w-0 flex-1 border-0 bg-transparent px-0 py-1 text-sm text-zinc-950 outline-none placeholder:text-zinc-500"
          />
          <kbd className="rounded border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 font-mono text-[9px] text-zinc-500">ESC</kbd>
        </div>
        <div className="max-h-[50vh] overflow-y-auto p-2">
          <p className="aegis-label px-2.5 py-2">Navigate</p>
          {matches.length === 0 ? (
            <p className="px-2.5 py-8 text-sm text-zinc-500">No matching workspace.</p>
          ) : (
            <div className="space-y-1">
              {matches.map((item) => {
                const active = isActivePath(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onClose}
                    className={`flex items-center gap-3 rounded border px-3 py-2.5 transition-colors ${
                      active
                        ? 'border-cyan-400/30 bg-cyan-400/10 text-cyan-100'
                        : 'border-transparent text-zinc-600 hover:border-zinc-200 hover:bg-zinc-100/70 hover:text-zinc-950'
                    }`}
                  >
                    <NavGlyph name={item.icon} className="h-4 w-4 text-cyan-300" />
                    <span className="flex-1 text-sm font-medium">{item.label}</span>
                    <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-zinc-500">{item.group}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
        <div className="flex items-center justify-between border-t border-zinc-200 px-4 py-2.5 font-mono text-[9px] uppercase tracking-[0.12em] text-zinc-500">
          <span>Command palette</span>
          <span>Navigate with intent</span>
        </div>
      </section>
    </div>
  );
}

export default function AppHeader() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen(true);
      }
      if (event.key === 'Escape') setCommandOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <>
      <Show when="signed-in">
        {mobileOpen && (
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
          />
        )}

        <aside
          data-aegis-sidebar
          aria-label="Workspace navigation"
          className={`fixed inset-y-0 left-0 z-50 flex w-[17rem] flex-col border-r border-zinc-200/80 bg-[#070b10]/95 backdrop-blur-xl transition-transform duration-200 lg:sticky lg:inset-y-auto lg:top-0 lg:z-30 lg:h-dvh lg:translate-x-0 ${
            mobileOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-zinc-200/80 px-4">
            <Brand compact />
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className="rounded border border-zinc-200 p-1.5 text-zinc-500 transition-colors hover:border-cyan-400/40 hover:text-cyan-200 lg:hidden"
            >
              <MenuIcon open />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-5">
            <nav aria-label="Primary" className="space-y-6">
              {NAV_GROUPS.map((group) => (
                <div key={group.label}>
                  <p className="aegis-label mb-2 px-2.5">{group.label}</p>
                  <div className="space-y-1">
                    {group.items.map((item) => (
                      <NavLink
                        key={item.href}
                        item={item}
                        active={isActivePath(pathname, item.href)}
                        onNavigate={() => setMobileOpen(false)}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </nav>
          </div>

          <div className="shrink-0 border-t border-zinc-200/80 p-3">
            <div className="rounded border border-zinc-200 bg-zinc-100/40 p-3">
              <p className="aegis-label">Operating mode</p>
              <p className="mt-2 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-700">
                <span
                  aria-hidden
                  className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(61,220,151,0.8)]"
                />
                Human-in-the-loop
              </p>
              <p className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.12em] text-zinc-500">
                No autonomous actuation
              </p>
            </div>
            <div className="mt-3 flex items-center justify-between px-1 font-mono text-[9px] uppercase tracking-[0.14em] text-zinc-500">
              <span>Aegis core</span>
              <span className="text-zinc-700">v0.7</span>
            </div>
          </div>
        </aside>
      </Show>

      <header
        data-aegis-topbar
        className="sticky top-0 z-40 border-b border-zinc-200/80 bg-[#05080c]/85 backdrop-blur-xl"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex h-16 items-center gap-4">
            <Show when="signed-in">
              <button
                type="button"
                onClick={() => setMobileOpen((open) => !open)}
                aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'}
                aria-expanded={mobileOpen}
                className="rounded border border-zinc-200 p-1.5 text-zinc-500 transition-colors hover:border-cyan-400/40 hover:text-cyan-200 lg:hidden"
              >
                <MenuIcon open={mobileOpen} />
              </button>
              <Link href="/" className="flex shrink-0 items-center gap-2 lg:hidden">
                <span className="grid h-8 w-8 place-items-center border border-cyan-400/40 bg-cyan-400/10 text-cyan-300">
                  <ShieldMark className="h-4 w-4" />
                </span>
                <span className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-zinc-950">
                  Aegis
                </span>
              </Link>
              <div className="hidden min-w-0 items-center gap-4 lg:flex">
                <Breadcrumbs pathname={pathname} />
              </div>
            </Show>

            <Show when="signed-out">
              <Brand />
              <nav className="ml-2 hidden items-center gap-1 xl:flex" aria-label="Primary">
                {ALL_ITEMS.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActivePath(pathname, item.href) ? 'page' : undefined}
                    className={`whitespace-nowrap rounded border px-2.5 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] transition-colors ${
                      isActivePath(pathname, item.href)
                        ? 'border-cyan-400/30 bg-cyan-400/10 text-cyan-200 shadow-[inset_0_1px_0_rgba(103,232,249,0.12)]'
                        : 'border-transparent text-zinc-500 hover:border-zinc-200 hover:bg-zinc-100/70 hover:text-zinc-900'
                    }`}
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>
            </Show>

            <div className="ml-auto flex items-center gap-3">
              <Show when="signed-in">
                <button
                  type="button"
                  onClick={() => setCommandOpen(true)}
                  className="hidden items-center gap-2 rounded border border-zinc-200 bg-zinc-100/40 px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500 transition-colors hover:border-cyan-400/40 hover:bg-cyan-400/10 hover:text-cyan-200 md:flex"
                >
                  <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-3.5 w-3.5">
                    <circle cx="11" cy="11" r="6" />
                    <path d="m16 16 4 4" />
                  </svg>
                  Search
                  <kbd className="border-l border-zinc-200 pl-2 text-[9px] text-zinc-400">⌘K</kbd>
                </button>
              </Show>
              <span className="hidden items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-zinc-500 md:flex">
                <span
                  aria-hidden
                  className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(61,220,151,0.8)]"
                />
                Online
              </span>
              <Show when="signed-in">
                <span className="hidden sm:block">
                  <OrganisationBadge />
                </span>
                <UserButton />
              </Show>
              <Show when="signed-out">
                <Link
                  href="/sign-in"
                  className="rounded border border-cyan-400/40 bg-cyan-400/10 px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-wider text-cyan-200 transition-colors hover:bg-cyan-400/20"
                >
                  Sign in
                </Link>
              </Show>
            </div>
          </div>

          <Show when="signed-in">
            <div className="border-t border-zinc-200/60 py-2 lg:hidden">
              <Breadcrumbs pathname={pathname} />
            </div>
          </Show>

          <Show when="signed-out">
            <nav
              className="-mx-1 flex gap-1 overflow-x-auto pb-3 xl:hidden"
              aria-label="Primary (compact)"
            >
              {ALL_ITEMS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActivePath(pathname, item.href) ? 'page' : undefined}
                  className={`whitespace-nowrap rounded border px-2.5 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] transition-colors ${
                    isActivePath(pathname, item.href)
                      ? 'border-cyan-400/30 bg-cyan-400/10 text-cyan-200 shadow-[inset_0_1px_0_rgba(103,232,249,0.12)]'
                      : 'border-transparent text-zinc-500 hover:border-zinc-200 hover:bg-zinc-100/70 hover:text-zinc-900'
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </Show>
        </div>
      </header>
      <Show when="signed-in">
        {commandOpen && <CommandPalette onClose={() => setCommandOpen(false)} pathname={pathname} />}
      </Show>
    </>
  );
}
