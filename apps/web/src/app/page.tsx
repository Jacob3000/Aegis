import Link from 'next/link';
import { auth } from '@clerk/nextjs/server';
import { ConvexHttpClient } from 'convex/browser';
import { api } from '../../convex/_generated/api';

// Clerk session access requires a blocking (request-time) route under cacheComponents.
export const instant = false;

/**
 * Aegis Centre — Stage 2 shell.
 * Full decision-priority dashboard arrives in Stage 5 (PRD §3.1–3.11).
 */
export default async function HomePage() {
  const { userId, getToken } = await auth();

  // Signed-in users: resolve existing organisations so the setup link only
  // appears when there is genuinely no organisation yet (avoids a loop:
  // home -> onboarding -> home).
  let orgNames: string[] = [];
  if (userId) {
    try {
      const token = await getToken({ template: 'convex' });
      const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
      if (token && convexUrl) {
        const client = new ConvexHttpClient(convexUrl);
        client.setAuth(token);
        const orgs = await client.query(api.organizations.listMine, {});
        orgNames = orgs.map((o) => o.name);
      }
    } catch {
      // Convex unavailable: fall back to the setup link (fail open).
      orgNames = [];
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">Aegis</h1>
      <p className="mt-2 text-lg text-zinc-600">
        Engineering Intelligence for critical infrastructure — better decisions under uncertainty.
      </p>

      {userId ? (
        orgNames.length === 0 ? (
          <div className="mt-8">
            <Link
              href="/onboarding"
              className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700"
            >
              Continue to organisation setup
            </Link>
          </div>
        ) : (
          <div className="mt-8 space-y-1">
            <p className="text-sm font-medium">Organisation: {orgNames.join(', ')}</p>
            <p className="text-sm text-zinc-600">
              Organisation context is active. The full workspace arrives in Stage 5.
            </p>
          </div>
        )
      ) : (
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
      )}

      <section className="mt-16 grid gap-6 border-t border-zinc-200 pt-10 sm:grid-cols-3">
        <div>
          <h2 className="font-medium">Observe → Decide → Learn</h2>
          <p className="mt-1 text-sm text-zinc-600">
            Evidence, state estimation, prediction, epistemic reliability and accountable decisions.
          </p>
        </div>
        <div>
          <h2 className="font-medium">Human accountability</h2>
          <p className="mt-1 text-sm text-zinc-600">
            Aegis recommends and explains. Safety-critical actions stay with human decision owners.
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
  );
}
