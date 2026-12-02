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

const QUALITY_TONE: Record<string, Tone> = {
  high: 'green',
  medium: 'amber',
  low: 'red',
};

const ACCURACY_LABEL: Record<string, string> = {
  'better-than-predicted': 'Better than predicted',
  'as-predicted': 'As predicted',
  'worse-than-predicted': 'Worse than predicted',
  'not-assessable': 'Not assessable',
};

const DISPOSITION_TONE: Record<string, Tone> = {
  Select: 'green',
  Defer: 'amber',
  RequestInformation: 'blue',
  Escalate: 'red',
};

interface FrozenAnalysis {
  alternativeId: string;
  qualityLevel: string;
  aggregateScore: number;
  isFeasible: boolean;
}

interface SnapshotLike {
  situation?: {
    leadingAlternativeId?: string | null;
    analysisResults?: FrozenAnalysis[];
  };
  capturedAt?: number;
  capturedBy?: string;
}

interface CounterfactualLike {
  label: string;
  estimatedOutcome: string;
  method: string;
  isEstimate: true;
}

interface PredictionComparisonLike {
  predictionSummary: string;
  observedSummary: string;
  accuracy: string;
  notes?: string;
}

function QualityColumn({
  title,
  requirement,
  children,
}: {
  title: string;
  requirement: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardTitle>{title}</CardTitle>
      <p className="mt-1 text-xs text-zinc-500">{requirement}</p>
      <div className="mt-3 text-sm text-zinc-800">{children}</div>
    </Card>
  );
}

function OutcomeRecordClient({ outcomeId }: { outcomeId: Id<'outcomes'> }) {
  const outcome = useQuery(api.outcomes.get, { outcomeId });
  const decision = useQuery(
    api.decisions.get,
    outcome ? { decisionId: outcome.decisionId } : 'skip'
  );
  const intervention = useQuery(
    api.interventions.get,
    outcome?.interventionId ? { interventionId: outcome.interventionId } : 'skip'
  );
  const asset = useQuery(api.assets.get, outcome ? { assetId: outcome.assetId } : 'skip');

  if (outcome === undefined) return <Loading label="Loading outcome…" />;
  if (outcome === null) {
    return (
      <Card>
        <EmptyNote>Outcome not found or access denied.</EmptyNote>
        <Link href="/outcomes" className="mt-3 text-sm underline underline-offset-2">
          ← Outcome Centre
        </Link>
      </Card>
    );
  }

  const snapshot = (decision?.contextSnapshot ?? null) as SnapshotLike | null;
  const analyses = snapshot?.situation?.analysisResults ?? [];
  const leading = analyses.find(
    (a) => a.alternativeId === snapshot?.situation?.leadingAlternativeId
  );
  const counterfactual = outcome.counterfactual as CounterfactualLike | undefined;
  const predictionComparison = outcome.predictionComparison as
    | PredictionComparisonLike
    | undefined;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/outcomes" className="text-xs text-zinc-500 hover:text-zinc-800">
          ← Outcome Centre
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">Outcome record</h1>
          <Badge tone={QUALITY_TONE[outcome.outcomeQuality] ?? 'zinc'}>
            {outcome.outcomeQuality} quality
          </Badge>
          {outcome.consequenceMode && <Badge tone="zinc">{outcome.consequenceMode}</Badge>}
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
          Recorded {formatTimestamp(outcome.recordedAt)} by {outcome.createdBy}
        </p>
      </div>

      <Card className="border-zinc-300">
        <CardTitle>Evaluation chain (AEG-REQ-046 / AEG-ACC-029)</CardTitle>
        <ol className="mt-3 space-y-2 text-sm">
          <li className="rounded-md border border-zinc-100 p-2">
            <span className="text-zinc-500">1 · Decision</span>{' '}
            {decision ? (
              <Link href={`/decisions/${decision._id}`} className="underline underline-offset-2">
                <Badge tone={DISPOSITION_TONE[decision.disposition] ?? 'zinc'}>
                  {decision.disposition}
                </Badge>{' '}
                {formatTimestamp(decision.decidedAt)}
              </Link>
            ) : (
              'loading…'
            )}
          </li>
          <li className="rounded-md border border-zinc-100 p-2">
            <span className="text-zinc-500">2 · Intervention</span>{' '}
            {intervention ? (
              <Link
                href={`/interventions/${intervention._id}`}
                className="font-medium underline underline-offset-2"
              >
                {intervention.type} — {intervention.status.replace('_', ' ')}
              </Link>
            ) : outcome.interventionId ? (
              'loading…'
            ) : (
              <span className="text-zinc-500">none linked</span>
            )}
          </li>
          <li className="rounded-md border border-zinc-100 p-2">
            <span className="text-zinc-500">3 · Outcome</span>{' '}
            <span className="font-medium">this record</span>
            <p className="mt-1 text-xs text-zinc-600">
              window {formatTimestamp(outcome.observationWindowStart)} →{' '}
              {formatTimestamp(outcome.observationWindowEnd)}
            </p>
          </li>
        </ol>
      </Card>

      <Card>
        <CardTitle>Observed outcome (AEG-REQ-047)</CardTitle>
        <p className="mt-2 whitespace-pre-wrap text-sm text-zinc-800">
          {outcome.observedCondition}
        </p>
        <dl className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-zinc-500">Failure events</dt>
            <dd>{outcome.failureEvents?.join('; ') ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">Maintenance events</dt>
            <dd>{outcome.maintenanceEvents?.join('; ') ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">Downtime</dt>
            <dd>{outcome.downtimeDays !== undefined ? `${outcome.downtimeDays} d` : '—'}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">Cost</dt>
            <dd>{outcome.cost ?? '—'}</dd>
          </div>
        </dl>
      </Card>

      <div>
        <p className="mb-3 text-xs font-medium uppercase tracking-wide text-zinc-500">
          Assessed separately (AEG-REQ-049)
        </p>
        <div className="grid gap-4 lg:grid-cols-3">
          <QualityColumn title="Decision quality" requirement="Frozen at decision time">
            {decision ? (
              <div className="space-y-2">
                <Badge tone={DISPOSITION_TONE[decision.disposition] ?? 'zinc'}>
                  {decision.disposition}
                </Badge>
                {leading ? (
                  <p>
                    Engine recommendation quality at decision time:{' '}
                    <Badge tone={QUALITY_TONE[leading.qualityLevel] ?? 'zinc'}>
                      {leading.qualityLevel}
                    </Badge>{' '}
                    (score {Math.round(leading.aggregateScore)}/100)
                  </p>
                ) : (
                  <p className="text-zinc-500">No frozen analysis in this snapshot.</p>
                )}
                <Link
                  href={`/decisions/${decision._id}`}
                  className="text-xs underline underline-offset-2"
                >
                  open decision record →
                </Link>
              </div>
            ) : (
              <span className="text-zinc-500">loading…</span>
            )}
          </QualityColumn>

          <QualityColumn
            title="Prediction accuracy"
            requirement="Compared against this observation window"
          >
            {predictionComparison ? (
              <div className="space-y-2">
                <Badge
                  tone={
                    predictionComparison.accuracy === 'better-than-predicted'
                      ? 'green'
                      : predictionComparison.accuracy === 'as-predicted'
                        ? 'blue'
                        : predictionComparison.accuracy === 'worse-than-predicted'
                          ? 'red'
                          : 'zinc'
                  }
                >
                  {ACCURACY_LABEL[predictionComparison.accuracy] ?? predictionComparison.accuracy}
                </Badge>
                <p className="text-xs">
                  <span className="text-zinc-500">Predicted:</span>{' '}
                  {predictionComparison.predictionSummary}
                </p>
                <p className="text-xs">
                  <span className="text-zinc-500">Observed:</span>{' '}
                  {predictionComparison.observedSummary}
                </p>
                {predictionComparison.notes && (
                  <p className="text-xs text-zinc-500">{predictionComparison.notes}</p>
                )}
              </div>
            ) : (
              <p className="text-zinc-500">
                Not assessed for this outcome — kept separate from outcome quality.
              </p>
            )}
          </QualityColumn>

          <QualityColumn title="Outcome quality" requirement="Quality of this evaluation">
            <div className="space-y-2">
              <Badge tone={QUALITY_TONE[outcome.outcomeQuality] ?? 'zinc'}>
                {outcome.outcomeQuality}
              </Badge>
              <p className="text-xs">
                <span className="text-zinc-500">Method:</span> {outcome.evaluationMethod}
              </p>
            </div>
          </QualityColumn>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className={counterfactual ? 'border-amber-300' : ''}>
          <CardTitle>Baseline / counterfactual (AEG-REQ-048)</CardTitle>
          {counterfactual ? (
            <div className="mt-2 space-y-2">
              <Badge tone="amber">Estimate — not an observed fact (AEG-ACC-030)</Badge>
              <p className="text-sm font-medium text-zinc-900">{counterfactual.label}</p>
              <p className="text-sm text-zinc-700">{counterfactual.estimatedOutcome}</p>
              <p className="text-xs text-zinc-500">Method: {counterfactual.method}</p>
            </div>
          ) : (
            <div className="mt-2">
              <EmptyNote>
                No baseline comparison recorded — none was methodologically justified.
              </EmptyNote>
            </div>
          )}
        </Card>

        <Card>
          <CardTitle>Limitations (AEG-REQ-050)</CardTitle>
          {outcome.limitations && outcome.limitations.length > 0 ? (
            <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-zinc-700">
              {outcome.limitations.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          ) : (
            <div className="mt-2">
              <EmptyNote>No limitations recorded with this evaluation.</EmptyNote>
            </div>
          )}
          <p className="mt-3 text-xs text-zinc-500">
            Evaluation method preserved: {outcome.evaluationMethod}
          </p>
        </Card>
      </div>
    </div>
  );
}

export default function OutcomeRecord({ outcomeId }: { outcomeId: Id<'outcomes'> }) {
  return (
    <DataBoundary>
      <AppHeader />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <OutcomeRecordClient outcomeId={outcomeId} />
      </main>
    </DataBoundary>
  );
}
