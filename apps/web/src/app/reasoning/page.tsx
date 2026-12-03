'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from 'convex/react';
import type { Id } from '../../../convex/_generated/dataModel';
import { api } from '../../../convex/_generated/api';
import AppHeader from '@/components/AppHeader';
import DataBoundary from '@/components/DataBoundary';
import { Card, CardTitle, Loading, EmptyNote, Badge, Tone } from '@/components/ui';
import { formatAge, formatTimestamp } from '@/lib/format';

const POSTURE_TONE: Record<string, Tone> = {
  Observe: 'blue',
  Investigate: 'amber',
  Prepare: 'blue',
  Act: 'red',
  Escalate: 'red',
};

const LEVEL_TONE: Record<string, Tone> = {
  High: 'green',
  Moderate: 'amber',
  Low: 'red',
  Insufficient: 'zinc',
  Strong: 'green',
  Weak: 'amber',
  Conflicting: 'red',
};

function FactorBar({ label, score, weight }: { label: string; score: number; weight: string }) {
  return (
    <div className="text-sm">
      <div className="flex justify-between gap-4">
        <span className="text-zinc-700">
          {label} <span className="text-xs text-zinc-400">(weight {weight})</span>
        </span>
        <span className="font-medium text-zinc-900">{score}/100</span>
      </div>
      <div className="mt-1 h-1.5 w-full rounded bg-zinc-100">
        <div
          className={`h-1.5 rounded ${score >= 80 ? 'bg-emerald-500' : score >= 50 ? 'bg-amber-500' : 'bg-red-500'}`}
          style={{ width: `${score}%` }}
        />
      </div>
    </div>
  );
}

function ScoreCard({ assetId }: { assetId: Id<'assets'> }) {
  const result = useQuery(api.reasoning.diagnostic, { assetId });
  if (result === undefined) return <Loading label="Running reasoning workspace…" />;
  if (result === null) return <EmptyNote>Asset not found or access denied.</EmptyNote>;

  const { estimate, predictions, reliability, posture, evidence, mission, timeWindow } = result;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">{result.asset.name}</h2>
        <Badge tone={result.asset.sourceType === 'Simulation' ? 'blue' : 'zinc'}>
          {result.asset.sourceType === 'Simulation' ? '[Demo] Simulation' : result.asset.sourceType}
        </Badge>
        {mission && (
          <Link href={`/missions/${mission.id}`} className="text-sm text-zinc-600 underline underline-offset-2">
            {mission.name}
          </Link>
        )}
        <Link href={`/assets/${result.asset._id}`} className="text-sm text-zinc-600 underline underline-offset-2">
          Open Asset Explorer
        </Link>
        {!timeWindow.configured && (
          <Badge tone="amber">
            decision window assumed: {timeWindow.days} days
          </Badge>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle>Current estimated state</CardTitle>
          {estimate === null ? (
            <div className="mt-2">
              <Badge tone="zinc">No estimate recorded</Badge>
              <p className="mt-2 text-sm text-zinc-600">
                State is unknown. Unknown is not rendered as healthy.
              </p>
            </div>
          ) : (
            <>
              <dl className="mt-3 space-y-1.5 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-zinc-500">Condition</dt>
                  <dd className="font-medium text-zinc-900">{estimate.condition}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-zinc-500">Estimated degradation</dt>
                  <dd>{estimate.estimatedDegradation}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-zinc-500">Uncertainty band</dt>
                  <dd>
                    {estimate.range
                      ? `${estimate.range.lowerBound} … ${estimate.range.upperBound}`
                      : 'Not quantified'}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-zinc-500">As of</dt>
                  <dd>{formatTimestamp(estimate.asOf)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-zinc-500">Estimator</dt>
                  <dd>{estimate.estimatorVersion}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-zinc-500">Trend signals</dt>
                  <dd className="flex flex-wrap justify-end gap-1">
                    {estimate.trends.primarySignals.length === 0 ? (
                      <span className="text-zinc-500">none fresh</span>
                    ) : (
                      estimate.trends.primarySignals.map((signal) => (
                        <Badge key={signal} tone="green">
                          {signal}
                        </Badge>
                      ))
                    )}
                    {estimate.trends.conflictingSignals.map((signal) => (
                      <Badge key={signal} tone="red">
                        {signal} conflict
                      </Badge>
                    ))}
                  </dd>
                </div>
              </dl>
              <div className="mt-3">
                <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                  Information gaps
                </p>
                {estimate.informationGaps.length === 0 ? (
                  <p className="mt-1 text-sm text-zinc-500">None recorded</p>
                ) : (
                  <ul className="mt-1 list-disc pl-5 text-sm text-zinc-700">
                    {estimate.informationGaps.map((gap) => (
                      <li key={gap}>{gap}</li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </Card>

        <Card>
          <div className="flex items-center gap-2">
            <CardTitle>Predictions</CardTitle>
            <Badge>{predictions.length}</Badge>
          </div>
          {predictions.length === 0 ? (
            <div className="mt-2">
              <EmptyNote>
                No forecasts recorded for this asset (7/14/30-day horizons once produced).
              </EmptyNote>
            </div>
          ) : (
            <div className="mt-3 space-y-4">
              {predictions.map((prediction) => (
                <div key={prediction.id} className="rounded-md border border-zinc-200 p-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                    <Badge tone="blue">{prediction.modelVersion}</Badge>
                    <span title={formatTimestamp(prediction.createdAt)}>
                      {formatAge(prediction.createdAt)}
                    </span>
                  </div>
                  <table className="mt-2 w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs uppercase tracking-wide text-zinc-500">
                        <th className="py-1 pr-3 font-medium">Horizon</th>
                        <th className="py-1 pr-3 font-medium">Central</th>
                        <th className="py-1 pr-3 font-medium">Bounds</th>
                        <th className="py-1 pr-3 font-medium">Confidence</th>
                        <th className="py-1 font-medium">Condition</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {prediction.horizons.map((horizon) => (
                        <tr key={horizon.horizonDays}>
                          <td className="py-1.5 pr-3">{horizon.horizonDays} d</td>
                          <td className="py-1.5 pr-3">{horizon.centralEstimate}</td>
                          <td className="py-1.5 pr-3 text-zinc-600">
                            {horizon.lowerBound !== null && horizon.upperBound !== null
                              ? `${horizon.lowerBound} … ${horizon.upperBound}`
                              : 'not quantified'}
                          </td>
                          <td className="py-1.5 pr-3">
                            <Badge tone={LEVEL_TONE[horizon.confidence] ?? 'zinc'}>
                              {horizon.confidence}
                            </Badge>
                          </td>
                          <td className="py-1.5 text-zinc-700">{horizon.predictedCondition}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {prediction.uncertaintyDrivers.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {prediction.uncertaintyDrivers.map((driver) => (
                        <Badge key={driver} tone="amber">
                          {driver}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              <p className="text-xs text-zinc-500">
                Estimate revisions and physical trend changes are not automatically conflated: the
                estimate timestamp above is independent of prediction timestamps (AEG-REQ-025).
              </p>
            </div>
          )}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>Epistemic reliability</CardTitle>
            <Badge tone={LEVEL_TONE[reliability.reliabilityLevel] ?? 'zinc'}>
              {reliability.reliabilityLevel}
            </Badge>
            <Badge tone="zinc">{reliability.reliabilityScore}/100</Badge>
          </div>
          <p className="mt-1 text-xs text-zinc-500">
            Trustworthiness of the evidence — not physical condition (AEG-ACC-017). A degraded asset
            can have reliable evidence and vice versa.
          </p>
          <div className="mt-3 space-y-2.5">
            <FactorBar label="Sensor coverage" score={reliability.contributors.sensorCoverageScore} weight="25%" />
            <FactorBar label="Evidence agreement" score={reliability.contributors.evidenceAgreementScore} weight="25%" />
            <FactorBar label="State uncertainty" score={reliability.contributors.stateUncertaintyScore} weight="20%" />
            <FactorBar label="Prediction uncertainty" score={reliability.contributors.predictionUncertaintyScore} weight="15%" />
            <FactorBar label="Prediction stability" score={reliability.contributors.predictionStabilityScore} weight="10%" />
            <FactorBar label="Evidence recency" score={reliability.contributors.evidenceRecencyScore} weight="5%" />
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
            <dt className="text-zinc-500">Sensor coverage</dt>
            <dd>{Math.round(reliability.sensorCoverage * 100)}%</dd>
            <dt className="text-zinc-500">Evidence agreement</dt>
            <dd>{reliability.evidenceAgreement}</dd>
            <dt className="text-zinc-500">State uncertainty</dt>
            <dd>{reliability.stateUncertainty}</dd>
            <dt className="text-zinc-500">Prediction uncertainty</dt>
            <dd>{reliability.predictionUncertainty}</dd>
            <dt className="text-zinc-500">Prediction stability</dt>
            <dd>{reliability.predictionStability}</dd>
            <dt className="text-zinc-500">Evidence recency</dt>
            <dd>{reliability.evidenceRecency} day(s)</dd>
          </dl>
          <p className="mt-2 text-xs text-zinc-500">
            Version {reliability.epistemicReliabilityVersion} · evaluated{' '}
            {formatTimestamp(result.evaluatedAt)}
          </p>
        </Card>

        <Card className={posture.isUrgencyEpistemicConflict ? 'border-red-300' : ''}>
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>Action posture</CardTitle>
            <Badge tone={POSTURE_TONE[posture.posture] ?? 'zinc'}>{posture.posture}</Badge>
            <Badge tone="zinc">
              urgency {posture.urgencyBand} ({posture.urgencyIndicator.toFixed(1)}/100)
            </Badge>
          </div>
          <p className="mt-1 text-xs text-zinc-500">
            Posture is analytical guidance — it never executes anything (AEG-ACC-019). Any action
            actually taken is recorded separately as a decision (AEG-REQ-032).
          </p>
          <p className="mt-3 text-sm text-zinc-800">{posture.postureJustification}</p>
          <div className="mt-3 rounded-md bg-zinc-50 p-3">
            <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
              Recommended focus
            </p>
            <p className="mt-1 text-sm text-zinc-800">{posture.recommendedPostureFocus}</p>
          </div>
          {posture.isUrgencyEpistemicConflict && (
            <div className="mt-3 rounded-md border border-red-200 bg-red-50 p-3">
              <p className="text-sm font-medium text-red-800">Urgency–reliability conflict</p>
              <p className="mt-1 text-sm text-red-700">{posture.conflictDescription}</p>
            </div>
          )}
          <p className="mt-2 text-xs text-zinc-500">Version {posture.actionPostureVersion}</p>
        </Card>
      </div>

      <Card>
        <CardTitle>Evidence snapshot</CardTitle>
        <div className="mt-2 flex flex-wrap gap-2 text-sm">
          <Badge tone="green">{evidence.freshChannels.length} fresh channel(s)</Badge>
          <Badge tone={evidence.missingChannels.length > 0 ? 'red' : 'zinc'}>
            {evidence.missingChannels.length} missing channel(s)
          </Badge>
          <Badge tone={evidence.conflictChannels.length > 0 ? 'red' : 'zinc'}>
            {evidence.conflictChannels.length} conflicting channel(s)
          </Badge>
          <Badge tone="zinc">
            {evidence.observationCountInWindow} observation(s) in {result.freshnessDays}d window
          </Badge>
        </div>
        <p className="mt-2 text-xs text-zinc-500">
          Latest observation:{' '}
          {evidence.latestObservationAt === null
            ? 'never observed'
            : `${formatTimestamp(evidence.latestObservationAt)} (${formatAge(evidence.latestObservationAt)})`}
        </p>
      </Card>
    </div>
  );
}

function ReasoningWorkspace() {
  const organisations = useQuery(api.organizations.listMine);
  const organisation = organisations?.[0];
  const [assetId, setAssetId] = useState('');
  const assets = useQuery(
    api.assetExplorer.list,
    organisation ? { organisationId: organisation._id } : 'skip'
  );

  if (organisations === undefined) return <Loading label="Loading reasoning workspace…" />;
  if (!organisation) {
    return (
      <Card>
        <EmptyNote>
          No organisation context.{' '}
          <Link href="/onboarding" className="underline underline-offset-2">
            Set up your organisation
          </Link>{' '}
          first.
        </EmptyNote>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Reasoning Workspace</h1>
        <p className="mt-1 text-sm text-zinc-600">
          Current state, forecasts, epistemic reliability and action posture for one asset (PRD
          §3.4–3.6).
        </p>
      </div>

      <Card>
        <label htmlFor="reasoning-asset" className="block text-sm font-medium">
          Asset
        </label>
        <select
          id="reasoning-asset"
          value={assetId}
          onChange={(e) => setAssetId(e.target.value)}
          className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-500 focus:outline-none sm:w-96"
        >
          <option value="">Select an asset…</option>
          {assets?.rows.map((row) => (
            <option key={row.asset._id} value={row.asset._id}>
              {row.asset.name}
            </option>
          ))}
        </select>
      </Card>

      {!assetId ? (
        <Card>
          <EmptyNote>
            {assets === undefined ? (
              <Loading />
            ) : assets.rows.length === 0 ? (
              'No assets in this organisation yet — create a mission and assets first.'
            ) : (
              'Select an asset to review its reasoning chain.'
            )}
          </EmptyNote>
        </Card>
      ) : (
        <ScoreCard assetId={assetId as Id<'assets'>} />
      )}
    </div>
  );
}

export default function ReasoningPage() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto max-w-6xl px-6 py-8">
        <DataBoundary>
          <ReasoningWorkspace />
        </DataBoundary>
      </main>
    </>
  );
}
