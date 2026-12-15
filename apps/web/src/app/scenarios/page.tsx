'use client';

import Link from 'next/link';
import { useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import { Badge, Card, CardTitle, EmptyNote, Loading } from '@/components/ui';
import {
  formatDay,
  formatPercent,
  isActiveStatus,
  statusTone,
} from './_lib/scenario';

function Overview() {
  const organisations = useQuery(api.organizations.listMine);
  const organisation = organisations?.[0];
  const library = useQuery(
    api.scenarioLab.library,
    organisation ? { organisationId: organisation._id } : 'skip'
  );
  const sessions = useQuery(
    api.scenarioLab.listSessions,
    organisation ? { organisationId: organisation._id } : 'skip'
  );
  const comparisons = useQuery(
    api.scenarioLab.listComparisons,
    organisation ? { organisationId: organisation._id } : 'skip'
  );

  if (
    organisations === undefined ||
    library === undefined ||
    sessions === undefined ||
    comparisons === undefined
  ) {
    return <Loading label="Loading Scenario Lab…" />;
  }
  if (!organisation) {
    return (
      <Card>
        <EmptyNote>No organisation available — create one first.</EmptyNote>
      </Card>
    );
  }

  const active = sessions.filter((session) => isActiveStatus(session.status));
  const completed = sessions.filter((session) => session.status === 'completed');
  const awaiting = sessions.filter((session) => session.status === 'awaiting_decision');
  const latestComparison = comparisons[0];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <p className="aegis-label">Seeded scenarios</p>
          <p className="mt-2 text-3xl font-semibold text-zinc-950">{library.length}</p>
          <p className="mt-1 text-xs text-zinc-500">Frozen configurations ready to step.</p>
        </Card>
        <Card>
          <p className="aegis-label">Active simulations</p>
          <p className="mt-2 text-3xl font-semibold text-zinc-950">{active.length}</p>
          <p className="mt-1 text-xs text-zinc-500">
            {awaiting.length > 0 ? `${awaiting.length} awaiting a decision.` : 'No decisions pending.'}
          </p>
        </Card>
        <Card>
          <p className="aegis-label">Completed sessions</p>
          <p className="mt-2 text-3xl font-semibold text-zinc-950">{completed.length}</p>
          <p className="mt-1 text-xs text-zinc-500">Available for evaluation and comparison.</p>
        </Card>
        <Card>
          <p className="aegis-label">Comparisons</p>
          <p className="mt-2 text-3xl font-semibold text-zinc-950">{comparisons.length}</p>
          <p className="mt-1 text-xs text-zinc-500">Persisted with validity mismatches.</p>
        </Card>
      </div>

      <div className="flex flex-wrap gap-3">
        <Link
          href="/scenarios/library"
          className="rounded border border-cyan-400/40 bg-cyan-400/10 px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-200 transition-colors hover:bg-cyan-400/20"
        >
          Open scenario library
        </Link>
        <Link
          href="/scenarios/sessions"
          className="rounded border border-zinc-300 px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-700 transition-colors hover:border-zinc-500"
        >
          View session history
        </Link>
        <Link
          href="/scenarios/compare"
          className="rounded border border-zinc-300 px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-700 transition-colors hover:border-zinc-500"
        >
          Evaluate &amp; compare
        </Link>
      </div>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card>
          <div className="flex items-center justify-between gap-3">
            <CardTitle>Active simulations</CardTitle>
            <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
              {active.length} in progress
            </span>
          </div>
          {active.length === 0 ? (
            <div className="mt-4">
              <EmptyNote>
                No active simulation. Start a library scenario to create a steppable session.
              </EmptyNote>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-zinc-200 border-t border-zinc-200">
              {active.slice(0, 5).map((session) => (
                <Link
                  key={session._id}
                  href={`/scenarios/sessions/${session._id}`}
                  className="flex flex-col gap-2 py-3 transition-colors hover:bg-white/5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-zinc-950">{session.scenarioName}</p>
                    <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                      {session.scenarioId} · seed {session.seed} · {formatDay(session.currentDay)} of{' '}
                      {session.durationDays}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={statusTone(session.status)}>{session.status.replace('_', ' ')}</Badge>
                    <span className="font-mono text-[10px] text-cyan-300">Open →</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <div className="flex items-center justify-between gap-3">
            <CardTitle>Recent sessions</CardTitle>
            <Link href="/scenarios/sessions" className="text-xs text-zinc-500 hover:text-cyan-300">
              All sessions
            </Link>
          </div>
          {sessions.length === 0 ? (
            <div className="mt-4">
              <EmptyNote>No sessions yet.</EmptyNote>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-zinc-200 border-t border-zinc-200">
              {sessions.slice(0, 5).map((session) => (
                <Link
                  key={session._id}
                  href={`/scenarios/sessions/${session._id}`}
                  className="flex items-center justify-between gap-3 py-3 transition-colors hover:bg-white/5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm text-zinc-800">{session.scenarioName}</p>
                    <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                      {formatDay(session.currentDay)} · {formatPercent(session.result?.finalEstimatedDegradation)}
                    </p>
                  </div>
                  <Badge tone={statusTone(session.status)}>{session.status.replace('_', ' ')}</Badge>
                </Link>
              ))}
            </div>
          )}
        </Card>
      </section>

      <Card>
        <div className="flex items-center justify-between gap-3">
          <CardTitle>Latest comparison</CardTitle>
          <Link href="/scenarios/compare" className="text-xs text-zinc-500 hover:text-cyan-300">
            Compare sessions
          </Link>
        </div>
        {!latestComparison ? (
          <div className="mt-4">
            <EmptyNote>
              No comparisons yet. Complete two sessions and compare their evaluation metrics.
            </EmptyNote>
          </div>
        ) : (
          <div className="mt-4 grid gap-4 md:grid-cols-[auto_minmax(0,1fr)] md:items-center">
            <Badge tone={latestComparison.status === 'matched' ? 'green' : 'amber'}>
              {latestComparison.status}
            </Badge>
            <div>
              <p className="text-sm text-zinc-700">
                {latestComparison.status === 'matched'
                  ? 'Equivalent configuration, seed and model versions.'
                  : `Mismatched fields: ${latestComparison.mismatches.join(', ')}`}
              </p>
              <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                {latestComparison.sessionIds.length} sessions · {new Date(latestComparison.createdAt).toLocaleString()}
              </p>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

export default function ScenarioOverviewPage() {
  return <Overview />;
}
