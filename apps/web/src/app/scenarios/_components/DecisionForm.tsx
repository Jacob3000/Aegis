'use client';

import { useState } from 'react';
import { useMutation } from 'convex/react';
import { api } from '../../../../convex/_generated/api';
import type { Id } from '../../../../convex/_generated/dataModel';
import { Card, CardTitle, EmptyNote, ErrorNote } from '@/components/ui';
import {
  actionLabel,
  HUMAN_ACTION_OPTIONS,
  type HumanActionView,
  type ScenarioAssessmentView,
} from '../_lib/scenario';

const CONFIDENCE_OPTIONS = ['High', 'Moderate', 'Low', 'Insufficient'] as const;

export default function DecisionForm({
  sessionId,
  canRecord,
  recommendation,
  disabledReason,
  onRecorded,
}: {
  sessionId: Id<'scenarioSessions'>;
  canRecord: boolean;
  recommendation?: ScenarioAssessmentView['recommendation'] | null;
  disabledReason?: string;
  onRecorded?: () => void;
}) {
  const recordDecision = useMutation(api.scenarioLab.recordSessionDecision);
  const applyAction = useMutation(api.scenarioLab.applySessionAction);

  const [action, setAction] = useState<HumanActionView>(
    recommendation?.action ?? 'continue-operating'
  );
  const [rationale, setRationale] = useState('');
  const [confidence, setConfidence] = useState<(typeof CONFIDENCE_OPTIONS)[number]>('Moderate');
  const [observations, setObservations] = useState('');
  const [constraints, setConstraints] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const disabled = !canRecord || busy || Boolean(disabledReason);

  const submit = async () => {
    setError(null);
    setSaved(false);
    const trimmed = rationale.trim();
    if (trimmed.length < 10 || trimmed.length > 2_000) {
      setError('Rationale must be between 10 and 2,000 characters.');
      return;
    }
    setBusy(true);
    try {
      const recorded = await recordDecision({
        sessionId,
        action,
        rationale: trimmed,
        decisionConfidence: confidence,
        additionalObservations: observations.trim() || undefined,
        constraints: constraints.trim()
          ? constraints
              .split('\n')
              .map((item) => item.trim())
              .filter(Boolean)
          : undefined,
        aegisRecommendation: recommendation ?? undefined,
      });
      await applyAction({
        sessionId,
        action,
        decisionId: recorded.decisionId,
        rationale: trimmed,
      });
      setSaved(true);
      setRationale('');
      setObservations('');
      setConstraints('');
      onRecorded?.();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not record the decision.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="border-cyan-400/30">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <CardTitle>Decision moment</CardTitle>
        {recommendation ? (
          <button
            type="button"
            onClick={() => setAction(recommendation.action)}
            className="rounded border border-cyan-400/40 bg-cyan-400/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-200 hover:bg-cyan-400/20"
          >
            Use Aegis: {actionLabel(recommendation.action)}
          </button>
        ) : null}
      </div>

      <p className="mt-3 text-sm leading-6 text-zinc-600">
        Record the human action and its reasoning. The Aegis assessment snapshot is stored with the
        decision and cannot be rewritten by the decision.
      </p>

      {disabledReason ? (
        <p className="mt-3 rounded border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-sm text-amber-200">
          {disabledReason}
        </p>
      ) : null}
      {!canRecord ? (
        <p className="mt-3">
          <EmptyNote>Your role cannot record Scenario Lab decisions.</EmptyNote>
        </p>
      ) : null}
      {error ? (
        <div className="mt-3">
          <ErrorNote message={error} />
        </div>
      ) : null}
      {saved ? (
        <p className="mt-3 rounded border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-sm text-emerald-200">
          Decision recorded. The action effect begins on the next simulated day.
        </p>
      ) : null}

      <div className="mt-4 grid gap-4 md:grid-cols-[14rem_minmax(0,1fr)]">
        <label className="font-mono text-[10px] uppercase tracking-wider text-zinc-600">
          Human action
          <select
            value={action}
            onChange={(event) => setAction(event.target.value as HumanActionView)}
            disabled={disabled}
            className="mt-1 w-full rounded border border-zinc-300 px-2 py-2 text-sm normal-case tracking-normal text-zinc-950 disabled:opacity-50"
          >
            {HUMAN_ACTION_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="font-mono text-[10px] uppercase tracking-wider text-zinc-600">
          Decision confidence
          <select
            value={confidence}
            onChange={(event) =>
              setConfidence(event.target.value as (typeof CONFIDENCE_OPTIONS)[number])
            }
            disabled={disabled}
            className="mt-1 w-full rounded border border-zinc-300 px-2 py-2 text-sm normal-case tracking-normal text-zinc-950 disabled:opacity-50"
          >
            {CONFIDENCE_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <label className="font-mono text-[10px] uppercase tracking-wider text-zinc-600">
          Rationale
          <textarea
            value={rationale}
            onChange={(event) => setRationale(event.target.value)}
            disabled={disabled}
            placeholder="What evidence, uncertainty, and trade-off informed this decision?"
            className="mt-1 min-h-28 w-full rounded border border-zinc-300 px-3 py-2 text-sm normal-case tracking-normal text-zinc-950 disabled:opacity-50"
          />
          <span className="mt-1 block font-mono text-[10px] normal-case tracking-normal text-zinc-500">
            {rationale.trim().length}/2,000 · minimum 10
          </span>
        </label>
        <div className="grid gap-4">
          <label className="font-mono text-[10px] uppercase tracking-wider text-zinc-600">
            Additional observations (optional)
            <textarea
              value={observations}
              onChange={(event) => setObservations(event.target.value)}
              disabled={disabled}
              className="mt-1 min-h-16 w-full rounded border border-zinc-300 px-3 py-2 text-sm normal-case tracking-normal text-zinc-950 disabled:opacity-50"
            />
          </label>
          <label className="font-mono text-[10px] uppercase tracking-wider text-zinc-600">
            Constraints (one per line, optional)
            <textarea
              value={constraints}
              onChange={(event) => setConstraints(event.target.value)}
              disabled={disabled}
              className="mt-1 min-h-12 w-full rounded border border-zinc-300 px-3 py-2 text-sm normal-case tracking-normal text-zinc-950 disabled:opacity-50"
            />
          </label>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-4">
        <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
          Action effects are simulated; no real actuation occurs.
        </p>
        <button
          type="button"
          disabled={disabled || rationale.trim().length < 10}
          onClick={submit}
          className="rounded border border-cyan-400/40 bg-cyan-400/10 px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-200 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? 'Recording…' : 'Record & apply decision'}
        </button>
      </div>
    </Card>
  );
}
