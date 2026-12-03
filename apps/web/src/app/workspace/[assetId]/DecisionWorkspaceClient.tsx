'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery } from 'convex/react';
import type { Id } from '../../../../convex/_generated/dataModel';
import { api } from '../../../../convex/_generated/api';
import AppHeader from '@/components/AppHeader';
import DataBoundary from '@/components/DataBoundary';
import { Card, CardTitle, Loading, EmptyNote, Badge, Tone } from '@/components/ui';
import { formatTimestamp } from '@/lib/format';

type ActionType = 'Physical Intervention' | 'Information Gathering' | 'Monitor';
type CostLevel = 'Low' | 'Moderate' | 'High' | 'Very High' | 'Unknown';
type ImpactLevel = 'High' | 'Moderate' | 'Low';
type ContinuityImpact = 'Positive' | 'Minimal Disruption' | 'Moderate Disruption' | 'High Disruption';
type Reversibility = 'High' | 'Moderate' | 'Low' | 'Unknown';
type Disposition = 'Select' | 'Defer' | 'RequestInformation' | 'Escalate';

interface Dimension {
  name: string;
  score: number;
  weight: number;
  explanation: string;
}

interface AnalysisResult {
  alternativeId: string;
  isFeasible: boolean;
  infeasibilityReason?: string;
  dimensions: Record<string, Dimension>;
  aggregateScore: number;
  qualityLevel: string;
  advantages: string[];
  disadvantages: string[];
  tradeOffs: string[];
  informationDependencies: string[];
  uncertainties: string[];
}

interface Alternative {
  id: string;
  name: string;
  description: string;
  actionType: string;
  estimatedCost: string;
  estimatedDowntime: number;
  safetyImpact: string;
  continuityImpact: string;
  lifecycleImpact: string;
  informationImpact: string;
  reversibility: string;
  timeRequirementDays: number;
  prerequisites: string[];
  predictedOutcomes: string[];
  uncertainties: string[];
  assumptions: string[];
}

interface Constraint {
  name: string;
  value: number | string;
  unit?: string;
  severity: string;
  hardOrSoft: string;
  source: string;
}

interface PredictionHorizon {
  horizonDays: number;
  centralEstimate: number | string;
  range: { lowerBound: number; upperBound: number } | null;
  predictedCondition: string;
  trajectory: string;
  confidence: string;
  uncertaintyDrivers: string[];
}

interface AnalyzeData {
  asset: {
    _id: Id<'assets'>;
    name: string;
    assetType: string;
    criticality: string;
    lifecycleStatus: string;
    missionId: Id<'missions'> | null;
  };
  mission: {
    _id: Id<'missions'>;
    name: string;
    objective: string;
    priority: string;
    constraints: string[];
    riskAppetite: string | null;
    decisionWindowDays: number | null;
  } | null;
  timeWindow: { days: number; configured: boolean };
  urgency: string;
  informationGaps: string[];
  uncertaintyLevel: string;
  constraints: Constraint[];
  weights: Record<string, number>;
  alternatives: Alternative[];
  analysis: AnalysisResult[];
  leadingAlternativeId: string | null;
  decisionEngineVersion: string;
  state: {
    condition: string;
    confidenceLevel: string;
    evidenceAgreement: string;
    estimatedDegradation: number | string;
    range: { lowerBound: number; upperBound: number } | null;
    timestamp: string;
    estimatorVersion: string;
  };
  prediction: {
    predictionVersion: string;
    timestamp: string;
    horizons: PredictionHorizon[];
  };
  evidence: {
    conflictChannels: string[];
    freshChannels: string[];
    missingChannels: string[];
    observationCountInWindow: number;
    latestObservationAt: number | null;
  };
  recentDecisions: {
    _id: Id<'decisions'>;
    disposition: string;
    selectedAlternativeId: string | null;
    decidedAt: number;
    rationale: string;
  }[];
}

interface ReasoningData {
  posture: {
    posture: string;
    urgencyBand: string;
    postureJustification: string;
  };
  reliability: {
    reliabilityLevel: string;
    reliabilityScore: number;
  };
}

const DISPOSITION_TONE: Record<string, Tone> = {
  Select: 'green',
  Defer: 'amber',
  RequestInformation: 'blue',
  Escalate: 'red',
};

const QUALITY_TONE: Record<string, Tone> = {
  Excellent: 'green',
  Strong: 'green',
  Acceptable: 'amber',
  Weak: 'amber',
  Poor: 'red',
  Infeasible: 'red',
};

const POSTURE_TONE: Record<string, Tone> = {
  Observe: 'blue',
  Investigate: 'amber',
  Prepare: 'blue',
  Act: 'red',
  Escalate: 'red',
};

interface AlternativeForm {
  name: string;
  description: string;
  actionType: ActionType;
  estimatedCost: CostLevel;
  estimatedDowntime: string;
  safetyImpact: ImpactLevel;
  continuityImpact: ContinuityImpact;
  informationImpact: ImpactLevel;
  reversibility: Reversibility;
  timeRequirementDays: string;
  uncertainties: string;
  assumptions: string;
}

const EMPTY_FORM: AlternativeForm = {
  name: '',
  description: '',
  actionType: 'Monitor',
  estimatedCost: 'Low',
  estimatedDowntime: '0',
  safetyImpact: 'Low',
  continuityImpact: 'Minimal Disruption',
  informationImpact: 'Moderate',
  reversibility: 'High',
  timeRequirementDays: '1',
  uncertainties: '',
  assumptions: '',
};

function splitLines(value: string): string[] {
  return value
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function SectionHeading({ step, title, note }: { step: string; title: string; note?: string }) {
  return (
    <div className="flex items-baseline gap-3">
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-zinc-900 text-xs font-semibold text-white">
        {step}
      </span>
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        {note && <p className="text-xs text-zinc-500">{note}</p>}
      </div>
    </div>
  );
}

function UnderstandSection({ analysis, reasoning }: { analysis: AnalyzeData; reasoning: ReasoningData | undefined }) {
  const { asset, mission, timeWindow, urgency, informationGaps, state, prediction, evidence } =
    analysis;
  const posture = reasoning?.posture;
  const reliability = reasoning?.reliability;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">{asset.name}</h2>
        <Badge tone={asset.criticality === 'critical' ? 'red' : 'zinc'}>{asset.criticality}</Badge>
        <Badge>{asset.assetType}</Badge>
        {mission && (
          <Link href={`/missions/${mission._id}`} className="text-sm text-zinc-600 underline underline-offset-2">
            {mission.name}
          </Link>
        )}
        <Link href={`/assets/${asset._id}`} className="text-sm text-zinc-600 underline underline-offset-2">
          Asset Explorer
        </Link>
        <Link href={`/reasoning`} className="text-sm text-zinc-600 underline underline-offset-2">
          Full reasoning chain
        </Link>
        {!timeWindow.configured && <Badge tone="amber">window assumed: {timeWindow.days} d</Badge>}
        <Badge tone={DISPOSITION_TONE[urgency] ?? 'zinc'}>urgency {urgency}</Badge>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-md border border-zinc-100 p-3 text-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Current state</p>
          <p className="mt-1 font-medium text-zinc-900">{state.condition}</p>
          <p className="text-xs text-zinc-600">
            degradation {String(state.estimatedDegradation)} · confidence {state.confidenceLevel} ·
            agreement {state.evidenceAgreement}
          </p>
          <p className="mt-1 text-xs text-zinc-500">{state.timestamp}</p>
        </div>
        <div className="rounded-md border border-zinc-100 p-3 text-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Evidence</p>
          <div className="mt-1 flex flex-wrap gap-1">
            <Badge tone="green">{evidence.freshChannels.length} fresh</Badge>
            <Badge tone={evidence.conflictChannels.length > 0 ? 'red' : 'zinc'}>
              {evidence.conflictChannels.length} conflicted
            </Badge>
            <Badge tone={evidence.missingChannels.length > 0 ? 'amber' : 'zinc'}>
              {evidence.missingChannels.length} missing
            </Badge>
          </div>
          <p className="mt-1 text-xs text-zinc-500">
            {evidence.observationCountInWindow} observation(s) in window
          </p>
        </div>
        <div className="rounded-md border border-zinc-100 p-3 text-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Prediction</p>
          {prediction.horizons.length === 0 ? (
            <p className="mt-1 text-xs text-zinc-500">No prediction on record.</p>
          ) : (
            <ul className="mt-1 space-y-0.5 text-xs text-zinc-600">
              {prediction.horizons.slice(0, 3).map((h: PredictionHorizon) => (
                <li key={h.horizonDays}>
                  Day {h.horizonDays}: {String(h.centralEstimate)} · {h.trajectory} · {h.confidence}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-1 text-xs text-zinc-500">model {prediction.predictionVersion}</p>
        </div>
      </div>

      {posture && (
        <div className="mt-4 rounded-md border border-zinc-200 bg-zinc-50 p-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-zinc-900">Action posture:</span>
            <Badge tone={POSTURE_TONE[posture.posture] ?? 'zinc'}>{posture.posture}</Badge>
            <Badge tone="zinc">urgency {posture.urgencyBand}</Badge>
            {reliability && (
              <Badge tone="zinc">
                reliability {reliability.reliabilityLevel} ({reliability.reliabilityScore}/100)
              </Badge>
            )}
          </div>
          <p className="mt-1 text-xs text-zinc-600">{posture.postureJustification}</p>
          <p className="mt-1 text-xs text-zinc-500">
            Posture is guidance, not a decision (AEG-ACC-019) — record your choice below.
          </p>
        </div>
      )}

      {informationGaps.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            Information gaps
          </p>
          <ul className="mt-1 list-inside list-disc text-sm text-zinc-700">
            {informationGaps.map((gap: string) => (
              <li key={gap}>{gap}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4">
        <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
          Constraints in force
        </p>
        <div className="mt-1 flex flex-wrap gap-2">
          {analysis.constraints.map((c: Constraint) => (
            <Badge key={`${c.name}-${c.value}`} tone={c.hardOrSoft === 'Hard' ? 'red' : 'zinc'}>
              {c.hardOrSoft}: {c.name} = {String(c.value)}
              {c.unit ? ` ${c.unit}` : ''}
            </Badge>
          ))}
          {(mission?.constraints ?? []).map((c: string) => (
            <Badge key={c} tone="amber">
              mission: {c}
            </Badge>
          ))}
        </div>
      </div>
    </div>
  );
}

function AlternativeFormPanel({
  initial,
  onSubmit,
  onCancel,
}: {
  initial: AlternativeForm;
  onSubmit: (form: AlternativeForm) => Promise<void>;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<AlternativeForm>(initial);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof AlternativeForm>(key: K, value: AlternativeForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const handleSubmit = async () => {
    setError(null);
    if (!form.name.trim()) {
      setError('Name is required.');
      return;
    }
    setSaving(true);
    try {
      await onSubmit(form);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save alternative.');
    } finally {
      setSaving(false);
    }
  };

  const fieldClass =
    'mt-1 w-full rounded-md border border-zinc-300 px-3 py-1.5 text-sm focus:border-zinc-500 focus:outline-none';

  return (
    <Card className="border-zinc-300">
      <CardTitle>{initial.name ? 'Edit alternative' : 'Add alternative'}</CardTitle>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-sm sm:col-span-2">
          Name
          <input
            className={fieldClass}
            value={form.name}
            onChange={(e) => set('name', e.target.value)}
            placeholder="e.g. Schedule vibration inspection"
          />
        </label>
        <label className="text-sm sm:col-span-2">
          Description
          <textarea
            className={fieldClass}
            rows={2}
            value={form.description}
            onChange={(e) => set('description', e.target.value)}
          />
        </label>
        <label className="text-sm">
          Action type
          <select
            className={fieldClass}
            value={form.actionType}
            onChange={(e) => set('actionType', e.target.value as ActionType)}
          >
            <option>Monitor</option>
            <option>Information Gathering</option>
            <option>Physical Intervention</option>
          </select>
        </label>
        <label className="text-sm">
          Estimated cost
          <select
            className={fieldClass}
            value={form.estimatedCost}
            onChange={(e) => set('estimatedCost', e.target.value as CostLevel)}
          >
            <option>Low</option>
            <option>Moderate</option>
            <option>High</option>
            <option>Very High</option>
            <option>Unknown</option>
          </select>
        </label>
        <label className="text-sm">
          Estimated downtime (hours)
          <input
            className={fieldClass}
            type="number"
            min={0}
            value={form.estimatedDowntime}
            onChange={(e) => set('estimatedDowntime', e.target.value)}
          />
        </label>
        <label className="text-sm">
          Time requirement (days)
          <input
            className={fieldClass}
            type="number"
            min={0}
            value={form.timeRequirementDays}
            onChange={(e) => set('timeRequirementDays', e.target.value)}
          />
        </label>
        <label className="text-sm">
          Safety impact
          <select
            className={fieldClass}
            value={form.safetyImpact}
            onChange={(e) => set('safetyImpact', e.target.value as ImpactLevel)}
          >
            <option>High</option>
            <option>Moderate</option>
            <option>Low</option>
          </select>
        </label>
        <label className="text-sm">
          Continuity impact
          <select
            className={fieldClass}
            value={form.continuityImpact}
            onChange={(e) => set('continuityImpact', e.target.value as ContinuityImpact)}
          >
            <option>Positive</option>
            <option>Minimal Disruption</option>
            <option>Moderate Disruption</option>
            <option>High Disruption</option>
          </select>
        </label>
        <label className="text-sm">
          Information impact
          <select
            className={fieldClass}
            value={form.informationImpact}
            onChange={(e) => set('informationImpact', e.target.value as ImpactLevel)}
          >
            <option>High</option>
            <option>Moderate</option>
            <option>Low</option>
          </select>
        </label>
        <label className="text-sm">
          Reversibility
          <select
            className={fieldClass}
            value={form.reversibility}
            onChange={(e) => set('reversibility', e.target.value as Reversibility)}
          >
            <option>High</option>
            <option>Moderate</option>
            <option>Low</option>
            <option>Unknown</option>
          </select>
        </label>
        <label className="text-sm sm:col-span-2">
          Uncertainties (one per line)
          <textarea
            className={fieldClass}
            rows={2}
            value={form.uncertainties}
            onChange={(e) => set('uncertainties', e.target.value)}
          />
        </label>
        <label className="text-sm sm:col-span-2">
          Assumptions (one per line)
          <textarea
            className={fieldClass}
            rows={2}
            value={form.assumptions}
            onChange={(e) => set('assumptions', e.target.value)}
          />
        </label>
      </div>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={handleSubmit}
          disabled={saving}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Save alternative'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
        >
          Cancel
        </button>
      </div>
    </Card>
  );
}

function ExploreSection({
  analysis,
  onAdd,
  onUpdate,
  onRemove,
}: {
  analysis: AnalyzeData;
  onAdd: (form: AlternativeForm) => Promise<void>;
  onUpdate: (id: string, form: AlternativeForm) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
}) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const toForm = (alt: Alternative): AlternativeForm => ({
    name: alt.name,
    description: alt.description ?? '',
    actionType: alt.actionType as ActionType,
    estimatedCost: alt.estimatedCost as CostLevel,
    estimatedDowntime: String(alt.estimatedDowntime),
    safetyImpact: alt.safetyImpact as ImpactLevel,
    continuityImpact: alt.continuityImpact as ContinuityImpact,
    informationImpact: alt.informationImpact as ImpactLevel,
    reversibility: alt.reversibility as Reversibility,
    timeRequirementDays: String(alt.timeRequirementDays),
    uncertainties: (alt.uncertainties ?? []).join('\n'),
    assumptions: (alt.assumptions ?? []).join('\n'),
  });

  const handleSubmit = async (form: AlternativeForm) => {
    if (editingId) {
      await onUpdate(editingId, form);
    } else {
      await onAdd(form);
    }
    setShowForm(false);
    setEditingId(null);
  };

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionHeading
          step="2"
          title="Explore alternatives"
          note="Candidate options are editable until a decision freezes them into a snapshot."
        />
        <button
          type="button"
          onClick={() => {
            setEditingId(null);
            setShowForm((s) => !s);
          }}
          className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
        >
          {showForm ? 'Close' : '+ Add alternative'}
        </button>
      </div>

      {showForm && (
        <div className="mt-4">
          <AlternativeFormPanel
            initial={
              editingId && analysis.alternatives.find((a: Alternative) => a.id === editingId)
                ? toForm(analysis.alternatives.find((a: Alternative) => a.id === editingId)!)
                : EMPTY_FORM
            }
            onSubmit={handleSubmit}
            onCancel={() => {
              setShowForm(false);
              setEditingId(null);
            }}
          />
        </div>
      )}

      {removeError && <p className="mt-2 text-sm text-red-700">{removeError}</p>}

      <div className="mt-4 space-y-3">
        {analysis.alternatives.length === 0 && (
          <EmptyNote>
            No alternatives defined yet. Add at least one option to compare (or record a Defer /
            Escalate disposition without alternatives).
          </EmptyNote>
        )}
        {analysis.alternatives.map((alt: Alternative) => (
          <div key={alt.id} className="rounded-md border border-zinc-100 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium text-zinc-900">{alt.name}</span>
              <Badge>{alt.actionType}</Badge>
              <Badge tone="zinc">cost {alt.estimatedCost}</Badge>
              <Badge tone="zinc">downtime {alt.estimatedDowntime} h</Badge>
              <Badge tone="zinc">{alt.timeRequirementDays} d</Badge>
              <Badge tone="zinc">reversibility {alt.reversibility}</Badge>
              <span className="ml-auto flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(alt.id);
                    setShowForm(true);
                  }}
                  className="text-xs text-zinc-700 underline underline-offset-2 hover:text-zinc-950"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    setRemoveError(null);
                    try {
                      await onRemove(alt.id);
                    } catch (err) {
                      setRemoveError(err instanceof Error ? err.message : 'Failed to remove.');
                    }
                  }}
                  className="text-xs text-red-700 underline underline-offset-2 hover:text-red-900"
                >
                  Remove
                </button>
              </span>
            </div>
            {alt.description && (
              <p className="mt-1 text-sm text-zinc-600">{alt.description}</p>
            )}
            {(alt.uncertainties?.length > 0 || alt.assumptions?.length > 0) && (
              <p className="mt-1 text-xs text-zinc-500">
                {alt.uncertainties?.length > 0 && `Uncertainties: ${alt.uncertainties.join('; ')}. `}
                {alt.assumptions?.length > 0 && `Assumptions: ${alt.assumptions.join('; ')}.`}
              </p>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}

function CompareSection({ analysis }: { analysis: AnalyzeData }) {
  const { alternatives, analysis: analyses, leadingAlternativeId, weights } = analysis;
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const analysisFor = (id: string) => analyses.find((a: AnalysisResult) => a.alternativeId === id);
  const nameFor = (id: string) => alternatives.find((a: Alternative) => a.id === id)?.name ?? id;
  const leading = leadingAlternativeId ? analysisFor(leadingAlternativeId) : null;
  const expandedAnalysis = expandedId ? analysisFor(expandedId) : undefined;

  return (
    <Card>
      <SectionHeading
        step="3"
        title="Compare"
        note="Hard constraints decide feasibility first; soft weighted scores only rank feasible options (AEG-REQ-035 / AEG-REQ-036)."
      />

      {alternatives.length === 0 ? (
        <div className="mt-4">
          <EmptyNote>Add alternatives to compare them here.</EmptyNote>
        </div>
      ) : (
        <>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-xs uppercase tracking-wide text-zinc-500">
                  <th className="py-2 pr-3">Alternative</th>
                  <th className="py-2 pr-3">Feasibility</th>
                  <th className="py-2 pr-3">Score</th>
                  <th className="py-2 pr-3">Quality</th>
                  <th className="py-2 pr-3">Downtime</th>
                  <th className="py-2 pr-3">Time</th>
                  <th className="py-2">Trade-offs</th>
                </tr>
              </thead>
              <tbody>
                {alternatives.map((alt: Alternative) => {
                  const a = analysisFor(alt.id);
                  const isLeading = alt.id === leadingAlternativeId;
                  return (
                    <tr
                      key={alt.id}
                      className={`border-b border-zinc-100 align-top ${
                        isLeading ? 'bg-emerald-50' : ''
                      }`}
                    >
                      <td className="py-2 pr-3 font-medium text-zinc-900">
                        {alt.name}
                        {isLeading && (
                          <span className="ml-2">
                            <Badge tone="green">Recommended</Badge>
                          </span>
                        )}
                      </td>
                      <td className="py-2 pr-3">
                        <Badge tone={a?.isFeasible ? 'green' : 'red'}>
                          {a?.isFeasible ? 'Feasible' : 'Infeasible'}
                        </Badge>
                        {!a?.isFeasible && a?.infeasibilityReason && (
                          <p className="mt-1 max-w-56 text-xs text-red-700">{a.infeasibilityReason}</p>
                        )}
                      </td>
                      <td className="py-2 pr-3">{a ? Math.round(a.aggregateScore) : '—'}</td>
                      <td className="py-2 pr-3">
                        <Badge tone={QUALITY_TONE[a?.qualityLevel ?? ''] ?? 'zinc'}>
                          {a?.qualityLevel ?? '—'}
                        </Badge>
                      </td>
                      <td className="py-2 pr-3">{alt.estimatedDowntime} h</td>
                      <td className="py-2 pr-3">{alt.timeRequirementDays} d</td>
                      <td className="py-2 text-xs text-zinc-600">
                        {a?.tradeOffs?.length ? a.tradeOffs.join(' ') : '—'}
                        <button
                          type="button"
                          onClick={() => setExpandedId(expandedId === alt.id ? null : alt.id)}
                          className="ml-2 text-zinc-700 underline underline-offset-2"
                        >
                          {expandedId === alt.id ? 'hide' : 'why'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {leading && (
            <div className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm">
              <p className="font-medium text-emerald-900">
                Why {nameFor(leading.alternativeId)} is recommended (AEG-ACC-021)
              </p>
              <p className="mt-1 text-emerald-800">
                It scores {Math.round(leading.aggregateScore)}/100 across the weighted quality
                dimensions after hard constraints eliminated the infeasible options. Recommendation
                is guidance only — the decision stays yours.
              </p>
              <ul className="mt-2 space-y-1">
                {Object.values(leading.dimensions as Record<string, Dimension>)
                  .sort((a, b) => b.score * b.weight - a.score * a.weight)
                  .slice(0, 3)
                  .map((d) => (
                    <li key={d.name} className="text-xs text-emerald-900">
                      {d.name}: {Math.round(d.score)}/100 × weight {d.weight.toFixed(2)} —{' '}
                      {d.explanation}
                    </li>
                  ))}
              </ul>
            </div>
          )}

          {expandedId && expandedAnalysis && (
            <div className="mt-4 rounded-md border border-zinc-200 p-3">
              <p className="text-sm font-medium text-zinc-900">
                {nameFor(expandedId)} — dimension detail
              </p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {Object.values(expandedAnalysis.dimensions).map((d: Dimension) => (
                    <div key={d.name} className="text-xs">
                      <div className="flex justify-between gap-2">
                        <span className="text-zinc-700">
                          {d.name} <span className="text-zinc-400">× {d.weight.toFixed(2)}</span>
                        </span>
                        <span className="font-medium text-zinc-900">{Math.round(d.score)}/100</span>
                      </div>
                      <div className="mt-0.5 h-1 w-full rounded bg-zinc-100">
                        <div
                          className={`h-1 rounded ${d.score >= 80 ? 'bg-emerald-500' : d.score >= 50 ? 'bg-amber-500' : 'bg-red-500'}`}
                          style={{ width: `${d.score}%` }}
                        />
                      </div>
                      <p className="text-zinc-500">{d.explanation}</p>
                    </div>
                  )
                )}
              </div>
            </div>
          )}

          <p className="mt-3 text-xs text-zinc-500">
            Weights: {Object.entries(weights as Record<string, number>).map(([k, w]) => `${k} ${(w as number).toFixed(2)}`).join(' · ')}
          </p>
        </>
      )}
    </Card>
  );
}

function DecideSection({
  analysis,
  onRecord,
}: {
  analysis: AnalyzeData;
  onRecord: (input: {
    disposition: Disposition;
    selectedAlternativeId?: string;
    rationale: string;
  }) => Promise<string>;
}) {
  const router = useRouter();
  const [disposition, setDisposition] = useState<Disposition>('Select');
  const [selectedId, setSelectedId] = useState<string>('');
  const [rationale, setRationale] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const feasible = analysis.analysis.filter((a: AnalysisResult) => a.isFeasible);
  const infeasible = analysis.analysis.filter((a: AnalysisResult) => !a.isFeasible);
  const nameFor = (id: string) =>
    analysis.alternatives.find((a: Alternative) => a.id === id)?.name ?? id;

  const handleSubmit = async () => {
    setError(null);
    if (rationale.trim().length < 20) {
      setError('Rationale must be at least 20 characters — accountability requires substance.');
      return;
    }
    if (disposition === 'Select' && !selectedId) {
      setError('Choose a feasible alternative to select.');
      return;
    }
    setSubmitting(true);
    try {
      const decisionId = await onRecord({
        disposition,
        selectedAlternativeId: disposition === 'Select' ? selectedId : undefined,
        rationale: rationale.trim(),
      });
      router.push(`/decisions/${decisionId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record decision.');
      setSubmitting(false);
    }
  };

  return (
    <Card className="border-zinc-300">
      <SectionHeading
        step="4"
        title="Decide & record"
        note="Human decision owner confirms the choice; the snapshot is frozen at record time (AEG-REQ-037–039)."
      />

      <div className="mt-4 space-y-3">
        <fieldset>
          <legend className="text-sm font-medium text-zinc-900">Disposition</legend>
          <div className="mt-2 flex flex-wrap gap-3">
            {(
              [
                ['Select', 'Select a feasible alternative'],
                ['Defer', 'Defer'],
                ['RequestInformation', 'Request information'],
                ['Escalate', 'Escalate'],
              ] as [Disposition, string][]
            ).map(([value, label]) => (
              <label key={value} className="flex items-center gap-1.5 text-sm text-zinc-700">
                <input
                  type="radio"
                  name="disposition"
                  value={value}
                  checked={disposition === value}
                  onChange={() => setDisposition(value)}
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        {disposition === 'Select' && (
          <fieldset>
            <legend className="text-sm font-medium text-zinc-900">
              Feasible alternatives ({feasible.length})
            </legend>
            {feasible.length === 0 ? (
              <p className="mt-2 text-sm text-amber-700">
                No feasible alternatives — every option violates a hard constraint or the decision
                window. Use Defer, Request information or Escalate instead.
              </p>
            ) : (
              <div className="mt-2 space-y-1.5">
                {feasible.map((a: AnalysisResult) => (
                  <label
                    key={a.alternativeId}
                    className="flex items-start gap-2 rounded-md border border-zinc-100 p-2 text-sm"
                  >
                    <input
                      type="radio"
                      name="selected-alt"
                      className="mt-0.5"
                      checked={selectedId === a.alternativeId}
                      onChange={() => setSelectedId(a.alternativeId)}
                    />
                    <span>
                      <span className="font-medium text-zinc-900">
                        {nameFor(a.alternativeId)}
                      </span>{' '}
                      <Badge tone={QUALITY_TONE[a.qualityLevel] ?? 'zinc'}>
                        {a.qualityLevel} · {Math.round(a.aggregateScore)}
                      </Badge>
                    </span>
                  </label>
                ))}
              </div>
            )}
            {infeasible.length > 0 && (
              <div className="mt-3">
                <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                  Infeasible — cannot be selected (AEG-ACC-022)
                </p>
                <ul className="mt-1 space-y-1">
                  {infeasible.map((a: AnalysisResult) => (
                    <li key={a.alternativeId} className="text-sm text-zinc-500">
                      <span className="line-through">{nameFor(a.alternativeId)}</span> —{' '}
                      {a.infeasibilityReason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </fieldset>
        )}

        <label className="block text-sm font-medium text-zinc-900">
          Rationale
          <textarea
            rows={4}
            value={rationale}
            onChange={(e) => setRationale(e.target.value)}
            placeholder="Why this decision, given the state, evidence, uncertainty and trade-offs?"
            className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-500 focus:outline-none"
          />
        </label>
        <p className="text-xs text-zinc-500">
          Recorded as: Select, Defer, Request information or Escalate — with your actor identity
          (AEG-ACC-024).
        </p>

        {error && <p className="text-sm text-red-700">{error}</p>}

        <button
          type="button"
          onClick={handleSubmit}
          disabled={submitting}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
        >
          {submitting ? 'Recording…' : 'Record decision'}
        </button>
      </div>
    </Card>
  );
}

function DecisionWorkspaceClient({ assetId }: { assetId: Id<'assets'> }) {
  const router = useRouter();
  const analysis = useQuery(api.decisionWorkspace.analyze, { assetId });
  const reasoning = useQuery(api.reasoning.diagnostic, { assetId });
  const recent = useQuery(api.decisions.listByAsset, { assetId });

  const addAlternative = useMutation(api.decisionWorkspace.addAlternative);
  const updateAlternative = useMutation(api.decisionWorkspace.updateAlternative);
  const removeAlternative = useMutation(api.decisionWorkspace.removeAlternative);
  const record = useMutation(api.decisionWorkspace.record);

  const toPayload = (form: AlternativeForm) => ({
    name: form.name.trim(),
    description: form.description.trim() || undefined,
    actionType: form.actionType,
    estimatedCost: form.estimatedCost,
    estimatedDowntime: Number(form.estimatedDowntime),
    safetyImpact: form.safetyImpact,
    continuityImpact: form.continuityImpact,
    informationImpact: form.informationImpact,
    reversibility: form.reversibility,
    timeRequirementDays: Number(form.timeRequirementDays),
    uncertainties: splitLines(form.uncertainties),
    assumptions: splitLines(form.assumptions),
  });

  if (analysis === undefined) return <Loading label="Loading decision workspace…" />;
  if (analysis === null) {
    return (
      <Card>
        <EmptyNote>Asset not found or access denied.</EmptyNote>
        <Link href="/assets" className="mt-3 text-sm underline underline-offset-2">
          ← Asset Explorer
        </Link>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Link href="/assets" className="text-xs text-zinc-500 hover:text-zinc-800">
          ← Asset Explorer
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">Decision Workspace</h1>
          <Badge tone="zinc">Understand → Explore → Compare → Decide → Record</Badge>
        </div>
        <p className="mt-1 text-sm text-zinc-600">
          Decision context, alternatives, trade-offs and the immutable record (PRD §3.7).
        </p>
      </div>

      <Card className="border-zinc-200">
        <SectionHeading
          step="1"
          title="Understand"
          note="Decision context, current state, evidence, uncertainty and predictions (AEG-REQ-033)."
        />
        <div className="mt-3">
          <UnderstandSection analysis={analysis} reasoning={reasoning} />
        </div>
      </Card>

      <ExploreSection
        analysis={analysis}
        onAdd={async (form) => {
          await addAlternative({ assetId, ...toPayload(form) });
        }}
        onUpdate={async (id, form) => {
          await updateAlternative({
            alternativeId: id as Id<'decisionAlternatives'>,
            ...toPayload(form),
          });
        }}
        onRemove={async (id) => {
          await removeAlternative({ alternativeId: id as Id<'decisionAlternatives'> });
        }}
      />

      <CompareSection analysis={analysis} />

      <DecideSection
        analysis={analysis}
        onRecord={async (input) =>
          await record({
            assetId,
            missionId: analysis.asset.missionId ?? undefined,
            disposition: input.disposition,
            selectedAlternativeId: input.selectedAlternativeId,
            rationale: input.rationale,
            decidedAt: Date.now(),
          })
        }
      />

      <Card>
        <div className="flex items-center gap-2">
          <CardTitle>Recent decisions for this asset</CardTitle>
          <Badge>{recent?.length ?? 0}</Badge>
        </div>
        {recent === undefined ? (
          <Loading label="Loading decisions…" />
        ) : recent.length === 0 ? (
          <div className="mt-2">
            <EmptyNote>No decisions recorded for this asset yet.</EmptyNote>
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-zinc-100 text-sm">
            {recent.map((d) => (
              <li key={d._id} className="flex flex-wrap items-center gap-2 py-2">
                <Badge tone={DISPOSITION_TONE[d.disposition] ?? 'zinc'}>{d.disposition}</Badge>
                <Link
                  href={`/decisions/${d._id}`}
                  className="text-zinc-900 underline decoration-zinc-300 underline-offset-2"
                >
                  View record
                </Link>
                <span className="text-xs text-zinc-500">
                  {formatTimestamp(d.decidedAt)} · {d.actorId}
                </span>
                <span className="line-clamp-1 text-xs text-zinc-600">{d.rationale}</span>
              </li>
            ))}
          </ul>
        )}
        <button
          type="button"
          onClick={() => router.push('/decisions')}
          className="mt-3 text-sm text-zinc-700 underline underline-offset-2 hover:text-zinc-950"
        >
          Open Decision Centre →
        </button>
      </Card>
    </div>
  );
}

export default function DecisionWorkspace({ assetId }: { assetId: Id<'assets'> }) {
  return (
    <DataBoundary>
      <AppHeader />
      <main className="mx-auto max-w-6xl px-6 py-8">
        <DecisionWorkspaceClient assetId={assetId} />
      </main>
    </DataBoundary>
  );
}
