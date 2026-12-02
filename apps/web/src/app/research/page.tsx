'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import AppHeader from '@/components/AppHeader';
import DataBoundary from '@/components/DataBoundary';
import { Card, CardTitle, Loading, EmptyNote, Badge, Tone } from '@/components/ui';

const STATUS_TONE: Record<string, Tone> = {
  draft: 'zinc',
  ready: 'blue',
  running: 'amber',
  completed: 'green',
  archived: 'zinc',
};

const POLICY_OPTIONS = [
  { value: 'aegis-baseline-v0.1', label: 'Aegis baseline' },
  { value: 'reactive-v0.1', label: 'Reactive' },
  { value: 'threshold-v0.1', label: 'Threshold' },
  { value: 'prediction-only-v0.1', label: 'Prediction only' },
  { value: 'aegis-stage4d-v0.1', label: 'Aegis Stage 4D' },
  { value: 'aegis-adaptive-v0.1', label: 'Aegis adaptive' },
  { value: 'aegis-adaptive-urgency-only-v0.1', label: 'Aegis adaptive (urgency-only)' },
] as const;

function parseSeeds(raw: string): number[] {
  return raw
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .map((s) => Number(s));
}

function parseList(raw: string): string[] {
  return raw
    .split(/[,\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function lines(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/**
 * Research Centre (PRD §3.10, AEG-REQ-051..056): create write-once
 * experiment configurations, see run coverage before comparing, archive
 * one-way. No universal score is ever shown (AEG-ACC-035).
 */
function ResearchCentre() {
  const organisations = useQuery(api.organizations.listMine);
  const organisation = organisations?.[0];
  const centre = useQuery(
    api.experiments.centre,
    organisation ? { organisationId: organisation._id } : 'skip'
  );
  const create = useMutation(api.experiments.create);
  const archive = useMutation(api.experiments.archive);
  const markReady = useMutation(api.experiments.markReady);
  const [reload, setReload] = useState(0);
  const [open, setOpen] = useState(false);

  const [name, setName] = useState('');
  const [objective, setObjective] = useState('');
  const [scenarioVersion, setScenarioVersion] = useState('scenario-v0.1');
  const [seeds, setSeeds] = useState('7, 13');
  const [policies, setPolicies] = useState<string[]>([
    'aegis-baseline-v0.1',
    'reactive-v0.1',
    'threshold-v0.1',
  ]);
  const [modelVersions, setModelVersions] = useState('estimator-baseline-v0.1');
  const [configuration, setConfiguration] = useState('{\n  "maxDays": 60\n}');
  const [limitations, setLimitations] = useState('');
  const [readyNow, setReadyNow] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const fieldClass =
    'mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-500 focus:outline-none';

  if (organisations === undefined) return <Loading label="Loading organisations…" />;
  if (!organisation) {
    return (
      <Card>
        <EmptyNote>No organisation available — create one first.</EmptyNote>
      </Card>
    );
  }
  if (centre === undefined) return <Loading label="Loading research centre…" />;

  const totalRuns = centre.reduce((sum, e) => sum + e.runCount, 0);
  const readyCount = centre.filter((e) => e.status === 'ready').length;
  const archivedCount = centre.filter((e) => e.status === 'archived').length;

  const submit = async () => {
    setError(null);
    if (!name.trim() || !objective.trim() || !scenarioVersion.trim()) {
      setError('Name, objective and scenario version are required (AEG-REQ-051).');
      return;
    }
    const seedList = parseSeeds(seeds);
    if (seedList.length === 0 || seedList.some((s) => !Number.isInteger(s))) {
      setError('Seeds must be a comma-separated list of integers (AEG-REQ-051).');
      return;
    }
    if (policies.length === 0) {
      setError('Select at least one policy version (AEG-REQ-051).');
      return;
    }
    let parsedConfig: unknown = {};
    if (configuration.trim().length > 0) {
      try {
        parsedConfig = JSON.parse(configuration);
      } catch {
        setError('Configuration must be valid JSON.');
        return;
      }
      if (parsedConfig === null || typeof parsedConfig !== 'object' || Array.isArray(parsedConfig)) {
        setError('Configuration must be a JSON object.');
        return;
      }
    }
    setBusy(true);
    try {
      await create({
        organisationId: organisation._id,
        name: name.trim(),
        objective: objective.trim(),
        scenarioVersion: scenarioVersion.trim(),
        seedSet: seedList,
        policyVersions: [...policies],
        modelVersions: parseList(modelVersions),
        configuration: parsedConfig,
        limitations: lines(limitations).length > 0 ? lines(limitations) : undefined,
        status: readyNow ? 'ready' : 'draft',
      });
      setName('');
      setObjective('');
      setSeeds('7, 13');
      setLimitations('');
      setOpen(false);
      setReload((r) => r + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create experiment.');
    } finally {
      setBusy(false);
    }
  };

  const doMarkReady = async (experimentId: Id<'experiments'>) => {
    setError(null);
    try {
      await markReady({ experimentId });
      setReload((r) => r + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark ready.');
    }
  };

  const doArchive = async (experimentId: Id<'experiments'>) => {
    setError(null);
    try {
      await archive({ experimentId });
      setReload((r) => r + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to archive.');
    }
  };

  return (
    <div className="space-y-6" key={reload}>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Research &amp; Experiments</h1>
        <p className="mt-1 text-sm text-zinc-600">
          Isolated, reproducible policy experiments under equivalent conditions
          (AEG-REQ-052/054). Sample size, uncertainty and limitations are always
          visible (AEG-REQ-056); no universal Aegis score is computed
          (AEG-ACC-035).
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <Card>
          <p className="text-xs uppercase tracking-wide text-zinc-500">Experiments</p>
          <p className="mt-1 text-3xl font-semibold">{centre.length}</p>
        </Card>
        <Card>
          <p className="text-xs uppercase tracking-wide text-zinc-500">Ready to run</p>
          <p className="mt-1 text-3xl font-semibold">{readyCount}</p>
        </Card>
        <Card>
          <p className="text-xs uppercase tracking-wide text-zinc-500">Recorded runs</p>
          <p className="mt-1 text-3xl font-semibold">{totalRuns}</p>
        </Card>
        <Card>
          <p className="text-xs uppercase tracking-wide text-zinc-500">Archived</p>
          <p className="mt-1 text-3xl font-semibold">{archivedCount}</p>
        </Card>
      </div>

      {error && (
        <Card className="border-red-300">
          <p className="text-sm text-red-700">{error}</p>
        </Card>
      )}

      {open ? (
        <Card className="border-zinc-300">
          <div className="flex items-center justify-between gap-2">
            <CardTitle>New experiment (AEG-REQ-051)</CardTitle>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-xs text-zinc-500 underline underline-offset-2"
            >
              close
            </button>
          </div>
          <p className="mt-1 text-xs text-zinc-500">
            Experiments are write-once: the configuration cannot be edited after
            creation (invariant §3.3). Runs are recorded against seeds and
            policies exactly as listed here.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              Name *
              <input
                className={fieldClass}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="[Demo] Baseline vs reactive matched group"
              />
            </label>
            <label className="text-sm">
              Scenario version *
              <input
                className={fieldClass}
                value={scenarioVersion}
                onChange={(e) => setScenarioVersion(e.target.value)}
              />
            </label>
            <label className="text-sm sm:col-span-2">
              Objective *
              <textarea
                className={fieldClass}
                rows={2}
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                placeholder="What question does this experiment answer?"
              />
            </label>
            <label className="text-sm">
              Seeds (comma-separated integers) *
              <input
                className={fieldClass}
                value={seeds}
                onChange={(e) => setSeeds(e.target.value)}
              />
            </label>
            <label className="text-sm">
              Model versions (comma-separated)
              <input
                className={fieldClass}
                value={modelVersions}
                onChange={(e) => setModelVersions(e.target.value)}
              />
            </label>
            <fieldset className="sm:col-span-2">
              <legend className="text-sm font-medium text-zinc-700">
                Policy versions * (AEG-REQ-054 — compared under equivalent conditions)
              </legend>
              <div className="mt-2 grid gap-1 sm:grid-cols-2">
                {POLICY_OPTIONS.map((p) => (
                  <label
                    key={p.value}
                    className="flex items-center gap-2 rounded-md border border-zinc-200 px-2 py-1.5 text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={policies.includes(p.value)}
                      onChange={(e) =>
                        setPolicies((prev) =>
                          e.target.checked
                            ? [...prev, p.value]
                            : prev.filter((v) => v !== p.value)
                        )
                      }
                    />
                    <span>{p.label}</span>
                    <span className="ml-auto text-xs text-zinc-400">{p.value}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="text-sm sm:col-span-2">
              Simulation configuration (JSON — e.g. maxDays, noise levels)
              <textarea
                className={`${fieldClass} font-mono`}
                rows={4}
                value={configuration}
                onChange={(e) => setConfiguration(e.target.value)}
              />
            </label>
            <label className="text-sm sm:col-span-2">
              Limitations (one per line — AEG-REQ-056)
              <textarea
                className={fieldClass}
                rows={2}
                value={limitations}
                onChange={(e) => setLimitations(e.target.value)}
                placeholder={'Two seeds only — illustrative, not statistically powered'}
              />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={readyNow}
                onChange={(e) => setReadyNow(e.target.checked)}
              />
              Ready to run immediately (otherwise saved as draft)
            </label>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <button
              type="button"
              onClick={submit}
              disabled={busy}
              className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
            >
              {busy ? 'Creating…' : 'Create experiment'}
            </button>
            <span className="text-xs text-zinc-500">Write-once — cannot be edited later.</span>
          </div>
        </Card>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
        >
          + New experiment
        </button>
      )}

      <Card>
        <div className="flex items-center gap-2">
          <CardTitle>Experiments</CardTitle>
          <Badge>{centre.length}</Badge>
        </div>
        {centre.length === 0 ? (
          <div className="mt-2">
            <EmptyNote>No experiments yet — create one to run a matched policy group.</EmptyNote>
          </div>
        ) : (
          <ul className="mt-3 space-y-2">
            {centre.map((e) => {
              const expectedRuns = e.seedSet.length * e.policyVersions.length;
              return (
                <li key={e._id} className="rounded-md border border-zinc-100 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={STATUS_TONE[e.status] ?? 'zinc'}>{e.status}</Badge>
                    <Link
                      href={`/research/${e._id}`}
                      className="text-sm font-medium text-zinc-900 hover:underline"
                    >
                      {e.name}
                    </Link>
                    <span className="text-xs text-zinc-500">{e.scenarioVersion}</span>
                    <span className="ml-auto text-xs text-zinc-500">
                      runs {e.runCount}/{expectedRuns} · seeds {e.seedsCovered}/
                      {e.seedSet.length} · policies {e.policiesCovered}/
                      {e.policyVersions.length} · verified {e.integrity.verified}
                    </span>
                    {e.limitations && e.limitations.length > 0 && (
                      <Badge tone="amber">{e.limitations.length} limitation(s)</Badge>
                    )}
                    <Link
                      href={`/research/${e._id}`}
                      className="text-xs text-zinc-700 underline underline-offset-2"
                    >
                      open →
                    </Link>
                    {e.status === 'draft' && (
                      <button
                        type="button"
                        onClick={() => doMarkReady(e._id)}
                        className="text-xs text-sky-700 underline underline-offset-2"
                      >
                        mark ready
                      </button>
                    )}
                    {e.status !== 'archived' && (
                      <button
                        type="button"
                        onClick={() => doArchive(e._id)}
                        className="text-xs text-red-600 underline underline-offset-2"
                      >
                        archive
                      </button>
                    )}
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-zinc-500">{e.objective}</p>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}

export default function ResearchPage() {
  return (
    <DataBoundary>
      <AppHeader />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <ResearchCentre />
      </main>
    </DataBoundary>
  );
}
