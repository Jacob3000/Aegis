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
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="aegis-kicker">Priority queue</p>
            <h2 className="mt-2 text-lg font-semibold tracking-tight text-zinc-950">No open priorities</h2>
          </div>
          <span className="flex items-center gap-2 rounded border border-emerald-300/50 bg-emerald-500/10 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-emerald-700">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Coverage clear
          </span>
        </div>
        <EmptyNote>
          Every active mission has associated assets, every asset has sensors, and every asset has
          a recorded estimate.
        </EmptyNote>
      </Card>
    );
  }
  return (
    <Card className="border-amber-300/40">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="aegis-kicker">Priority queue</p>
          <h2 className="mt-2 text-lg font-semibold tracking-tight text-zinc-950">
            Resolve the next best action
          </h2>
          <p className="mt-1 text-sm text-zinc-600">
            Ordered by operational urgency and data coverage risk.
          </p>
        </div>
        <Badge tone="amber">{attention.length} open</Badge>
      </div>
      <ul className="mt-5 grid gap-2">
        {attention.map((item, index) => (
          <li
            key={`${item.id}-${item.message}`}
            className="group flex items-center gap-3 rounded border border-zinc-200 bg-zinc-100/35 p-3 transition-colors hover:border-cyan-400/30 hover:bg-cyan-400/[0.045]"
          >
            <span className="grid h-7 w-7 shrink-0 place-items-center border border-zinc-300 bg-[#070c12] font-mono text-[10px] text-zinc-500">
              {String(index + 1).padStart(2, '0')}
            </span>
            <Badge tone={item.severity === 'high' ? 'red' : 'amber'}>{item.severity}</Badge>
            <span className="min-w-0 flex-1 text-sm text-zinc-800">{item.message}</span>
            {item.href ? (
              <Link
                href={item.href}
                className="shrink-0 font-mono text-[10px] uppercase tracking-[0.12em] text-cyan-300 transition-colors hover:text-cyan-200"
              >
                Investigate <span aria-hidden>→</span>
              </Link>
            ) : (
              <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500">
                Review
              </span>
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
      <div className="flex items-start justify-between gap-3">
        <p className="aegis-label">{label}</p>
        <span aria-hidden className="h-1 w-8 bg-gradient-to-r from-cyan-400/80 to-transparent" />
      </div>
      <p className="mt-3 font-mono text-3xl font-semibold tracking-tight text-zinc-950">{value}</p>
      {hint && (
        <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">{hint}</p>
      )}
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
          className="mt-3 inline-block rounded bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700"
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
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <CardTitle>Organisation context</CardTitle>
            <p className="mt-3 text-sm text-zinc-700">
              Active organisation:{' '}
              <span className="font-mono font-semibold text-zinc-950">{organisation.name}</span>
              {summary && (
                <>
                  {' '}
                  <span className="text-zinc-400">/</span> role:{' '}
                  <span className="font-mono text-cyan-300">{summary.role}</span>
                </>
              )}
            </p>
            <p className="mt-1 text-xs leading-5 text-zinc-500">
              All workspace data below is scoped to this organisation. Demo or simulation records
              are always labelled [Demo] with source type Simulation.
            </p>
          </div>
          <div className="flex items-center gap-2 border border-zinc-200 bg-zinc-100/60 px-3 py-2 font-mono text-[9px] uppercase tracking-[0.16em] text-zinc-500">
            <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(53,214,232,0.8)]" />
            Tenant isolated
          </div>
        </div>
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
                  className="rounded bg-zinc-900 px-4 py-2 font-mono text-[11px] font-medium uppercase tracking-wider text-white hover:bg-zinc-700 disabled:opacity-50"
                >
                  {seeding ? 'Loading demo…' : 'Load demo workspace'}
                </button>
                <Link
                  href="/missions"
                  className="rounded border border-zinc-300 px-4 py-2 font-mono text-[11px] font-medium uppercase tracking-wider text-zinc-700 hover:border-cyan-400/40 hover:bg-zinc-100 hover:text-cyan-200"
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
              <Link
                href="/missions"
                className="font-mono text-[10px] font-medium uppercase tracking-wider text-cyan-300/80 underline underline-offset-4 hover:text-cyan-200"
              >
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
