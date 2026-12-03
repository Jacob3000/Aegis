'use client';

import Link from 'next/link';
import { useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import AppHeader from '@/components/AppHeader';
import DataBoundary from '@/components/DataBoundary';
import { Card, CardTitle, Loading, EmptyNote, Badge, Tone } from '@/components/ui';
import { formatTimestamp } from '@/lib/format';

const DISPOSITION_TONE: Record<string, Tone> = {
  Select: 'green',
  Defer: 'amber',
  RequestInformation: 'blue',
  Escalate: 'red',
};

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
    </Card>
  );
}

function DecisionCentre() {
  const organisations = useQuery(api.organizations.listMine);
  const organisation = organisations?.[0];
  const centre = useQuery(
    api.decisionWorkspace.centre,
    organisation ? { organisationId: organisation._id } : 'skip'
  );

  if (organisations === undefined) return <Loading label="Loading decision centre…" />;
  if (!organisation) {
    return (
      <Card>
        <CardTitle>Decision Centre</CardTitle>
        <EmptyNote>No organisation context. Set up an organisation from the Centre first.</EmptyNote>
      </Card>
    );
  }
  if (centre === undefined) return <Loading label="Loading decision history…" />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Decision Centre</h1>
        <p className="mt-1 text-sm text-zinc-600">
          Organisation-wide decision history. Every record is a write-once snapshot of the context
          and alternatives at decision time (AEG-REQ-039).
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Total decisions" value={centre.total} />
        <StatCard label="Select" value={centre.counts.Select} />
        <StatCard label="Defer" value={centre.counts.Defer} />
        <StatCard label="Request information" value={centre.counts.RequestInformation} />
        <StatCard label="Escalate" value={centre.counts.Escalate} />
      </div>

      <Card>
        <div className="flex items-center gap-2">
          <CardTitle>Decision history</CardTitle>
          <Badge>{centre.decisions.length}</Badge>
        </div>
        {centre.decisions.length === 0 ? (
          <div className="mt-2">
            <EmptyNote>
              No decisions recorded yet. Open an asset&apos;s Decision Workspace to record the first
              one.
            </EmptyNote>
            <Link
              href="/assets"
              className="mt-3 inline-block text-sm text-zinc-700 underline underline-offset-2 hover:text-zinc-950"
            >
              Go to Asset Explorer →
            </Link>
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-zinc-100">
            {centre.decisions.map((d) => (
              <li key={d._id} className="py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={DISPOSITION_TONE[d.disposition] ?? 'zinc'}>{d.disposition}</Badge>
                  <Link
                    href={`/decisions/${d._id}`}
                    className="text-sm font-medium text-zinc-900 underline decoration-zinc-300 underline-offset-2 hover:text-zinc-950"
                  >
                    {d.assetName}
                  </Link>
                  {d.missionName && <span className="text-xs text-zinc-500">{d.missionName}</span>}
                  {d.selectedAlternativeName && (
                    <span className="text-xs text-zinc-600">
                      → {d.selectedAlternativeName}
                    </span>
                  )}
                  <span className="ml-auto text-xs text-zinc-500">
                    {formatTimestamp(d.decidedAt)} · {d.actorId}
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-sm text-zinc-600">{d.rationale}</p>
                <div className="mt-1 flex gap-3 text-xs">
                  <Link
                    href={`/decisions/${d._id}`}
                    className="text-zinc-700 underline underline-offset-2 hover:text-zinc-950"
                  >
                    View record
                  </Link>
                  <Link
                    href={`/workspace/${d.assetId}`}
                    className="text-zinc-700 underline underline-offset-2 hover:text-zinc-950"
                  >
                    Open workspace
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

export default function DecisionsPage() {
  return (
    <DataBoundary>
      <AppHeader />
      <main className="mx-auto max-w-6xl px-6 py-8">
        <DecisionCentre />
      </main>
    </DataBoundary>
  );
}
