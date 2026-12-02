'use client';

import { useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import type { Id } from '../../convex/_generated/dataModel';
import { api } from '../../convex/_generated/api';
import { Card, CardTitle, Badge } from './ui';

const ACCURACY_OPTIONS = [
  { value: 'better-than-predicted', label: 'Better than predicted' },
  { value: 'as-predicted', label: 'As predicted' },
  { value: 'worse-than-predicted', label: 'Worse than predicted' },
  { value: 'not-assessable', label: 'Not assessable' },
] as const;

type Accuracy = (typeof ACCURACY_OPTIONS)[number]['value'];

function localNow(): string {
  const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 16);
}

function localDaysAgo(days: number): string {
  const d = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const shifted = new Date(d.getTime() - d.getTimezoneOffset() * 60_000);
  return shifted.toISOString().slice(0, 16);
}

function lines(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/**
 * Outcome recording form (AEG-REQ-046..050). Used by the Outcome Centre
 * with a full asset → decision → intervention cascade, and embedded in the
 * intervention detail with fixed links. Counterfactuals are always stored
 * as estimates (AEG-ACC-030); prediction accuracy is recorded separately
 * from outcome quality (AEG-REQ-049).
 */
export default function OutcomeForm({
  fixedAssetId,
  fixedDecisionId,
  fixedInterventionId,
  onSaved,
  defaultOpen = false,
}: {
  fixedAssetId?: Id<'assets'>;
  fixedDecisionId?: Id<'decisions'>;
  fixedInterventionId?: Id<'interventions'>;
  onSaved?: () => void;
  defaultOpen?: boolean;
}) {
  const organisations = useQuery(api.organizations.listMine);
  const organisation = organisations?.[0];
  const assets = useQuery(
    api.assetExplorer.list,
    !fixedAssetId && organisation ? { organisationId: organisation._id } : 'skip'
  );
  const [assetId, setAssetId] = useState<string>(fixedAssetId ?? '');
  const decisions = useQuery(
    api.decisions.listByAsset,
    assetId ? { assetId: assetId as Id<'assets'> } : 'skip'
  );
  const [decisionId, setDecisionId] = useState<string>(fixedDecisionId ?? '');
  const interventions = useQuery(
    api.interventions.listByAsset,
    assetId ? { assetId: assetId as Id<'assets'> } : 'skip'
  );
  const [interventionId, setInterventionId] = useState<string>(fixedInterventionId ?? '');
  const create = useMutation(api.outcomes.create);

  const [open, setOpen] = useState(defaultOpen);
  const [windowStart, setWindowStart] = useState(() => localDaysAgo(7));
  const [windowEnd, setWindowEnd] = useState(() => localNow());
  const [recordedAt, setRecordedAt] = useState(() => localNow());
  const [observedCondition, setObservedCondition] = useState('');
  const [failureEvents, setFailureEvents] = useState('');
  const [maintenanceEvents, setMaintenanceEvents] = useState('');
  const [cost, setCost] = useState('');
  const [downtimeDays, setDowntimeDays] = useState('');
  const [evaluationMethod, setEvaluationMethod] = useState('');
  const [outcomeQuality, setOutcomeQuality] = useState<'high' | 'medium' | 'low'>('medium');
  const [consequenceMode, setConsequenceMode] = useState<'simulated' | 'actual' | ''>('');
  const [cfOn, setCfOn] = useState(false);
  const [cfLabel, setCfLabel] = useState('');
  const [cfOutcome, setCfOutcome] = useState('');
  const [cfMethod, setCfMethod] = useState('');
  const [limitations, setLimitations] = useState('');
  const [pcOn, setPcOn] = useState(false);
  const [pcPrediction, setPcPrediction] = useState('');
  const [pcObserved, setPcObserved] = useState('');
  const [pcAccuracy, setPcAccuracy] = useState<Accuracy>('not-assessable');
  const [pcNotes, setPcNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const fieldClass =
    'mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-500 focus:outline-none';

  const submit = async () => {
    setError(null);
    if (!assetId || !decisionId) {
      setError('Choose an asset and the originating decision (AEG-REQ-046).');
      return;
    }
    const start = new Date(windowStart).getTime();
    const end = new Date(windowEnd).getTime();
    const recorded = new Date(recordedAt).getTime();
    if (!Number.isFinite(start) || start <= 0 || !Number.isFinite(end) || end <= 0) {
      setError('Enter a valid observation window.');
      return;
    }
    if (end < start) {
      setError('Observation window end must not be earlier than its start.');
      return;
    }
    if (!Number.isFinite(recorded) || recorded <= 0) {
      setError('Enter a valid recorded-at timestamp.');
      return;
    }
    if (observedCondition.trim().length < 10) {
      setError('Describe the observed condition in at least 10 characters (AEG-REQ-047).');
      return;
    }
    if (!evaluationMethod.trim()) {
      setError('Evaluation method is required (AEG-REQ-050).');
      return;
    }
    if (cfOn && (!cfLabel.trim() || !cfOutcome.trim() || !cfMethod.trim())) {
      setError('A counterfactual needs a label, estimated outcome and method (AEG-REQ-048).');
      return;
    }
    if (pcOn && (!pcPrediction.trim() || !pcObserved.trim())) {
      setError('Prediction comparison needs both prediction and observed summaries (AEG-REQ-049).');
      return;
    }
    setBusy(true);
    try {
      await create({
        assetId: assetId as Id<'assets'>,
        decisionId: decisionId as Id<'decisions'>,
        interventionId: interventionId ? (interventionId as Id<'interventions'>) : undefined,
        observationWindowStart: start,
        observationWindowEnd: end,
        observedCondition: observedCondition.trim(),
        failureEvents: lines(failureEvents).length > 0 ? lines(failureEvents) : undefined,
        maintenanceEvents:
          lines(maintenanceEvents).length > 0 ? lines(maintenanceEvents) : undefined,
        cost: cost.trim() === '' ? undefined : Number(cost),
        downtimeDays: downtimeDays.trim() === '' ? undefined : Number(downtimeDays),
        evaluationMethod: evaluationMethod.trim(),
        outcomeQuality,
        consequenceMode: consequenceMode === '' ? undefined : consequenceMode,
        counterfactual: cfOn
          ? {
              label: cfLabel.trim(),
              estimatedOutcome: cfOutcome.trim(),
              method: cfMethod.trim(),
              isEstimate: true,
            }
          : undefined,
        limitations: lines(limitations).length > 0 ? lines(limitations) : undefined,
        predictionComparison: pcOn
          ? {
              predictionSummary: pcPrediction.trim(),
              observedSummary: pcObserved.trim(),
              accuracy: pcAccuracy,
              notes: pcNotes.trim() || undefined,
            }
          : undefined,
        recordedAt: recorded,
      });
      setOpen(false);
      setObservedCondition('');
      setFailureEvents('');
      setMaintenanceEvents('');
      setLimitations('');
      setCfLabel('');
      setCfOutcome('');
      setCfMethod('');
      setCfOn(false);
      setPcPrediction('');
      setPcObserved('');
      setPcNotes('');
      setPcOn(false);
      onSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record outcome.');
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
      >
        + Record outcome
      </button>
    );
  }

  const availableInterventions = (interventions ?? []).filter(
    (i) => i.status === 'completed' || i.status === 'failed'
  );

  return (
    <Card className="border-zinc-300">
      <div className="flex items-center justify-between gap-2">
        <CardTitle>Record outcome (AEG-REQ-046/047)</CardTitle>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="text-xs text-zinc-500 underline underline-offset-2"
        >
          close
        </button>
      </div>
      <p className="mt-1 text-xs text-zinc-500">
        Outcomes link to the decision and, where one exists, the executed intervention — no
        outcome is ever attributed without that trace (AEG-ACC-029).
      </p>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {!fixedAssetId && (
          <label className="text-sm">
            Asset *
            <select
              className={fieldClass}
              value={assetId}
              onChange={(e) => {
                setAssetId(e.target.value);
                setDecisionId(fixedDecisionId ?? '');
                setInterventionId(fixedInterventionId ?? '');
              }}
            >
              <option value="">Select an asset…</option>
              {assets?.rows.map((row) => (
                <option key={row.asset._id} value={row.asset._id}>
                  {row.asset.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="text-sm">
          Originating decision *
          <select
            className={fieldClass}
            value={decisionId}
            onChange={(e) => setDecisionId(e.target.value)}
            disabled={Boolean(fixedDecisionId) || !assetId}
          >
            <option value="">{assetId ? 'Select a decision…' : 'Choose an asset first'}</option>
            {decisions?.map((d) => (
              <option key={d._id} value={d._id}>
                {d.disposition} · {new Date(d.decidedAt).toLocaleString()}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Executed intervention (optional)
          <select
            className={fieldClass}
            value={interventionId}
            onChange={(e) => setInterventionId(e.target.value)}
            disabled={Boolean(fixedInterventionId) || !assetId}
          >
            <option value="">{fixedInterventionId ? 'Linked' : 'None / not applicable'}</option>
            {!fixedInterventionId &&
              availableInterventions.map((i) => (
                <option key={i._id} value={i._id}>
                  {i.type} · {i.status}
                </option>
              ))}
          </select>
        </label>
        <label className="text-sm">
          Recorded at *
          <input
            type="datetime-local"
            className={fieldClass}
            value={recordedAt}
            onChange={(e) => setRecordedAt(e.target.value)}
          />
        </label>
        <label className="text-sm">
          Observation window start *
          <input
            type="datetime-local"
            className={fieldClass}
            value={windowStart}
            onChange={(e) => setWindowStart(e.target.value)}
          />
        </label>
        <label className="text-sm">
          Observation window end *
          <input
            type="datetime-local"
            className={fieldClass}
            value={windowEnd}
            onChange={(e) => setWindowEnd(e.target.value)}
          />
        </label>
      </div>

      <label className="mt-3 block text-sm">
        Observed follow-up state * (AEG-REQ-047)
        <textarea
          className={fieldClass}
          rows={2}
          value={observedCondition}
          onChange={(e) => setObservedCondition(e.target.value)}
          placeholder="e.g. Bearing vibration stable within baseline after inspection; no new evidence required."
        />
      </label>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-sm">
          Failure events (one per line)
          <textarea
            className={fieldClass}
            rows={2}
            value={failureEvents}
            onChange={(e) => setFailureEvents(e.target.value)}
          />
        </label>
        <label className="text-sm">
          Maintenance events (one per line)
          <textarea
            className={fieldClass}
            rows={2}
            value={maintenanceEvents}
            onChange={(e) => setMaintenanceEvents(e.target.value)}
          />
        </label>
        <label className="text-sm">
          Downtime (days)
          <input
            type="number"
            min={0}
            step="0.5"
            className={fieldClass}
            value={downtimeDays}
            onChange={(e) => setDowntimeDays(e.target.value)}
          />
        </label>
        <label className="text-sm">
          Cost
          <input
            type="number"
            min={0}
            className={fieldClass}
            value={cost}
            onChange={(e) => setCost(e.target.value)}
          />
        </label>
        <label className="text-sm">
          Consequence mode (AEG-REQ-045)
          <select
            className={fieldClass}
            value={consequenceMode}
            onChange={(e) => setConsequenceMode(e.target.value as 'simulated' | 'actual' | '')}
          >
            <option value="">not classified</option>
            <option value="simulated">simulated</option>
            <option value="actual">actual</option>
          </select>
        </label>
        <label className="text-sm">
          Outcome quality (AEG-REQ-049)
          <select
            className={fieldClass}
            value={outcomeQuality}
            onChange={(e) => setOutcomeQuality(e.target.value as 'high' | 'medium' | 'low')}
          >
            <option value="high">high</option>
            <option value="medium">medium</option>
            <option value="low">low</option>
          </select>
        </label>
      </div>

      <label className="mt-3 block text-sm">
        Evaluation method * (AEG-REQ-050)
        <input
          className={fieldClass}
          value={evaluationMethod}
          onChange={(e) => setEvaluationMethod(e.target.value)}
          placeholder="e.g. Post-intervention review against inspection evidence"
        />
      </label>

      <div className="mt-4 rounded-md border border-zinc-200 bg-zinc-50 p-3">
        <label className="flex items-center gap-2 text-sm font-medium text-zinc-800">
          <input type="checkbox" checked={cfOn} onChange={(e) => setCfOn(e.target.checked)} />
          Baseline / counterfactual comparison (AEG-REQ-048)
        </label>
        {cfOn && (
          <div className="mt-2 space-y-2">
            <p className="text-xs text-amber-800">
              A counterfactual is always stored as an <strong>estimate</strong>, never as an
              observed fact (AEG-ACC-030).
            </p>
            <div className="grid gap-2 sm:grid-cols-3">
              <input
                className={fieldClass}
                placeholder="Label (e.g. No-intervention baseline)"
                value={cfLabel}
                onChange={(e) => setCfLabel(e.target.value)}
              />
              <input
                className={fieldClass}
                placeholder="Estimated outcome"
                value={cfOutcome}
                onChange={(e) => setCfOutcome(e.target.value)}
              />
              <input
                className={fieldClass}
                placeholder="Method"
                value={cfMethod}
                onChange={(e) => setCfMethod(e.target.value)}
              />
            </div>
            <Badge tone="amber">Estimate — not observed</Badge>
          </div>
        )}
      </div>

      <div className="mt-3 rounded-md border border-zinc-200 bg-zinc-50 p-3">
        <label className="flex items-center gap-2 text-sm font-medium text-zinc-800">
          <input type="checkbox" checked={pcOn} onChange={(e) => setPcOn(e.target.checked)} />
          Prediction accuracy assessment (AEG-REQ-049)
        </label>
        {pcOn && (
          <div className="mt-2 space-y-2">
            <textarea
              className={fieldClass}
              rows={2}
              placeholder="What was predicted at decision time"
              value={pcPrediction}
              onChange={(e) => setPcPrediction(e.target.value)}
            />
            <textarea
              className={fieldClass}
              rows={2}
              placeholder="What was observed in the window"
              value={pcObserved}
              onChange={(e) => setPcObserved(e.target.value)}
            />
            <div className="grid gap-2 sm:grid-cols-2">
              <select
                className={fieldClass}
                value={pcAccuracy}
                onChange={(e) => setPcAccuracy(e.target.value as Accuracy)}
              >
                {ACCURACY_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <input
                className={fieldClass}
                placeholder="Notes (optional)"
                value={pcNotes}
                onChange={(e) => setPcNotes(e.target.value)}
              />
            </div>
            <p className="text-xs text-zinc-500">
              Assessed separately from outcome quality and from decision quality.
            </p>
          </div>
        )}
      </div>

      <label className="mt-3 block text-sm">
        Limitations (one per line, AEG-REQ-050)
        <textarea
          className={fieldClass}
          rows={2}
          value={limitations}
          onChange={(e) => setLimitations(e.target.value)}
          placeholder="e.g. Single observation window; no control asset."
        />
      </label>

      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      <div className="mt-3">
        <button
          type="button"
          onClick={submit}
          disabled={busy}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
        >
          {busy ? 'Saving…' : 'Save outcome'}
        </button>
      </div>
    </Card>
  );
}
