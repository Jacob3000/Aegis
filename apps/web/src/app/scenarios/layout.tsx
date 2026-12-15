import type { Metadata } from 'next';
import AppHeader from '@/components/AppHeader';
import DataBoundary from '@/components/DataBoundary';
import ScenarioNav from './_components/ScenarioNav';

export const metadata: Metadata = {
  title: 'Scenario Lab — Aegis',
  description:
    'Deterministic, isolated simulations for evidence, estimation, prediction and decision practice.',
};

export default function ScenariosLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <AppHeader />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="aegis-label">Research environment</p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight">Scenario Lab</h1>
            <p className="mt-1 max-w-3xl text-sm leading-6 text-zinc-600">
              Step deterministic simulations, capture human decisions, and evaluate outcomes under
              uncertainty. Simulated evidence and evaluation-only ground truth never affect live
              operations.
            </p>
          </div>
        </header>
        <ScenarioNav />
        <div className="mt-6">
          <DataBoundary>{children}</DataBoundary>
        </div>
      </main>
    </>
  );
}
