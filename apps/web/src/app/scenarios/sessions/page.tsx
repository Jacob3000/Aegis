'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePaginatedQuery, useQuery } from 'convex/react';
import { api } from '../../../../convex/_generated/api';
import { Badge, Card, CardTitle, EmptyNote, Loading } from '@/components/ui';
import { formatDay, formatPercent, isActiveStatus, statusTone } from '../_lib/scenario';

type Filter = 'all' | 'active' | 'completed';

export default function ScenarioSessionsPage() {
  const organisations = useQuery(api.organizations.listMine);
  const organisation = organisations?.[0];
  const { results: sessions, status: pageStatus, loadMore } = usePaginatedQuery(
    api.scenarioLab.listSessionsPage,
    organisation ? { organisationId: organisation._id } : 'skip',
    { initialNumItems: 20 }
  );
  const [filter, setFilter] = useState<Filter>('all');

  if (organisations === undefined || pageStatus === 'LoadingFirstPage') {
    return <Loading label="Loading sessions…" />;
  }
  if (!organisation) {
    return (
      <Card>
        <EmptyNote>No organisation available — create one first.</EmptyNote>
      </Card>
    );
  }

  const filtered = sessions.filter((session) => {
    if (filter === 'active') return isActiveStatus(session.status);
    if (filter === 'completed') return session.status === 'completed';
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-zinc-950">Session history</h2>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-zinc-600">
            Every session preserves its configuration hash, seed, action log and assessment
            snapshots. Completed sessions can be evaluated and compared.
          </p>
        </div>
        <div className="flex gap-1" role="group" aria-label="Filter sessions">
          {(['all', 'active', 'completed'] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={filter === option}
              onClick={() => setFilter(option)}
              className={`rounded border px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${
                filter === option
                  ? 'border-cyan-400/50 bg-cyan-400/10 text-cyan-200'
                  : 'border-zinc-300 text-zinc-600 hover:border-zinc-500'
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      </div>

      <Card className="p-0">
        {filtered.length === 0 ? (
          <div className="p-5">
            <EmptyNote>
              No {filter === 'all' ? '' : `${filter} `}sessions. Start a scenario from the{' '}
              <Link href="/scenarios/library" className="text-cyan-300 underline-offset-2 hover:underline">
                library
              </Link>
              .
            </EmptyNote>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200">
            {filtered.map((session) => (
              <Link
                key={session._id}
                href={`/scenarios/sessions/${session._id}`}
                className="grid gap-3 p-4 transition-colors hover:bg-white/5 md:grid-cols-[minmax(0,1fr)_auto_auto_auto] md:items-center"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-zinc-950">{session.scenarioName}</p>
                  <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                    {session.scenarioId} · seed {session.seed} · {session.configurationHash}
                  </p>
                </div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                  {formatDay(session.currentDay)} / {session.durationDays}
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-[10px] text-zinc-500">
                    {session.actions.length} action{session.actions.length === 1 ? '' : 's'}
                  </span>
                  <span className="font-mono text-[10px] text-zinc-500">
                    {formatPercent(session.result?.finalEstimatedDegradation)}
                  </span>
                </div>
                <Badge tone={statusTone(session.status)}>{session.status.replace('_', ' ')}</Badge>
              </Link>
            ))}
          </div>
        )}
      </Card>

      {pageStatus === 'CanLoadMore' || pageStatus === 'LoadingMore' ? (
        <div className="flex justify-center">
          <button
            type="button"
            disabled={pageStatus === 'LoadingMore'}
            onClick={() => loadMore(20)}
            className="rounded border border-zinc-300 px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-700 hover:border-zinc-500 disabled:opacity-50"
          >
            {pageStatus === 'LoadingMore' ? 'Loading…' : 'Load more sessions'}
          </button>
        </div>
      ) : null}

      <Card>
        <CardTitle>Evaluation boundary</CardTitle>
        <p className="mt-3 text-sm leading-6 text-zinc-600">
          Sessions expose estimated condition, predictions, assessments and action effects. Raw
          simulator ground truth is written only to evaluation records and is available only to
          runner and evaluator roles.
        </p>
      </Card>
    </div>
  );
}
