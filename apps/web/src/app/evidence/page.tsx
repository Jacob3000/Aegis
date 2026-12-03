'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from 'convex/react';
import type { Doc, Id } from '../../../convex/_generated/dataModel';
import { api } from '../../../convex/_generated/api';
import AppHeader from '@/components/AppHeader';
import DataBoundary from '@/components/DataBoundary';
import { Card, CardTitle, Loading, EmptyNote, Badge, Tone } from '@/components/ui';
import { formatAge, formatTimestamp } from '@/lib/format';

const KIND_TONE: Record<string, Tone> = {
  telemetry: 'blue',
  inspection: 'green',
  historical: 'zinc',
  derived: 'amber',
  simulation: 'purple',
};

const KIND_LABEL: Record<string, string> = {
  telemetry: 'Online telemetry',
  inspection: 'Inspection',
  historical: 'Historical record',
  derived: 'Derived estimate',
  simulation: '[Demo] Simulation',
};

type Row = {
  observation: Doc<'observations'>;
  sensor: {
    id: Id<'sensors'>;
    channel: string;
    unit: string;
    status: string;
    calibrationValidUntil: number | null;
  } | null;
  kind: string;
  flags: { unavailable: boolean; stale: boolean; sensorFaulty: boolean; calibrationExpired: boolean };
};

function FlagBadges({ flags }: { flags: Row['flags'] }) {
  const badges = [];
  if (flags.unavailable) badges.push(<Badge key="unavailable" tone="red">Unavailable</Badge>);
  if (flags.stale) badges.push(<Badge key="stale" tone="amber">Stale</Badge>);
  if (flags.sensorFaulty) badges.push(<Badge key="faulty" tone="red">Sensor faulty</Badge>);
  if (flags.calibrationExpired) badges.push(<Badge key="cal" tone="amber">Calibration expired</Badge>);
  return <span className="inline-flex flex-wrap gap-1">{badges}</span>;
}

function ObservationRow({ row, assetName }: { row: Row; assetName: string }) {
  const { observation } = row;
  return (
    <li className="py-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
        <span className="font-medium text-zinc-900">
          {row.sensor?.channel ?? assetName}
        </span>
        <span>
          {observation.value === null ? (
            <span className="text-red-700">unavailable</span>
          ) : (
            `${observation.value} ${observation.unit}`
          )}
        </span>
        <Badge tone={KIND_TONE[row.kind] ?? 'zinc'}>{KIND_LABEL[row.kind] ?? row.kind}</Badge>
        <Badge
          tone={
            observation.quality === 'high'
              ? 'green'
              : observation.quality === 'unavailable'
                ? 'red'
                : 'amber'
          }
        >
          {observation.quality}
        </Badge>
        <span
          className="text-xs text-zinc-500"
          title={formatTimestamp(observation.observedAt)}
        >
          {formatAge(observation.observedAt)}
        </span>
        <FlagBadges flags={row.flags} />
      </div>
      <div className="mt-1 text-xs text-zinc-500">
        Source: {observation.provenance.source} ({observation.provenance.sourceType})
        {observation.provenance.producer && ` · producer: ${observation.provenance.producer}`}
        {observation.provenance.independenceGroup &&
          ` · independence group: ${observation.provenance.independenceGroup}`}
        {observation.provenance.sourceReference && ` · ref: ${observation.provenance.sourceReference}`}
        {row.sensor && ` · sensor status: ${row.sensor.status}`}
      </div>
    </li>
  );
}

function ContradictionPanel({ assetId }: { assetId: Id<'assets'> }) {
  const result = useQuery(api.evidence.contradictions, { assetId });
  if (result === undefined) return <Loading label="Checking contradictions…" />;
  if (result.contradictions.length === 0) {
    return (
      <Card>
        <CardTitle>Unresolved contradictions</CardTitle>
        <div className="mt-2">
          <EmptyNote>
            No unresolved disagreement between independent sources in the current freshness
            window.
          </EmptyNote>
        </div>
      </Card>
    );
  }
  return (
    <Card className="border-red-200">
      <div className="flex items-center gap-2">
        <CardTitle>Unresolved contradictions</CardTitle>
        <Badge tone="red">{result.contradictions.length}</Badge>
      </div>
      <p className="mt-1 text-xs text-zinc-500">
        Both readings are preserved as recorded — nothing was overwritten. Freshness window:{' '}
        {result.freshnessDays} days.
      </p>
      <ul className="mt-3 space-y-3">
        {result.contradictions.map((c) => (
          <li key={c.sensorId} className="rounded-md border border-red-100 bg-red-50/50 p-3">
            <p className="text-sm font-medium text-zinc-900">
              {c.channel} <span className="font-normal text-zinc-500">({c.unit})</span>
            </p>
            <ul className="mt-2 space-y-1 text-sm">
              {c.groups.map((group) => (
                <li key={group.group} className="flex justify-between gap-4">
                  <span className="text-zinc-700">{group.group}</span>
                  <span className="text-zinc-900">
                    {group.latestValue} {c.unit}{' '}
                    <span className="text-xs text-zinc-500" title={formatTimestamp(group.latestAt)}>
                      {formatAge(group.latestAt)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function InspectionPanel({ assetId }: { assetId: Id<'assets'> }) {
  const rows = useQuery(api.evidence.inspections, { assetId });
  if (rows === undefined) return <Loading label="Loading inspections…" />;
  return (
    <Card>
      <div className="flex items-center gap-2">
        <CardTitle>Inspection validity</CardTitle>
        <Badge>{rows.length}</Badge>
      </div>
      {rows.length === 0 ? (
        <div className="mt-2">
          <EmptyNote>No inspections recorded for this asset.</EmptyNote>
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-zinc-100 text-sm">
          {rows.map(({ inspection, expiresAt, expired }) => (
            <li key={inspection._id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
              <span className="font-medium text-zinc-900">{inspection.method}</span>
              <Badge tone={inspection.status === 'completed' ? 'green' : 'amber'}>
                {inspection.status}
              </Badge>
              {inspection.validityWindowDays !== undefined && (
                <span className="text-xs text-zinc-500">
                  validity {inspection.validityWindowDays} d
                </span>
              )}
              <span className="text-xs text-zinc-500">
                {expiresAt === null
                  ? 'no expiry recorded'
                  : `evidence expires ${formatTimestamp(expiresAt)}`}
              </span>
              {expired && <Badge tone="red">Expired</Badge>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function TracePanel({ assetId }: { assetId: Id<'assets'> }) {
  const trace = useQuery(api.evidence.latestTrace, { assetId });
  if (trace === undefined) return <Loading label="Tracing estimate evidence…" />;
  if (trace.estimate === null) {
    return (
      <Card>
        <CardTitle>Estimate evidence trace</CardTitle>
        <div className="mt-2">
          <EmptyNote>No estimate exists for this asset, so there is nothing to trace.</EmptyNote>
        </div>
      </Card>
    );
  }
  return (
    <Card>
      <CardTitle>Estimate evidence trace</CardTitle>
      <p className="mt-1 text-xs text-zinc-500">
        {trace.estimate.condition} as of {formatTimestamp(trace.estimate.asOf)} · estimator{' '}
        {trace.estimate.estimatorVersion} (AEG-ACC-006)
      </p>
      {trace.matched.length === 0 && trace.unmatched.length === 0 ? (
        <div className="mt-2">
          <EmptyNote>The estimate declares no contributing evidence references.</EmptyNote>
        </div>
      ) : (
        <ul className="mt-3 space-y-1.5 text-sm">
          {trace.matched.map(({ ref, observation }) => (
            <li key={ref} className="flex flex-wrap items-center gap-x-3">
              <Badge tone="green">matched</Badge>
              <span className="text-zinc-900">
                {observation.value === null ? 'unavailable' : `${observation.value} ${observation.unit}`}
              </span>
              <span className="text-xs text-zinc-500">
                {observation.provenance.source} · {formatTimestamp(observation.observedAt)} · ref:{' '}
                {ref}
              </span>
            </li>
          ))}
          {trace.unmatched.map((ref) => (
            <li key={ref} className="flex flex-wrap items-center gap-x-3">
              <Badge tone="red">unmatched</Badge>
              <span className="text-zinc-700">{ref}</span>
              <span className="text-xs text-zinc-500">reference did not resolve to evidence</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function groupRows(rows: Row[], groupBy: string): { label: string; rows: Row[] }[] {
  const groups = new Map<string, Row[]>();
  for (const row of rows) {
    const label =
      groupBy === 'source'
        ? row.observation.provenance.source
        : groupBy === 'channel'
          ? row.sensor?.channel ?? 'Unattached'
          : new Date(row.observation.observedAt).toLocaleDateString();
    const bucket = groups.get(label) ?? [];
    bucket.push(row);
    groups.set(label, bucket);
  }
  return [...groups.entries()].map(([label, groupRows]) => ({ label, rows: groupRows }));
}

function EvidenceWorkspace() {
  const organisations = useQuery(api.organizations.listMine);
  const organisation = organisations?.[0];
  const [assetId, setAssetId] = useState('');
  const [sourceType, setSourceType] = useState<
    '' | 'OnlineSensor' | 'Inspection' | 'ManualRecord' | 'Derived' | 'Simulation'
  >('');
  const [quality, setQuality] = useState<'' | 'high' | 'medium' | 'low' | 'unavailable'>('');
  const [groupBy, setGroupBy] = useState('source');

  const assets = useQuery(
    api.assetExplorer.list,
    organisation ? { organisationId: organisation._id } : 'skip'
  );
  const observations = useQuery(
    api.evidence.list,
    organisation
      ? {
          organisationId: organisation._id,
          assetId: assetId ? (assetId as Id<'assets'>) : undefined,
          sourceType: sourceType || undefined,
          quality: quality || undefined,
        }
      : 'skip'
  );

  if (organisations === undefined) return <Loading label="Loading evidence…" />;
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

  const assetNameById = new Map(
    (assets?.rows ?? []).map((row) => [row.asset._id as string, row.asset.name])
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Evidence Workspace</h1>
        <p className="mt-1 text-sm text-zinc-600">
          Evidence behind Aegis’s understanding — provenance, quality, class, freshness and
          contradictions (PRD §3.3). Disagreement is preserved, never overwritten.
        </p>
      </div>

      <Card>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="evidence-asset" className="block text-sm font-medium">
              Asset
            </label>
            <select
              id="evidence-asset"
              value={assetId}
              onChange={(e) => setAssetId(e.target.value)}
              className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-500 focus:outline-none"
            >
              <option value="">All assets</option>
              {assets?.rows.map((row) => (
                <option key={row.asset._id} value={row.asset._id}>
                  {row.asset.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="evidence-source" className="block text-sm font-medium">
              Source class
            </label>
            <select
              id="evidence-source"
              value={sourceType}
              onChange={(e) => setSourceType(e.target.value as typeof sourceType)}
              className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-500 focus:outline-none"
            >
              <option value="">All classes</option>
              <option value="OnlineSensor">Online telemetry</option>
              <option value="Inspection">Inspection</option>
              <option value="ManualRecord">Historical record</option>
              <option value="Derived">Derived estimate</option>
              <option value="Simulation">[Demo] Simulation</option>
            </select>
          </div>
          <div>
            <label htmlFor="evidence-quality" className="block text-sm font-medium">
              Quality
            </label>
            <select
              id="evidence-quality"
              value={quality}
              onChange={(e) => setQuality(e.target.value as typeof quality)}
              className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-500 focus:outline-none"
            >
              <option value="">Any quality</option>
              <option value="high">high</option>
              <option value="medium">medium</option>
              <option value="low">low</option>
              <option value="unavailable">unavailable</option>
            </select>
          </div>
          <div>
            <label htmlFor="evidence-group" className="block text-sm font-medium">
              Group by
            </label>
            <select
              id="evidence-group"
              value={groupBy}
              onChange={(e) => setGroupBy(e.target.value)}
              className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-500 focus:outline-none"
            >
              <option value="source">Source</option>
              <option value="channel">Channel</option>
              <option value="time">Time</option>
            </select>
          </div>
        </div>
      </Card>

      <Card>
        <div className="flex items-center justify-between">
          <CardTitle>Observations</CardTitle>
          {observations && (
            <span className="text-xs text-zinc-500">
              {observations.rows.length} of {observations.total} shown
              {observations.total > observations.rows.length ? ' (newest 200)' : ''}
            </span>
          )}
        </div>
        {observations === undefined ? (
          <Loading label="Loading observations…" />
        ) : observations.rows.length === 0 ? (
          <div className="mt-3">
            <EmptyNote>
              No observations match these filters. Missing evidence is shown as absent, never as
              healthy.
            </EmptyNote>
          </div>
        ) : (
          <div className="mt-3 space-y-5">
            {groupRows(observations.rows, groupBy).map((group) => (
              <section key={group.label}>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  {group.label} · {group.rows.length}
                </h3>
                <ul className="mt-1 divide-y divide-zinc-100">
                  {group.rows.map((row) => (
                    <ObservationRow
                      key={row.observation._id}
                      row={row}
                      assetName={assetNameById.get(row.observation.assetId as string) ?? 'Asset'}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </Card>

      {assetId && (
        <>
          <ContradictionPanel assetId={assetId as Id<'assets'>} />
          <div className="grid gap-4 lg:grid-cols-2">
            <InspectionPanel assetId={assetId as Id<'assets'>} />
            <TracePanel assetId={assetId as Id<'assets'>} />
          </div>
        </>
      )}
    </div>
  );
}

export default function EvidencePage() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto max-w-6xl px-6 py-8">
        <DataBoundary>
          <EvidenceWorkspace />
        </DataBoundary>
      </main>
    </>
  );
}
