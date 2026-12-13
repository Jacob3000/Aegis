'use client';

import { useState } from 'react';
import { useAction, useMutation, useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import AppHeader from '@/components/AppHeader';
import DataBoundary from '@/components/DataBoundary';
import { Badge, Card, CardTitle, EmptyNote, ErrorNote, Loading } from '@/components/ui';

function ScenarioLab() {
  const organisations = useQuery(api.organizations.listMine);
  const organisation = organisations?.[0];
  const library = useQuery(api.scenarioLab.library, organisation ? { organisationId: organisation._id } : 'skip');
  const executions = useQuery(api.scenarioLab.list, organisation ? { organisationId: organisation._id } : 'skip');
  const access = useQuery(api.scenarioLab.access, organisation ? { organisationId: organisation._id } : 'skip');
  const run = useAction(api.scenarioLab.run);
  const recordDecision = useMutation(api.scenarioLab.recordDecision);
  const [running, setRunning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [configuredScenario, setConfiguredScenario] = useState<{ id: string; seed: string; duration: string } | null>(null);
  const [decisionExecutionId, setDecisionExecutionId] = useState<Id<'scenarioExecutions'> | null>(null);
  const [comparisonIds, setComparisonIds] = useState<Id<'scenarioExecutions'>[]>([]);
  const [posture, setPosture] = useState<'monitor' | 'inspect' | 'plan-intervention' | 'defer'>('monitor');
  const [rationale, setRationale] = useState('');
  const [savingDecision, setSavingDecision] = useState(false);
  const decisions = useQuery(
    api.scenarioLab.decisionsForExecution,
    decisionExecutionId ? { executionId: decisionExecutionId } : 'skip'
  );

  const start = async (scenarioId: string, seed?: number, durationDays?: number) => {
    if (!organisation) return;
    setError(null);
    setRunning(scenarioId);
    try {
      await run({ organisationId: organisation._id, scenarioId, seed, durationDays });
      setConfiguredScenario(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Scenario execution failed.');
    } finally {
      setRunning(null);
    }
  };

  const saveDecision = async () => {
    if (!decisionExecutionId) return;
    setError(null);
    setSavingDecision(true);
    try {
      await recordDecision({ executionId: decisionExecutionId, posture, rationale });
      setRationale('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not record human decision.');
    } finally {
      setSavingDecision(false);
    }
  };

  const toggleComparison = (executionId: Id<'scenarioExecutions'>) => {
    setComparisonIds((current) => {
      if (current.includes(executionId)) return current.filter((id) => id !== executionId);
      return current.length < 2 ? [...current, executionId] : [current[1], executionId];
    });
  };

  if (organisations === undefined || library === undefined || executions === undefined || access === undefined) {
    return <Loading label="Loading Scenario Lab…" />;
  }
  if (!organisation) return <Card><EmptyNote>No organisation available — create one first.</EmptyNote></Card>;
  const comparedExecutions = executions.filter((execution) => comparisonIds.includes(execution._id));

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="aegis-label">Research environment</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">Scenario Lab</h1>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-zinc-600">
            Run deterministic, isolated simulations against a frozen scenario configuration. Results are
            recorded with provenance and never affect live operational data.
          </p>
        </div>
        <Badge tone="purple">Simulation only</Badge>
      </header>

      {error ? <ErrorNote message={error} /> : null}

      <section>
        <div className="mb-3 flex items-center justify-between">
          <CardTitle>Scenario library</CardTitle>
          <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">{library.length} seeded cases</span>
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          {library.map((scenario) => (
            <Card key={scenario.scenarioId} className="flex min-h-52 flex-col border-zinc-200/80">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-cyan-700">{scenario.scenarioId}</p>
                  <h2 className="mt-2 text-base font-semibold text-zinc-950">{scenario.name}</h2>
                </div>
                <Badge tone="blue">Ready</Badge>
              </div>
              <p className="mt-3 flex-1 text-sm leading-6 text-zinc-600">{scenario.description}</p>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-3">
                <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                  {scenario.type} · seed {scenario.seed} · {scenario.durationDays} days
                </p>
                <button type="button" disabled={running !== null || !access.canRun} onClick={() => setConfiguredScenario({ id: scenario.scenarioId, seed: String(scenario.seed), duration: String(scenario.durationDays) })} className="rounded border border-cyan-400/40 bg-cyan-400/10 px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-800 transition-colors hover:bg-cyan-400/20 disabled:cursor-wait disabled:opacity-60">
                  {running === scenario.scenarioId ? 'Executing…' : access.canRun ? 'Configure & run' : 'Run restricted'}
                </button>
              </div>
              {configuredScenario?.id === scenario.scenarioId ? (
                <div className="mt-4 grid gap-3 border-t border-zinc-200 pt-4 sm:grid-cols-3">
                  <label className="font-mono text-[10px] uppercase tracking-wider text-zinc-600">Seed<input value={configuredScenario.seed} onChange={(event) => setConfiguredScenario({ ...configuredScenario, seed: event.target.value })} inputMode="numeric" className="mt-1 w-full rounded border border-zinc-300 bg-white px-2 py-1.5 text-sm normal-case tracking-normal text-zinc-950" /></label>
                  <label className="font-mono text-[10px] uppercase tracking-wider text-zinc-600">Days<input value={configuredScenario.duration} onChange={(event) => setConfiguredScenario({ ...configuredScenario, duration: event.target.value })} inputMode="numeric" className="mt-1 w-full rounded border border-zinc-300 bg-white px-2 py-1.5 text-sm normal-case tracking-normal text-zinc-950" /></label>
                  <div className="flex items-end gap-2"><button type="button" onClick={() => start(scenario.scenarioId, Number(configuredScenario.seed), Number(configuredScenario.duration))} className="rounded border border-cyan-400/40 bg-cyan-400/10 px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-800">Run snapshot</button><button type="button" onClick={() => setConfiguredScenario(null)} className="px-2 py-2 text-xs text-zinc-600">Cancel</button></div>
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <CardTitle>Execution record</CardTitle>
          <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">Immutable provenance</span>
        </div>
        <Card className="p-0">
          {executions.length === 0 ? (
            <div className="p-5"><EmptyNote>No executions recorded yet. Run a library scenario to create the first trace.</EmptyNote></div>
          ) : (
            <div className="divide-y divide-zinc-200">
              {executions.map((execution) => (
                <div key={execution._id} className="grid gap-3 p-4 md:grid-cols-[minmax(0,1fr)_auto_auto_auto] md:items-center">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-zinc-950">{execution.scenarioName}</p>
                    <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                      {execution.scenarioId} · seed {execution.seed} · {execution.configurationHash}
                    </p>
                  </div>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-600">
                    {execution.result?.assessment?.posture ?? execution.result?.finalEstimatedCondition ?? execution.error ?? 'No result'}
                  </p>
                  <label className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-zinc-600"><input type="checkbox" checked={comparisonIds.includes(execution._id)} onChange={() => toggleComparison(execution._id)} /> Compare</label>
                  {execution.status === 'completed' && access.canRecordDecision ? <button type="button" onClick={() => { setDecisionExecutionId(execution._id); setRationale(''); }} className="font-mono text-[10px] uppercase tracking-wider text-cyan-800 hover:text-cyan-600">Decision / debrief</button> : null}
                  <Badge tone={execution.status === 'completed' ? 'green' : 'red'}>{execution.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </section>

      {comparedExecutions.length > 0 ? (
        <Card className="border-violet-300/50">
          <div className="flex items-center justify-between gap-3"><CardTitle>Execution comparison</CardTitle><button type="button" onClick={() => setComparisonIds([])} className="text-xs text-zinc-600">Clear</button></div>
          <p className="mt-3 text-sm text-zinc-600">Compare up to two persisted traces. Matching configuration hashes indicate equivalent configuration inputs; differing hashes are intentional separate scenarios, not a ranking.</p>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {comparedExecutions.map((execution) => (
              <div key={execution._id} className="border border-zinc-200 bg-white/50 p-4">
                <p className="text-sm font-semibold text-zinc-950">{execution.scenarioName}</p>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-sm"><div><dt className="aegis-label">Seed</dt><dd className="mt-1 font-mono text-zinc-800">{execution.seed}</dd></div><div><dt className="aegis-label">Duration</dt><dd className="mt-1 font-mono text-zinc-800">{execution.durationDays} days</dd></div><div><dt className="aegis-label">Condition</dt><dd className="mt-1 text-zinc-800">{execution.result?.finalEstimatedCondition ?? 'Unavailable'}</dd></div><div><dt className="aegis-label">Assessment</dt><dd className="mt-1 capitalize text-cyan-800">{execution.result?.assessment?.posture ?? 'Unavailable'}</dd></div></dl>
                <p className="mt-4 break-all border-t border-zinc-200 pt-3 font-mono text-[10px] uppercase tracking-wider text-zinc-500">Config hash {execution.configurationHash}</p>
              </div>
            ))}
          </div>
          {comparedExecutions.length === 1 ? <p className="mt-3 text-xs text-zinc-500">Select one more execution to complete the comparison.</p> : null}
        </Card>
      ) : null}

      {executions.length > 0 ? (
        <Card className="border-zinc-200/80">
          <CardTitle>Latest simulation assessment</CardTitle>
          {executions[0].status === 'completed' ? (
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              <div><p className="aegis-label">Condition estimate</p><p className="mt-2 text-lg font-semibold text-zinc-950">{executions[0].result?.finalEstimatedCondition}</p></div>
              <div><p className="aegis-label">Estimated degradation</p><p className="mt-2 text-lg font-semibold text-zinc-950">{typeof executions[0].result?.finalEstimatedDegradation === 'number' ? `${Math.round(executions[0].result.finalEstimatedDegradation * 100)}%` : 'Not available'}</p></div>
              <div><p className="aegis-label">Assessment posture</p><p className="mt-2 text-lg font-semibold capitalize text-cyan-800">{executions[0].result?.assessment?.posture ?? 'Monitor'}</p><p className="mt-1 text-sm text-zinc-600">{executions[0].result?.assessment?.rationale}</p></div>
            </div>
          ) : <EmptyNote>The latest execution did not complete. Review its recorded error before starting another run.</EmptyNote>}
          <p className="mt-4 border-t border-zinc-200 pt-3 font-mono text-[10px] uppercase tracking-wider text-zinc-500">Assessment is derived from simulated evidence only; it is not a live operational recommendation.</p>
        </Card>
      ) : null}

      {executions[0]?.status === 'completed' && Array.isArray(executions[0].result?.timeline) ? (
        <Card>
          <div className="flex items-center justify-between gap-3"><CardTitle>Estimator signal trace</CardTitle><span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">Evidence-derived, simulated</span></div>
          <p className="mt-3 text-sm text-zinc-600">Latest estimator states from this execution. This timeline intentionally excludes simulator ground truth.</p>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {executions[0].result.timeline.slice(-12).map((point: { day: number; estimatedCondition: string; estimatedDegradation: number | null; confidence: string; evidenceCount: number }) => (
              <div key={point.day} className="border border-zinc-200 bg-white/50 p-3"><p className="font-mono text-[10px] uppercase tracking-wider text-cyan-800">Day {point.day}</p><p className="mt-2 text-sm font-medium text-zinc-900">{point.estimatedCondition}</p><p className="mt-1 font-mono text-[10px] text-zinc-600">{point.estimatedDegradation === null ? 'Unknown' : `${Math.round(point.estimatedDegradation * 100)}%`} · {point.confidence}</p><p className="mt-1 font-mono text-[10px] text-zinc-500">{point.evidenceCount} signals</p></div>
            ))}
          </div>
        </Card>
      ) : null}

      {decisionExecutionId ? (
        <Card className="border-cyan-400/30">
          <div className="flex items-center justify-between gap-3"><CardTitle>Human decision capture</CardTitle><button type="button" onClick={() => setDecisionExecutionId(null)} className="text-xs text-zinc-600">Close</button></div>
          <p className="mt-3 text-sm text-zinc-600">This is an additive training/debrief record. It cannot modify the simulation, its evidence, or its configuration snapshot.</p>
          <div className="mt-4 grid gap-4 md:grid-cols-[12rem_minmax(0,1fr)]">
            <label className="font-mono text-[10px] uppercase tracking-wider text-zinc-600">Action posture<select value={posture} onChange={(event) => setPosture(event.target.value as typeof posture)} className="mt-1 w-full rounded border border-zinc-300 bg-white px-2 py-2 text-sm normal-case tracking-normal text-zinc-950"><option value="monitor">Monitor</option><option value="inspect">Inspect</option><option value="plan-intervention">Plan intervention</option><option value="defer">Defer</option></select></label>
            <label className="font-mono text-[10px] uppercase tracking-wider text-zinc-600">Rationale<textarea value={rationale} onChange={(event) => setRationale(event.target.value)} placeholder="What evidence, uncertainty, and trade-off informed this decision?" className="mt-1 min-h-24 w-full rounded border border-zinc-300 bg-white px-3 py-2 text-sm normal-case tracking-normal text-zinc-950" /></label>
          </div>
          <div className="mt-4 flex items-center justify-between gap-3"><p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">{decisions === undefined ? 'Loading decision trace…' : `${decisions.length} recorded decision${decisions.length === 1 ? '' : 's'}`}</p><button type="button" disabled={savingDecision || rationale.trim().length < 10 || !access.canRecordDecision} onClick={saveDecision} className="rounded border border-cyan-400/40 bg-cyan-400/10 px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-800 disabled:opacity-50">{savingDecision ? 'Recording…' : 'Record decision'}</button></div>
          {decisions && decisions.length > 0 ? <div className="mt-4 divide-y divide-zinc-200 border-t border-zinc-200">{decisions.map((decision) => <div key={decision._id} className="py-3"><p className="font-mono text-[10px] uppercase tracking-wider text-cyan-800">{decision.posture}</p><p className="mt-1 text-sm text-zinc-700">{decision.rationale}</p></div>)}</div> : null}
        </Card>
      ) : null}
    </div>
  );
}

export default function ScenarioLabPage() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <DataBoundary><ScenarioLab /></DataBoundary>
      </main>
    </>
  );
}
