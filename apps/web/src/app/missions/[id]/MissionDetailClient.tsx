'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from 'convex/react';
import type { Id } from '../../../../convex/_generated/dataModel';
import { api } from '../../../../convex/_generated/api';
import AppHeader from '@/components/AppHeader';
import DataBoundary from '@/components/DataBoundary';
import {
  Card,
  CardTitle,
  Loading,
  ErrorNote,
  EmptyNote,
  PriorityBadge,
  StatusBadge,
  Badge,
} from '@/components/ui';

function MissionDetail({ missionId }: { missionId: Id<'missions'> }) {
  const detail = useQuery(api.workspace.missionDetail, { missionId });
  const updateMission = useMutation(api.missions.update);

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [objective, setObjective] = useState('');
  const [priority, setPriority] = useState<'critical' | 'high' | 'medium' | 'low'>('high');
  const [status, setStatus] = useState<'draft' | 'active' | 'completed' | 'archived'>('active');
  const [constraints, setConstraints] = useState('');
  const [riskAppetite, setRiskAppetite] = useState('');
  const [decisionWindowDays, setDecisionWindowDays] = useState('');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (detail === undefined) return <Loading label="Loading mission…" />;
  if (detail === null) {
    return (
      <Card>
        <CardTitle>Mission not found</CardTitle>
        <EmptyNote>
          The mission does not exist, or you do not have access to it.{' '}
          <Link href="/missions" className="underline underline-offset-2">
            Back to Mission Centre
          </Link>
        </EmptyNote>
      </Card>
    );
  }

  const { mission, assets } = detail;

  function startEdit() {
    setName(mission.name);
    setObjective(mission.objective);
    setPriority(mission.priority);
    setStatus(mission.status);
    setConstraints((mission.constraints ?? []).join('\n'));
    setRiskAppetite(mission.riskAppetite ?? '');
    setDecisionWindowDays(
      mission.decisionWindowDays !== null && mission.decisionWindowDays !== undefined
        ? String(mission.decisionWindowDays)
        : ''
    );
    setSaveError(null);
    setEditing(true);
  }

  async function onSave(e: FormEvent) {
    e.preventDefault();
    setSaveError(null);
    setSaving(true);
    try {
      await updateMission({
        missionId,
        name: name.trim(),
        objective: objective.trim(),
        priority,
        status,
        constraints: constraints
          .split('\n')
          .map((line) => line.trim())
          .filter((line) => line.length > 0),
        riskAppetite: riskAppetite.trim() || undefined,
        decisionWindowDays: decisionWindowDays ? Number(decisionWindowDays) : undefined,
      });
      setEditing(false);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to update mission');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <Link
            href="/missions"
            className="text-xs font-medium text-zinc-500 hover:text-zinc-800"
          >
            ← Mission Centre
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">{mission.name}</h1>
            <PriorityBadge value={mission.priority} />
            <StatusBadge value={mission.status} />
          </div>
          <p className="mt-1 max-w-2xl text-sm text-zinc-600">{mission.objective}</p>
        </div>
        {!editing && (
          <button
            type="button"
            onClick={startEdit}
            className="rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-100"
          >
            Edit mission
          </button>
        )}
      </div>

      {editing ? (
        <Card>
          <CardTitle>Edit mission</CardTitle>
          <p className="mt-1 text-xs text-zinc-500">
            Editing mission metadata does not alter recorded decisions. Decision context
            snapshots are immutable (AEG-ACC-002).
          </p>
          <form onSubmit={onSave} className="mt-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="edit-name" className="block text-sm font-medium">
                  Name
                </label>
                <input
                  id="edit-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-500 focus:outline-none"
                  required
                />
              </div>
              <div>
                <label htmlFor="edit-priority" className="block text-sm font-medium">
                  Priority
                </label>
                <select
                  id="edit-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as typeof priority)}
                  className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-500 focus:outline-none"
                >
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="edit-objective" className="block text-sm font-medium">
                Objective
              </label>
              <textarea
                id="edit-objective"
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                rows={2}
                className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-500 focus:outline-none"
                required
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="edit-status" className="block text-sm font-medium">
                  Status
                </label>
                <select
                  id="edit-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as typeof status)}
                  className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-500 focus:outline-none"
                >
                  <option value="draft">Draft</option>
                  <option value="active">Active</option>
                  <option value="completed">Completed</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <div>
                <label htmlFor="edit-window" className="block text-sm font-medium">
                  Decision window (days)
                </label>
                <input
                  id="edit-window"
                  type="number"
                  min={1}
                  value={decisionWindowDays}
                  onChange={(e) => setDecisionWindowDays(e.target.value)}
                  className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="edit-risk" className="block text-sm font-medium">
                  Risk appetite
                </label>
                <input
                  id="edit-risk"
                  value={riskAppetite}
                  onChange={(e) => setRiskAppetite(e.target.value)}
                  className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-500 focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label htmlFor="edit-constraints" className="block text-sm font-medium">
                Operating constraints (one per line)
              </label>
              <textarea
                id="edit-constraints"
                value={constraints}
                onChange={(e) => setConstraints(e.target.value)}
                rows={3}
                className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-500 focus:outline-none"
              />
            </div>
            {saveError && <ErrorNote message={saveError} />}
            <div className="flex gap-3">
              <button
                type="submit"
                disabled={saving}
                className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
              >
                {saving ? 'Saving…' : 'Save changes'}
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-100"
              >
                Cancel
              </button>
            </div>
          </form>
        </Card>
      ) : (
        <Card>
          <CardTitle>Mission context</CardTitle>
          <dl className="mt-3 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                Constraints
              </dt>
              <dd className="mt-1">
                {mission.constraints && mission.constraints.length > 0 ? (
                  <ul className="list-disc pl-5 text-zinc-800">
                    {mission.constraints.map((constraint) => (
                      <li key={constraint}>{constraint}</li>
                    ))}
                  </ul>
                ) : (
                  <span className="text-zinc-500">No constraints recorded</span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                Risk appetite
              </dt>
              <dd className="mt-1 text-zinc-800">
                {mission.riskAppetite ?? <span className="text-zinc-500">Not specified</span>}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                Decision window
              </dt>
              <dd className="mt-1 text-zinc-800">
                {mission.decisionWindowDays !== null && mission.decisionWindowDays !== undefined
                  ? `${mission.decisionWindowDays} days`
                  : 'Not specified'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                Updated
              </dt>
              <dd className="mt-1 text-zinc-800">
                {mission.updatedAt
                  ? new Date(mission.updatedAt).toLocaleString()
                  : 'Never updated'}
              </dd>
            </div>
          </dl>
        </Card>
      )}

      <Card>
        <div className="flex items-center gap-2">
          <CardTitle>Assets</CardTitle>
          <Badge>{assets.length}</Badge>
        </div>
        {assets.length === 0 ? (
          <div className="mt-3">
            <EmptyNote>
              This mission has no assets yet. Active missions without assets are flagged on the
              Centre.
            </EmptyNote>
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-xs uppercase tracking-wide text-zinc-500">
                  <th className="py-2 pr-4 font-medium">Asset</th>
                  <th className="py-2 pr-4 font-medium">Sensors</th>
                  <th className="py-2 pr-4 font-medium">Estimate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {assets.map(({ asset, sensorCount, latestEstimate }) => (
                  <tr key={asset._id}>
                    <td className="py-2 pr-4">
                      <span className="font-medium text-zinc-900">{asset.name}</span>
                      <span className="ml-2 text-xs text-zinc-500">{asset.assetType}</span>
                    </td>
                    <td className="py-2 pr-4">
                      {sensorCount > 0 ? (
                        <span>{sensorCount}</span>
                      ) : (
                        <Badge tone="red">none</Badge>
                      )}
                    </td>
                    <td className="py-2 pr-4">
                      {latestEstimate ? (
                        <span>
                          {latestEstimate.condition}{' '}
                          <span className="text-xs text-zinc-500">
                            as of {new Date(latestEstimate.asOf).toLocaleString()}
                          </span>
                        </span>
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

export default function MissionDetailClient({ missionId }: { missionId: Id<'missions'> }) {
  return (
    <>
      <AppHeader />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <DataBoundary>
          <MissionDetail missionId={missionId} />
        </DataBoundary>
      </main>
    </>
  );
}
