'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, usePaginatedQuery, useQuery } from 'convex/react';
import { api } from '../../../../convex/_generated/api';
import type { Id } from '../../../../convex/_generated/dataModel';
import { Badge, Card, CardTitle, EmptyNote, ErrorNote, Loading } from '@/components/ui';
import {
  describeMismatch,
  formatDay,
  formatNumber,
  formatPercent,
  statusTone,
  type EvaluationMetricsView,
} from '../_lib/scenario';

interface ComparisonSessionView {
  sessionId: string;
  scenarioId: string;
  scenarioName: string;
  scenarioVersion: string;
  seed: number;
  durationDays: number;
  configurationHash: string;
  status: string;
  currentDay: number;
  finalEstimatedCondition: string | null;
  finalEstimatedDegradation: number | null;
  actionCount: number;
  evaluationId: string | null;
  metrics: EvaluationMetricsView | null;
}

interface ComparisonView {
  status: 'matched' | 'mismatched';
  comparable: boolean;
  mismatches: string[];
  sessions: ComparisonSessionView[];
}

function MetricsSummary({ metrics }: { metrics: EvaluationMetricsView | null }) {
  if (!metrics) {
    return (
      <p className="mt-3 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
        No evaluation recorded for this session.
      </p>
    );
  }
  return (
    <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
      <div>
        <dt className="aegis-label">State MAE</dt>
        <dd className="mt-1 font-mono text-zinc-800">{formatNumber(metrics.state?.mae, 3)}</dd>
      </div>
      <div>
        <dt className="aegis-label">Prediction MAE</dt>
        <dd className="mt-1 font-mono text-zinc-800">
          {formatNumber(metrics.prediction?.overall?.mae, 3)}
        </dd>
      </div>
      <div>
        <dt className="aegis-label">Interval coverage</dt>
        <dd className="mt-1 font-mono text-zinc-800">
          {formatPercent(metrics.prediction?.overall?.intervalCoverage, 1)}
        </dd>
      </div>
      <div>
        <dt className="aegis-label">Decision agreement</dt>
        <dd className="mt-1 font-mono text-zinc-800">
          {metrics.decision?.agreementCount ?? 0} agree / {metrics.decision?.divergenceCount ?? 0}{' '}
          diverge
        </dd>
      </div>
    </dl>
  );
}

export default function ScenarioComparePage() {
  const organisations = useQuery(api.organizations.listMine);
  const organisation = organisations?.[0];
  const sessions = useQuery(
    api.scenarioLab.listSessions,
    organisation ? { organisationId: organisation._id } : 'skip'
  );
  const {
    results: comparisons,
    status: comparisonPageStatus,
    loadMore: loadMoreComparisons,
  } = usePaginatedQuery(
    api.scenarioLab.listComparisonsPage,
    organisation ? { organisationId: organisation._id } : 'skip',
    { initialNumItems: 10 }
  );
  const compare = useMutation(api.scenarioLab.compareSessions);

  const [selected, setSelected] = useState<Id<'scenarioSessions'>[]>([]);
  const [comparison, setComparison] = useState<ComparisonView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (
    organisations === undefined ||
    sessions === undefined ||
    comparisonPageStatus === 'LoadingFirstPage'
  ) {
    return <Loading label="Loading evaluation workspace…" />;
  }
  if (!organisation) {
    return (
      <Card>
        <EmptyNote>No organisation available — create one first.</EmptyNote>
      </Card>
    );
  }

  const completed = sessions.filter((session) => session.status === 'completed');

  const toggle = (sessionId: Id<'scenarioSessions'>) => {
    setComparison(null);
    setSelected((current) => {
      if (current.includes(sessionId)) return current.filter((id) => id !== sessionId);
      return current.length < 2 ? [...current, sessionId] : [current[1], sessionId];
    });
  };

  const runComparison = async () => {
    if (selected.length !== 2) return;
    setError(null);
    setBusy(true);
    try {
      const result = await compare({ organisationId: organisation._id, sessionIds: selected });
      setComparison({
        status: result.status as ComparisonView['status'],
        comparable: result.comparable,
        mismatches: result.mismatches,
        sessions: result.sessions as ComparisonSessionView[],
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not compare sessions.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-zinc-950">
          Evaluation &amp; comparison
        </h2>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-zinc-600">
          Compare two persisted sessions. Matching configuration, seed and model versions produce a
          matched comparison; differences are surfaced explicitly rather than hidden behind a single
          score.
        </p>
      </div>

      {error ? <ErrorNote message={error} /> : null}

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle>Completed sessions</CardTitle>
          <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
            {selected.length}/2 selected
          </span>
        </div>
        {completed.length === 0 ? (
          <div className="mt-4">
            <EmptyNote>
              No completed sessions yet. Finish a simulation before comparing outcomes.
            </EmptyNote>
          </div>
        ) : (
          <>
            <div className="mt-4 divide-y divide-zinc-200 border-t border-zinc-200">
              {completed.map((session) => {
                const checked = selected.includes(session._id);
                return (
                  <label
                    key={session._id}
                    className="flex cursor-pointer items-center justify-between gap-3 py-3"
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggle(session._id)}
                        className="h-4 w-4 accent-cyan-400"
                      />
                      <div>
                        <p className="text-sm font-medium text-zinc-950">{session.scenarioName}</p>
                        <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                          {session.scenarioId} · seed {session.seed} · {formatDay(session.currentDay)} ·{' '}
                          {formatPercent(session.result?.finalEstimatedDegradation)}
                        </p>
                      </div>
                    </div>
                    <Badge tone={statusTone(session.status)}>{session.status}</Badge>
                  </label>
                );
              })}
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-4">
              <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                Selection follows the order chosen; mismatches are not errors.
              </p>
              <button
                type="button"
                disabled={selected.length !== 2 || busy}
                onClick={runComparison}
                className="rounded border border-cyan-400/40 bg-cyan-400/10 px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-200 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? 'Comparing…' : 'Compare sessions'}
              </button>
            </div>
          </>
        )}
      </Card>

      {comparison ? (
        <Card className={comparison.status === 'matched' ? 'border-emerald-400/30' : 'border-amber-400/30'}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle>Comparison result</CardTitle>
            <Badge tone={comparison.status === 'matched' ? 'green' : 'amber'}>
              {comparison.status}
            </Badge>
          </div>
          {comparison.mismatches.length > 0 ? (
            <div className="mt-4 border border-amber-400/30 bg-amber-400/5 p-3">
              <p className="aegis-label">Mismatched fields</p>
              <ul className="mt-2 space-y-1 text-sm text-amber-200">
                {comparison.mismatches.map((field) => (
                  <li key={field}>· {describeMismatch(field)}</li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="mt-4 border border-emerald-400/30 bg-emerald-400/5 p-3 text-sm text-emerald-200">
              Configuration hash, seed, duration and model versions match. Metrics are directly
              comparable under equivalent conditions.
            </p>
          )}

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {comparison.sessions.map((session) => (
              <div key={session.sessionId} className="border border-zinc-200 bg-white/40 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-zinc-950">{session.scenarioName}</p>
                    <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                      seed {session.seed} · {session.durationDays} days · {session.configurationHash}
                    </p>
                  </div>
                  <Badge tone="zinc">{session.status}</Badge>
                </div>
                <p className="mt-3 text-sm text-zinc-700">
                  Final estimate: {session.finalEstimatedCondition ?? 'Unknown'} ·{' '}
                  {formatPercent(session.finalEstimatedDegradation, 1)}
                </p>
                <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                  {session.actionCount} actions · evaluation{' '}
                  {session.evaluationId ? 'recorded' : 'not recorded'}
                </p>
                <MetricsSummary metrics={session.metrics} />
                <Link
                  href={`/scenarios/sessions/${session.sessionId}`}
                  className="mt-4 inline-block font-mono text-[10px] uppercase tracking-wider text-cyan-300 hover:text-cyan-200"
                >
                  Open session →
                </Link>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      <Card>
        <div className="flex items-center justify-between gap-3">
          <CardTitle>Comparison history</CardTitle>
          <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
            {comparisons.length} persisted
          </span>
        </div>
        {comparisons.length === 0 ? (
          <div className="mt-4">
            <EmptyNote>No comparisons persisted yet.</EmptyNote>
          </div>
        ) : (
          <div className="mt-4 divide-y divide-zinc-200 border-t border-zinc-200">
            {comparisons.map((record) => (
              <div key={record._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                    {new Date(record.createdAt).toLocaleString()} · {record.sessionIds.length} sessions
                  </p>
                  <p className="mt-1 text-sm text-zinc-700">
                    {record.status === 'matched'
                      ? 'Matched configuration, seed and model versions.'
                      : `Mismatches: ${record.mismatches.map(describeMismatch).join(', ')}`}
                  </p>
                </div>
                <Badge tone={record.status === 'matched' ? 'green' : 'amber'}>{record.status}</Badge>
              </div>
            ))}
          </div>
        )}
        {comparisonPageStatus === 'CanLoadMore' || comparisonPageStatus === 'LoadingMore' ? (
          <div className="mt-4 flex justify-center border-t border-zinc-200 pt-4">
            <button
              type="button"
              disabled={comparisonPageStatus === 'LoadingMore'}
              onClick={() => loadMoreComparisons(10)}
              className="rounded border border-zinc-300 px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-700 hover:border-zinc-500 disabled:opacity-50"
            >
              {comparisonPageStatus === 'LoadingMore' ? 'Loading…' : 'Load more comparisons'}
            </button>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
