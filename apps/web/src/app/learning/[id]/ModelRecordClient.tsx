'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from 'convex/react';
import type { Id } from '../../../../convex/_generated/dataModel';
import { api } from '../../../../convex/_generated/api';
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

const CATEGORY_LABEL: Record<string, string> = {
  disagreement: 'Disagreement',
  context: 'Context',
  label_correction: 'Label correction',
  other: 'Other',
};

interface GateRow {
  name: string;
  comparator: 'gte' | 'lte';
  threshold: string;
  actual: string;
}

function lines(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/**
 * Model record (PRD §3.11): traceable training lineage (AEG-ACC-037),
 * evaluation gates with drift/failure cases (AEG-REQ-058), explicit
 * approval (AEG-REQ-061) gated on evaluation (AEG-ACC-036), explicit
 * deploy/rollback (AEG-REQ-062, AEG-ACC-039) and expert feedback that is
 * advisory by construction (AEG-REQ-059, AEG-ACC-038).
 */
function ModelRecordClient({ modelVersionId }: { modelVersionId: Id<'modelVersions'> }) {
  const model = useQuery(api.modelVersions.get, { modelVersionId });
  const orgs = useQuery(api.organizations.listMine);
  const organisationId = orgs?.[0]?._id;
  const centre = useQuery(
    api.modelVersions.centre,
    organisationId ? { organisationId } : 'skip'
  );
  const feedback = useQuery(api.modelFeedback.listByModel, { modelVersionId });
  const evaluate = useMutation(api.modelVersions.evaluate);
  const approve = useMutation(api.modelVersions.approve);
  const deploy = useMutation(api.modelVersions.deploy);
  const rollback = useMutation(api.modelVersions.rollback);
  const createFeedback = useMutation(api.modelFeedback.create);
  const disposeFeedback = useMutation(api.modelFeedback.dispose);

  const [gates, setGates] = useState<GateRow[]>([
    { name: 'mae', comparator: 'lte', threshold: '0.05', actual: '' },
  ]);
  const [drift, setDrift] = useState('');
  const [failureCases, setFailureCases] = useState('');
  const [approvalNote, setApprovalNote] = useState('');
  const [fbCategory, setFbCategory] = useState<'disagreement' | 'context' | 'label_correction' | 'other'>(
    'disagreement'
  );
  const [fbRationale, setFbRationale] = useState('');
  const [disposeNote, setDisposeNote] = useState('');
  const [rollbackTarget, setRollbackTarget] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const fieldClass =
    'mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-500 focus:outline-none';

  if (model === undefined || centre === undefined || feedback === undefined) {
    return <Loading label="Loading model version…" />;
  }
  if (model === null) {
    return (
      <Card>
        <EmptyNote>Model version not found.</EmptyNote>
        <Link href="/learning" className="mt-2 text-sm underline underline-offset-2">
          ← back to Learning
        </Link>
      </Card>
    );
  }

  const dataset = centre.datasets.find((d) => d._id === model.trainingDatasetVersionId);
  const rollbackCandidates = centre.models.filter(
    (m) =>
      m._id !== model._id &&
      m.modelType === model.modelType &&
      m.target === model.target &&
      m.approvalStatus === 'approved' &&
      m.evaluationStatus === 'passed' &&
      m.deploymentStatus !== 'deployed'
  );

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      await fn();
      setMessage(ok);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  const submitEvaluation = () =>
    run(async () => {
      const parsed = gates.map((g) => ({
        name: g.name.trim(),
        comparator: g.comparator,
        threshold: Number(g.threshold),
        actual: Number(g.actual),
      }));
      if (parsed.some((g) => !g.name || !Number.isFinite(g.threshold) || !Number.isFinite(g.actual))) {
        throw new Error('Every gate needs a name and numeric threshold/actual.');
      }
      const driftValue = drift.trim() ? JSON.parse(drift) : undefined;
      await evaluate({
        modelVersionId,
        gates: parsed,
        driftReport: driftValue,
        failureCases: lines(failureCases).length > 0 ? lines(failureCases) : undefined,
      });
    }, 'Evaluation recorded.');

  const submitApproval = (decision: 'approved' | 'rejected') =>
    run(
      () =>
        approve({
          modelVersionId,
          decision,
          note: approvalNote.trim() || undefined,
        }),
      `Approval decision recorded: ${decision}.`
    );

  const submitDeploy = () =>
    run(() => deploy({ modelVersionId }), 'Model deployed — explicit rollout recorded (AEG-ACC-039).');

  const submitRollback = () =>
    run(async () => {
      if (!rollbackTarget) throw new Error('Choose the version to roll back to.');
      await rollback({
        modelVersionId,
        toVersionId: rollbackTarget as Id<'modelVersions'>,
      });
      setRollbackTarget('');
    }, 'Rollback complete — prior version is deployed again (AEG-REQ-062).');

  const submitFeedback = () =>
    run(async () => {
      if (fbRationale.trim().length < 10) {
        throw new Error('Rationale must be at least 10 characters (AEG-REQ-059).');
      }
      await createFeedback({
        modelVersionId,
        category: fbCategory,
        rationale: fbRationale.trim(),
      });
      setFbRationale('');
    }, 'Feedback recorded — advisory only, never ground truth (AEG-ACC-038).');

  const submitDispose = (feedbackId: Id<'modelFeedback'>, status: 'accepted' | 'rejected') =>
    run(
      () =>
        disposeFeedback({
          feedbackId,
          status,
          note: disposeNote.trim() || undefined,
        }),
      `Feedback disposition recorded: ${status} (still not ground truth).`
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/learning" className="text-xs text-zinc-500 underline underline-offset-2">
            ← Learning
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{model.modelType}</h1>
            <Badge tone={EVAL_TONE[model.evaluationStatus] ?? 'zinc'}>
              eval: {model.evaluationStatus.replace('_', ' ')}
            </Badge>
            <Badge tone={APPROVAL_TONE[model.approvalStatus] ?? 'zinc'}>
              {model.approvalStatus}
            </Badge>
            <Badge tone={DEPLOY_TONE[model.deploymentStatus] ?? 'zinc'}>
              {model.deploymentStatus.replace('_', ' ')}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-zinc-600">target: {model.target}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={submitDeploy}
            disabled={
              busy ||
              model.deploymentStatus === 'deployed' ||
              model.approvalStatus !== 'approved' ||
              model.evaluationStatus !== 'passed'
            }
            title={
              model.approvalStatus !== 'approved'
                ? 'Explicit approval required first (AEG-REQ-061)'
                : model.evaluationStatus !== 'passed'
                  ? 'Evaluation gates must pass first (AEG-ACC-036)'
                  : undefined
            }
            className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
          >
            {model.deploymentStatus === 'deployed' ? 'Deployed' : 'Deploy'}
          </button>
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
        <CardTitle>Traceability (AEG-ACC-037)</CardTitle>
        <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs uppercase tracking-wide text-zinc-500">Training dataset</p>
            <p className="mt-0.5 font-medium">{dataset?.name ?? 'unknown'}</p>
            {dataset && (
              <Badge tone={ROLE_TONE[dataset.dataRole] ?? 'zinc'}>{dataset.dataRole}</Badge>
            )}
            {dataset && (
              <p className="mt-1 text-xs text-zinc-500">
                {dataset.schemaVersion} · {dataset.sourceRecords.length} source record(s)
              </p>
            )}
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-zinc-500">Feature schema</p>
            <p className="mt-0.5 font-mono text-xs">{model.featureSchemaVersion}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-zinc-500">Created</p>
            <p className="mt-0.5 font-medium">{formatTimestamp(model.createdAt)}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-zinc-500">Training config</p>
            <pre className="mt-0.5 overflow-x-auto rounded-md bg-zinc-50 p-2 text-xs">
              {JSON.stringify(model.trainingConfig ?? {}, null, 2)}
            </pre>
          </div>
          {dataset?.labelDefinition && (
            <div className="sm:col-span-2">
              <p className="text-xs uppercase tracking-wide text-zinc-500">Label definition</p>
              <p className="mt-0.5 text-xs text-zinc-700">{dataset.labelDefinition}</p>
            </div>
          )}
        </div>
      </Card>

      <Card>
        <CardTitle>Evaluation gates (AEG-REQ-058 / AEG-ACC-036)</CardTitle>
        {model.evaluationStatus === 'not_evaluated' ? (
          <p className="mt-1 text-xs text-zinc-500">
            Not evaluated yet — record gates with thresholds and actuals; all
            gates must pass before approval.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 text-zinc-500">
                  <th className="py-1.5 pr-3 font-medium">Gate</th>
                  <th className="py-1.5 pr-3 font-medium">Rule</th>
                  <th className="py-1.5 pr-3 font-medium">Threshold</th>
                  <th className="py-1.5 pr-3 font-medium">Actual</th>
                  <th className="py-1.5 font-medium">Result</th>
                </tr>
              </thead>
              <tbody>
                {(model.evaluationGates ?? []).map((g) => (
                  <tr key={g.name} className="border-b border-zinc-100">
                    <td className="py-1.5 pr-3 font-mono">{g.name}</td>
                    <td className="py-1.5 pr-3">{g.comparator === 'gte' ? '≥' : '≤'}</td>
                    <td className="py-1.5 pr-3">{g.threshold}</td>
                    <td className="py-1.5 pr-3">{g.actual}</td>
                    <td className="py-1.5">
                      <Badge tone={g.passed ? 'green' : 'red'}>{g.passed ? 'pass' : 'fail'}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-zinc-500">
              Evaluated {formatTimestamp(model.evaluatedAt)}
            </p>
          </div>
        )}

        {model.metrics !== undefined && (
          <div className="mt-3 rounded-md bg-zinc-50 p-3">
            <p className="text-xs uppercase tracking-wide text-zinc-500">
              Prediction errors / metrics
            </p>
            <pre className="mt-1 text-xs">{JSON.stringify(model.metrics, null, 2)}</pre>
          </div>
        )}
        {model.calibrationReport !== undefined && (
          <div className="mt-3 rounded-md bg-zinc-50 p-3">
            <p className="text-xs uppercase tracking-wide text-zinc-500">Calibration</p>
            <pre className="mt-1 text-xs">{JSON.stringify(model.calibrationReport, null, 2)}</pre>
          </div>
        )}
        {model.driftReport !== undefined && (
          <div className="mt-3 rounded-md bg-zinc-50 p-3">
            <p className="text-xs uppercase tracking-wide text-zinc-500">Drift</p>
            <pre className="mt-1 text-xs">{JSON.stringify(model.driftReport, null, 2)}</pre>
          </div>
        )}
        {model.failureCases && model.failureCases.length > 0 && (
          <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-3">
            <p className="text-xs font-medium uppercase tracking-wide text-amber-800">
              Failure cases
            </p>
            <ul className="mt-1 list-inside list-disc text-xs text-amber-800">
              {model.failureCases.map((f, i) => (
                <li key={i}>{f}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-4 border-t border-zinc-100 pt-3">
          <p className="text-xs font-medium text-zinc-700">Record evaluation</p>
          <div className="mt-2 space-y-2">
            {gates.map((g, i) => (
              <div key={i} className="flex flex-wrap items-end gap-2">
                <label className="text-xs">
                  Name
                  <input
                    className={`${fieldClass} w-36`}
                    value={g.name}
                    onChange={(e) =>
                      setGates((prev) =>
                        prev.map((row, j) => (j === i ? { ...row, name: e.target.value } : row))
                      )
                    }
                  />
                </label>
                <label className="text-xs">
                  Rule
                  <select
                    className={`${fieldClass} w-20`}
                    value={g.comparator}
                    onChange={(e) =>
                      setGates((prev) =>
                        prev.map((row, j) =>
                          j === i
                            ? { ...row, comparator: e.target.value as 'gte' | 'lte' }
                            : row
                        )
                      )
                    }
                  >
                    <option value="lte">≤</option>
                    <option value="gte">≥</option>
                  </select>
                </label>
                <label className="text-xs">
                  Threshold
                  <input
                    className={`${fieldClass} w-24`}
                    value={g.threshold}
                    onChange={(e) =>
                      setGates((prev) =>
                        prev.map((row, j) => (j === i ? { ...row, threshold: e.target.value } : row))
                      )
                    }
                  />
                </label>
                <label className="text-xs">
                  Actual
                  <input
                    className={`${fieldClass} w-24`}
                    value={g.actual}
                    onChange={(e) =>
                      setGates((prev) =>
                        prev.map((row, j) => (j === i ? { ...row, actual: e.target.value } : row))
                      )
                    }
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setGates((prev) => prev.filter((_, j) => j !== i))}
                  className="mb-1 text-xs text-red-600 underline underline-offset-2"
                >
                  remove
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                setGates((prev) => [
                  ...prev,
                  { name: '', comparator: 'gte', threshold: '', actual: '' },
                ])
              }
              className="text-xs text-sky-700 underline underline-offset-2"
            >
              + add gate
            </button>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="text-xs">
                Drift report (JSON, optional)
                <input
                  className={`${fieldClass} font-mono`}
                  value={drift}
                  onChange={(e) => setDrift(e.target.value)}
                  placeholder='{"psi":0.04,"status":"stable"}'
                />
              </label>
              <label className="text-xs">
                Failure cases (one per line, optional)
                <textarea
                  className={fieldClass}
                  rows={2}
                  value={failureCases}
                  onChange={(e) => setFailureCases(e.target.value)}
                />
              </label>
            </div>
            <button
              type="button"
              onClick={submitEvaluation}
              disabled={busy}
              className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
            >
              Save evaluation
            </button>
          </div>
        </div>
      </Card>

      <Card>
        <CardTitle>Approval (AEG-REQ-061)</CardTitle>
        <p className="mt-1 text-xs text-zinc-500">
          Status: <span className="font-medium">{model.approvalStatus}</span>
          {model.approvalDecidedAt && (
            <> · decided {formatTimestamp(model.approvalDecidedAt)}</>
          )}
        </p>
        {model.approvalStatus === 'pending' ? (
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <label className="text-sm">
              Note (optional)
              <input
                className={`${fieldClass} w-72`}
                value={approvalNote}
                onChange={(e) => setApprovalNote(e.target.value)}
                placeholder="Reviewed against validation split…"
              />
            </label>
            <button
              type="button"
              onClick={() => submitApproval('approved')}
              disabled={busy || model.evaluationStatus !== 'passed'}
              title={
                model.evaluationStatus !== 'passed'
                  ? 'Evaluation gates must pass first (AEG-ACC-036)'
                  : undefined
              }
              className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
            >
              Approve
            </button>
            <button
              type="button"
              onClick={() => submitApproval('rejected')}
              disabled={busy}
              className="rounded-md border border-red-200 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
            >
              Reject
            </button>
            {model.evaluationStatus !== 'passed' && (
              <span className="text-xs text-amber-700">
                Approve is disabled until evaluation gates pass (AEG-ACC-036).
              </span>
            )}
          </div>
        ) : (
          <p className="mt-2 text-xs text-zinc-500">
            Decision recorded — one-shot, cannot be changed (AEG-REQ-061).
          </p>
        )}
      </Card>

      <Card>
        <CardTitle>Deployment (AEG-REQ-062 / AEG-ACC-039)</CardTitle>
        <p className="mt-1 text-xs text-zinc-500">
          Status: <span className="font-medium">{model.deploymentStatus.replace('_', ' ')}</span>
          {model.deployedAt && (
            <>
              {' '}
              · deployed {formatTimestamp(model.deployedAt)}
              {model.deployedBy ? ` by ${model.deployedBy}` : ''}
            </>
          )}
          {model.retiredAt && <> · retired {formatTimestamp(model.retiredAt)}</>}
          {model.rollbackOfModelVersionId && (
            <>
              {' '}
              · rollback lineage:{' '}
              <Link
                href={`/learning/${model.rollbackOfModelVersionId}`}
                className="underline underline-offset-2"
              >
                {model.rollbackOfModelVersionId}
              </Link>
            </>
          )}
        </p>
        <p className="mt-2 text-xs text-zinc-500">
          Deployment only happens through the explicit Deploy action (no silent
          online update — AEG-ACC-039). Deploying supersedes the incumbent of
          the same model family with an audited retirement.
        </p>
        {model.deploymentStatus === 'deployed' && (
          <div className="mt-3 flex flex-wrap items-end gap-3 border-t border-zinc-100 pt-3">
            <label className="text-sm">
              Roll back to (AEG-REQ-062)
              <select
                className={`${fieldClass} w-72`}
                value={rollbackTarget}
                onChange={(e) => setRollbackTarget(e.target.value)}
              >
                <option value="">Select a prior approved version…</option>
                {rollbackCandidates.map((m) => (
                  <option key={m._id} value={m._id}>
                    {m.modelType} · {m._id} ({m.deploymentStatus})
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={submitRollback}
              disabled={busy || !rollbackTarget}
              className="rounded-md border border-amber-300 px-4 py-2 text-sm font-medium text-amber-800 hover:bg-amber-50 disabled:opacity-50"
            >
              Roll back
            </button>
            {rollbackCandidates.length === 0 && (
              <span className="text-xs text-zinc-500">
                No eligible prior version — it must be approved, gates passed and
                not currently deployed.
              </span>
            )}
          </div>
        )}
      </Card>

      <Card>
        <div className="flex items-center gap-2">
          <CardTitle>Expert feedback (AEG-REQ-059)</CardTitle>
          <Badge tone="purple">{feedback.length}</Badge>
        </div>
        <p className="mt-1 text-xs text-zinc-500">
          Feedback carries expert provenance and rationale and is advisory by
          construction — <span className="font-medium">never ground truth</span>{' '}
          (AEG-ACC-038). Disposition records a reviewer&apos;s judgement only.
        </p>

        <div className="mt-3 flex flex-wrap items-end gap-3 rounded-md border border-zinc-100 p-3">
          <label className="text-sm">
            Category
            <select
              className={`${fieldClass} w-44`}
              value={fbCategory}
              onChange={(e) => setFbCategory(e.target.value as typeof fbCategory)}
            >
              <option value="disagreement">Disagreement</option>
              <option value="context">Context</option>
              <option value="label_correction">Label correction</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label className="text-sm grow">
            Rationale * (min 10 characters)
            <textarea
              className={fieldClass}
              rows={2}
              value={fbRationale}
              onChange={(e) => setFbRationale(e.target.value)}
            />
          </label>
          <button
            type="button"
            onClick={submitFeedback}
            disabled={busy}
            className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
          >
            Record feedback
          </button>
        </div>

        {feedback.length === 0 ? (
          <div className="mt-2">
            <EmptyNote>No expert feedback yet.</EmptyNote>
          </div>
        ) : (
          <ul className="mt-3 space-y-2">
            {feedback.map((f) => (
              <li key={f._id} className="rounded-md border border-zinc-100 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="blue">{CATEGORY_LABEL[f.category] ?? f.category}</Badge>
                  <span className="text-xs font-medium text-zinc-900">
                    {f.expertId} ({f.expertRole})
                  </span>
                  <Badge tone="zinc">not ground truth</Badge>
                  {f.disposition ? (
                    <Badge tone={f.disposition.status === 'accepted' ? 'green' : 'red'}>
                      {f.disposition.status} by {f.disposition.by}
                    </Badge>
                  ) : (
                    <Badge tone="amber">open</Badge>
                  )}
                  <span className="ml-auto text-xs text-zinc-500">
                    {formatTimestamp(f.createdAt)}
                  </span>
                </div>
                <p className="mt-1 text-sm text-zinc-700">{f.rationale}</p>
                {f.disposition?.note && (
                  <p className="mt-1 text-xs text-zinc-500">Note: {f.disposition.note}</p>
                )}
                {!f.disposition && (
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      className="w-64 rounded-md border border-zinc-300 px-2 py-1 text-xs"
                      value={disposeNote}
                      onChange={(e) => setDisposeNote(e.target.value)}
                      placeholder="Disposition note (optional)"
                    />
                    <button
                      type="button"
                      onClick={() => submitDispose(f._id, 'accepted')}
                      disabled={busy}
                      className="text-xs font-medium text-emerald-700 underline underline-offset-2"
                    >
                      accept
                    </button>
                    <button
                      type="button"
                      onClick={() => submitDispose(f._id, 'rejected')}
                      disabled={busy}
                      className="text-xs font-medium text-red-600 underline underline-offset-2"
                    >
                      reject
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

export default function ModelRecord({
  modelVersionId,
}: {
  modelVersionId: Id<'modelVersions'>;
}) {
  return (
    <DataBoundary>
      <AppHeader />
      <main className="mx-auto max-w-6xl px-6 py-8">
        <ModelRecordClient modelVersionId={modelVersionId} />
      </main>
    </DataBoundary>
  );
}
