'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import AppHeader from '@/components/AppHeader';
import DataBoundary from '@/components/DataBoundary';
import {
  Card,
  CardTitle,
  Loading,
  ErrorNote,
  EmptyNote,
  PriorityBadge,
  StatusBadge,
} from '@/components/ui';

function MissionForm({ organisationId }: { organisationId: string }) {
  const router = useRouter();
  const createMission = useMutation(api.missions.create);
  const [name, setName] = useState('');
  const [objective, setObjective] = useState('');
  const [priority, setPriority] = useState<'critical' | 'high' | 'medium' | 'low'>('high');
  const [status, setStatus] = useState<'draft' | 'active' | 'completed' | 'archived'>('active');
  const [constraints, setConstraints] = useState('');
  const [riskAppetite, setRiskAppetite] = useState('');
  const [decisionWindowDays, setDecisionWindowDays] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const missionId = await createMission({
        organisationId: organisationId as never,
        name: name.trim(),
        objective: objective.trim(),
        priority,
        status,
        constraints: constraints
          .split('\n')
          .map((line) => line.trim())
          .filter((line) => line.length > 0),
        riskAppetite: riskAppetite.trim() || undefined,
        decisionWindowDays: decisionWindowDays ? Number(decisionWindowDays) : undefined,
      });
      router.push(`/missions/${missionId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create mission');
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardTitle>New mission</CardTitle>
      <form onSubmit={onSubmit} className="mt-4 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="mission-name" className="block text-sm font-medium">
              Name
            </label>
            <input
              id="mission-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-500 focus:outline-none"
              placeholder="Offshore Alpha availability programme"
              required
            />
          </div>
          <div>
            <label htmlFor="mission-priority" className="block text-sm font-medium">
              Priority
            </label>
            <select
              id="mission-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as typeof priority)}
              className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-500 focus:outline-none"
            >
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
        </div>
        <div>
          <label htmlFor="mission-objective" className="block text-sm font-medium">
            Objective
          </label>
          <textarea
            id="mission-objective"
            value={objective}
            onChange={(e) => setObjective(e.target.value)}
            rows={2}
            className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-500 focus:outline-none"
            placeholder="What the mission must achieve"
            required
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="mission-status" className="block text-sm font-medium">
              Status
            </label>
            <select
              id="mission-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as typeof status)}
              className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-500 focus:outline-none"
            >
              <option value="draft">Draft</option>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="archived">Archived</option>
            </select>
          </div>
          <div>
            <label htmlFor="mission-window" className="block text-sm font-medium">
              Decision window (days)
            </label>
            <input
              id="mission-window"
              type="number"
              min={1}
              value={decisionWindowDays}
              onChange={(e) => setDecisionWindowDays(e.target.value)}
              className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-500 focus:outline-none"
              placeholder="14"
            />
          </div>
          <div>
            <label htmlFor="mission-risk" className="block text-sm font-medium">
              Risk appetite
            </label>
            <input
              id="mission-risk"
              value={riskAppetite}
              onChange={(e) => setRiskAppetite(e.target.value)}
              className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-500 focus:outline-none"
              placeholder="e.g. Balanced"
            />
          </div>
        </div>
        <div>
          <label htmlFor="mission-constraints" className="block text-sm font-medium">
            Operating constraints (one per line)
          </label>
          <textarea
            id="mission-constraints"
            value={constraints}
            onChange={(e) => setConstraints(e.target.value)}
            rows={3}
            className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-500 focus:outline-none"
            placeholder="No crew transfers in sea state > 4"
          />
        </div>
        {error && <ErrorNote message={error} />}
        <button
          type="submit"
          disabled={submitting}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
        >
          {submitting ? 'Creating…' : 'Create mission'}
        </button>
      </form>
    </Card>
  );
}

function MissionCentre() {
  const organisations = useQuery(api.organizations.listMine);
  const organisation = organisations?.[0];
  const missions = useQuery(
    api.missions.listByOrg,
    organisation ? { organisationId: organisation._id } : 'skip'
  );
  const [showForm, setShowForm] = useState(false);

  if (organisations === undefined) return <Loading label="Loading missions…" />;
  if (!organisation) {
    return (
      <Card>
        <EmptyNote>
          No organisation context.{' '}
          <Link href="/onboarding" className="underline underline-offset-2">
            Set up your organisation
          </Link>{' '}
          first.
        </EmptyNote>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Mission Centre</h1>
          <p className="mt-1 text-sm text-zinc-600">
            Mission objective, status, priority and operating constraints (PRD §3.1).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700"
        >
          {showForm ? 'Close' : 'New mission'}
        </button>
      </div>

      {showForm && <MissionForm organisationId={organisation._id} />}

      <Card>
        <CardTitle>Missions</CardTitle>
        {missions === undefined ? (
          <Loading />
        ) : missions.length === 0 ? (
          <div className="mt-3">
            <EmptyNote>No missions recorded yet. Create the first mission to begin.</EmptyNote>
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-zinc-100">
            {missions.map((mission) => (
              <li key={mission._id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/missions/${mission._id}`}
                    className="block truncate text-sm font-medium text-zinc-900 hover:underline"
                  >
                    {mission.name}
                  </Link>
                  <p className="truncate text-xs text-zinc-500">{mission.objective}</p>
                </div>
                <PriorityBadge value={mission.priority} />
                <StatusBadge value={mission.status} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

export default function MissionsPage() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto max-w-6xl px-6 py-8">
        <DataBoundary>
          <MissionCentre />
        </DataBoundary>
      </main>
    </>
  );
}
