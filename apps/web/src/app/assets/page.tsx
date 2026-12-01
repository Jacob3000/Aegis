'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import AppHeader from '@/components/AppHeader';
import DataBoundary from '@/components/DataBoundary';
import {
  Card,
  CardTitle,
  Loading,
  EmptyNote,
  Badge,
  PriorityBadge,
  EvidenceBadge,
} from '@/components/ui';
import { formatAge } from '@/lib/format';

function AssetExplorer() {
  const organisations = useQuery(api.organizations.listMine);
  const organisation = organisations?.[0];
  const [search, setSearch] = useState('');
  const [missionFilter, setMissionFilter] = useState('');

  const missions = useQuery(
    api.missions.listByOrg,
    organisation ? { organisationId: organisation._id } : 'skip'
  );
  const explorer = useQuery(
    api.assetExplorer.list,
    organisation
      ? {
          organisationId: organisation._id,
          search: search.trim() || undefined,
          missionId: missionFilter ? (missionFilter as never) : undefined,
        }
      : 'skip'
  );

  if (organisations === undefined) return <Loading label="Loading assets…" />;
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
        <h1 className="text-2xl font-semibold tracking-tight">Asset Explorer</h1>
        <p className="mt-1 text-sm text-zinc-600">
          Asset identity, condition and evidence coverage (PRD §3.2). Condition and evidence
          reliability are shown separately.
        </p>
      </div>

      <Card>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label htmlFor="asset-search" className="block text-sm font-medium">
              Search assets
            </label>
            <input
              id="asset-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name, type, manufacturer or model"
              className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-500 focus:outline-none"
            />
          </div>
          <div className="sm:w-64">
            <label htmlFor="mission-filter" className="block text-sm font-medium">
              Mission
            </label>
            <select
              id="mission-filter"
              value={missionFilter}
              onChange={(e) => setMissionFilter(e.target.value)}
              className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-500 focus:outline-none"
            >
              <option value="">All missions</option>
              {missions?.map((mission) => (
                <option key={mission._id} value={mission._id}>
                  {mission.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Card>

      <Card>
        <div className="flex items-center justify-between">
          <CardTitle>Assets</CardTitle>
          {explorer && (
            <div className="flex items-center gap-2 text-xs text-zinc-500">
              <span>{explorer.counts.total} total</span>
              <span aria-hidden>·</span>
              <span>{explorer.counts.stale} stale</span>
              <span aria-hidden>·</span>
              <span>{explorer.counts.missing} without evidence</span>
              <span aria-hidden>·</span>
              <span>{explorer.counts.withoutEstimate} without estimate</span>
              <span className="text-zinc-400">(window: {explorer.freshnessDays}d)</span>
            </div>
          )}
        </div>
        {explorer === undefined ? (
          <Loading label="Loading assets…" />
        ) : explorer.rows.length === 0 ? (
          <div className="mt-3">
            <EmptyNote>
              No assets{search.trim() ? ` matching "${search.trim()}"` : ''} in this organisation.
            </EmptyNote>
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-xs uppercase tracking-wide text-zinc-500">
                  <th className="py-2 pr-4 font-medium">Asset</th>
                  <th className="py-2 pr-4 font-medium">Mission</th>
                  <th className="py-2 pr-4 font-medium">Evidence</th>
                  <th className="py-2 pr-4 font-medium">Latest observation</th>
                  <th className="py-2 pr-4 font-medium">Estimate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {explorer.rows.map(({ asset, ...row }) => (
                  <tr key={asset._id}>
                    <td className="py-3 pr-4">
                      <Link
                        href={`/assets/${asset._id}`}
                        className="font-medium text-zinc-900 hover:underline"
                      >
                        {asset.name}
                      </Link>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <span className="text-xs text-zinc-500">{asset.assetType}</span>
                        <PriorityBadge value={asset.criticality} />
                        <Badge tone={asset.sourceType === 'Simulation' ? 'blue' : 'zinc'}>
                          {asset.sourceType === 'Simulation' ? '[Demo] Simulation' : asset.sourceType}
                        </Badge>
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-zinc-700">
                      {row.missionName ?? <span className="text-zinc-400">Unassigned</span>}
                    </td>
                    <td className="py-3 pr-4">
                      <EvidenceBadge status={row.evidenceStatus} />
                      <div className="mt-1 text-xs text-zinc-500">
                        {row.sensorsWithEvidence}/{row.sensorCount} channels
                        {row.missingChannelCount > 0 && (
                          <span className="text-red-700"> · {row.missingChannelCount} missing</span>
                        )}
                      </div>
                      {row.conflictChannels.length > 0 && (
                        <div className="mt-1">
                          <Badge tone="red">
                            conflict: {row.conflictChannels.join(', ')}
                          </Badge>
                        </div>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      {row.latestObservationAt === null ? (
                        <span className="text-red-700">Never observed</span>
                      ) : (
                        <span title={new Date(row.latestObservationAt).toLocaleString()}>
                          {formatAge(row.latestObservationAt)}
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      {row.latestEstimate ? (
                        <>
                          <span className="text-zinc-900">{row.latestEstimate.condition}</span>
                          <div className="text-xs text-zinc-500">
                            {row.latestEstimateAgeDays === null
                              ? ''
                              : `${row.latestEstimateAgeDays}d old · `}
                            {row.latestEstimate.estimatorVersion}
                          </div>
                        </>
                      ) : (
                        <Badge tone="amber">No estimate</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

export default function AssetsPage() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <DataBoundary>
          <AssetExplorer />
        </DataBoundary>
      </main>
    </>
  );
}
