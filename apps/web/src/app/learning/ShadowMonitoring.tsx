'use client';

import { useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import { Badge } from '@/components/ui';

type Props = {
  candidateModelVersionId: Id<'modelVersions'>;
  incumbentModelVersionId?: Id<'modelVersions'>;
};

function fixed(value: number | null | undefined): string {
  return typeof value === 'number' ? value.toFixed(3) : '—';
}

export default function ShadowMonitoring({
  candidateModelVersionId,
  incumbentModelVersionId,
}: Props) {
  const summary = useQuery(
    api.shadowEvaluations.summary,
    incumbentModelVersionId
      ? { candidateModelVersionId, incumbentModelVersionId }
      : { candidateModelVersionId }
  );

  if (summary === undefined) return null;
  const candidate = summary.candidateSummary;
  if (!candidate && summary.pendingOutcomes === 0) return null;

  const comparison = summary.comparison;

  return (
    <div className="rounded border border-zinc-200 bg-zinc-50 p-2 font-mono text-[10px]">
      <div className="flex flex-wrap items-center gap-2">
        <span className="uppercase tracking-[0.14em] text-zinc-500">Shadow monitoring</span>
        {candidate && <Badge tone="green">{candidate.count} observed</Badge>}
        {summary.pendingOutcomes > 0 && (
          <Badge tone="amber">{summary.pendingOutcomes} awaiting outcome</Badge>
        )}
        {candidate && (
          <>
            <span className="text-zinc-600">MAE {fixed(candidate.mae)}</span>
            <span className="text-zinc-600">RMSE {fixed(candidate.rmse)}</span>
            <span className="text-zinc-600">
              coverage{' '}
              {candidate.intervalCoverage === null
                ? '—'
                : `${Math.round(candidate.intervalCoverage * 100)}%`}
            </span>
            <span className="text-zinc-600">
              lead time {Math.round(candidate.meanLeadTime / 3_600_000)}h
            </span>
          </>
        )}
      </div>
      {comparison && (
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <Badge tone={comparison.maeDelta <= 0 ? 'green' : 'red'}>
            ΔMAE {comparison.maeDelta > 0 ? '+' : ''}
            {comparison.maeDelta.toFixed(3)}
          </Badge>
          <span className="text-zinc-600">
            candidate better {comparison.candidateBetter}/{comparison.count} · incumbent better{' '}
            {comparison.incumbentBetter}/{comparison.count} · ties {comparison.ties}
          </span>
          <span className="text-zinc-500">
            (candidate {fixed(comparison.candidateMae)} / incumbent{' '}
            {fixed(comparison.incumbentMae)})
          </span>
        </div>
      )}
      {candidate?.worst && (
        <p className="mt-1 text-zinc-500">
          Worst case: {candidate.worst.assetId} · abs error{' '}
          {fixed(candidate.worst.absoluteError)}
        </p>
      )}
    </div>
  );
}
