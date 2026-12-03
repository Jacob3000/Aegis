'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Show, UserButton } from '@clerk/nextjs';
import { useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';

const NAV_ITEMS = [
  { href: '/', label: 'Centre' },
  { href: '/missions', label: 'Missions' },
  { href: '/assets', label: 'Assets' },
  { href: '/evidence', label: 'Evidence' },
  { href: '/reasoning', label: 'Reasoning' },
  { href: '/decisions', label: 'Decisions' },
  { href: '/interventions', label: 'Interventions' },
  { href: '/outcomes', label: 'Outcomes' },
  { href: '/research', label: 'Research' },
  { href: '/learning', label: 'Learning' },
];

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

function NavLink({
  item,
  active,
}: {
  item: (typeof NAV_ITEMS)[number];
  active: boolean;
}) {
  return (
    <Link
      href={item.href}
      aria-current={active ? 'page' : undefined}
      className={`whitespace-nowrap rounded border px-2.5 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] transition-colors ${
        active
          ? 'border-cyan-400/30 bg-cyan-400/10 text-cyan-200 shadow-[inset_0_1px_0_rgba(103,232,249,0.12)]'
          : 'border-transparent text-zinc-500 hover:border-zinc-200 hover:bg-zinc-100/70 hover:text-zinc-900'
      }`}
    >
      {item.label}
    </Link>
  );
}

export default function AppHeader() {
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href);

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200/80 bg-[#05080c]/85 backdrop-blur-xl">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex h-16 items-center gap-4">
          <Link href="/" className="group flex shrink-0 items-center gap-2.5">
            <span className="relative grid h-9 w-9 place-items-center border border-cyan-400/40 bg-cyan-400/10 text-cyan-300 shadow-[0_0_24px_rgba(53,214,232,0.15)]">
              <svg
                aria-hidden
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                className="h-5 w-5"
              >
                <path d="M12 2.5 20 6v6.2c0 4.4-3.1 7.8-8 9.3-4.9-1.5-8-4.9-8-9.3V6l8-3.5Z" />
                <path d="M12 7.2 16.5 17h-2.2l-.8-2H10.5l-.8 2H7.5L12 7.2Zm-1 6h2L12 10.5 11 13.2Z" />
              </svg>
            </span>
            <span className="flex flex-col leading-none">
              <span className="font-mono text-sm font-semibold uppercase tracking-[0.24em] text-zinc-950">
                Aegis
              </span>
              <span className="mt-1 hidden font-mono text-[9px] uppercase tracking-[0.16em] text-zinc-500 sm:block">
                Engineering intelligence
              </span>
            </span>
          </Link>

          <nav className="ml-2 hidden items-center gap-1 xl:flex" aria-label="Primary">
            {NAV_ITEMS.map((item) => (
              <NavLink key={item.href} item={item} active={isActive(item.href)} />
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-3">
            <span className="hidden items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-zinc-500 md:flex">
              <span
                aria-hidden
                className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(61,220,151,0.8)]"
              />
              Online
            </span>
            <Show when="signed-in">
              <OrganisationBadge />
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

        <nav
          className="-mx-1 flex gap-1 overflow-x-auto pb-3 xl:hidden"
          aria-label="Primary (compact)"
        >
          {NAV_ITEMS.map((item) => (
            <NavLink key={item.href} item={item} active={isActive(item.href)} />
          ))}
        </nav>
      </div>
    </header>
  );
}
