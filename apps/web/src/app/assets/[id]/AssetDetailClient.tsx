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
  PriorityBadge,
  StatusBadge,
  EvidenceBadge,
} from '@/components/ui';
import { formatAge, formatTimestamp, formatWindow } from '@/lib/format';

function LinkList({
  title,
  count,
  items,
  empty,
}: {
  title: string;
  count: number;
  items: { key: string; label: string; meta: string; href?: string }[];
  empty: string;
}) {
  return (
    <Card>
      <div className="flex items-center gap-2">
        <CardTitle>{title}</CardTitle>
        <Badge>{count}</Badge>
      </div>
      {items.length === 0 ? (
        <div className="mt-2">
          <EmptyNote>{empty}</EmptyNote>
        </div>
      ) : (
        <ul className="mt-2 space-y-1.5">
          {items.map((item) => (
            <li key={item.key} className="text-sm">
              {item.href ? (
                <Link
                  href={item.href}
                  className="text-zinc-900 underline decoration-zinc-300 underline-offset-2 hover:text-zinc-950"
                >
                  {item.label}
                </Link>
              ) : (
                <span className="text-zinc-900">{item.label}</span>
              )}
              <span className="ml-2 text-xs text-zinc-500">{item.meta}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function AssetDetail({ assetId }: { assetId: Id<'assets'> }) {
  const detail = useQuery(api.assetExplorer.detail, { assetId });

  if (detail === undefined) return <Loading label="Loading asset…" />;

  const { asset, mission, condition, epistemic, evidence, sensors, recentObservations, links } =
    detail;
  const sensorById = new Map(sensors.map((s) => [s.sensor._id, s.sensor]));

  return (
    <div className="space-y-6">
      <div>
        <Link href="/assets" className="text-xs font-medium text-zinc-500 hover:text-zinc-800">
          ← Asset Explorer
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{asset.name}</h1>
          <PriorityBadge value={asset.criticality} />
          <StatusBadge value={asset.lifecycleStatus} />
          <Badge tone={asset.sourceType === 'Simulation' ? 'blue' : 'zinc'}>
            {asset.sourceType === 'Simulation' ? '[Demo] Simulation' : asset.sourceType}
          </Badge>
          <Link
            href={`/workspace/${asset._id}`}
            className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-700"
          >
            Decision Workspace
          </Link>
        </div>
        <p className="mt-1 text-sm text-zinc-600">
          {asset.assetType}
          {asset.manufacturer && ` · ${asset.manufacturer}`}
          {asset.model && ` ${asset.model}`}
          {mission && (
            <>
              {' · Mission: '}
              <Link href={`/missions/${mission.id}`} className="underline underline-offset-2">
                {mission.name}
              </Link>
            </>
          )}
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle>Current estimated state (condition)</CardTitle>
          {condition === null ? (
            <div className="mt-2">
              <Badge tone="amber">No estimate recorded</Badge>
              <p className="mt-2 text-sm text-zinc-600">
                Condition is unknown for this asset. Unknown is not displayed as healthy.
              </p>
            </div>
          ) : (
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-zinc-500">Condition</dt>
                <dd className="font-medium text-zinc-900">{condition.condition}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-zinc-500">Estimated degradation</dt>
                <dd>{condition.estimatedDegradation}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-zinc-500">Uncertainty band</dt>
                <dd>
                  {condition.uncertaintyLower !== null || condition.uncertaintyUpper !== null
                    ? `${condition.uncertaintyLower ?? '—'} … ${condition.uncertaintyUpper ?? '—'}`
                    : 'Not quantified'}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-zinc-500">As of</dt>
                <dd>{formatTimestamp(condition.asOf)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-zinc-500">Evidence window</dt>
                <dd className="text-right">
                  {condition.evidenceWindow
                    ? formatWindow(condition.evidenceWindow.start, condition.evidenceWindow.end)
                    : 'No evidence at or before asOf'}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-zinc-500">Estimator</dt>
                <dd>{condition.estimatorVersion}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-zinc-500">Contributing evidence</dt>
                <dd>{condition.contributingEvidenceCount} reference(s)</dd>
              </div>
            </dl>
          )}
        </Card>

        <Card>
          <CardTitle>Epistemic reliability (confidence in the evidence)</CardTitle>
          <p className="mt-1 text-xs text-zinc-500">
            Shown separately from condition: how well supported the estimate is, not how healthy the
            asset is.
          </p>
          {epistemic === null ? (
            <div className="mt-2">
              <Badge tone="amber">Not assessed</Badge>
              <p className="mt-2 text-sm text-zinc-600">No estimate exists for this asset.</p>
            </div>
          ) : (
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-zinc-500">Confidence level</dt>
                <dd className="font-medium text-zinc-900">{epistemic.confidenceLevel ?? 'Not set'}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-zinc-500">Evidence agreement</dt>
                <dd>{epistemic.evidenceAgreement ?? 'Not set'}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-zinc-500">Independent sources</dt>
                <dd>{epistemic.independentSourceCount ?? 'Not set'}</dd>
              </div>
              <div>
                <dt className="text-zinc-500">Information gaps</dt>
                <dd className="mt-1">
                  {epistemic.informationGaps.length === 0 ? (
                    <span className="text-zinc-500">None recorded</span>
                  ) : (
                    <ul className="list-disc pl-5 text-zinc-800">
                      {epistemic.informationGaps.map((gap) => (
                        <li key={gap}>{gap}</li>
                      ))}
                    </ul>
                  )}
                </dd>
              </div>
            </dl>
          )}
        </Card>
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-3">
          <CardTitle>Evidence coverage</CardTitle>
          <EvidenceBadge status={evidence.status} />
          <span className="text-xs text-zinc-500">(freshness window: {detail.freshnessDays} days)</span>
        </div>
        <dl className="mt-3 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
          <div className="flex justify-between gap-4">
            <dt className="text-zinc-500">Latest observation</dt>
            <dd>
              {evidence.latestObservationAt === null ? (
                <span className="text-red-700">Never observed</span>
              ) : (
                `${formatTimestamp(evidence.latestObservationAt)} (${formatAge(evidence.latestObservationAt)})`
              )}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-zinc-500">Observations in window</dt>
            <dd>{evidence.observationCountInWindow}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-zinc-500">Missing channels</dt>
            <dd className={evidence.missingChannels > 0 ? 'font-medium text-red-700' : undefined}>
              {evidence.missingChannels}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-zinc-500">Stale channels</dt>
            <dd className={evidence.staleChannels > 0 ? 'font-medium text-amber-800' : undefined}>
              {evidence.staleChannels}
            </dd>
          </div>
          <div className="flex justify-between gap-4 sm:col-span-2">
            <dt className="text-zinc-500">Conflicting channels</dt>
            <dd className="text-right">
              {evidence.conflictChannels.length === 0 ? (
                <span className="text-zinc-500">None detected</span>
              ) : (
                <span className="font-medium text-red-700">
                  {evidence.conflictChannels.join(', ')} (independent sources disagree)
                </span>
              )}
            </dd>
          </div>
        </dl>
      </Card>

      <Card>
        <div className="flex items-center gap-2">
          <CardTitle>Sensors</CardTitle>
          <Badge>{sensors.length}</Badge>
        </div>
        {sensors.length === 0 ? (
          <div className="mt-3">
            <EmptyNote>No sensors registered — evidence coverage is zero.</EmptyNote>
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-xs uppercase tracking-wide text-zinc-500">
                  <th className="py-2 pr-4 font-medium">Channel</th>
                  <th className="py-2 pr-4 font-medium">Unit</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 pr-4 font-medium">Calibration valid until</th>
                  <th className="py-2 pr-4 font-medium">Latest reading</th>
                  <th className="py-2 pr-4 font-medium">Evidence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {sensors.map(({ sensor, evidenceStatus, latestObservationAt, conflict, latestQuality }) => (
                  <tr key={sensor._id}>
                    <td className="py-2 pr-4 font-medium text-zinc-900">{sensor.channel}</td>
                    <td className="py-2 pr-4">{sensor.unit}</td>
                    <td className="py-2 pr-4">
                      <StatusBadge value={sensor.status} />
                    </td>
                    <td className="py-2 pr-4 text-zinc-600">
                      {sensor.calibrationValidUntil ? (
                        formatTimestamp(sensor.calibrationValidUntil)
                      ) : (
                        <span className="text-zinc-400">Not recorded</span>
                      )}
                    </td>
                    <td className="py-2 pr-4 text-zinc-600">
                      {latestObservationAt === null ? (
                        <span className="text-red-700">No readings</span>
                      ) : (
                        `${formatAge(latestObservationAt)}${latestQuality ? ` · ${latestQuality}` : ''}`
                      )}
                    </td>
                    <td className="py-2 pr-4">
                      <EvidenceBadge status={evidenceStatus} />
                      {conflict && (
                        <span className="ml-2">
                          <Badge tone="red">conflict</Badge>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <div className="flex items-center gap-2">
          <CardTitle>Recent observations</CardTitle>
          <Badge>{recentObservations.length}</Badge>
        </div>
        {recentObservations.length === 0 ? (
          <div className="mt-3">
            <EmptyNote>No observations recorded for this asset.</EmptyNote>
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-zinc-100 text-sm">
            {recentObservations.map((observation) => {
              const sensor = observation.sensorId
                ? sensorById.get(observation.sensorId)
                : undefined;
              return (
                <li key={observation._id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                  <span className="font-medium text-zinc-900">
                    {sensor?.channel ?? 'Unattached'}
                  </span>
                  <span>
                    {observation.value === null ? (
                      <span className="text-red-700">unavailable</span>
                    ) : (
                      `${observation.value} ${observation.unit}`
                    )}
                  </span>
                  <Badge tone={observation.quality === 'high' ? 'green' : observation.quality === 'unavailable' ? 'red' : 'amber'}>
                    {observation.quality}
                  </Badge>
                  <span className="text-xs text-zinc-500" title={formatTimestamp(observation.observedAt)}>
                    {formatAge(observation.observedAt)} · {observation.provenance.source}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <LinkList
          title="Predictions"
          count={links.counts.predictions}
          empty="No predictions for this asset."
          items={links.predictions.map((p) => ({
            key: p._id,
            label: p.modelVersion,
            meta: `${p.horizons.length} horizon(s) · ${formatTimestamp(p.createdAt)}`,
          }))}
        />
        <LinkList
          title="Decisions"
          count={links.counts.decisions}
          empty="No decisions recorded for this asset."
          items={links.decisions.map((d) => ({
            key: d._id,
            label: d.disposition,
            meta: `${formatTimestamp(d.decidedAt)} · ${d.actorId}`,
            href: `/decisions/${d._id}`,
          }))}
        />
        <LinkList
          title="Interventions"
          count={links.counts.interventions}
          empty="No interventions recorded for this asset."
          items={links.interventions.map((i) => ({
            key: i._id,
            label: i.type,
            meta: `${i.status} · ${formatTimestamp(i.createdAt)}`,
          }))}
        />
        <LinkList
          title="Outcomes"
          count={links.counts.outcomes}
          empty="No outcomes recorded for this asset."
          items={links.outcomes.map((o) => ({
            key: o._id,
            label: o.observedCondition,
            meta: `${o.outcomeQuality} quality · ${formatTimestamp(o.recordedAt)}`,
          }))}
        />
        <LinkList
          title="Inspections"
          count={links.counts.inspections}
          empty="No inspections recorded for this asset."
          items={links.inspections.map((i) => ({
            key: i._id,
            label: i.method,
            meta: `${i.status} · ${formatTimestamp(i.completedAt ?? i.requestedAt)}`,
          }))}
        />
      </div>
    </div>
  );
}

export default function AssetDetailClient({ assetId }: { assetId: Id<'assets'> }) {
  return (
    <>
      <AppHeader />
      <main className="mx-auto max-w-6xl px-6 py-8">
        <DataBoundary>
          <AssetDetail assetId={assetId} />
        </DataBoundary>
      </main>
    </>
  );
}
