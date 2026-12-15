'use client';

import { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../../../../convex/_generated/api';
import type { Id } from '../../../../../convex/_generated/dataModel';
import { Badge, Card, CardTitle, EmptyNote, ErrorNote, Loading } from '@/components/ui';
import AssessmentPanel from '../../_components/AssessmentPanel';
import DecisionForm from '../../_components/DecisionForm';
import SessionTimeline from '../../_components/SessionTimeline';
import {
  actionLabel,
  assessmentTimeline,
  evaluationMetrics,
  formatDay,
  formatNumber,
  formatPercent,
  isActiveStatus,
  postureTone,
  statusTone,
  type EvaluationMetricsView,
  type ScenarioAssessmentView,
  type ScenarioSessionStatus,
  type SessionResultView,
} from '../../_lib/scenario';

type Phase = 'simulation' | 'decision' | 'outcome';

const PHASES: Array<{ value: Phase; label: string }> = [
  { value: 'simulation', label: 'Simulation' },
  { value: 'decision', label: 'Decision moment' },
  { value: 'outcome', label: 'Outcome' },
];

function SessionDetail() {
  const params = useParams<{ sessionId: string }>();
  const sessionId = params.sessionId as Id<'scenarioSessions'>;

  const organisations = useQuery(api.organizations.listMine);
  const organisation = organisations?.[0];
  const detail = useQuery(api.scenarioLab.sessionDetail, { sessionId });
  const access = useQuery(
    api.scenarioLab.access,
    organisation ? { organisationId: organisation._id } : 'skip'
  );
  const evaluation = useQuery(
    api.scenarioLab.sessionEvaluation,
    access?.canRun ? { sessionId } : 'skip'
  );

  const advance = useMutation(api.scenarioLab.advanceSession);
  const pause = useMutation(api.scenarioLab.pauseSession);
  const resume = useMutation(api.scenarioLab.resumeSession);
  const cancel = useMutation(api.scenarioLab.cancelSession);
  const evaluate = useMutation(api.scenarioLab.evaluateSession);
  const applyAction = useMutation(api.scenarioLab.applySessionAction);

  const [manualPhase, setManualPhase] = useState<Phase | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const session = detail?.session;
  const status = session?.status as ScenarioSessionStatus | undefined;
  const autoPhase: Phase =
    status === 'awaiting_decision' ? 'decision' : status === 'completed' ? 'outcome' : 'simulation';
  const phase = manualPhase ?? autoPhase;

  const timeline = useMemo(
    () => (detail ? assessmentTimeline(detail.assessments) : []),
    [detail]
  );
  const assessment = (detail?.latestAssessment ?? null) as ScenarioAssessmentView | null;
  const result = (session?.result ?? null) as SessionResultView | null;
  const metrics: EvaluationMetricsView | null = evaluationMetrics(evaluation?.payload);
  const decisions = detail?.decisions ?? [];
  const actions = detail?.actions ?? [];
  const events = detail?.events ?? [];
  const pendingDecision =
    status === 'awaiting_decision' && decisions.length > 0
      ? decisions[decisions.length - 1]
      : null;

  if (organisations === undefined || detail === undefined || access === undefined) {
    return <Loading label="Loading simulation session…" />;
  }
  if (!organisation) {
    return (
      <Card>
        <EmptyNote>No organisation available — create one first.</EmptyNote>
      </Card>
    );
  }
  if (!session) {
    return (
      <Card>
        <EmptyNote>Scenario session not found.</EmptyNote>
      </Card>
    );
  }

  const runMutation = async (key: string, operation: () => Promise<unknown>) => {
    setError(null);
    setBusy(key);
    try {
      await operation();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Scenario operation failed.');
    } finally {
      setBusy(null);
    }
  };

  const applyPending = async () => {
    if (!pendingDecision) return;
    await runMutation('apply', () =>
      applyAction({
        sessionId,
        action: pendingDecision.action,
        decisionId: pendingDecision._id,
        rationale: pendingDecision.rationale,
      })
    );
    setManualPhase('simulation');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <Link
            href="/scenarios/sessions"
            className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 hover:text-cyan-300"
          >
            ← Session history
          </Link>
          <h2 className="mt-2 truncate text-xl font-semibold tracking-tight text-zinc-950">
            {session.scenarioName}
          </h2>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
            {session.scenarioId} · {session.scenarioVersion} · seed {session.seed} ·{' '}
            {session.durationDays} days
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={statusTone(session.status)}>{session.status.replace('_', ' ')}</Badge>
          {assessment ? (
            <Badge tone={postureTone(assessment.actionPosture)}>
              {assessment.actionPosture}
            </Badge>
          ) : null}
          <Badge tone="purple">Simulation only</Badge>
        </div>
      </div>

      {error ? <ErrorNote message={error} /> : null}

      <Card className="border-zinc-200/80">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Session controls</CardTitle>
            <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
              {formatDay(session.currentDay)} of {session.durationDays} · version {session.sessionVersion}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {status === 'running' ? (
              <button
                type="button"
                disabled={busy !== null}
                onClick={() =>
                  runMutation('advance', () =>
                    advance({ sessionId, expectedVersion: session.sessionVersion })
                  )
                }
                className="rounded border border-cyan-400/40 bg-cyan-400/10 px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-200 disabled:opacity-50"
              >
                {busy === 'advance' ? 'Advancing…' : 'Advance 1 day'}
              </button>
            ) : null}
            {status === 'running' ? (
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => runMutation('pause', () => pause({ sessionId }))}
                className="rounded border border-zinc-300 px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-700 disabled:opacity-50"
              >
                Pause
              </button>
            ) : null}
            {status === 'paused' ? (
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => runMutation('resume', () => resume({ sessionId }))}
                className="rounded border border-cyan-400/40 bg-cyan-400/10 px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-200 disabled:opacity-50"
              >
                Resume
              </button>
            ) : null}
            {status && isActiveStatus(status) ? (
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => runMutation('cancel', () => cancel({ sessionId }))}
                className="rounded border border-red-400/40 px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-red-300 disabled:opacity-50"
              >
                Cancel
              </button>
            ) : null}
            {access.canRun && session.currentDay > 0 ? (
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => runMutation('evaluate', () => evaluate({ sessionId }))}
                className="rounded border border-violet-400/40 bg-violet-400/10 px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-violet-200 disabled:opacity-50"
              >
                {busy === 'evaluate' ? 'Evaluating…' : 'Evaluate session'}
              </button>
            ) : null}
          </div>
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-zinc-200">
          <div
            className="h-full bg-cyan-400/70 transition-all"
            style={{
              width: `${Math.min(100, Math.max(0, (session.currentDay / session.durationDays) * 100))}%`,
            }}
          />
        </div>
      </Card>

      <div className="flex flex-wrap gap-1" role="group" aria-label="Session phases">
        {PHASES.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={phase === option.value}
            onClick={() => setManualPhase(option.value)}
            className={`rounded border px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${
              phase === option.value
                ? 'border-cyan-400/50 bg-cyan-400/10 text-cyan-200'
                : 'border-zinc-300 text-zinc-600 hover:border-zinc-500'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {phase === 'simulation' ? (
        <>
          <AssessmentPanel assessment={assessment} />
          <SessionTimeline points={timeline} />

          <div className="grid gap-4 xl:grid-cols-2">
            <Card>
              <div className="flex items-center justify-between gap-3">
                <CardTitle>Action log</CardTitle>
                <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                  {actions.length} recorded
                </span>
              </div>
              {actions.length === 0 ? (
                <div className="mt-4">
                  <EmptyNote>No simulated actions applied yet.</EmptyNote>
                </div>
              ) : (
                <div className="mt-4 divide-y divide-zinc-200 border-t border-zinc-200">
                  {actions.map((action) => (
                    <div key={action._id} className="py-3">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-medium text-zinc-900">
                          {actionLabel(action.action)}
                        </p>
                        <span className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
                          {formatDay(action.applyAtDay)}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                        Effect: {String(action.effect)}
                        {action.rationale ? ` · ${action.rationale}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card>
              <div className="flex items-center justify-between gap-3">
                <CardTitle>Decision log</CardTitle>
                <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                  {decisions.length} recorded
                </span>
              </div>
              {decisions.length === 0 ? (
                <div className="mt-4">
                  <EmptyNote>No human decisions recorded yet.</EmptyNote>
                </div>
              ) : (
                <div className="mt-4 divide-y divide-zinc-200 border-t border-zinc-200">
                  {decisions.map((decision) => (
                    <div key={decision._id} className="py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-medium text-zinc-900">
                          {actionLabel(decision.action)}
                        </p>
                        <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                          {formatDay(decision.simulationDay)}
                          {decision.agreesWithAegis === true ? ' · agrees' : ''}
                          {decision.agreesWithAegis === false ? ' · diverges' : ''}
                        </span>
                      </div>
                      <p className="mt-1 text-sm leading-6 text-zinc-600">{decision.rationale}</p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <Card>
            <div className="flex items-center justify-between gap-3">
              <CardTitle>Lifecycle trace</CardTitle>
              <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                {events.length} events
              </span>
            </div>
            {events.length === 0 ? (
              <div className="mt-4">
                <EmptyNote>No lifecycle events recorded.</EmptyNote>
              </div>
            ) : (
              <ol className="mt-4 space-y-2 border-l border-zinc-200 pl-4">
                {events.slice(-12).map((event) => (
                  <li key={event._id} className="relative">
                    <span className="absolute -left-[1.32rem] top-1.5 h-1.5 w-1.5 rounded-full bg-cyan-400/70" />
                    <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                      {formatDay(event.day)} · {event.type}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </>
      ) : null}

      {phase === 'decision' ? (
        <>
          {pendingDecision ? (
            <Card className="border-amber-400/30">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <CardTitle>Decision awaiting application</CardTitle>
                <Badge tone="amber">Awaiting action</Badge>
              </div>
              <p className="mt-3 text-base font-semibold text-zinc-950">
                {actionLabel(pendingDecision.action)}
              </p>
              <p className="mt-2 text-sm leading-6 text-zinc-600">{pendingDecision.rationale}</p>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-3">
                <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                  {formatDay(pendingDecision.simulationDay)} · applies next simulated day
                </p>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={applyPending}
                  className="rounded border border-amber-400/40 bg-amber-400/10 px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-200 disabled:opacity-50"
                >
                  {busy === 'apply' ? 'Applying…' : 'Apply recorded action'}
                </button>
              </div>
            </Card>
          ) : (
            <DecisionForm
              sessionId={sessionId}
              canRecord={access.canRecordDecision}
              recommendation={assessment?.recommendation ?? null}
              disabledReason={
                status && isActiveStatus(status)
                  ? undefined
                  : 'This session is no longer accepting decisions.'
              }
              onRecorded={() => setManualPhase('simulation')}
            />
          )}

          <Card>
            <CardTitle>Decision context</CardTitle>
            <p className="mt-3 text-sm leading-6 text-zinc-600">
              {assessment
                ? `Aegis posture is ${assessment.actionPosture} with ${assessment.confidence.toLowerCase()} confidence. ${assessment.postureRationale}`
                : 'No Aegis assessment is available for this session day yet.'}
            </p>
          </Card>
        </>
      ) : null}

      {phase === 'outcome' ? (
        <>
          {status !== 'completed' ? (
            <Card>
              <CardTitle>Outcome</CardTitle>
              <div className="mt-4">
                <EmptyNote>
                  Complete the simulation to unlock the final estimated outcome, evaluation metrics
                  and comparison workflow.
                </EmptyNote>
              </div>
            </Card>
          ) : (
            <>
              <Card>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <CardTitle>Final estimated outcome</CardTitle>
                  <Badge tone="green">Completed</Badge>
                </div>
                <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="border border-zinc-200 bg-white/40 p-3">
                    <p className="aegis-label">Condition</p>
                    <p className="mt-2 text-lg font-semibold text-zinc-950">
                      {result?.finalEstimatedCondition ?? assessment?.estimatedCondition ?? 'Unknown'}
                    </p>
                  </div>
                  <div className="border border-zinc-200 bg-white/40 p-3">
                    <p className="aegis-label">Estimated degradation</p>
                    <p className="mt-2 text-lg font-semibold text-zinc-950">
                      {formatPercent(result?.finalEstimatedDegradation, 1)}
                    </p>
                  </div>
                  <div className="border border-zinc-200 bg-white/40 p-3">
                    <p className="aegis-label">Predictions</p>
                    <p className="mt-2 text-lg font-semibold text-zinc-950">
                      {result?.predictionCount ?? 0}
                    </p>
                  </div>
                  <div className="border border-zinc-200 bg-white/40 p-3">
                    <p className="aegis-label">Actions / decisions</p>
                    <p className="mt-2 text-lg font-semibold text-zinc-950">
                      {actions.length} / {decisions.length}
                    </p>
                  </div>
                </div>
                <p className="mt-4 border-t border-zinc-200 pt-3 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                  {result?.evidenceBoundary ?? 'Simulated evidence only.'}
                </p>
              </Card>

              <Card>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <CardTitle>Evaluation (evaluation-only)</CardTitle>
                  {access.canRun ? (
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => runMutation('evaluate', () => evaluate({ sessionId }))}
                      className="rounded border border-violet-400/40 bg-violet-400/10 px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-violet-200 disabled:opacity-50"
                    >
                      {busy === 'evaluate' ? 'Evaluating…' : metrics ? 'Re-evaluate' : 'Evaluate'}
                    </button>
                  ) : (
                    <Badge tone="zinc">Runner role required</Badge>
                  )}
                </div>

                {!access.canRun ? (
                  <div className="mt-4">
                    <EmptyNote>
                      Evaluation metrics compare estimates and predictions against simulator ground
                      truth and are restricted to runner/evaluator roles.
                    </EmptyNote>
                  </div>
                ) : !metrics ? (
                  <div className="mt-4">
                    <EmptyNote>
                      No evaluation recorded yet. Evaluate the session to compute state, prediction
                      and decision metrics.
                    </EmptyNote>
                  </div>
                ) : (
                  <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    <div className="border border-zinc-200 bg-white/40 p-3">
                      <p className="aegis-label">State MAE / bias</p>
                      <p className="mt-2 text-lg font-semibold text-zinc-950">
                        {formatNumber(metrics.state?.mae, 3)} / {formatNumber(metrics.state?.bias, 3)}
                      </p>
                      <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                        {metrics.state?.validSamples ?? 0} valid samples · classification{' '}
                        {formatPercent(metrics.state?.classificationAccuracy, 1)}
                      </p>
                    </div>
                    <div className="border border-zinc-200 bg-white/40 p-3">
                      <p className="aegis-label">Prediction MAE / coverage</p>
                      <p className="mt-2 text-lg font-semibold text-zinc-950">
                        {formatNumber(metrics.prediction?.overall?.mae, 3)} /{' '}
                        {formatPercent(metrics.prediction?.overall?.intervalCoverage, 1)}
                      </p>
                      <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                        {metrics.prediction?.overall?.validPredictions ?? 0} valid predictions
                      </p>
                    </div>
                    <div className="border border-zinc-200 bg-white/40 p-3">
                      <p className="aegis-label">Decision agreement</p>
                      <p className="mt-2 text-lg font-semibold text-zinc-950">
                        {metrics.decision?.agreementCount ?? 0} agree /{' '}
                        {metrics.decision?.divergenceCount ?? 0} diverge
                      </p>
                      <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                        {metrics.decision?.totalDecisions ?? 0} decisions ·{' '}
                        {metrics.decision?.insufficientFollowUpCount ?? 0} insufficient follow-up
                      </p>
                    </div>
                  </div>
                )}
                <p className="mt-4 border-t border-zinc-200 pt-3 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                  Evaluation payloads may contain simulator ground truth and are not part of the
                  operator assessment.
                </p>
              </Card>

              <div className="flex flex-wrap gap-3">
                <Link
                  href="/scenarios/compare"
                  className="rounded border border-cyan-400/40 bg-cyan-400/10 px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-200 hover:bg-cyan-400/20"
                >
                  Compare this session
                </Link>
                <Link
                  href="/scenarios/library"
                  className="rounded border border-zinc-300 px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-700 hover:border-zinc-500"
                >
                  Run another scenario
                </Link>
              </div>
            </>
          )}
        </>
      ) : null}
    </div>
  );
}

export default function ScenarioSessionPage() {
  return (
    <Suspense fallback={<Loading label="Loading simulation session…" />}>
      <SessionDetail />
    </Suspense>
  );
}
