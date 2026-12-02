'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useAction, useMutation, useQuery } from 'convex/react';
import type { Id } from '../../../../convex/_generated/dataModel';
import { api } from '../../../../convex/_generated/api';
import AppHeader from '@/components/AppHeader';
import DataBoundary from '@/components/DataBoundary';
import { Card, CardTitle, Loading, EmptyNote, Badge, Tone } from '@/components/ui';
import { formatTimestamp } from '@/lib/format';

const STATUS_TONE: Record<string, Tone> = {
  draft: 'zinc',
  ready: 'blue',
  running: 'amber',
  completed: 'green',
  archived: 'zinc',
};

const INTEGRITY_TONE: Record<string, Tone> = {
  verified: 'green',
  pending: 'amber',
  failed: 'red',
};

function fmt(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(2);
}

/**
 * Experiment detail (PRD §3.10): configuration record, isolated run action,
 * immutable run history and policy comparison under equivalent conditions
 * with sample size, spread, integrity and limitations — never a single score
 * (AEG-ACC-035).
 */
function ResearchDetailClient({ experimentId }: { experimentId: Id<'experiments'> }) {
  const experiment = useQuery(api.experiments.get, { experimentId });
  const runs = useQuery(api.experimentRuns.listByExperiment, { experimentId });
  const comparison = useQuery(api.experiments.comparison, { experimentId });
  const runExperiment = useAction(api.experiments.run);
  const archive = useMutation(api.experiments.archive);
  const markReady = useMutation(api.experiments.markReady);

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (experiment === undefined || runs === undefined) {
    return <Loading label="Loading experiment…" />;
  }
  if (experiment === null) {
    return (
      <Card>
        <EmptyNote>Experiment not found.</EmptyNote>
        <Link href="/research" className="mt-2 text-sm underline underline-offset-2">
          ← back to Research
        </Link>
      </Card>
    );
  }

  const expectedRuns = experiment.seedSet.length * experiment.policyVersions.length;
  const isArchived = experiment.status === 'archived';

  const doRun = async () => {
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const result = await runExperiment({ experimentId });
      setMessage(
        `Run finished: ${result.created} new run(s) recorded, ${result.skipped} already present.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Run failed.');
    } finally {
      setBusy(false);
    }
  };

  const doArchive = async () => {
    setError(null);
    setMessage(null);
    try {
      await archive({ experimentId });
      setMessage('Experiment archived — immutable from now on (AEG-ACC-034).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Archive failed.');
    }
  };

  const doMarkReady = async () => {
    setError(null);
    setMessage(null);
    try {
      await markReady({ experimentId });
      setMessage('Experiment marked ready to run.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not mark ready.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/research" className="text-xs text-zinc-500 underline underline-offset-2">
            ← Research
          </Link>
          <div className="mt-1 flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{experiment.name}</h1>
            <Badge tone={STATUS_TONE[experiment.status] ?? 'zinc'}>{experiment.status}</Badge>
          </div>
          <p className="mt-1 max-w-2xl text-sm text-zinc-600">{experiment.objective}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {experiment.status === 'draft' && (
            <button
              type="button"
              onClick={doMarkReady}
              className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Mark ready
            </button>
          )}
          {(experiment.status === 'ready' ||
            experiment.status === 'completed' ||
            experiment.status === 'running') && (
            <button
              type="button"
              onClick={doRun}
              disabled={busy}
              className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
            >
              {busy ? 'Running isolated simulations…' : 'Run experiment'}
            </button>
          )}
          {!isArchived && (
            <button
              type="button"
              onClick={doArchive}
              className="rounded-md border border-red-200 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50"
            >
              Archive
            </button>
          )}
        </div>
      </div>

      {message && (
        <Card className="border-emerald-300">
          <p className="text-sm text-emerald-800">{message}</p>
        </Card>
      )}
      {error && (
        <Card className="border-red-300">
          <p className="text-sm text-red-700">{error}</p>
        </Card>
      )}

      <Card>
        <CardTitle>Configuration (AEG-REQ-051/053 — write-once)</CardTitle>
        <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs uppercase tracking-wide text-zinc-500">Scenario version</p>
            <p className="mt-0.5 font-medium">{experiment.scenarioVersion}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-zinc-500">Created</p>
            <p className="mt-0.5 font-medium">{formatTimestamp(experiment.createdAt)}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-zinc-500">Seeds</p>
            <p className="mt-0.5 font-mono text-xs">{experiment.seedSet.join(', ')}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-zinc-500">Model versions</p>
            <p className="mt-0.5 font-mono text-xs">
              {experiment.modelVersions.length > 0
                ? experiment.modelVersions.join(', ')
                : '—'}
            </p>
          </div>
          <div className="sm:col-span-2">
            <p className="text-xs uppercase tracking-wide text-zinc-500">Policy versions</p>
            <div className="mt-1 flex flex-wrap gap-1">
              {experiment.policyVersions.map((p) => (
                <Badge key={p}>{p}</Badge>
              ))}
            </div>
          </div>
          <div className="sm:col-span-2">
            <p className="text-xs uppercase tracking-wide text-zinc-500">
              Simulation configuration
            </p>
            <pre className="mt-1 overflow-x-auto rounded-md bg-zinc-50 p-3 text-xs">
              {JSON.stringify(experiment.configuration ?? {}, null, 2)}
            </pre>
          </div>
          {experiment.limitations && experiment.limitations.length > 0 && (
            <div className="sm:col-span-2">
              <p className="text-xs uppercase tracking-wide text-zinc-500">
                Limitations (AEG-REQ-056)
              </p>
              <ul className="mt-1 list-inside list-disc text-xs text-zinc-700">
                {experiment.limitations.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </Card>

      <Card>
        <div className="flex items-center gap-2">
          <CardTitle>Recorded runs (AEG-REQ-053)</CardTitle>
          <Badge>
            {runs.length}/{expectedRuns}
          </Badge>
        </div>
        <p className="mt-1 text-xs text-zinc-500">
          Runs are immutable — a run for a seed and policy pair can only be
          recorded once. Configuration hash proves identical inputs per seed.
        </p>
        {runs.length === 0 ? (
          <div className="mt-2">
            <EmptyNote>No runs yet — run the experiment to record them.</EmptyNote>
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 text-zinc-500">
                  <th className="py-1.5 pr-3 font-medium">Seed</th>
                  <th className="py-1.5 pr-3 font-medium">Policy</th>
                  <th className="py-1.5 pr-3 font-medium">Integrity</th>
                  <th className="py-1.5 pr-3 font-medium">Decisions</th>
                  <th className="py-1.5 pr-3 font-medium">Failure day</th>
                  <th className="py-1.5 pr-3 font-medium">Config hash</th>
                  <th className="py-1.5 font-medium">Completed</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r) => {
                  const metrics = (r.metrics ?? {}) as Record<string, number | null>;
                  return (
                    <tr key={r._id} className="border-b border-zinc-100">
                      <td className="py-1.5 pr-3 font-mono">{r.seed}</td>
                      <td className="py-1.5 pr-3">{r.policyVersion}</td>
                      <td className="py-1.5 pr-3">
                        <Badge tone={INTEGRITY_TONE[r.integrityStatus] ?? 'zinc'}>
                          {r.integrityStatus}
                        </Badge>
                      </td>
                      <td className="py-1.5 pr-3">
                        {metrics.decisionCount ?? '—'}
                      </td>
                      <td className="py-1.5 pr-3">
                        {metrics.failureDay ?? '—'}
                      </td>
                      <td className="py-1.5 pr-3 font-mono text-zinc-500">
                        {r.configurationHash}
                      </td>
                      <td className="py-1.5 text-zinc-500">{formatTimestamp(r.completedAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {comparison !== undefined && (
        <Card>
          <CardTitle>Policy comparison (AEG-REQ-054)</CardTitle>

          <div
            className={`mt-3 rounded-md border p-3 ${
              comparison.equivalentConditions.allEquivalent
                ? 'border-emerald-200 bg-emerald-50'
                : 'border-amber-200 bg-amber-50'
            }`}
          >
            <p className="text-sm font-medium text-zinc-900">
              Equivalent conditions:{' '}
              {comparison.equivalentConditions.allEquivalent
                ? '✓ all covered seeds ran every policy with an identical configuration hash (AEG-ACC-033)'
                : '✗ some seeds are incomplete or ran with differing configuration hashes'}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {comparison.equivalentConditions.seeds.map((s) => (
                <span
                  key={s.seed}
                  className={`rounded-full border px-2 py-0.5 text-xs ${
                    s.equivalent
                      ? 'border-emerald-200 bg-white text-emerald-800'
                      : 'border-amber-200 bg-white text-amber-800'
                  }`}
                >
                  seed {s.seed}: {s.equivalent ? '✓ equivalent' : s.covered ? '✗ mismatch' : 'not run'}
                </span>
              ))}
            </div>
          </div>

          <div className="mt-4 space-y-4">
            {comparison.policies.length === 0 && (
              <EmptyNote>No runs to compare yet.</EmptyNote>
            )}
            {comparison.policies.map((p) => (
              <div key={p.policyVersion} className="rounded-md border border-zinc-100 p-3">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-zinc-900">{p.policyVersion}</span>
                  <Badge tone="blue">sample size {p.sampleSize}</Badge>
                </div>
                {p.metrics.length === 0 ? (
                  <p className="mt-2 text-xs text-zinc-500">No numeric metrics recorded.</p>
                ) : (
                  <div className="mt-2 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-zinc-200 text-zinc-500">
                          <th className="py-1 pr-3 font-medium">Metric</th>
                          <th className="py-1 pr-3 font-medium">n</th>
                          <th className="py-1 pr-3 font-medium">Mean</th>
                          <th className="py-1 pr-3 font-medium">Min</th>
                          <th className="py-1 pr-3 font-medium">Max</th>
                          <th className="py-1 font-medium">Range</th>
                        </tr>
                      </thead>
                      <tbody>
                        {p.metrics.map((m) => (
                          <tr key={m.key} className="border-b border-zinc-50">
                            <td className="py-1 pr-3 font-mono">{m.key}</td>
                            <td className="py-1 pr-3">{m.n}</td>
                            <td className="py-1 pr-3">{fmt(m.mean)}</td>
                            <td className="py-1 pr-3">{fmt(m.min)}</td>
                            <td className="py-1 pr-3">{fmt(m.max)}</td>
                            <td className="py-1">{fmt(m.range)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ))}
          </div>

          {comparison.integrity.applicable && (
            <div className="mt-4 rounded-md border border-zinc-100 p-3">
              <p className="text-sm font-medium text-zinc-900">Condition integrity</p>
              <p className="mt-1 text-xs text-zinc-500">
                Requested reliability conditions vs what the simulation actually
                delivered — divergence invalidates the matched comparison.
              </p>
              <div className="mt-2 flex flex-wrap gap-3 text-xs text-zinc-700">
                <span>Pass rate: {comparison.integrity.passRate ?? '—'}%</span>
                <span>Divergent runs: {comparison.integrity.divergentRunsCount ?? '—'}</span>
              </div>
              <ul className="mt-2 space-y-1 text-xs">
                {comparison.integrity.summary.map((s) => (
                  <li key={s.name} className="flex items-center gap-2">
                    <Badge tone={s.isFullyAchieved ? 'green' : 'amber'}>
                      {s.isFullyAchieved ? 'met' : 'divergent'}
                    </Badge>
                    <span className="font-mono">{s.name}</span>
                    <span className="text-zinc-500">
                      requested {s.requestedReliability}: {s.metCount}/{s.total}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {comparison.limitations.length > 0 && (
            <div className="mt-4 rounded-md border border-amber-200 bg-amber-50 p-3">
              <p className="text-sm font-medium text-amber-900">
                Limitations (AEG-REQ-056)
              </p>
              <ul className="mt-1 list-inside list-disc text-xs text-amber-800">
                {comparison.limitations.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            </div>
          )}

          <p className="mt-4 rounded-md border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-600">
            AEG-ACC-035: per-policy statistics are shown with sample size and
            spread. No universal Aegis score or superiority claim is computed
            from these runs.
          </p>
        </Card>
      )}
    </div>
  );
}

export default function ResearchDetailPage({
  experimentId,
}: {
  experimentId: Id<'experiments'>;
}) {
  return (
    <DataBoundary>
      <AppHeader />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <ResearchDetailClient experimentId={experimentId} />
      </main>
    </DataBoundary>
  );
}
