'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from 'convex/react';
import type { Id } from '../../../../convex/_generated/dataModel';
import { api } from '../../../../convex/_generated/api';
import AppHeader from '@/components/AppHeader';
import DataBoundary from '@/components/DataBoundary';
import {
  InterventionStatusBadge,
  TransitionControls,
  TYPE_LABEL,
} from '@/components/InterventionControls';
import { Card, CardTitle, Loading, EmptyNote, Badge, Tone } from '@/components/ui';
import OutcomeForm from '@/components/OutcomeForm';
import { formatTimestamp } from '@/lib/format';

const DISPOSITION_TONE: Record<string, Tone> = {
  Select: 'green',
  Defer: 'amber',
  RequestInformation: 'blue',
  Escalate: 'red',
};

interface MeasurementRow {
  channel: string;
  value: string;
  unit: string;
  uncertainty: string;
}

function InspectionForm({
  assetId,
  decisionId,
  interventionId,
  onSaved,
}: {
  assetId: Id<'assets'>;
  decisionId: Id<'decisions'>;
  interventionId: Id<'interventions'>;
  onSaved: () => void;
}) {
  const createInspection = useMutation(api.inspections.create);
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState('');
  const [inspector, setInspector] = useState('');
  const [instrument, setInstrument] = useState('');
  const [status, setStatus] = useState<'requested' | 'in_progress' | 'completed'>('completed');
  const [requestedAt, setRequestedAt] = useState(() => localNow());
  const [completedAt, setCompletedAt] = useState(() => localNow());
  const [confidence, setConfidence] = useState('');
  const [uncertainty, setUncertainty] = useState('');
  const [validityWindowDays, setValidityWindowDays] = useState('30');
  const [contradictionStatus, setContradictionStatus] = useState<
    'none' | 'detected' | 'resolved'
  >('none');
  const [measurements, setMeasurements] = useState<MeasurementRow[]>([
    { channel: '', value: '', unit: '', uncertainty: '' },
  ]);
  const [sensorWorking, setSensorWorking] = useState(true);
  const [sensorType, setSensorType] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const fieldClass =
    'mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-500 focus:outline-none';

  const submit = async () => {
    setError(null);
    if (!method.trim()) {
      setError('Method is required.');
      return;
    }
    const requestedTimestamp = new Date(requestedAt).getTime();
    const completedTimestamp = new Date(completedAt).getTime();
    if (!Number.isFinite(requestedTimestamp) || requestedTimestamp <= 0) {
      setError('Enter a valid requested timestamp.');
      return;
    }
    if (status === 'completed' && (!Number.isFinite(completedTimestamp) || completedTimestamp <= 0)) {
      setError('Enter a valid completion timestamp.');
      return;
    }
    const builtMeasurements = measurements
      .filter((m) => m.channel.trim() && m.unit.trim())
      .map((m) => ({
        channel: m.channel.trim(),
        value: m.value.trim() === '' ? null : Number(m.value),
        unit: m.unit.trim(),
        uncertainty: m.uncertainty.trim() === '' ? undefined : Number(m.uncertainty),
      }));
    for (const m of builtMeasurements) {
      if (m.value !== null && !Number.isFinite(m.value)) {
        setError(`Measurement "${m.channel}" has a non-numeric value.`);
        return;
      }
      if (m.uncertainty !== undefined && !Number.isFinite(m.uncertainty)) {
        setError(`Measurement "${m.channel}" has a non-numeric uncertainty.`);
        return;
      }
    }
    setBusy(true);
    try {
      await createInspection({
        assetId,
        decisionId,
        interventionId,
        method: method.trim(),
        inspector: inspector.trim() || undefined,
        instrument: instrument.trim() || undefined,
        status,
        requestedAt: requestedTimestamp,
        completedAt: status === 'completed' ? completedTimestamp : undefined,
        confidence: confidence.trim() === '' ? undefined : Number(confidence),
        uncertainty: uncertainty.trim() === '' ? undefined : Number(uncertainty),
        validityWindowDays:
          validityWindowDays.trim() === '' ? undefined : Number(validityWindowDays),
        contradictionStatus,
        measurements: builtMeasurements.length > 0 ? builtMeasurements : undefined,
        sensorVerification:
          sensorType.trim() !== ''
            ? [{ sensorType: sensorType.trim(), verifiedWorking: sensorWorking }]
            : undefined,
      });
      setOpen(false);
      setMethod('');
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record inspection.');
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
        + Record inspection result
      </button>
    );
  }

  return (
    <Card className="border-zinc-300">
      <div className="flex items-center justify-between gap-2">
        <CardTitle>Record inspection result (AEG-REQ-043)</CardTitle>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="text-xs text-zinc-500 underline underline-offset-2"
        >
          close
        </button>
      </div>
      <p className="mt-1 text-xs text-zinc-500">
        A completed inspection publishes its measurements as inspection evidence — it never changes
        physical condition (AEG-ACC-026).
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-sm">
          Method *
          <input
            className={fieldClass}
            value={method}
            onChange={(e) => setMethod(e.target.value)}
            placeholder="e.g. Ultrasonic bearing inspection"
          />
        </label>
        <label className="text-sm">
          Inspector
          <input
            className={fieldClass}
            value={inspector}
            onChange={(e) => setInspector(e.target.value)}
            placeholder="e.g. engineer_ana"
          />
        </label>
        <label className="text-sm">
          Instrument
          <input
            className={fieldClass}
            value={instrument}
            onChange={(e) => setInstrument(e.target.value)}
            placeholder="e.g. Pocket UT-300"
          />
        </label>
        <label className="text-sm">
          Status
          <select
            className={fieldClass}
            value={status}
            onChange={(e) => setStatus(e.target.value as 'requested' | 'in_progress' | 'completed')}
          >
            <option value="requested">requested</option>
            <option value="in_progress">in progress</option>
            <option value="completed">completed</option>
          </select>
        </label>
        <label className="text-sm">
          Requested at
          <input
            type="datetime-local"
            className={fieldClass}
            value={requestedAt}
            onChange={(e) => setRequestedAt(e.target.value)}
          />
        </label>
        <label className="text-sm">
          Completed at
          <input
            type="datetime-local"
            className={fieldClass}
            value={completedAt}
            onChange={(e) => setCompletedAt(e.target.value)}
            disabled={status !== 'completed'}
          />
        </label>
        <label className="text-sm">
          Confidence (0–1)
          <input
            type="number"
            step="0.05"
            min={0}
            max={1}
            className={fieldClass}
            value={confidence}
            onChange={(e) => setConfidence(e.target.value)}
          />
        </label>
        <label className="text-sm">
          Uncertainty
          <input
            type="number"
            step="0.01"
            min={0}
            className={fieldClass}
            value={uncertainty}
            onChange={(e) => setUncertainty(e.target.value)}
          />
        </label>
        <label className="text-sm">
          Validity window (days)
          <input
            type="number"
            min={1}
            className={fieldClass}
            value={validityWindowDays}
            onChange={(e) => setValidityWindowDays(e.target.value)}
          />
        </label>
        <label className="text-sm">
          Contradiction status
          <select
            className={fieldClass}
            value={contradictionStatus}
            onChange={(e) =>
              setContradictionStatus(e.target.value as 'none' | 'detected' | 'resolved')
            }
          >
            <option value="none">none</option>
            <option value="detected">detected</option>
            <option value="resolved">resolved</option>
          </select>
        </label>
      </div>

      <div className="mt-4">
        <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
          Measured values
        </p>
        <div className="mt-2 space-y-2">
          {measurements.map((row, index) => (
            <div key={index} className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_1fr_auto]">
              <input
                className={fieldClass}
                placeholder="channel"
                value={row.channel}
                onChange={(e) => updateRow(index, 'channel', e.target.value)}
              />
              <input
                className={fieldClass}
                placeholder="value (empty = unavailable)"
                value={row.value}
                onChange={(e) => updateRow(index, 'value', e.target.value)}
              />
              <input
                className={fieldClass}
                placeholder="unit"
                value={row.unit}
                onChange={(e) => updateRow(index, 'unit', e.target.value)}
              />
              <input
                className={fieldClass}
                placeholder="uncertainty"
                value={row.uncertainty}
                onChange={(e) => updateRow(index, 'uncertainty', e.target.value)}
              />
              <button
                type="button"
                onClick={() => setMeasurements((rows) => rows.filter((_, i) => i !== index))}
                className="text-xs text-red-700 underline underline-offset-2"
              >
                remove
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() =>
            setMeasurements((rows) => [
              ...rows,
              { channel: '', value: '', unit: '', uncertainty: '' },
            ])
          }
          className="mt-2 text-xs text-zinc-700 underline underline-offset-2"
        >
          + add measurement
        </button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="text-sm">
          Sensor verification type
          <input
            className={fieldClass}
            value={sensorType}
            onChange={(e) => setSensorType(e.target.value)}
            placeholder="e.g. Vibration"
          />
        </label>
        <label className="flex items-center gap-2 self-end pb-2 text-sm text-zinc-700">
          <input
            type="checkbox"
            checked={sensorWorking}
            onChange={(e) => setSensorWorking(e.target.checked)}
          />
          Sensor verified working
        </label>
      </div>

      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={submit}
          disabled={busy}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
        >
          {busy ? 'Saving…' : 'Save inspection'}
        </button>
      </div>
    </Card>
  );

  function updateRow(index: number, key: keyof MeasurementRow, value: string) {
    setMeasurements((rows) => rows.map((r, i) => (i === index ? { ...r, [key]: value } : r)));
  }
}

function localNow(): string {
  const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 16);
}

function InterventionDetailClient({ interventionId }: { interventionId: Id<'interventions'> }) {
  const intervention = useQuery(api.interventions.get, { interventionId });
  const decision = useQuery(
    api.decisions.get,
    intervention ? { decisionId: intervention.decisionId } : 'skip'
  );
  const asset = useQuery(
    api.assets.get,
    intervention ? { assetId: intervention.assetId } : 'skip'
  );
  const inspections = useQuery(api.inspections.listByIntervention, { interventionId });
  const outcomes = useQuery(
    api.outcomes.listByAsset,
    intervention ? { assetId: intervention.assetId } : 'skip'
  );
  const [reload, setReload] = useState(0);

  if (intervention === undefined) return <Loading label="Loading intervention…" />;
  if (intervention === null) {
    return (
      <Card>
        <EmptyNote>Intervention not found or access denied.</EmptyNote>
        <Link href="/interventions" className="mt-3 text-sm underline underline-offset-2">
          ← Interventions
        </Link>
      </Card>
    );
  }

  const linkedOutcomes = (outcomes ?? []).filter((o) => o.interventionId === interventionId);

  return (
    <div className="space-y-6" key={reload}>
      <div>
        <Link href="/interventions" className="text-xs text-zinc-500 hover:text-zinc-800">
          ← Interventions
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">
            {TYPE_LABEL[intervention.type] ?? intervention.type}
          </h1>
          <InterventionStatusBadge status={intervention.status} />
          {asset && (
            <Link
              href={`/assets/${asset._id}`}
              className="text-sm text-zinc-600 underline underline-offset-2"
            >
              {asset.name}
            </Link>
          )}
        </div>
        <p className="mt-1 text-xs text-zinc-500">
          Created {formatTimestamp(intervention.createdAt)} by {intervention.createdBy}
        </p>
      </div>

      <Card className="border-zinc-300">
        <CardTitle>Decision chain (AEG-ACC-028)</CardTitle>
        <ol className="mt-3 space-y-2 text-sm">
          <li className="rounded-md border border-zinc-100 p-2">
            <span className="text-zinc-500">1 · Decision</span>{' '}
            {decision ? (
              <>
                <Link
                  href={`/decisions/${decision._id}`}
                  className="font-medium text-zinc-900 underline underline-offset-2"
                >
                  <Badge tone={DISPOSITION_TONE[decision.disposition] ?? 'zinc'}>
                    {decision.disposition}
                  </Badge>{' '}
                  {formatTimestamp(decidedAt(decision))}
                </Link>
                <p className="mt-1 line-clamp-2 text-xs text-zinc-600">{decision.rationale}</p>
              </>
            ) : (
              <span className="text-zinc-500">loading…</span>
            )}
          </li>
          <li className="rounded-md border border-zinc-100 p-2">
            <span className="text-zinc-500">2 · Intervention</span>{' '}
            <span className="font-medium text-zinc-900">
              {TYPE_LABEL[intervention.type]} — {intervention.status.replace('_', ' ')}
            </span>
            <p className="mt-1 text-xs text-zinc-600">
              scheduled {formatTimestamp(intervention.scheduledAt ?? null)} · started{' '}
              {formatTimestamp(intervention.startedAt ?? null)} · completed{' '}
              {formatTimestamp(intervention.completedAt ?? null)}
            </p>
          </li>
          <li className="rounded-md border border-zinc-100 p-2">
            <span className="text-zinc-500">3 · Inspection evidence</span>{' '}
            <span className="font-medium text-zinc-900">
              {inspections === undefined
                ? 'loading…'
                : inspections.length === 0
                  ? 'none recorded yet'
                  : `${inspections.length} inspection(s)`}
            </span>
          </li>
          <li className="rounded-md border border-zinc-100 p-2">
            <span className="text-zinc-500">4 · Outcomes</span>{' '}
            <span className="font-medium text-zinc-900">
              {outcomes === undefined
                ? 'loading…'
                : linkedOutcomes.length === 0
                  ? 'none recorded yet'
                  : `${linkedOutcomes.length} outcome(s)`}
            </span>
          </li>
        </ol>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle>Effects & consequences</CardTitle>
          <dl className="mt-3 space-y-2 text-sm">
            <div>
              <dt className="text-zinc-500">Information effects (AEG-REQ-044)</dt>
              <dd className="text-zinc-800">{intervention.informationEffects ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-zinc-500">Physical effects (AEG-ACC-027)</dt>
              <dd className="text-zinc-800">{intervention.physicalEffects ?? '—'}</dd>
            </div>
            <div className="flex gap-6">
              <div>
                <dt className="text-zinc-500">Cost</dt>
                <dd className="text-zinc-800">{intervention.cost ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-zinc-500">Downtime (AEG-REQ-045)</dt>
                <dd className="text-zinc-800">
                  {intervention.downtimeDays !== undefined
                    ? `${intervention.downtimeDays} d (${intervention.downtimeKind ?? 'unclassified'})`
                    : '—'}
                </dd>
              </div>
            </div>
          </dl>
          {intervention.type !== 'Maintenance' && (
            <p className="mt-3 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
              {intervention.type === 'Monitor'
                ? 'Monitoring never changes physical condition (AEG-ACC-025).'
                : 'Inspection creates evidence; it never repairs the asset (AEG-ACC-026).'}
            </p>
          )}
        </Card>

        <Card>
          <CardTitle>Status (AEG-REQ-041)</CardTitle>
          <div className="mt-3 flex items-center gap-2">
            <InterventionStatusBadge status={intervention.status} />
            <span className="text-xs text-zinc-500">
              requested / scheduled → in progress → completed | cancelled | failed
            </span>
          </div>
          <div className="mt-3">
            <TransitionControls
              intervention={intervention}
              onTransitioned={() => setReload((r) => r + 1)}
            />
          </div>
        </Card>
      </div>

      {intervention.type === 'Inspect' && (
        <div key={`inspection-${reload}`}>
          <InspectionForm
            assetId={intervention.assetId}
            decisionId={intervention.decisionId}
            interventionId={intervention._id}
            onSaved={() => setReload((r) => r + 1)}
          />
        </div>
      )}

      <Card>
        <div className="flex items-center gap-2">
          <CardTitle>Inspections</CardTitle>
          <Badge>{inspections?.length ?? 0}</Badge>
        </div>
        {inspections === undefined ? (
          <Loading label="Loading inspections…" />
        ) : inspections.length === 0 ? (
          <div className="mt-2">
            <EmptyNote>No inspections linked to this intervention yet.</EmptyNote>
          </div>
        ) : (
          <ul className="mt-3 space-y-3">
            {inspections.map((inspection) => (
              <li key={inspection._id} className="rounded-md border border-zinc-100 p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    tone={
                      inspection.status === 'completed'
                        ? 'green'
                        : inspection.status === 'cancelled'
                          ? 'red'
                          : 'blue'
                    }
                  >
                    {inspection.status}
                  </Badge>
                  <span className="font-medium text-zinc-900">{inspection.method}</span>
                  {inspection.instrument && (
                    <span className="text-xs text-zinc-500">instrument: {inspection.instrument}</span>
                  )}
                  {inspection.inspector && (
                    <span className="text-xs text-zinc-500">by {inspection.inspector}</span>
                  )}
                  {inspection.confidence !== undefined && (
                    <Badge tone="zinc">confidence {inspection.confidence}</Badge>
                  )}
                  {inspection.uncertainty !== undefined && (
                    <Badge tone="zinc">± {inspection.uncertainty}</Badge>
                  )}
                  {inspection.contradictionStatus && inspection.contradictionStatus !== 'none' && (
                    <Badge tone={inspection.contradictionStatus === 'detected' ? 'red' : 'green'}>
                      contradiction {inspection.contradictionStatus}
                    </Badge>
                  )}
                  <span className="ml-auto text-xs text-zinc-500">
                    {formatTimestamp(inspection.completedAt ?? inspection.requestedAt)}
                    {inspection.validityWindowDays !== undefined &&
                      ` · valid ${inspection.validityWindowDays} d`}
                  </span>
                </div>
                {inspection.measurements && inspection.measurements.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {inspection.measurements.map((m) => (
                      <li key={`${m.channel}-${m.unit}`} className="text-xs text-zinc-600">
                        {m.channel}: {m.value === null ? 'unavailable' : m.value} {m.unit}
                        {m.uncertainty !== undefined && ` ± ${m.uncertainty}`}
                      </li>
                    ))}
                  </ul>
                )}
                {inspection.sensorVerification && inspection.sensorVerification.length > 0 && (
                  <p className="mt-1 text-xs text-zinc-500">
                    Sensor verification:{' '}
                    {inspection.sensorVerification
                      .map(
                        (s) =>
                          `${s.sensorType} ${s.verifiedWorking ? 'working' : 'not working'}${s.note ? ` (${s.note})` : ''}`
                      )
                      .join('; ')}
                  </p>
                )}
                {inspection.status === 'completed' && (
                  <p className="mt-1 text-xs text-emerald-700">
                    Measurements published as inspection evidence (AEG-ACC-026).
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {(intervention.status === 'completed' || intervention.status === 'failed') && (
        <div key={`outcome-form-${reload}`}>
          <OutcomeForm
            fixedAssetId={intervention.assetId}
            fixedDecisionId={intervention.decisionId}
            fixedInterventionId={intervention._id}
            onSaved={() => setReload((r) => r + 1)}
          />
        </div>
      )}

      <Card>
        <div className="flex items-center gap-2">
          <CardTitle>Outcomes</CardTitle>
          <Badge>{linkedOutcomes.length}</Badge>
        </div>
        {linkedOutcomes.length === 0 ? (
          <div className="mt-2">
            <EmptyNote>
              No outcomes linked to this intervention yet — record them after the observation
              window.
            </EmptyNote>
          </div>
        ) : (
          <ul className="mt-3 space-y-2 text-sm">
            {linkedOutcomes.map((o) => (
              <li key={o._id} className="rounded-md border border-zinc-100 p-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={o.outcomeQuality === 'high' ? 'green' : 'amber'}>
                    {o.outcomeQuality} quality
                  </Badge>
                  {o.consequenceMode && (
                    <Badge tone={o.consequenceMode === 'actual' ? 'blue' : 'zinc'}>
                      {o.consequenceMode} consequences
                    </Badge>
                  )}
                  <span className="text-zinc-800">{o.observedCondition}</span>
                  <span className="ml-auto text-xs text-zinc-500">
                    {formatTimestamp(o.recordedAt)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-zinc-500">
                  {o.evaluationMethod}
                  {o.downtimeDays !== undefined && ` · downtime ${o.downtimeDays} d`}
                  {o.cost !== undefined && ` · cost ${o.cost}`}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function decidedAt(decision: { decidedAt: number }): number {
  return decision.decidedAt;
}

export default function InterventionDetail({ interventionId }: { interventionId: Id<'interventions'> }) {
  return (
    <DataBoundary>
      <AppHeader />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <InterventionDetailClient interventionId={interventionId} />
      </main>
    </DataBoundary>
  );
}
