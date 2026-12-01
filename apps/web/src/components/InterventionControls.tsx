'use client';

import { useState } from 'react';
import { useMutation } from 'convex/react';
import type { Id } from '../../convex/_generated/dataModel';
import { api } from '../../convex/_generated/api';
import { Badge, Tone } from './ui';

export const STATUS_TONE: Record<string, Tone> = {
  requested: 'zinc',
  scheduled: 'blue',
  in_progress: 'amber',
  completed: 'green',
  cancelled: 'zinc',
  failed: 'red',
};

export const TYPE_LABEL: Record<string, string> = {
  Monitor: 'Monitor',
  Inspect: 'Inspect',
  InformationGathering: 'Information gathering',
  Maintenance: 'Maintenance',
};

const ALLOWED: Record<string, string[]> = {
  requested: ['scheduled', 'in_progress', 'cancelled', 'failed'],
  scheduled: ['in_progress', 'cancelled', 'failed'],
  in_progress: ['completed', 'cancelled', 'failed'],
  completed: [],
  cancelled: [],
  failed: [],
};

export function nextStatuses(status: string): string[] {
  return ALLOWED[status] ?? [];
}

export function InterventionStatusBadge({ status }: { status: string }) {
  return <Badge tone={STATUS_TONE[status] ?? 'zinc'}>{status.replace('_', ' ')}</Badge>;
}

interface Transitionable {
  _id: Id<'interventions'>;
  type: string;
  status: string;
  scheduledAt?: number | null;
  startedAt?: number | null;
  completedAt?: number | null;
}

function toLocalInput(timestamp: number): string {
  const d = new Date(timestamp - new Date(timestamp).getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 16);
}

/**
 * Inline status controls for the intervention state machine (AEG-REQ-041).
 * Physical effects are only offered for completed maintenance
 * (AEG-ACC-027); monitoring/inspection transitions never ask for them
 * (AEG-ACC-025/026).
 */
export function TransitionControls({
  intervention,
  onTransitioned,
}: {
  intervention: Transitionable;
  onTransitioned?: () => void;
}) {
  const transition = useMutation(api.interventions.transition);
  const [target, setTarget] = useState<string | null>(null);
  const [at, setAt] = useState(() => toLocalInput(Date.now()));
  const [informationEffects, setInformationEffects] = useState('');
  const [physicalEffects, setPhysicalEffects] = useState('');
  const [cost, setCost] = useState('');
  const [downtimeDays, setDowntimeDays] = useState('');
  const [downtimeKind, setDowntimeKind] = useState<'simulated' | 'actual' | ''>('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const options = nextStatuses(intervention.status);
  if (options.length === 0) {
    return <span className="text-xs text-zinc-400">terminal state</span>;
  }

  const fieldClass =
    'mt-1 w-full rounded-md border border-zinc-300 px-2 py-1.5 text-sm focus:border-zinc-500 focus:outline-none';

  const submit = async () => {
    setError(null);
    const timestamp = new Date(at).getTime();
    if (!Number.isFinite(timestamp) || timestamp <= 0) {
      setError('Enter a valid timestamp.');
      return;
    }
    setBusy(true);
    try {
      await transition({
        interventionId: intervention._id,
        status: target as 'scheduled' | 'in_progress' | 'completed' | 'cancelled' | 'failed',
        at: timestamp,
        informationEffects: informationEffects.trim() || undefined,
        physicalEffects:
          target === 'completed' && intervention.type === 'Maintenance'
            ? physicalEffects.trim() || undefined
            : undefined,
        cost: cost.trim() !== '' ? Number(cost) : undefined,
        downtimeDays: downtimeDays.trim() !== '' ? Number(downtimeDays) : undefined,
        downtimeKind: downtimeKind === '' ? undefined : downtimeKind,
      });
      setTarget(null);
      setInformationEffects('');
      setPhysicalEffects('');
      setCost('');
      setDowntimeDays('');
      setDowntimeKind('');
      onTransitioned?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transition failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {options.map((status) => (
        <button
          key={status}
          type="button"
          onClick={() => {
            setTarget(target === status ? null : status);
            setError(null);
          }}
          className="rounded-md border border-zinc-300 px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
        >
          {status === 'in_progress'
            ? 'Start'
            : status === 'completed'
              ? 'Complete'
              : status === 'cancelled'
                ? 'Cancel'
                : status === 'failed'
                  ? 'Fail'
                  : 'Schedule'}
        </button>
      ))}
      {target && (
        <div className="w-full rounded-md border border-zinc-200 bg-zinc-50 p-3">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            Move to {target.replace('_', ' ')}
          </p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <label className="text-xs text-zinc-700">
              At
              <input
                type="datetime-local"
                className={fieldClass}
                value={at}
                onChange={(e) => setAt(e.target.value)}
              />
            </label>
            {target === 'completed' && intervention.type === 'Maintenance' && (
              <label className="text-xs text-zinc-700">
                Physical effects (required, AEG-ACC-027)
                <textarea
                  rows={2}
                  className={fieldClass}
                  value={physicalEffects}
                  onChange={(e) => setPhysicalEffects(e.target.value)}
                  placeholder="What physically changed on the asset?"
                />
              </label>
            )}
            {(target === 'completed' || target === 'cancelled' || target === 'failed') && (
              <>
                <label className="text-xs text-zinc-700">
                  Information effects
                  <textarea
                    rows={2}
                    className={fieldClass}
                    value={informationEffects}
                    onChange={(e) => setInformationEffects(e.target.value)}
                    placeholder="What did we learn or decide?"
                  />
                </label>
                <label className="text-xs text-zinc-700">
                  Cost (optional)
                  <input
                    type="number"
                    min={0}
                    className={fieldClass}
                    value={cost}
                    onChange={(e) => setCost(e.target.value)}
                  />
                </label>
                <label className="text-xs text-zinc-700">
                  Downtime days (optional)
                  <input
                    type="number"
                    min={0}
                    className={fieldClass}
                    value={downtimeDays}
                    onChange={(e) => setDowntimeDays(e.target.value)}
                  />
                </label>
                <label className="text-xs text-zinc-700">
                  Downtime kind (AEG-REQ-045)
                  <select
                    className={fieldClass}
                    value={downtimeKind}
                    onChange={(e) => setDowntimeKind(e.target.value as 'simulated' | 'actual' | '')}
                  >
                    <option value="">—</option>
                    <option value="simulated">simulated</option>
                    <option value="actual">actual</option>
                  </select>
                </label>
              </>
            )}
          </div>
          {error && <p className="mt-2 text-xs text-red-700">{error}</p>}
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={submit}
              disabled={busy}
              className="rounded-md bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
            >
              {busy ? 'Saving…' : 'Confirm transition'}
            </button>
            <button
              type="button"
              onClick={() => setTarget(null)}
              className="rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
