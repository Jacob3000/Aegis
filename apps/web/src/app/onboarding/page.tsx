'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import { useRouter } from 'next/navigation';

/**
 * Organisation context onboarding (USER_JOURNEYS §1).
 * Onboarding answers are profile/context data, not engineering evidence.
 * Role does not automatically grant decision authority.
 */
export default function OnboardingPage() {
  const router = useRouter();
  const organisations = useQuery(api.organizations.listMine);
  const createOrganisation = useMutation(api.organizations.create);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (organisations && organisations.length > 0) {
      router.replace('/');
    }
  }, [organisations, router]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      await createOrganisation({ name: name.trim() });
      router.replace('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create organisation');
    } finally {
      setSubmitting(false);
    }
  }

  if (organisations === undefined) {
    return (
      <main className="flex min-h-screen items-center justify-center text-zinc-500">
        Loading…
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <div className="aegis-panel w-full max-w-md p-8">
        <p className="aegis-kicker">Tenant setup</p>
        <h1 className="mt-2 text-xl font-semibold tracking-tight text-zinc-950">
          Organisation context
        </h1>
        <p className="mt-1 text-sm text-zinc-600">
          Aegis data is isolated per organisation. Create yours to continue.
        </p>
        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="org-name" className="block text-sm font-medium">
              Organisation name
            </label>
            <input
              id="org-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-500 focus:outline-none"
              placeholder="North Sea Wind Ops"
              required
            />
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded bg-zinc-900 px-4 py-2 font-mono text-[11px] font-medium uppercase tracking-wider text-white hover:bg-zinc-700 disabled:opacity-50"
          >
            {submitting ? 'Creating…' : 'Create organisation'}
          </button>
        </form>
      </div>
    </main>
  );
}
