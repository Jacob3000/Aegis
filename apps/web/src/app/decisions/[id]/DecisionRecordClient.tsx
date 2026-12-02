'use client';

import Link from 'next/link';
import { useQuery } from 'convex/react';
import type { Id } from '../../../../convex/_generated/dataModel';
import { api } from '../../../../convex/_generated/api';
import AppHeader from '@/components/AppHeader';
import DataBoundary from '@/components/DataBoundary';
import {
  Card,
  CardTitle,
  Loading,
  EmptyNote,
  Badge,
  Tone,
} from '@/components/ui';
import { formatTimestamp } from '@/lib/format';
import {
  InterventionStatusBadge,
  TYPE_LABEL,
} from '@/components/InterventionControls';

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
  informationImpact: string;
  reversibility: string;
  timeRequirementDays: number;
  uncertainties: string[];
  assumptions: string[];
}

interface DecisionSnapshot {
  kind?: string;
  capturedAt?: number;
  capturedBy?: string;
  situation?: {
    availableAlternatives?: Alternative[];
    analysisResults?: AnalysisResult[];
    constraints?: { name: string; value: number | string; unit?: string; hardOrSoft: string; source: string }[];
    decisionQualityConfiguration?: Record<string, number>;
    humanDecision?: {
      selectedAlternativeId?: string;
      decisionMaker?: string;
      decisionTime?: string;
      reason?: string;
      differedFromAegis?: boolean;
    };
    decisionEngineVersion?: string;
    timeAvailableDays?: number;
    urgency?: string;
    informationGaps?: string[];
  };
  asset?: { name?: string };
  missionContext?: { name?: string; objective?: string; constraints?: string[]; riskAppetite?: string | null } | null;
  evidenceContext?: {
    informationGaps?: string[];
    conflictChannels?: string[];
    freshChannels?: string[];
    missingChannels?: string[];
    observationCountInWindow?: number;
    latestObservationAt?: number | null;
  };
  stateContext?: {
    condition?: string;
    confidenceLevel?: string;
    evidenceAgreement?: string;
    estimatedDegradation?: number | string;
    range?: { lowerBound: number; upperBound: number } | null;
    timestamp?: string;
    estimatorVersion?: string;
  };
  predictionContext?: {
    predictionVersion?: string;
    timestamp?: string;
    horizons?: {
      horizonDays: number;
      centralEstimate: number | 'Unknown';
      range?: { lowerBound: number; upperBound: number } | null;
      predictedCondition?: string;
      trajectory?: string;
      confidence?: string;
      uncertaintyDrivers?: string[];
    }[];
  };
  humanDecision?: {
    decisionMaker?: string;
    role?: string;
    decidedAt?: number;
    rationale?: string;
    differedFromAegis?: boolean;
  };
}

function DefinitionRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-zinc-500">{label}</dt>
      <dd className="text-right font-medium text-zinc-900">{value}</dd>
    </div>
  );
}

function AnalysisCard({
  analysis,
  alternativeName,
  isLeading,
}: {
  analysis: AnalysisResult;
  alternativeName: string;
  isLeading: boolean;
}) {
  const dimensions = Object.values(analysis.dimensions).sort((a, b) => b.weight - a.weight);
  return (
    <Card className={isLeading ? 'border-emerald-300' : undefined}>
      <div className="flex flex-wrap items-center gap-2">
        <CardTitle>{alternativeName}</CardTitle>
        <Badge tone={QUALITY_TONE[analysis.qualityLevel] ?? 'zinc'}>{analysis.qualityLevel}</Badge>
        <Badge tone={analysis.isFeasible ? 'green' : 'red'}>
          {analysis.isFeasible ? 'Feasible' : 'Infeasible'}
        </Badge>
        {isLeading && <Badge tone="green">Engine recommendation</Badge>}
      </div>
      {!analysis.isFeasible && analysis.infeasibilityReason && (
        <p className="mt-2 text-sm text-red-700">{analysis.infeasibilityReason}</p>
      )}
      <dl className="mt-3 space-y-1.5 text-sm">
        {dimensions.map((d) => (
          <div key={d.name}>
            <div className="flex justify-between gap-4">
              <dt className="text-zinc-600">
                {d.name} <span className="text-xs text-zinc-400">× {d.weight.toFixed(2)}</span>
              </dt>
              <dd className="font-medium text-zinc-900">{Math.round(d.score)}/100</dd>
            </div>
            <div className="mt-0.5 h-1 w-full rounded bg-zinc-100">
              <div
                className={`h-1 rounded ${d.score >= 80 ? 'bg-emerald-500' : d.score >= 50 ? 'bg-amber-500' : 'bg-red-500'}`}
                style={{ width: `${d.score}%` }}
              />
            </div>
            <p className="text-xs text-zinc-500">{d.explanation}</p>
          </div>
        ))}
      </dl>
      {analysis.tradeOffs.length > 0 && (
        <div className="mt-3">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Trade-offs</p>
          <ul className="mt-1 list-inside list-disc text-sm text-zinc-700">
            {analysis.tradeOffs.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-3 text-xs text-zinc-500">
        Aggregate score: {Math.round(analysis.aggregateScore)}/100
      </p>
    </Card>
  );
}

function DecisionRecordClient({ decisionId }: { decisionId: Id<'decisions'> }) {
  const decision = useQuery(api.decisions.get, { decisionId });
  const interventions = useQuery(api.interventions.listByDecision, { decisionId });
  const outcomes = useQuery(api.outcomes.listByDecision, { decisionId });

  if (decision === undefined) return <Loading label="Loading decision record…" />;
  if (decision === null) {
    return (
      <Card>
        <EmptyNote>Decision not found or access denied.</EmptyNote>
        <Link href="/decisions" className="mt-3 text-sm underline underline-offset-2">
          ← Decision Centre
        </Link>
      </Card>
    );
  }

  const snapshot = decision.contextSnapshot as DecisionSnapshot | null;
  const situation = snapshot?.situation;
  const alternatives = situation?.availableAlternatives ?? [];
  const analyses = situation?.analysisResults ?? [];
  const selectedId = decision.selectedAlternativeId ?? undefined;
  const selectedAlternative = alternatives.find((a) => a.id === selectedId);
  const selectedAnalysis = analyses.find((a) => a.alternativeId === selectedId);
  // Leading alternative is frozen inside the snapshot: recompute from stored
  // analysis so the record is self-contained.
  const frozenLeading = analyses
    .filter((a) => a.isFeasible)
    .reduce<{ id?: string; score: number }>(
      (best, a) =>
        a.aggregateScore > best.score ? { id: a.alternativeId, score: a.aggregateScore } : best,
      { score: -1 }
    ).id;

  const alternativeName = (id?: string) =>
    id ? (alternatives.find((a) => a.id === id)?.name ?? id) : '—';

  return (
    <div className="space-y-6">
      <div>
        <Link href="/decisions" className="text-xs text-zinc-500 hover:text-zinc-800">
          ← Decision Centre
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">
            {snapshot?.asset?.name ?? decision.assetId}
          </h1>
          <Badge tone={DISPOSITION_TONE[decision.disposition] ?? 'zinc'}>
            {decision.disposition}
          </Badge>
          <span className="text-sm text-zinc-600">{formatTimestamp(decision.decidedAt)}</span>
        </div>
        <p className="mt-1 text-sm text-zinc-600">
          Actor: <span className="font-mono text-zinc-800">{decision.actorId}</span>
          {' · '}
          Engine: <span className="font-mono text-zinc-800">{decision.decisionEngineVersion}</span>
        </p>
      </div>

      <Card className="border-zinc-300">
        <CardTitle>Decision rationale</CardTitle>
        <p className="mt-2 whitespace-pre-wrap text-sm text-zinc-800">{decision.rationale}</p>
        {snapshot?.humanDecision?.differedFromAegis && (
          <p className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            This selection differs from the engine&apos;s recommendation — human accountability
            stays explicit (AEG-ACC-021 / AEG-ACC-024).
          </p>
        )}
      </Card>

      {decision.disposition === 'Select' && selectedAlternative && (
        <Card>
          <CardTitle>Selected alternative</CardTitle>
          <p className="mt-2 text-sm font-medium text-zinc-900">{selectedAlternative.name}</p>
          <p className="text-sm text-zinc-600">{selectedAlternative.description}</p>
          <dl className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
            <DefinitionRow label="Action type" value={selectedAlternative.actionType} />
            <DefinitionRow label="Estimated cost" value={selectedAlternative.estimatedCost} />
            <DefinitionRow label="Estimated downtime" value={`${selectedAlternative.estimatedDowntime} h`} />
            <DefinitionRow label="Time requirement" value={`${selectedAlternative.timeRequirementDays} d`} />
            <DefinitionRow label="Safety impact" value={selectedAlternative.safetyImpact} />
            <DefinitionRow label="Continuity impact" value={selectedAlternative.continuityImpact} />
            <DefinitionRow label="Reversibility" value={selectedAlternative.reversibility} />
            <DefinitionRow label="Information impact" value={selectedAlternative.informationImpact} />
          </dl>
          {selectedAnalysis && (
            <p className="mt-3 text-sm text-zinc-600">
              Frozen quality level at decision time:{' '}
              <Badge tone={QUALITY_TONE[selectedAnalysis.qualityLevel] ?? 'zinc'}>
                {selectedAnalysis.qualityLevel}
              </Badge>{' '}
              (score {Math.round(selectedAnalysis.aggregateScore)}/100)
              {frozenLeading && frozenLeading !== selectedId
                ? ' — engine recommendation at decision time was a different option.'
                : ' — matched the engine recommendation at decision time.'}
            </p>
          )}
        </Card>
      )}

      <div>
        <p className="mb-3 text-xs font-medium uppercase tracking-wide text-zinc-500">
          Analysis at decision time — why each option scored as it did (AEG-ACC-021)
        </p>
        <div className="grid gap-4 lg:grid-cols-2">
          {analyses.length === 0 && (
            <Card>
              <EmptyNote>No alternative analysis was frozen with this record.</EmptyNote>
            </Card>
          )}
          {analyses.map((a) => (
            <AnalysisCard
              key={a.alternativeId}
              analysis={a}
              alternativeName={alternativeName(a.alternativeId)}
              isLeading={a.alternativeId === frozenLeading}
            />
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle>State at decision time</CardTitle>
          {snapshot?.stateContext ? (
            <dl className="mt-3 space-y-1.5 text-sm">
              <DefinitionRow label="Condition" value={snapshot.stateContext.condition ?? '—'} />
              <DefinitionRow
                label="Estimated degradation"
                value={String(snapshot.stateContext.estimatedDegradation ?? '—')}
              />
              <DefinitionRow
                label="Uncertainty band"
                value={
                  snapshot.stateContext.range
                    ? `${snapshot.stateContext.range.lowerBound} … ${snapshot.stateContext.range.upperBound}`
                    : 'Not quantified'
                }
              />
              <DefinitionRow label="Confidence" value={snapshot.stateContext.confidenceLevel ?? '—'} />
              <DefinitionRow label="Evidence agreement" value={snapshot.stateContext.evidenceAgreement ?? '—'} />
              <DefinitionRow label="Estimator" value={snapshot.stateContext.estimatorVersion ?? '—'} />
            </dl>
          ) : (
            <EmptyNote>No state context stored with this record.</EmptyNote>
          )}
        </Card>

        <Card>
          <CardTitle>Predictions at decision time</CardTitle>
          {snapshot?.predictionContext?.horizons?.length ? (
            <ul className="mt-3 space-y-2 text-sm">
              {snapshot.predictionContext.horizons.map((h) => (
                <li key={h.horizonDays} className="rounded-md border border-zinc-100 p-2">
                  <div className="flex justify-between gap-3">
                    <span className="font-medium text-zinc-900">Day {h.horizonDays}</span>
                    <span className="text-zinc-600">
                      {String(h.centralEstimate)}
                      {h.range ? ` (${h.range.lowerBound} … ${h.range.upperBound})` : ''}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500">
                    {h.predictedCondition} · {h.trajectory} · confidence {h.confidence}
                    {h.uncertaintyDrivers?.length
                      ? ` · drivers: ${h.uncertaintyDrivers.join(', ')}`
                      : ''}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyNote>No prediction horizons stored with this record.</EmptyNote>
          )}
          <p className="mt-3 text-xs text-zinc-500">
            Model version: {snapshot?.predictionContext?.predictionVersion ?? '—'}
          </p>
        </Card>
      </div>

      <Card>
        <CardTitle>Evidence context</CardTitle>
        {snapshot?.evidenceContext ? (
          <div className="mt-3 space-y-3 text-sm">
            <div className="flex flex-wrap gap-2">
              <Badge tone="green">
                {snapshot.evidenceContext.freshChannels?.length ?? 0} fresh channel(s)
              </Badge>
              <Badge tone="red">
                {snapshot.evidenceContext.conflictChannels?.length ?? 0} conflicted channel(s)
              </Badge>
              <Badge tone="amber">
                {snapshot.evidenceContext.missingChannels?.length ?? 0} missing channel(s)
              </Badge>
              <Badge>
                {snapshot.evidenceContext.observationCountInWindow ?? 0} observation(s) in window
              </Badge>
            </div>
            {(snapshot.evidenceContext.informationGaps?.length ?? 0) > 0 && (
              <ul className="list-inside list-disc text-zinc-700">
                {snapshot.evidenceContext.informationGaps!.map((gap) => (
                  <li key={gap}>{gap}</li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <EmptyNote>No evidence context stored with this record.</EmptyNote>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle>Hard constraints</CardTitle>
          <ul className="mt-3 space-y-2 text-sm">
            {(situation?.constraints ?? []).map((c) => (
              <li
                key={`${c.name}-${String(c.value)}`}
                className={`rounded-md border p-2 ${
                  c.hardOrSoft === 'Hard' ? 'border-red-200 bg-red-50' : 'border-zinc-100 bg-zinc-50'
                }`}
              >
                <div className="flex justify-between gap-3">
                  <span className="font-medium text-zinc-900">{c.name}</span>
                  <Badge tone={c.hardOrSoft === 'Hard' ? 'red' : 'zinc'}>{c.hardOrSoft}</Badge>
                </div>
                <p className="text-xs text-zinc-600">
                  {String(c.value)}
                  {c.unit ? ` ${c.unit}` : ''} · source: {c.source}
                </p>
              </li>
            ))}
          </ul>
          {(snapshot?.missionContext?.constraints?.length ?? 0) > 0 && (
            <>
              <p className="mt-4 text-xs font-medium uppercase tracking-wide text-zinc-500">
                Mission constraints (context)
              </p>
              <ul className="mt-1 list-inside list-disc text-sm text-zinc-700">
                {snapshot!.missionContext!.constraints!.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </>
          )}
        </Card>

        <Card>
          <CardTitle>Alternatives considered</CardTitle>
          <ul className="mt-3 space-y-2 text-sm">
            {alternatives.length === 0 && <EmptyNote>No alternatives were defined.</EmptyNote>}
            {alternatives.map((alt) => {
              const analysis = analyses.find((a) => a.alternativeId === alt.id);
              return (
                <li key={alt.id} className="rounded-md border border-zinc-100 p-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-zinc-900">{alt.name}</span>
                    {analysis && (
                      <Badge tone={QUALITY_TONE[analysis.qualityLevel] ?? 'zinc'}>
                        {analysis.qualityLevel}
                      </Badge>
                    )}
                    {alt.id === selectedId && <Badge tone="green">Selected</Badge>}
                    {alt.id === frozenLeading && <Badge tone="blue">Recommended</Badge>}
                  </div>
                  <p className="text-xs text-zinc-500">
                    {alt.actionType} · downtime {alt.estimatedDowntime} h · {alt.timeRequirementDays}{' '}
                    d · reversibility {alt.reversibility}
                    {analysis && !analysis.isFeasible && analysis.infeasibilityReason
                      ? ` · ${analysis.infeasibilityReason}`
                      : ''}
                  </p>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <Card>
        <div className="flex items-center gap-2">
          <CardTitle>Interventions from this decision (AEG-ACC-028)</CardTitle>
          <Badge>{interventions?.length ?? 0}</Badge>
        </div>
        {interventions === undefined ? (
          <Loading label="Loading interventions…" />
        ) : interventions.length === 0 ? (
          <div className="mt-2">
            <EmptyNote>No interventions have been raised from this decision yet.</EmptyNote>
          </div>
        ) : (
          <ul className="mt-3 space-y-2 text-sm">
            {interventions.map((i) => (
              <li key={i._id}>
                <Link
                  href={`/interventions/${i._id}`}
                  className="flex flex-wrap items-center gap-2 rounded-md border border-zinc-100 p-2 hover:bg-zinc-50"
                >
                  <span className="font-medium text-zinc-900">
                    {TYPE_LABEL[i.type] ?? i.type}
                  </span>
                  <InterventionStatusBadge status={i.status} />
                  <span className="text-xs text-zinc-500">
                    created {formatTimestamp(i.createdAt)}
                  </span>
                  <span className="ml-auto text-xs text-zinc-500 underline underline-offset-2">
                    open intervention →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <div className="flex items-center gap-2">
          <CardTitle>Outcomes from this decision (AEG-REQ-046)</CardTitle>
          <Badge>{outcomes?.length ?? 0}</Badge>
        </div>
        {outcomes === undefined ? (
          <Loading label="Loading outcomes…" />
        ) : outcomes.length === 0 ? (
          <div className="mt-2">
            <EmptyNote>
              No outcome recorded yet — stays explicitly unresolved until one is (AEG-ACC-031).
            </EmptyNote>
          </div>
        ) : (
          <ul className="mt-3 space-y-2 text-sm">
            {outcomes.map((o) => (
              <li key={o._id}>
                <Link
                  href={`/outcomes/${o._id}`}
                  className="flex flex-wrap items-center gap-2 rounded-md border border-zinc-100 p-2 hover:bg-zinc-50"
                >
                  <Badge
                    tone={
                      o.outcomeQuality === 'high'
                        ? 'green'
                        : o.outcomeQuality === 'medium'
                          ? 'amber'
                          : 'red'
                    }
                  >
                    {o.outcomeQuality}
                  </Badge>
                  {o.counterfactual && <Badge tone="amber">estimate</Badge>}
                  <span className="max-w-md truncate text-zinc-900">{o.observedCondition}</span>
                  <span className="ml-auto text-xs text-zinc-500 underline underline-offset-2">
                    open outcome →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="border-zinc-300">
        <CardTitle>Snapshot integrity</CardTitle>
        <p className="mt-2 text-sm text-zinc-700">
          Captured at {formatTimestamp(snapshot?.capturedAt ?? null)} by{' '}
          {snapshot?.capturedBy ?? 'aegis'} — engine {situation?.decisionEngineVersion ?? decision.decisionEngineVersion}.
          This record is write-once: later evidence, alternative edits or new decisions never
          rewrite it (AEG-ACC-023).
        </p>
      </Card>
    </div>
  );
}

export default function DecisionRecord({ decisionId }: { decisionId: Id<'decisions'> }) {
  return (
    <DataBoundary>
      <AppHeader />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <DecisionRecordClient decisionId={decisionId} />
      </main>
    </DataBoundary>
  );
}
