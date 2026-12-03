'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import AppHeader from '@/components/AppHeader';
import DataBoundary from '@/components/DataBoundary';
import OutcomeForm from '@/components/OutcomeForm';
import { Card, CardTitle, Loading, EmptyNote, Badge, Tone } from '@/components/ui';
import { formatTimestamp } from '@/lib/format';

const QUALITY_TONE: Record<string, Tone> = {
  high: 'green',
  medium: 'amber',
  low: 'red',
};

const TYPE_LABEL: Record<string, string> = {
  Monitor: 'Monitor',
  Inspect: 'Inspect',
  InformationGathering: 'Information gathering',
  Maintenance: 'Maintenance',
};

function OutcomeCentre() {
  const organisations = useQuery(api.organizations.listMine);
  const organisation = organisations?.[0];
  const centre = useQuery(
    api.outcomes.centre,
    organisation ? { organisationId: organisation._id } : 'skip'
  );
  const [reload, setReload] = useState(0);

  if (organisations === undefined) return <Loading label="Loading organisations…" />;
  if (!organisation) {
    return (
      <Card>
        <EmptyNote>No organisation available — create one first.</EmptyNote>
      </Card>
    );
  }
  if (centre === undefined) return <Loading label="Loading outcome centre…" />;

  return (
    <div className="space-y-6" key={reload}>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Outcome Centre</h1>
        <p className="mt-1 text-sm text-zinc-600">
          What happened after decisions and interventions — evaluated separately from prediction
          accuracy and decision quality (AEG-REQ-049). Missing outcomes stay explicitly
          unresolved (AEG-ACC-031).
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <Card>
          <p className="text-xs uppercase tracking-wide text-zinc-500">Evaluated</p>
          <p className="mt-1 text-3xl font-semibold">{centre.stats.evaluated}</p>
        </Card>
        <Card className={centre.stats.pending > 0 ? 'border-amber-300' : ''}>
          <p className="text-xs uppercase tracking-wide text-zinc-500">Unresolved</p>
          <p
            className={`mt-1 text-3xl font-semibold ${centre.stats.pending > 0 ? 'text-amber-700' : ''}`}
          >
            {centre.stats.pending}
          </p>
        </Card>
        <Card>
          <p className="text-xs uppercase tracking-wide text-zinc-500">With counterfactual</p>
          <p className="mt-1 text-3xl font-semibold">{centre.stats.withCounterfactual}</p>
          <p className="text-xs text-zinc-500">stored as estimates</p>
        </Card>
        <Card>
          <p className="text-xs uppercase tracking-wide text-zinc-500">Quality h/m/l</p>
          <p className="mt-1 text-3xl font-semibold">
            {centre.stats.qualityCounts.high}/{centre.stats.qualityCounts.medium}/
            {centre.stats.qualityCounts.low}
          </p>
        </Card>
      </div>

      <OutcomeForm onSaved={() => setReload((r) => r + 1)} defaultOpen={centre.stats.evaluated === 0} />

      {centre.pending.length > 0 && (
        <Card className="border-amber-300">
          <div className="flex items-center gap-2">
            <CardTitle>Unresolved outcomes (AEG-ACC-031)</CardTitle>
            <Badge tone="amber">{centre.pending.length}</Badge>
          </div>
          <p className="mt-1 text-xs text-zinc-500">
            Executed interventions with no outcome recorded yet — kept visible, never synthesised.
          </p>
          <ul className="mt-3 space-y-2 text-sm">
            {centre.pending.map((p) => (
              <li
                key={p._id}
                className="flex flex-wrap items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2"
              >
                <span className="font-medium text-zinc-900">
                  {TYPE_LABEL[p.type] ?? p.type}
                </span>
                <span className="text-xs text-zinc-600">{p.assetName}</span>
                <Badge tone="amber">outcome pending</Badge>
                <span className="text-xs text-zinc-500">
                  {p.status} · {p.completedAt ? formatTimestamp(p.completedAt) : '—'}
                </span>
                <Link
                  href={`/decisions/${p.decisionId}`}
                  className="ml-auto text-xs text-zinc-700 underline underline-offset-2"
                >
                  decision →
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <div className="flex items-center gap-2">
          <CardTitle>Outcome history</CardTitle>
          <Badge>{centre.outcomes.length}</Badge>
        </div>
        {centre.outcomes.length === 0 ? (
          <div className="mt-2">
            <EmptyNote>No outcomes recorded yet.</EmptyNote>
          </div>
        ) : (
          <ul className="mt-3 space-y-2">
            {centre.outcomes.map((o) => (
              <li key={o._id}>
                <Link
                  href={`/outcomes/${o._id}`}
                  className="flex flex-wrap items-center gap-2 rounded-md border border-zinc-100 p-3 hover:bg-zinc-50"
                >
                  <Badge tone={QUALITY_TONE[o.outcomeQuality] ?? 'zinc'}>
                    {o.outcomeQuality}
                  </Badge>
                  {o.consequenceMode && (
                    <Badge tone="zinc">{o.consequenceMode}</Badge>
                  )}
                  {o.counterfactual && <Badge tone="amber">estimate</Badge>}
                  <span className="max-w-md truncate text-sm font-medium text-zinc-900">
                    {o.observedCondition}
                  </span>
                  <span className="text-xs text-zinc-500">{o.assetName}</span>
                  <span className="text-xs text-zinc-500">
                    {o.decisionDisposition ?? 'decision'} ·{' '}
                    {o.interventionType ? `${o.interventionType} · ` : ''}
                    {formatTimestamp(o.recordedAt)}
                  </span>
                  <span className="ml-auto text-xs text-zinc-500 underline underline-offset-2">
                    open →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

export default function OutcomesPage() {
  return (
    <DataBoundary>
      <AppHeader />
      <main className="mx-auto max-w-6xl px-6 py-8">
        <OutcomeCentre />
      </main>
    </DataBoundary>
  );
}
