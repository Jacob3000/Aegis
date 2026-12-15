'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Badge } from '@/components/ui';

const ITEMS = [
  { href: '/scenarios', label: 'Overview', exact: true },
  { href: '/scenarios/library', label: 'Library', exact: false },
  { href: '/scenarios/sessions', label: 'Sessions', exact: false },
  { href: '/scenarios/authoring', label: 'Authoring', exact: false },
  { href: '/scenarios/compare', label: 'Evaluation & compare', exact: false },
];

function isActive(pathname: string, href: string, exact: boolean): boolean {
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function ScenarioNav() {
  const pathname = usePathname();

  return (
    <div className="mt-6 flex flex-col gap-4 border-b border-zinc-200 pb-3 sm:flex-row sm:items-end sm:justify-between">
      <nav aria-label="Scenario Lab views" className="flex flex-wrap gap-1">
        {ITEMS.map((item) => {
          const active = isActive(pathname, item.href, item.exact);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={`rounded border px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider transition-colors ${
                active
                  ? 'border-cyan-400/50 bg-cyan-400/10 text-cyan-200'
                  : 'border-transparent text-zinc-500 hover:border-zinc-300 hover:text-zinc-800'
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
      <Badge tone="purple">Simulation only</Badge>
    </div>
  );
}
