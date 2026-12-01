'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import AppHeader from '@/components/AppHeader';
import DataBoundary from '@/components/DataBoundary';
import {
  InterventionStatusBadge,
  TransitionControls,
  TYPE_LABEL,
} from '@/components/InterventionControls';
import { Card, CardTitle, Loading, EmptyNote, Badge } from '@/components/ui';
import { formatTimestamp } from '@/lib/format';

type InterventionType = 'Monitor' | 'Inspect' | 'InformationGathering' | 'Maintenance';

function CreatePanel({ onCreated }: { onCreated: () => void }) {
  const organisations = useQuery(api.organizations.listMine);
  const organisation = organisations?.[0];
  const assets = useQuery(
    api.assetExplorer.list,
    organisation ? { organisationId: organisation._id } : 'skip'
  );
  const create = useMutation(api.interventions.create);

  const [assetId, setAssetId] = useState('');
  const decisions = useQuery(
    api.decisions.listByAsset,
    assetId ? { assetId: assetId as Id<'assets'> } : 'skip'
  );
  const [decisionId, setDecisionId] = useState('');
  const [type, setType] = useState<InterventionType>('Inspect');
  const [status, setStatus] = useState<'requested' | 'scheduled'>('requested');
  const [scheduledAt, setScheduledAt] = useState('');
  const [informationEffects, setInformationEffects] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const fieldClass =
    'mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-500 focus:outline-none';

  const submit = async () => {
    setError(null);
    if (!assetId || !decisionId) {
      setError('Choose an asset and an originating decision (AEG-ACC-028).');
      return;
    }
    setBusy(true);
    try {
      const scheduledTimestamp = scheduledAt ? new Date(scheduledAt).getTime() : undefined;
      await create({
        assetId: assetId as Id<'assets'>,
        decisionId: decisionId as Id<'decisions'>,
        type,
        status,
        scheduledAt: scheduledTimestamp,
        informationEffects: informationEffects.trim() || undefined,
      });
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create intervention.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="border-zinc-300">
      <CardTitle>New intervention</CardTitle>
      <p className="mt-1 text-xs text-zinc-500">
        Every intervention is linked to its originating decision and asset (AEG-REQ-042 /
        AEG-ACC-028).
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-sm">
          Asset
          <select
            className={fieldClass}
            value={assetId}
            onChange={(e) => {
              setAssetId(e.target.value);
              setDecisionId('');
            }}
          >
            <option value="">Select an asset…</option>
            {assets?.rows.map((row) => (
              <option key={row.asset._id} value={row.asset._id}>
                {row.asset.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Originating decision
          <select
            className={fieldClass}
            value={decisionId}
            onChange={(e) => setDecisionId(e.target.value)}
            disabled={!assetId}
          >
            <option value="">
              {assetId ? 'Select a decision…' : 'Choose an asset first'}
            </option>
            {decisions?.map((d) => (
              <option key={d._id} value={d._id}>
                {d.disposition} · {formatTimestamp(d.decidedAt)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Type
          <select
            className={fieldClass}
            value={type}
            onChange={(e) => setType(e.target.value as InterventionType)}
          >
            <option value="Monitor">Monitor</option>
            <option value="Inspect">Inspect</option>
            <option value="InformationGathering">Information gathering</option>
            <option value="Maintenance">Maintenance</option>
          </select>
        </label>
        <label className="text-sm">
          Initial status
          <select
            className={fieldClass}
            value={status}
            onChange={(e) => setStatus(e.target.value as 'requested' | 'scheduled')}
          >
            <option value="requested">requested</option>
            <option value="scheduled">scheduled</option>
          </select>
        </label>
        <label className="text-sm">
          Scheduled for (optional)
          <input
            type="datetime-local"
            className={fieldClass}
            value={scheduledAt}
            onChange={(e) => setScheduledAt(e.target.value)}
          />
        </label>
        <label className="text-sm">
          Information effects (optional)
          <textarea
            rows={2}
            className={fieldClass}
            value={informationEffects}
            onChange={(e) => setInformationEffects(e.target.value)}
            placeholder="What is this intervention expected to learn or enable?"
          />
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
          {busy ? 'Creating…' : 'Create intervention'}
        </button>
      </div>
    </Card>
  );
}

function InterventionsCentre() {
  const organisations = useQuery(api.organizations.listMine);
  const organisation = organisations?.[0];
  const centre = useQuery(
    api.interventions.centre,
    organisation ? { organisationId: organisation._id } : 'skip'
  );
  const [showCreate, setShowCreate] = useState(false);

  if (organisations === undefined) return <Loading label="Loading interventions…" />;
  if (!organisation) {
    return (
      <Card>
        <CardTitle>Interventions</CardTitle>
        <EmptyNote>No organisation context. Set up an organisation from the Centre first.</EmptyNote>
      </Card>
    );
  }
  if (centre === undefined) return <Loading label="Loading intervention history…" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Interventions</h1>
          <p className="mt-1 text-sm text-zinc-600">
            Monitoring, inspection, information-gathering and maintenance work — each traceable to
            its decision (PRD §3.8).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((s) => !s)}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700"
        >
          {showCreate ? 'Close' : '+ New intervention'}
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {(
          [
            ['Total', centre.total],
            ['Requested', centre.counts.requested],
            ['Scheduled', centre.counts.scheduled],
            ['In progress', centre.counts.in_progress],
            ['Completed', centre.counts.completed],
            ['Failed / cancelled', centre.counts.failed + centre.counts.cancelled],
          ] as [string, number][]
        ).map(([label, value]) => (
          <Card key={label}>
            <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</p>
            <p className="mt-1 text-xl font-semibold">{value}</p>
          </Card>
        ))}
      </div>

      {showCreate && (
        <CreatePanel
          onCreated={() => {
            setShowCreate(false);
          }}
        />
      )}

      <Card>
        <div className="flex items-center gap-2">
          <CardTitle>Intervention history</CardTitle>
          <Badge>{centre.interventions.length}</Badge>
        </div>
        {centre.interventions.length === 0 ? (
          <div className="mt-2">
            <EmptyNote>
              No interventions yet. Create one from a decision record or the button above.
            </EmptyNote>
          </div>
        ) : (
          <ul className="mt-3 space-y-3">
            {centre.interventions.map((i) => (
              <li key={i._id} className="rounded-md border border-zinc-100 p-3">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <InterventionStatusBadge status={i.status} />
                  <Badge>{TYPE_LABEL[i.type] ?? i.type}</Badge>
                  <Link
                    href={`/workspace/${i.assetId}`}
                    className="font-medium text-zinc-900 underline decoration-zinc-300 underline-offset-2"
                  >
                    {i.assetName}
                  </Link>
                  <Link
                    href={`/decisions/${i.decisionId}`}
                    className="text-zinc-700 underline underline-offset-2"
                  >
                    decision ({i.decisionDisposition ?? 'record'})
                  </Link>
                  <Link
                    href={`/interventions/${i._id}`}
                    className="text-zinc-700 underline underline-offset-2"
                  >
                    detail
                  </Link>
                  <span className="ml-auto text-xs text-zinc-500">
                    {i.completedAt
                      ? `completed ${formatTimestamp(i.completedAt)}`
                      : i.startedAt
                        ? `started ${formatTimestamp(i.startedAt)}`
                        : i.scheduledAt
                          ? `scheduled ${formatTimestamp(i.scheduledAt)}`
                          : `created ${formatTimestamp(i.createdAt)}`}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap gap-3 text-xs text-zinc-500">
                  {i.informationEffects && <span>Info: {i.informationEffects}</span>}
                  {i.physicalEffects && <span>Physical: {i.physicalEffects}</span>}
                  {i.downtimeDays !== null && (
                    <span>
                      Downtime: {i.downtimeDays} d ({i.downtimeKind ?? 'unclassified'})
                    </span>
                  )}
                  <span>{i.inspectionCount} inspection(s)</span>
                  <span>{i.outcomeCount} outcome(s)</span>
                </div>
                <div className="mt-2">
                  <TransitionControls intervention={i} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <p className="text-xs text-zinc-500">
        Status flow: requested / scheduled → in progress → completed | cancelled | failed
        (AEG-REQ-041). Monitoring and inspection never record physical effects (AEG-ACC-025/026);
        maintenance completion requires them (AEG-ACC-027).
      </p>
    </div>
  );
}

export default function InterventionsPage() {
  return (
    <DataBoundary>
      <AppHeader />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <InterventionsCentre />
      </main>
    </DataBoundary>
  );
}
