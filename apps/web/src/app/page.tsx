import Link from 'next/link';
import { auth } from '@clerk/nextjs/server';
import AppHeader from '@/components/AppHeader';
import CentreDashboard from '@/components/CentreDashboard';
import DataBoundary from '@/components/DataBoundary';

// Clerk session access requires a blocking (request-time) route under cacheComponents.
export const instant = false;

/**
 * Aegis Centre (INFORMATION_ARCHITECTURE §2): overview of decision
 * priorities, mission status, key assets and items requiring attention.
 */
export default async function HomePage() {
  const { userId } = await auth();

  if (!userId) {
    return (
      <>
        <AppHeader />
        <main className="mx-auto max-w-5xl px-6 py-16">
          <h1 className="text-3xl font-semibold tracking-tight">Aegis</h1>
          <p className="mt-2 text-lg text-zinc-600">
            Engineering Intelligence for critical infrastructure — better decisions under
            uncertainty.
          </p>
          <div className="mt-8 flex gap-3">
            <Link
              href="/sign-in"
              className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700"
            >
              Sign in
            </Link>
            <Link
              href="/sign-up"
              className="rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-100"
            >
              Create account
            </Link>
          </div>

          <section className="mt-16 grid gap-6 border-t border-zinc-200 pt-10 sm:grid-cols-3">
            <div>
              <h2 className="font-medium">Observe → Decide → Learn</h2>
              <p className="mt-1 text-sm text-zinc-600">
                Evidence, state estimation, prediction, epistemic reliability and accountable
                decisions.
              </p>
            </div>
            <div>
              <h2 className="font-medium">Human accountability</h2>
              <p className="mt-1 text-sm text-zinc-600">
                Aegis recommends and explains. Safety-critical actions stay with human decision
                owners.
              </p>
            </div>
            <div>
              <h2 className="font-medium">Research integrity</h2>
              <p className="mt-1 text-sm text-zinc-600">
                GroundTruth isolation, seeded reproducibility and immutable experiment baselines.
              </p>
            </div>
          </section>
        </main>
      </>
    );
  }

  return (
    <>
      <AppHeader />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <h1 className="text-2xl font-semibold tracking-tight">Aegis Centre</h1>
        <p className="mt-1 text-sm text-zinc-600">
          Decision priorities, mission status and workspace coverage at a glance.
        </p>
        <div className="mt-6">
          <DataBoundary>
            <CentreDashboard />
          </DataBoundary>
        </div>
      </main>
    </>
  );
}
