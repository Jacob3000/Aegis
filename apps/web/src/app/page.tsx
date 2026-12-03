import Link from 'next/link';
import { auth } from '@clerk/nextjs/server';
import AppHeader from '@/components/AppHeader';
import CentreDashboard from '@/components/CentreDashboard';
import DataBoundary from '@/components/DataBoundary';

export const instant = false;

const SYSTEM_ROWS = [
  { label: 'Evidence chain', value: 'Provenance-bound' },
  { label: 'Decision mode', value: 'Human accountable' },
  { label: 'Research data', value: 'Isolated' },
  { label: 'Model promotion', value: 'Evaluate → approve → deploy' },
];

const PILLARS = [
  {
    index: '01',
    title: 'Observe → Decide → Learn',
    body: 'Evidence, state estimation, prediction, epistemic reliability and accountable decisions in one operating loop.',
  },
  {
    index: '02',
    title: 'Human accountability',
    body: 'Aegis recommends and explains. Safety-critical actions stay with human decision owners.',
  },
  {
    index: '03',
    title: 'Research integrity',
    body: 'GroundTruth isolation, seeded reproducibility and immutable experiment baselines.',
  },
];

export default async function HomePage() {
  const { userId } = await auth();

  if (!userId) {
    return (
      <>
        <AppHeader />
        <main className="relative overflow-hidden">
          <div aria-hidden className="pointer-events-none absolute inset-0 aegis-grid-glow" />
          <div className="relative mx-auto max-w-6xl px-6 py-20 sm:py-28">
            <div className="grid items-center gap-14 lg:grid-cols-[1.15fr_0.85fr]">
              <div>
                <div className="flex items-center gap-3">
                  <span className="aegis-kicker">Aegis // engineering intelligence</span>
                  <span className="h-px flex-1 bg-gradient-to-r from-cyan-400/40 to-transparent" />
                </div>
                <h1 className="mt-6 max-w-3xl text-4xl font-semibold leading-[1.05] tracking-tight text-zinc-950 sm:text-6xl">
                  Engineering intelligence for{' '}
                  <span className="text-cyan-300">critical infrastructure.</span>
                </h1>
                <p className="mt-5 max-w-xl text-base leading-7 text-zinc-600 sm:text-lg">
                  Evidence, estimation, prediction, decisions and learning under uncertainty —
                  with provenance and human accountability built in.
                </p>
                <div className="mt-8 flex flex-wrap gap-3">
                  <Link
                    href="/sign-in"
                    className="rounded bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-zinc-700"
                  >
                    Enter command centre
                  </Link>
                  <Link
                    href="/sign-up"
                    className="rounded border border-zinc-300 bg-zinc-100/40 px-5 py-2.5 font-mono text-[11px] font-medium uppercase tracking-wider text-zinc-800 transition-colors hover:border-cyan-400/40 hover:text-cyan-200"
                  >
                    Create account
                  </Link>
                </div>
                <dl className="mt-10 grid max-w-lg grid-cols-3 gap-px border border-zinc-200 bg-zinc-200">
                  {[
                    ['Assets', 'Governed'],
                    ['Models', 'Versioned'],
                    ['Audit', 'Append-only'],
                  ].map(([label, value]) => (
                    <div key={label} className="bg-[#0a1017] p-3">
                      <dt className="aegis-label">{label}</dt>
                      <dd className="mt-2 font-mono text-xs text-zinc-800">{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>

              <div className="aegis-panel p-2">
                <div className="border border-zinc-200 bg-[#05080c]/80">
                  <div className="flex items-center gap-2 border-b border-zinc-200 px-3 py-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(61,220,151,0.8)]" />
                    <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-zinc-500">
                      Aegis core / online
                    </span>
                    <span className="ml-auto font-mono text-[9px] text-zinc-400">v0.7</span>
                  </div>
                  <dl className="divide-y divide-zinc-100">
                    {SYSTEM_ROWS.map((row) => (
                      <div key={row.label} className="flex items-center justify-between gap-4 px-4 py-3">
                        <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500">
                          {row.label}
                        </dt>
                        <dd className="text-right font-mono text-[11px] text-zinc-800">{row.value}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="border-t border-zinc-200 px-4 py-3 font-mono text-[9px] uppercase tracking-[0.14em] text-zinc-500">
                    <span className="text-cyan-300">$</span> no autonomous actuation
                    <span className="ml-1 inline-block h-3 w-1 animate-pulse bg-cyan-400 align-middle" />
                  </div>
                </div>
              </div>
            </div>

            <section className="mt-16 grid gap-px border border-zinc-200 bg-zinc-200 md:grid-cols-3">
              {PILLARS.map((pillar) => (
                <div key={pillar.index} className="bg-[#0a1017] p-6">
                  <p className="font-mono text-[10px] tracking-[0.18em] text-cyan-300/80">
                    {pillar.index}
                  </p>
                  <h2 className="mt-4 text-sm font-semibold tracking-tight text-zinc-900">
                    {pillar.title}
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-zinc-500">{pillar.body}</p>
                </div>
              ))}
            </section>

            <div className="mt-10 flex flex-wrap items-center gap-x-3 gap-y-2 font-mono text-[9px] uppercase tracking-[0.16em] text-zinc-500">
              {['Observe', 'Estimate', 'Predict', 'Decide', 'Act', 'Learn'].map((step, index) => (
                <span key={step} className="flex items-center gap-3">
                  {index > 0 && <span className="text-zinc-400">→</span>}
                  {step}
                </span>
              ))}
            </div>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <AppHeader />
      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="aegis-kicker">Command centre</p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-950">
              Aegis Centre
            </h1>
            <p className="mt-1 text-sm text-zinc-600">
              Decision priorities, mission status and workspace coverage at a glance.
            </p>
          </div>
          <span className="flex items-center gap-2 rounded border border-zinc-200 bg-zinc-100/60 px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-zinc-500">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(61,220,151,0.8)]" />
            Systems nominal
          </span>
        </div>
        <div className="mt-6">
          <DataBoundary>
            <CentreDashboard />
          </DataBoundary>
        </div>
      </main>
    </>
  );
}
