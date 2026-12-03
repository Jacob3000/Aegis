'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import AppHeader from '@/components/AppHeader';
import DataBoundary from '@/components/DataBoundary';
import { Card, CardTitle, Loading, EmptyNote, Badge, Tone } from '@/components/ui';
import { formatTimestamp } from '@/lib/format';

const APPROVAL_TONE: Record<string, Tone> = {
  pending: 'amber',
  approved: 'green',
  rejected: 'red',
};

const DEPLOY_TONE: Record<string, Tone> = {
  not_deployed: 'zinc',
  deployed: 'green',
  retired: 'red',
};

const EVAL_TONE: Record<string, Tone> = {
  not_evaluated: 'zinc',
  passed: 'green',
  failed: 'red',
};

const ROLE_TONE: Record<string, Tone> = {
  training: 'blue',
  validation: 'purple',
  test: 'amber',
  operational: 'green',
};

function lines(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function parseJson(raw: string): { ok: true; value: unknown } | { ok: false; error: string } {
  if (raw.trim().length === 0) return { ok: true, value: undefined };
  try {
    return { ok: true, value: JSON.parse(raw) };
  } catch {
    return { ok: false, error: 'Must be valid JSON (or empty).' };
  }
}

/**
 * Learning Centre (PRD §3.11, AEG-REQ-057/060): model versions with
 * evaluation/approval/deployment status, datasets grouped by explicit
 * role, and expert feedback counts. Promotion actions live on the detail
 * page behind evaluation gates (AEG-ACC-036).
 */
function LearningCentre() {
  const organisations = useQuery(api.organizations.listMine);
  const organisation = organisations?.[0];
  const centre = useQuery(
    api.modelVersions.centre,
    organisation ? { organisationId: organisation._id } : 'skip'
  );
  const createDataset = useMutation(api.datasetVersions.create);
  const createModel = useMutation(api.modelVersions.create);
  const [reload, setReload] = useState(0);

  const [dsOpen, setDsOpen] = useState(false);
  const [dsName, setDsName] = useState('');
  const [dsSources, setDsSources] = useState('');
  const [dsSchema, setDsSchema] = useState('dataset-schema-v1');
  const [dsLabel, setDsLabel] = useState('');
  const [dsRole, setDsRole] = useState<'training' | 'validation' | 'test' | 'operational'>(
    'training'
  );
  const [dsSplit, setDsSplit] = useState('');

  const [mOpen, setMOpen] = useState(false);
  const [mType, setMType] = useState('gradient_boosting_regressor');
  const [mTarget, setMTarget] = useState('degradation_at_horizon');
  const [mDataset, setMDataset] = useState('');
  const [mFeatures, setMFeatures] = useState('features-v1');
  const [mMetrics, setMMetrics] = useState('{\n  "mae": 0.04,\n  "r2": 0.9\n}');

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
  if (centre === undefined) return <Loading label="Loading learning centre…" />;

  const submitDataset = async () => {
    setError(null);
    if (!dsName.trim() || !dsLabel.trim() || lines(dsSources).length === 0) {
      setError('Name, source records and label definition are required (invariant §3.12).');
      return;
    }
    const split = parseJson(dsSplit);
    if (!split.ok) {
      setError(split.error);
      return;
    }
    setBusy(true);
    try {
      await createDataset({
        organisationId: organisation._id,
        name: dsName.trim(),
        sourceRecords: lines(dsSources),
        schemaVersion: dsSchema.trim(),
        labelDefinition: dsLabel.trim(),
        dataRole: dsRole,
        split: split.value,
      });
      setDsName('');
      setDsSources('');
      setDsLabel('');
      setDsSplit('');
      setDsOpen(false);
      setReload((r) => r + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create dataset.');
    } finally {
      setBusy(false);
    }
  };

  const submitModel = async () => {
    setError(null);
    if (!mType.trim() || !mTarget.trim() || !mDataset || !mFeatures.trim()) {
      setError('Model type, target, training dataset and feature schema are required.');
      return;
    }
    const metrics = parseJson(mMetrics);
    if (!metrics.ok) {
      setError(metrics.error);
      return;
    }
    setBusy(true);
    try {
      await createModel({
        organisationId: organisation._id,
        modelType: mType.trim(),
        target: mTarget.trim(),
        trainingDatasetVersionId: mDataset as Id<'datasetVersions'>,
        featureSchemaVersion: mFeatures.trim(),
        metrics: metrics.value,
      });
      setMOpen(false);
      setReload((r) => r + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create model version.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6" key={reload}>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Learning Workspace</h1>
        <p className="mt-1 text-sm text-zinc-600">
          Model versions, governed datasets and expert feedback — promotion walks
          evaluation gates → approval → explicit deployment (AEG-REQ-061,
          AEG-ACC-036/039); datasets declare training, validation, test or
          operational role (AEG-REQ-060).
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <Card>
          <p className="text-xs uppercase tracking-wide text-zinc-500">Models</p>
          <p className="mt-1 text-3xl font-semibold">{centre.stats.models}</p>
          <p className="text-xs text-zinc-500">
            {centre.stats.pendingApproval} pending · {centre.stats.approved} approved
          </p>
        </Card>
        <Card>
          <p className="text-xs uppercase tracking-wide text-zinc-500">Deployed</p>
          <p className="mt-1 text-3xl font-semibold">{centre.stats.deployed}</p>
          <p className="text-xs text-zinc-500">
            {centre.stats.evaluationPassed} passed gates
          </p>
        </Card>
        <Card>
          <p className="text-xs uppercase tracking-wide text-zinc-500">Datasets</p>
          <p className="mt-1 text-3xl font-semibold">{centre.stats.datasets}</p>
          <p className="text-xs text-zinc-500">
            {centre.stats.datasetsByRole.training}tr / {centre.stats.datasetsByRole.validation}va /{' '}
            {centre.stats.datasetsByRole.test}te / {centre.stats.datasetsByRole.operational}op
          </p>
        </Card>
        <Card>
          <p className="text-xs uppercase tracking-wide text-zinc-500">Expert feedback</p>
          <p className="mt-1 text-3xl font-semibold">{centre.stats.feedback}</p>
          <p className="text-xs text-zinc-500">{centre.stats.feedbackOpen} awaiting review</p>
        </Card>
      </div>

      {error && (
        <Card className="border-red-300">
          <p className="text-sm text-red-700">{error}</p>
        </Card>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setDsOpen((v) => !v)}
          className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
        >
          {dsOpen ? 'Close dataset form' : '+ New dataset version'}
        </button>
        <button
          type="button"
          onClick={() => setMOpen((v) => !v)}
          className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
        >
          {mOpen ? 'Close model form' : '+ New model version'}
        </button>
      </div>

      {dsOpen && (
        <Card className="border-zinc-300">
          <CardTitle>New dataset version (AEG-REQ-060)</CardTitle>
          <p className="mt-1 text-xs text-zinc-500">
            Immutable snapshot — source records, schema and label definition are
            fixed at creation (invariant §3.12). The data role is explicit and
            never inferred.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              Name *
              <input
                className={fieldClass}
                value={dsName}
                onChange={(e) => setDsName(e.target.value)}
              />
            </label>
            <label className="text-sm">
              Data role * (AEG-REQ-060)
              <select
                className={fieldClass}
                value={dsRole}
                onChange={(e) => setDsRole(e.target.value as typeof dsRole)}
              >
                <option value="training">Training</option>
                <option value="validation">Validation</option>
                <option value="test">Test</option>
                <option value="operational">Operational</option>
              </select>
            </label>
            <label className="text-sm">
              Schema version *
              <input
                className={fieldClass}
                value={dsSchema}
                onChange={(e) => setDsSchema(e.target.value)}
              />
            </label>
            <label className="text-sm">
              Split (JSON, optional)
              <input
                className={`${fieldClass} font-mono`}
                value={dsSplit}
                onChange={(e) => setDsSplit(e.target.value)}
                placeholder='{"timeSplit":{"trainUntilDay":60}}'
              />
            </label>
            <label className="text-sm sm:col-span-2">
              Label definition *
              <textarea
                className={fieldClass}
                rows={2}
                value={dsLabel}
                onChange={(e) => setDsLabel(e.target.value)}
                placeholder="Degradation stage: Healthy|Early|Moderate|Severe|Critical"
              />
            </label>
            <label className="text-sm sm:col-span-2">
              Source records (one per line) *
              <textarea
                className={fieldClass}
                rows={3}
                value={dsSources}
                onChange={(e) => setDsSources(e.target.value)}
                placeholder={'obs-1\nobs-2'}
              />
            </label>
          </div>
          <button
            type="button"
            onClick={submitDataset}
            disabled={busy}
            className="mt-4 rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
          >
            {busy ? 'Creating…' : 'Create dataset version'}
          </button>
        </Card>
      )}

      {mOpen && (
        <Card className="border-zinc-300">
          <CardTitle>New model version</CardTitle>
          <p className="mt-1 text-xs text-zinc-500">
            Models always start unevaluated, pending approval and not deployed
            (AEG-ACC-036/039) — promotion happens through the gated lifecycle
            on the model record.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              Model type *
              <input
                className={fieldClass}
                value={mType}
                onChange={(e) => setMType(e.target.value)}
              />
            </label>
            <label className="text-sm">
              Target *
              <input
                className={fieldClass}
                value={mTarget}
                onChange={(e) => setMTarget(e.target.value)}
              />
            </label>
            <label className="text-sm">
              Training dataset * (AEG-ACC-037)
              <select
                className={fieldClass}
                value={mDataset}
                onChange={(e) => setMDataset(e.target.value)}
              >
                <option value="">Select a dataset…</option>
                {centre.datasets.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.name} ({d.dataRole})
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              Feature schema version *
              <input
                className={fieldClass}
                value={mFeatures}
                onChange={(e) => setMFeatures(e.target.value)}
              />
            </label>
            <label className="text-sm sm:col-span-2">
              Metrics (JSON, optional — AEG-REQ-058)
              <textarea
                className={`${fieldClass} font-mono`}
                rows={3}
                value={mMetrics}
                onChange={(e) => setMMetrics(e.target.value)}
              />
            </label>
          </div>
          <button
            type="button"
            onClick={submitModel}
            disabled={busy}
            className="mt-4 rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
          >
            {busy ? 'Creating…' : 'Create model version'}
          </button>
        </Card>
      )}

      <Card>
        <div className="flex items-center gap-2">
          <CardTitle>Model versions (AEG-REQ-057)</CardTitle>
          <Badge>{centre.models.length}</Badge>
        </div>
        {centre.models.length === 0 ? (
          <div className="mt-2">
            <EmptyNote>No model versions yet — create a dataset first, then a model.</EmptyNote>
          </div>
        ) : (
          <ul className="mt-3 space-y-2">
            {centre.models.map((m) => (
              <li key={m._id}>
                <Link
                  href={`/learning/${m._id}`}
                  className="flex flex-wrap items-center gap-2 rounded-md border border-zinc-100 p-3 hover:bg-zinc-50"
                >
                  <Badge tone={EVAL_TONE[m.evaluationStatus] ?? 'zinc'}>
                    {m.evaluationStatus.replace('_', ' ')}
                  </Badge>
                  <Badge tone={APPROVAL_TONE[m.approvalStatus] ?? 'zinc'}>
                    {m.approvalStatus}
                  </Badge>
                  <Badge tone={DEPLOY_TONE[m.deploymentStatus] ?? 'zinc'}>
                    {m.deploymentStatus.replace('_', ' ')}
                  </Badge>
                  <span className="text-sm font-medium text-zinc-900">{m.modelType}</span>
                  <span className="text-xs text-zinc-500">→ {m.target}</span>
                  <span className="text-xs text-zinc-500">
                    dataset: {m.trainingDatasetName}
                    {m.trainingDatasetRole ? ` (${m.trainingDatasetRole})` : ''}
                  </span>
                  {m.feedbackCount > 0 && (
                    <Badge tone="purple">{m.feedbackCount} feedback</Badge>
                  )}
                  <span className="ml-auto text-xs text-zinc-500">
                    {formatTimestamp(m.createdAt)}
                  </span>
                  <span className="text-xs text-zinc-700 underline underline-offset-2">open →</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <div className="flex items-center gap-2">
          <CardTitle>Dataset versions (AEG-REQ-060)</CardTitle>
          <Badge>{centre.datasets.length}</Badge>
        </div>
        {centre.datasets.length === 0 ? (
          <div className="mt-2">
            <EmptyNote>No dataset versions yet.</EmptyNote>
          </div>
        ) : (
          <ul className="mt-3 space-y-2">
            {centre.datasets.map((d) => (
              <li
                key={d._id}
                className="flex flex-wrap items-center gap-2 rounded-md border border-zinc-100 p-3"
              >
                <Badge tone={ROLE_TONE[d.dataRole] ?? 'zinc'}>{d.dataRole}</Badge>
                <span className="text-sm font-medium text-zinc-900">{d.name}</span>
                <span className="text-xs text-zinc-500">{d.schemaVersion}</span>
                <span className="text-xs text-zinc-500">
                  {d.sourceRecords.length} source record(s)
                </span>
                <span className="ml-auto text-xs text-zinc-500">
                  {formatTimestamp(d.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

export default function LearningPage() {
  return (
    <DataBoundary>
      <AppHeader />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <LearningCentre />
      </main>
    </DataBoundary>
  );
}
