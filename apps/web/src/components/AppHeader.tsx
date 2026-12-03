'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Show, UserButton } from '@clerk/nextjs';
import { useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';

const NAV_ITEMS = [
  { href: '/', label: 'Centre' },
  { href: '/missions', label: 'Mission Centre' },
  { href: '/assets', label: 'Asset Explorer' },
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
  if (organisations === undefined) return null;
  if (organisations.length === 0) {
    return (
      <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
        No organisation selected
      </span>
    );
  }
  return (
    <span className="max-w-48 truncate text-xs text-zinc-600">
      Organisation: <span className="font-semibold text-zinc-900">{organisations[0].name}</span>
      {organisations.length > 1 ? ` +${organisations.length - 1}` : ''}
    </span>
  );
}

export default function AppHeader() {
  const pathname = usePathname();
  return (
    <header className="border-b border-zinc-200 bg-white">
      <div className="mx-auto flex max-w-5xl items-center gap-6 px-6 py-3">
        <Link href="/" className="text-lg font-semibold tracking-tight">
          Aegis
        </Link>
        <nav className="flex flex-wrap items-center gap-1" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`rounded-md px-3 py-1.5 text-sm font-medium ${
                  active
                    ? 'bg-zinc-900 text-white'
                    : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-4">
          <Show when="signed-in">
            <OrganisationBadge />
            <UserButton />
          </Show>
          <Show when="signed-out">
            <Link href="/sign-in" className="text-sm font-medium text-zinc-700 hover:text-zinc-900">
              Sign in
            </Link>
          </Show>
        </div>
      </div>
    </header>
  );
}
