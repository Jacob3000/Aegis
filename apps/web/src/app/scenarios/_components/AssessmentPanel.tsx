import { Badge, Card, CardTitle, EmptyNote } from '@/components/ui';
import {
  actionLabel,
  formatNumber,
  formatPercent,
  postureTone,
  type ScenarioAssessmentView,
} from '../_lib/scenario';

export default function AssessmentPanel({
  assessment,
}: {
  assessment: ScenarioAssessmentView | null;
}) {
  if (!assessment) {
    return (
      <Card>
        <CardTitle>Current assessment</CardTitle>
        <div className="mt-4">
          <EmptyNote>
            Advance the simulation at least one day to generate an evidence-derived assessment.
          </EmptyNote>
        </div>
      </Card>
    );
  }

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <CardTitle>Current assessment · {assessment.day > 0 ? `Day ${assessment.day}` : 'Origin'}</CardTitle>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={postureTone(assessment.actionPosture)}>
            Posture: {assessment.actionPosture}
          </Badge>
          <Badge tone="blue">Urgency: {assessment.urgencyBand}</Badge>
          <Badge tone="purple">Simulated</Badge>
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="border border-zinc-200 bg-white/40 p-3">
          <p className="aegis-label">Estimated condition</p>
          <p className="mt-2 text-lg font-semibold text-zinc-950">{assessment.estimatedCondition}</p>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
            Confidence {assessment.confidence}
          </p>
        </div>
        <div className="border border-zinc-200 bg-white/40 p-3">
          <p className="aegis-label">Estimated degradation</p>
          <p className="mt-2 text-lg font-semibold text-zinc-950">
            {formatPercent(assessment.estimatedDegradation, 1)}
          </p>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
            {assessment.range
              ? `${formatPercent(assessment.range.lowerBound, 1)}–${formatPercent(assessment.range.upperBound, 1)}`
              : 'No interval available'}
          </p>
        </div>
        <div className="border border-zinc-200 bg-white/40 p-3">
          <p className="aegis-label">Evidence agreement</p>
          <p className="mt-2 text-lg font-semibold text-zinc-950">{assessment.evidenceAgreement}</p>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
            Epistemic {assessment.epistemicReliability.level}
          </p>
        </div>
        <div className="border border-zinc-200 bg-white/40 p-3">
          <p className="aegis-label">Decision window</p>
          <p className="mt-2 text-lg font-semibold text-zinc-950">
            {assessment.decisionWindowDays} days
          </p>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
            {assessment.informationGaps.length} information gap
            {assessment.informationGaps.length === 1 ? '' : 's'}
          </p>
        </div>
      </div>

      <div className="mt-5 border border-cyan-400/30 bg-cyan-400/5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="aegis-label">Aegis recommendation</p>
          <span className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
            Confidence {assessment.recommendation.confidence}
          </span>
        </div>
        <p className="mt-2 text-base font-semibold text-zinc-950">
          {actionLabel(assessment.recommendation.action)}
          {assessment.recommendation.alternativeName
            ? ` · ${assessment.recommendation.alternativeName}`
            : ''}
        </p>
        <p className="mt-2 text-sm leading-6 text-zinc-600">
          {assessment.recommendation.rationale || assessment.postureRationale}
        </p>
        <div className="mt-3 flex flex-wrap gap-3 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
          <span>
            Quality {assessment.recommendation.qualityLevel ?? 'Unavailable'}
          </span>
          <span>
            Score{' '}
            {assessment.recommendation.aggregateScore === null
              ? 'Unavailable'
              : formatNumber(assessment.recommendation.aggregateScore, 1)}
          </span>
          <span>Focus: {assessment.postureFocus}</span>
        </div>
      </div>

      <div className="mt-5">
        <p className="aegis-label">Prediction horizons</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {assessment.predictions.map((prediction) => (
            <div key={prediction.horizonDays} className="border border-zinc-200 bg-white/40 p-3">
              <p className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
                +{prediction.horizonDays} days
              </p>
              <p className="mt-2 text-sm font-medium text-zinc-900">
                {prediction.centralEstimate === 'Unknown'
                  ? 'Unknown'
                  : formatPercent(prediction.centralEstimate, 1)}
              </p>
              <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                {prediction.range
                  ? `${formatPercent(prediction.range.lowerBound, 1)}–${formatPercent(prediction.range.upperBound, 1)}`
                  : 'No interval'}{' '}
                · {prediction.confidence}
              </p>
              <p className="mt-1 text-xs text-zinc-500">{prediction.trajectory}</p>
            </div>
          ))}
        </div>
      </div>

      {assessment.informationGaps.length > 0 || assessment.contradictions.length > 0 ? (
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div>
            <p className="aegis-label">Information gaps</p>
            {assessment.informationGaps.length === 0 ? (
              <p className="mt-2 text-sm text-zinc-500">None recorded.</p>
            ) : (
              <ul className="mt-2 space-y-1 text-sm leading-6 text-zinc-600">
                {assessment.informationGaps.slice(0, 6).map((gap) => (
                  <li key={gap}>· {gap}</li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <p className="aegis-label">Contradictions</p>
            {assessment.contradictions.length === 0 ? (
              <p className="mt-2 text-sm text-zinc-500">No contradictions recorded.</p>
            ) : (
              <ul className="mt-2 space-y-1 text-sm leading-6 text-amber-200">
                {assessment.contradictions.slice(0, 6).map((item) => (
                  <li key={item}>· {item}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}

      <p className="mt-5 border-t border-zinc-200 pt-3 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
        Assessment derived from simulated evidence only; not a live operational recommendation.
      </p>
    </Card>
  );
}
