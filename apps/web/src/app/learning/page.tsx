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
import DatasetQualityControl from './DatasetQualityControl';
import ShadowMonitoring from './ShadowMonitoring';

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

const QUALITY_TONE: Record<string, Tone> = {
  pass: 'green',
  warn: 'amber',
  fail: 'red',
};

const RUN_TONE: Record<string, Tone> = {
  draft: 'amber',
  completed: 'green',
  failed: 'red',
};

const DOMAIN_TONE: Record<string, Tone> = {
  Operational: 'green',
  Simulation: 'blue',
  Research: 'purple',
};

type DatasetManifestArg = {
  sourceDomain: 'Operational' | 'Simulation' | 'Research';
  sourceVersions: string[];
  featureSchema: string[];
  rowCount: number;
  generationMethod: string;
  splitStrategy?: unknown;
  limitations?: string[];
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
 * DATA_STRATEGY §7: the UI only offers leakage-safe splits (asset/grouped/
 * temporal). There is deliberately no random row-level option.
 */
function buildSplitStrategy(
  kind: 'asset' | 'temporal' | 'grouped',
  groupBy: string,
  cutoff: string
): { ok: true; value: Record<string, unknown> } | { ok: false; error: string } {
  if (kind === 'temporal') {
    const at = Date.parse(cutoff);
    if (!Number.isFinite(at) || at <= 0) {
      return { ok: false, error: 'Enter a valid cutoff date/time for a temporal split.' };
    }
    return {
      ok: true,
      value: {
        kind,
        cutoff: at,
        description: 'Train on records before the cutoff, evaluate on later records',
      },
    };
  }
  if (!groupBy.trim()) {
    return { ok: false, error: 'A group key is required for an asset/grouped split.' };
  }
  return {
    ok: true,
    value: {
      kind,
      groupBy: groupBy.trim(),
      description:
        kind === 'asset'
          ? 'Hold out whole assets so correlated reads never cross the split'
          : 'Hold out whole correlated groups so related records never cross the split',
    },
  };
}

function formatMetricRecord(record: unknown): string {
  if (record === null || typeof record !== 'object' || Array.isArray(record)) return '—';
  return Object.entries(record as Record<string, unknown>)
    .filter(([, value]) => typeof value === 'number')
    .map(([key, value]) => `${key} ${Number(value).toFixed(3)}`)
    .join(' · ');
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
  const trainingRuns = useQuery(
    api.trainingRuns.listByOrg,
    organisation ? { organisationId: organisation._id } : 'skip'
  );
  const createDataset = useMutation(api.datasetVersions.create);
  const createModel = useMutation(api.modelVersions.create);
  const createTrainingRun = useMutation(api.trainingRuns.create);
  const completeTrainingRun = useMutation(api.trainingRuns.complete);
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
  const [dsManifest, setDsManifest] = useState(true);
  const [dsDomain, setDsDomain] = useState<'Operational' | 'Simulation' | 'Research'>(
    'Simulation'
  );
  const [dsRowCount, setDsRowCount] = useState('3');
  const [dsGenMethod, setDsGenMethod] = useState('export-simulation-window');
  const [dsSourceVersions, setDsSourceVersions] = useState('simulation-v0.1');
  const [dsFeatureSchema, setDsFeatureSchema] = useState('vibration, temperature, load');
  const [dsSplitKind, setDsSplitKind] = useState<'asset' | 'temporal' | 'grouped'>('asset');
  const [dsSplitGroup, setDsSplitGroup] = useState('assetId');
  const [dsSplitCutoff, setDsSplitCutoff] = useState('');
  const [dsLimitations, setDsLimitations] = useState('');

  const [trOpen, setTrOpen] = useState(false);
  const [trName, setTrName] = useState('');
  const [trModel, setTrModel] = useState('gradient_boosting_regressor');
  const [trTarget, setTrTarget] = useState('degradation_at_horizon');
  const [trTrainingDs, setTrTrainingDs] = useState('');
  const [trValidationDs, setTrValidationDs] = useState('');
  const [trTestDs, setTrTestDs] = useState('');
  const [trFeatures, setTrFeatures] = useState('features-v1');
  const [trSeed, setTrSeed] = useState('7');
  const [trCode, setTrCode] = useState('commit-local');
  const [trSplitKind, setTrSplitKind] = useState<'asset' | 'temporal' | 'grouped'>('asset');
  const [trSplitGroup, setTrSplitGroup] = useState('assetId');
  const [trSplitCutoff, setTrSplitCutoff] = useState('');
  const [trHyper, setTrHyper] = useState('{\n  "nEstimators": 120,\n  "maxDepth": 5\n}');
  const [trLibraries, setTrLibraries] = useState('aegis-core@0.0.1');
  const [trLimitations, setTrLimitations] = useState('');
  const [trBaselineName, setTrBaselineName] = useState('persistence');
  const [trBaselineMetrics, setTrBaselineMetrics] = useState('{\n  "mae": 0.08,\n  "rmse": 0.1\n}');
  const [trMetrics, setTrMetrics] = useState('{\n  "mae": 0.04,\n  "rmse": 0.06\n}');
  const [trSubgroups, setTrSubgroups] = useState(
    '{\n  "all": {\n    "n": 3,\n    "mae": 0.04,\n    "rmse": 0.06\n  }\n}'
  );
  const [trCalibration, setTrCalibration] = useState('{\n  "brierScore": 0.12\n}');
  const [trArtefactLocation, setTrArtefactLocation] = useState('');
  const [trArtefactChecksum, setTrArtefactChecksum] = useState('');
  const [trFailureCases, setTrFailureCases] = useState('');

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
  if (centre === undefined || trainingRuns === undefined) {
    return <Loading label="Loading learning centre…" />;
  }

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
    let manifest: DatasetManifestArg | undefined;
    if (dsManifest) {
      const strategy = buildSplitStrategy(dsSplitKind, dsSplitGroup, dsSplitCutoff);
      if (!strategy.ok) {
        setError(strategy.error);
        return;
      }
      const rowCount = Number(dsRowCount);
      if (!Number.isInteger(rowCount) || rowCount <= 0) {
        setError('Manifest row count must be a positive integer.');
        return;
      }
      if (
        lines(dsSourceVersions).length === 0 ||
        dsFeatureSchema.trim().length === 0 ||
        !dsGenMethod.trim()
      ) {
        setError('Manifest source versions, feature schema and generation method are required.');
        return;
      }
      manifest = {
        sourceDomain: dsDomain,
        sourceVersions: lines(dsSourceVersions),
        featureSchema: dsFeatureSchema
          .split(',')
          .map((f) => f.trim())
          .filter(Boolean),
        rowCount,
        generationMethod: dsGenMethod.trim(),
        splitStrategy: strategy.value,
        limitations: lines(dsLimitations),
      };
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
        manifest,
      });
      setDsName('');
      setDsSources('');
      setDsLabel('');
      setDsSplit('');
      setDsLimitations('');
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

  const submitTrainingRun = async () => {
    setError(null);
    if (!trName.trim() || !trModel.trim() || !trTarget.trim() || !trTrainingDs) {
      setError('Name, model type, target and a training dataset are required.');
      return;
    }
    if (!trArtefactLocation.trim() || !trArtefactChecksum.trim()) {
      setError('Artefact location and checksum are required (AI_ML_LEARNING_SPEC §5).');
      return;
    }
    const seed = Number(trSeed);
    if (!Number.isInteger(seed) || seed < 0) {
      setError('Seed must be a non-negative integer.');
      return;
    }
    const split = buildSplitStrategy(trSplitKind, trSplitGroup, trSplitCutoff);
    if (!split.ok) {
      setError(split.error);
      return;
    }
    const hyper = parseJson(trHyper);
    const baseline = parseJson(trBaselineMetrics);
    const metrics = parseJson(trMetrics);
    const subgroups = parseJson(trSubgroups);
    const calibration = parseJson(trCalibration);
    for (const parsed of [hyper, baseline, metrics, subgroups, calibration]) {
      if (!parsed.ok) {
        setError(parsed.error);
        return;
      }
    }
    if (
      !hyper.ok ||
      !baseline.ok ||
      !metrics.ok ||
      !subgroups.ok ||
      !calibration.ok
    ) {
      setError('Hyperparameters, baseline metrics, metrics, subgroup metrics and calibration are required.');
      return;
    }
    if (
      baseline.value === undefined ||
      metrics.value === undefined ||
      subgroups.value === undefined ||
      calibration.value === undefined ||
      hyper.value === undefined
    ) {
      setError('Hyperparameters, baseline metrics, metrics, subgroup metrics and calibration are required.');
      return;
    }
    setBusy(true);
    try {
      const trainingRunId = await createTrainingRun({
        organisationId: organisation._id,
        name: trName.trim(),
        modelType: trModel.trim(),
        targetDefinition: trTarget.trim(),
        trainingDatasetVersionId: trTrainingDs as Id<'datasetVersions'>,
        validationDatasetVersionId: trValidationDs
          ? (trValidationDs as Id<'datasetVersions'>)
          : undefined,
        testDatasetVersionId: trTestDs ? (trTestDs as Id<'datasetVersions'>) : undefined,
        featureSchemaVersion: trFeatures.trim(),
        splitStrategy: split.value,
        seed,
        codeVersion: trCode.trim(),
        hyperparameters: hyper.value,
        libraryVersions: lines(trLibraries),
        limitations: lines(trLimitations),
      });
      await completeTrainingRun({
        trainingRunId,
        metrics: metrics.value,
        baseline: { name: trBaselineName.trim(), metrics: baseline.value },
        subgroupMetrics: subgroups.value,
        calibrationReport: calibration.value,
        artefact: {
          location: trArtefactLocation.trim(),
          checksum: trArtefactChecksum.trim(),
        },
        failureCases: lines(trFailureCases).length > 0 ? lines(trFailureCases) : undefined,
      });
      setTrName('');
      setTrArtefactLocation('');
      setTrArtefactChecksum('');
      setTrFailureCases('');
      setTrOpen(false);
      setReload((r) => r + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record training run.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6" key={reload}>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Learning Workspace</h1>
        <p className="mt-1 text-sm text-zinc-600">
          Model versions, governed datasets, reproducible training runs and expert
          feedback — promotion walks evaluation gates → approval → explicit
          deployment (AEG-REQ-061, AEG-ACC-036/039); datasets declare training,
          validation, test or operational role (AEG-REQ-060) and carry a Stage 6
          manifest checksum.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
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
        <Card>
          <p className="text-xs uppercase tracking-wide text-zinc-500">Training runs</p>
          <p className="mt-1 text-3xl font-semibold">{centre.stats.trainingRuns}</p>
          <p className="text-xs text-zinc-500">
            {centre.stats.trainingRunsCompleted} completed · {centre.stats.trainingRunsDraft} draft
          </p>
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
        <button
          type="button"
          onClick={() => setTrOpen((v) => !v)}
          className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
        >
          {trOpen ? 'Close training-run form' : '+ Record training run'}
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
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input
                type="checkbox"
                checked={dsManifest}
                onChange={(e) => setDsManifest(e.target.checked)}
              />
              Attach Stage 6 manifest (source domain, lineage, checksum)
            </label>
            {dsManifest && (
              <>
                <label className="text-sm">
                  Source domain *
                  <select
                    className={fieldClass}
                    value={dsDomain}
                    onChange={(e) => setDsDomain(e.target.value as typeof dsDomain)}
                  >
                    <option value="Operational">Operational</option>
                    <option value="Simulation">Simulation</option>
                    <option value="Research">Research</option>
                  </select>
                </label>
                <label className="text-sm">
                  Row count *
                  <input
                    className={fieldClass}
                    value={dsRowCount}
                    onChange={(e) => setDsRowCount(e.target.value)}
                    inputMode="numeric"
                  />
                </label>
                <label className="text-sm">
                  Generation method *
                  <input
                    className={fieldClass}
                    value={dsGenMethod}
                    onChange={(e) => setDsGenMethod(e.target.value)}
                  />
                </label>
                <label className="text-sm">
                  Feature schema (comma-separated) *
                  <input
                    className={fieldClass}
                    value={dsFeatureSchema}
                    onChange={(e) => setDsFeatureSchema(e.target.value)}
                  />
                </label>
                <label className="text-sm sm:col-span-2">
                  Source versions (one per line) *
                  <textarea
                    className={fieldClass}
                    rows={2}
                    value={dsSourceVersions}
                    onChange={(e) => setDsSourceVersions(e.target.value)}
                  />
                </label>
                <label className="text-sm">
                  Leakage-safe split *
                  <select
                    className={fieldClass}
                    value={dsSplitKind}
                    onChange={(e) => setDsSplitKind(e.target.value as typeof dsSplitKind)}
                  >
                    <option value="asset">Asset</option>
                    <option value="grouped">Grouped</option>
                    <option value="temporal">Temporal</option>
                  </select>
                </label>
                {dsSplitKind === 'temporal' ? (
                  <label className="text-sm">
                    Cutoff date/time *
                    <input
                      type="datetime-local"
                      className={fieldClass}
                      value={dsSplitCutoff}
                      onChange={(e) => setDsSplitCutoff(e.target.value)}
                    />
                  </label>
                ) : (
                  <label className="text-sm">
                    Group key *
                    <input
                      className={fieldClass}
                      value={dsSplitGroup}
                      onChange={(e) => setDsSplitGroup(e.target.value)}
                    />
                  </label>
                )}
                <label className="text-sm sm:col-span-2">
                  Limitations (one per line)
                  <textarea
                    className={fieldClass}
                    rows={2}
                    value={dsLimitations}
                    onChange={(e) => setDsLimitations(e.target.value)}
                  />
                </label>
              </>
            )}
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

      {trOpen && (
        <Card className="border-zinc-300">
          <CardTitle>Record a reproducible training run (Stage 6)</CardTitle>
          <p className="mt-1 text-xs text-zinc-500">
            Records dataset lineage, leakage-safe split, seed, code and library
            versions, baseline comparison, subgroup metrics, calibration and
            artefact checksum (AI_ML_LEARNING_SPEC §5). Completing a run never
            approves or deploys a model.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              Run name *
              <input className={fieldClass} value={trName} onChange={(e) => setTrName(e.target.value)} />
            </label>
            <label className="text-sm">
              Model type *
              <input className={fieldClass} value={trModel} onChange={(e) => setTrModel(e.target.value)} />
            </label>
            <label className="text-sm sm:col-span-2">
              Target definition *
              <input className={fieldClass} value={trTarget} onChange={(e) => setTrTarget(e.target.value)} />
            </label>
            <label className="text-sm">
              Training dataset * (role: training)
              <select
                className={fieldClass}
                value={trTrainingDs}
                onChange={(e) => setTrTrainingDs(e.target.value)}
              >
                <option value="">Select a training dataset…</option>
                {centre.datasets
                  .filter((d) => d.dataRole === 'training')
                  .map((d) => (
                    <option key={d._id} value={d._id}>
                      {d.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="text-sm">
              Validation dataset (role: validation)
              <select
                className={fieldClass}
                value={trValidationDs}
                onChange={(e) => setTrValidationDs(e.target.value)}
              >
                <option value="">None</option>
                {centre.datasets
                  .filter((d) => d.dataRole === 'validation')
                  .map((d) => (
                    <option key={d._id} value={d._id}>
                      {d.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="text-sm">
              Test dataset (role: test)
              <select
                className={fieldClass}
                value={trTestDs}
                onChange={(e) => setTrTestDs(e.target.value)}
              >
                <option value="">None</option>
                {centre.datasets
                  .filter((d) => d.dataRole === 'test')
                  .map((d) => (
                    <option key={d._id} value={d._id}>
                      {d.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="text-sm">
              Feature schema version *
              <input className={fieldClass} value={trFeatures} onChange={(e) => setTrFeatures(e.target.value)} />
            </label>
            <label className="text-sm">
              Seed *
              <input className={fieldClass} value={trSeed} onChange={(e) => setTrSeed(e.target.value)} inputMode="numeric" />
            </label>
            <label className="text-sm">
              Code version *
              <input className={fieldClass} value={trCode} onChange={(e) => setTrCode(e.target.value)} />
            </label>
            <label className="text-sm">
              Leakage-safe split *
              <select
                className={fieldClass}
                value={trSplitKind}
                onChange={(e) => setTrSplitKind(e.target.value as typeof trSplitKind)}
              >
                <option value="asset">Asset</option>
                <option value="grouped">Grouped</option>
                <option value="temporal">Temporal</option>
              </select>
            </label>
            {trSplitKind === 'temporal' ? (
              <label className="text-sm">
                Cutoff date/time *
                <input
                  type="datetime-local"
                  className={fieldClass}
                  value={trSplitCutoff}
                  onChange={(e) => setTrSplitCutoff(e.target.value)}
                />
              </label>
            ) : (
              <label className="text-sm">
                Group key *
                <input className={fieldClass} value={trSplitGroup} onChange={(e) => setTrSplitGroup(e.target.value)} />
              </label>
            )}
            <label className="text-sm sm:col-span-2">
              Hyperparameters (JSON) *
              <textarea
                className={`${fieldClass} font-mono`}
                rows={2}
                value={trHyper}
                onChange={(e) => setTrHyper(e.target.value)}
              />
            </label>
            <label className="text-sm sm:col-span-2">
              Library versions (one per line) *
              <textarea
                className={fieldClass}
                rows={2}
                value={trLibraries}
                onChange={(e) => setTrLibraries(e.target.value)}
              />
            </label>
            <label className="text-sm sm:col-span-2">
              Limitations (one per line)
              <textarea
                className={fieldClass}
                rows={2}
                value={trLimitations}
                onChange={(e) => setTrLimitations(e.target.value)}
              />
            </label>
            <label className="text-sm">
              Baseline name *
              <input className={fieldClass} value={trBaselineName} onChange={(e) => setTrBaselineName(e.target.value)} />
            </label>
            <label className="text-sm">
              Baseline metrics (JSON) *
              <textarea
                className={`${fieldClass} font-mono`}
                rows={2}
                value={trBaselineMetrics}
                onChange={(e) => setTrBaselineMetrics(e.target.value)}
              />
            </label>
            <label className="text-sm">
              Candidate metrics (JSON) *
              <textarea
                className={`${fieldClass} font-mono`}
                rows={2}
                value={trMetrics}
                onChange={(e) => setTrMetrics(e.target.value)}
              />
            </label>
            <label className="text-sm">
              Subgroup metrics (JSON) *
              <textarea
                className={`${fieldClass} font-mono`}
                rows={2}
                value={trSubgroups}
                onChange={(e) => setTrSubgroups(e.target.value)}
              />
            </label>
            <label className="text-sm sm:col-span-2">
              Calibration report (JSON) *
              <textarea
                className={`${fieldClass} font-mono`}
                rows={2}
                value={trCalibration}
                onChange={(e) => setTrCalibration(e.target.value)}
              />
            </label>
            <label className="text-sm">
              Artefact location *
              <input
                className={fieldClass}
                value={trArtefactLocation}
                onChange={(e) => setTrArtefactLocation(e.target.value)}
                placeholder="artefacts/baseline-v0.1/model.json"
              />
            </label>
            <label className="text-sm">
              Artefact checksum *
              <input
                className={fieldClass}
                value={trArtefactChecksum}
                onChange={(e) => setTrArtefactChecksum(e.target.value)}
                placeholder="sha256:…"
              />
            </label>
            <label className="text-sm sm:col-span-2">
              Failure cases (one per line)
              <textarea
                className={fieldClass}
                rows={2}
                value={trFailureCases}
                onChange={(e) => setTrFailureCases(e.target.value)}
              />
            </label>
          </div>
          <button
            type="button"
            onClick={submitTrainingRun}
            disabled={busy}
            className="mt-4 rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
          >
            {busy ? 'Recording…' : 'Record completed run'}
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
            {centre.models.map((m) => {
              const incumbent = centre.models.find(
                (other) =>
                  other._id !== m._id &&
                  other.modelType === m.modelType &&
                  other.target === m.target &&
                  other.deploymentStatus === 'deployed'
              );
              return (
              <li key={m._id} className="space-y-2">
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
                <ShadowMonitoring
                  candidateModelVersionId={m._id}
                  incumbentModelVersionId={incumbent?._id}
                />
              </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card>
        <div className="flex items-center gap-2">
          <CardTitle>Training runs (Stage 6)</CardTitle>
          <Badge>{trainingRuns.length}</Badge>
        </div>
        <p className="mt-1 text-xs text-zinc-500">
          Reproducible from recorded datasets, split, seed, code and library
          versions. Baseline comparison, subgroup metrics and calibration are
          required before a run counts as complete.
        </p>
        {trainingRuns.length === 0 ? (
          <div className="mt-2">
            <EmptyNote>No training runs yet — record one from a governed training dataset.</EmptyNote>
          </div>
        ) : (
          <ul className="mt-3 space-y-2">
            {trainingRuns.map((run) => (
              <li key={run._id} className="rounded-md border border-zinc-100 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={RUN_TONE[run.status] ?? 'zinc'}>{run.status}</Badge>
                  <span className="text-sm font-medium text-zinc-900">{run.name}</span>
                  <span className="text-xs text-zinc-500">{run.modelType}</span>
                  <span className="text-xs text-zinc-500">seed {run.seed}</span>
                  <span className="text-xs text-zinc-500">
                    split: {String(run.splitStrategy?.kind ?? 'unknown')}
                  </span>
                  <span className="text-xs text-zinc-500">
                    {run.datasetChecksums.length} dataset(s)
                  </span>
                  <span className="ml-auto font-mono text-xs text-zinc-500">
                    {run.reproducibilityHash}
                  </span>
                </div>
                {run.status === 'completed' && (
                  <div className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
                    <div className="rounded-md bg-zinc-50 p-2">
                      <p className="uppercase tracking-wide text-zinc-500">Candidate</p>
                      <p className="font-mono">{formatMetricRecord(run.metrics)}</p>
                    </div>
                    <div className="rounded-md bg-zinc-50 p-2">
                      <p className="uppercase tracking-wide text-zinc-500">
                        Baseline · {run.baselineComparison?.name ?? '—'}
                      </p>
                      <p className="font-mono">{formatMetricRecord(run.baselineComparison?.metrics)}</p>
                    </div>
                    <div className="text-zinc-600">
                      Subgroups:{' '}
                      {run.subgroupMetrics
                        ? Object.keys(run.subgroupMetrics as Record<string, unknown>).join(', ')
                        : '—'}
                    </div>
                    <div className="text-zinc-600">
                      Artefact:{' '}
                      <span className="font-mono">{run.artefact?.location ?? '—'}</span>
                    </div>
                  </div>
                )}
                {run.status === 'failed' && run.failureReason && (
                  <p className="mt-2 text-xs text-red-700">{run.failureReason}</p>
                )}
                {run.limitations.length > 0 && (
                  <p className="mt-2 text-xs text-amber-800">
                    Limitations: {run.limitations.join(' · ')}
                  </p>
                )}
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
                className="flex flex-col gap-2 rounded-md border border-zinc-100 p-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={ROLE_TONE[d.dataRole] ?? 'zinc'}>{d.dataRole}</Badge>
                  <span className="text-sm font-medium text-zinc-900">{d.name}</span>
                  <span className="text-xs text-zinc-500">{d.schemaVersion}</span>
                  <span className="text-xs text-zinc-500">
                    {d.sourceRecords.length} source record(s)
                  </span>
                  {d.latestQualityStatus ? (
                    <Badge tone={QUALITY_TONE[d.latestQualityStatus] ?? 'zinc'}>
                      quality: {d.latestQualityStatus}
                    </Badge>
                  ) : (
                    <Badge>quality: unreviewed</Badge>
                  )}
                  {d.pendingLabelReviews > 0 && (
                    <Badge tone="amber">{d.pendingLabelReviews} label review(s)</Badge>
                  )}
                  {d.trainingRuns > 0 && (
                    <Badge tone="blue">
                      {d.completedTrainingRuns}/{d.trainingRuns} runs completed
                    </Badge>
                  )}
                  <span className="ml-auto text-xs text-zinc-500">
                    {formatTimestamp(d.createdAt)}
                  </span>
                </div>
                {d.manifest && (
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                    <Badge tone={DOMAIN_TONE[d.manifest.sourceDomain] ?? 'zinc'}>
                      {d.manifest.sourceDomain}
                    </Badge>
                    <span>{d.manifest.rowCount} row(s)</span>
                    <span>{d.manifest.featureSchema.length} feature(s)</span>
                    <span>split: {String(d.manifest.split?.kind ?? 'none')}</span>
                    <span className="font-mono">{d.manifest.checksum}</span>
                  </div>
                )}
                <DatasetQualityControl
                  datasetVersionId={d._id}
                  onRecorded={() => setReload((r) => r + 1)}
                />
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
