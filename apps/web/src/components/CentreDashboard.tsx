'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { Card, CardTitle, Loading, ErrorNote, EmptyNote, PriorityBadge, StatusBadge, Badge } from './ui';

function AttentionPanel({
  attention,
}: {
  attention: { id: string; severity: 'high' | 'medium'; message: string; href?: string }[];
}) {
  if (attention.length === 0) {
    return (
      <Card>
        <CardTitle>Requires attention</CardTitle>
        <EmptyNote>
          No open coverage items: every active mission has associated assets, every asset has
          sensors, and every asset has a recorded estimate.
        </EmptyNote>
      </Card>
    );
  }
  return (
    <Card className="border-amber-200">
      <div className="flex items-center gap-2">
        <CardTitle>Requires attention</CardTitle>
        <Badge tone="amber">{attention.length} open</Badge>
      </div>
      <ul className="mt-3 space-y-2">
        {attention.map((item) => (
          <li key={`${item.id}-${item.message}`} className="flex items-start gap-2 text-sm">
            <Badge tone={item.severity === 'high' ? 'red' : 'amber'}>{item.severity}</Badge>
            {item.href ? (
              <Link href={item.href} className="text-zinc-800 underline decoration-zinc-300 underline-offset-2 hover:text-zinc-950">
                {item.message}
              </Link>
            ) : (
              <span className="text-zinc-800">{item.message}</span>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function StatCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card>
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
      {hint && <p className="mt-1 text-xs text-zinc-500">{hint}</p>}
    </Card>
  );
}

export default function CentreDashboard() {
  const organisations = useQuery(api.organizations.listMine);
  const organisation = organisations?.[0];
  const summary = useQuery(
    api.workspace.summary,
    organisation ? { organisationId: organisation._id } : 'skip'
  );
  const seedWorkspace = useMutation(api.demo.seedWorkspace);
  const [seeding, setSeeding] = useState(false);
  const [seedError, setSeedError] = useState<string | null>(null);

  if (organisations === undefined) return <Loading label="Loading workspace…" />;
  if (!organisation) {
    return (
      <Card>
        <CardTitle>No organisation context</CardTitle>
        <EmptyNote>Aegis data is isolated per organisation.</EmptyNote>
        <Link
          href="/onboarding"
          className="mt-3 inline-block rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700"
        >
          Set up organisation
        </Link>
      </Card>
    );
  }

  async function onSeed() {
    if (!organisation) return;
    setSeeding(true);
    setSeedError(null);
    try {
      await seedWorkspace({ organisationId: organisation._id });
    } catch (err) {
      setSeedError(err instanceof Error ? err.message : 'Demo seeding failed');
    } finally {
      setSeeding(false);
    }
  }

  const workspaceEmpty =
    summary !== undefined && summary.missions.total === 0 && summary.assets.total === 0;

  return (
    <div className="space-y-6">
      <Card>
        <CardTitle>Organisation context</CardTitle>
        <p className="mt-1 text-sm text-zinc-700">
          Active organisation: <span className="font-semibold">{organisation.name}</span>
          {summary && (
            <>
              {' '}
              — your role: <span className="font-semibold">{summary.role}</span>
            </>
          )}
        </p>
        <p className="mt-1 text-xs text-zinc-500">
          All workspace data below is scoped to this organisation. Demo or simulation records are
          always labelled [Demo] with source type Simulation.
        </p>
      </Card>

      {summary === undefined ? (
        <Card>
          <Loading label="Loading workspace summary…" />
        </Card>
      ) : (
        <>
          {workspaceEmpty && (
            <Card>
              <CardTitle>Empty workspace</CardTitle>
              <EmptyNote>
                No missions or assets yet. Start with a real mission, or load a clearly labelled
                demo workspace to explore the workflows.
              </EmptyNote>
              {seedError && <div className="mt-3"><ErrorNote message={seedError} /></div>}
              <div className="mt-4 flex gap-3">
                <button
                  type="button"
                  onClick={onSeed}
                  disabled={seeding}
                  className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
                >
                  {seeding ? 'Loading demo…' : 'Load demo workspace'}
                </button>
                <Link
                  href="/missions"
                  className="rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-100"
                >
                  Open Mission Centre
                </Link>
              </div>
            </Card>
          )}

          <AttentionPanel attention={summary.attention} />

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Missions"
              value={String(summary.missions.total)}
              hint={`${summary.missions.active} active`}
            />
            <StatCard
              label="Assets"
              value={String(summary.assets.total)}
              hint={`${summary.assets.withEstimate} with estimate`}
            />
            <StatCard
              label="Sensors"
              value={String(summary.sensors.total)}
              hint={
                summary.assets.withoutSensors > 0
                  ? `${summary.assets.withoutSensors} asset(s) uncovered`
                  : 'full coverage'
              }
            />
            <StatCard
              label="Estimates"
              value={String(summary.estimates.total)}
              hint="derived states recorded"
            />
          </div>

          <Card>
            <div className="flex items-center justify-between">
              <CardTitle>Recent missions</CardTitle>
              <Link href="/missions" className="text-sm font-medium text-zinc-700 underline underline-offset-2 hover:text-zinc-950">
                Open Mission Centre
              </Link>
            </div>
            {summary.recentMissions.length === 0 ? (
              <div className="mt-3">
                <EmptyNote>No missions recorded yet.</EmptyNote>
              </div>
            ) : (
              <ul className="mt-3 divide-y divide-zinc-100">
                {summary.recentMissions.map((mission) => (
                  <li key={mission.id} className="flex items-center gap-3 py-2">
                    <Link
                      href={`/missions/${mission.id}`}
                      className="flex-1 truncate text-sm font-medium text-zinc-900 hover:underline"
                    >
                      {mission.name}
                    </Link>
                    <PriorityBadge value={mission.priority} />
                    <StatusBadge value={mission.status} />
                    {mission.decisionWindowDays !== null && (
                      <span className="text-xs text-zinc-500">
                        {mission.decisionWindowDays} d window
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
