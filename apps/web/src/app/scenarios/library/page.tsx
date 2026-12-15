'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../../../convex/_generated/api';
import { Badge, Card, CardTitle, EmptyNote, ErrorNote, Loading } from '@/components/ui';

export default function ScenarioLibraryPage() {
  const router = useRouter();
  const organisations = useQuery(api.organizations.listMine);
  const organisation = organisations?.[0];
  const library = useQuery(
    api.scenarioLab.library,
    organisation ? { organisationId: organisation._id } : 'skip'
  );
  const access = useQuery(
    api.scenarioLab.access,
    organisation ? { organisationId: organisation._id } : 'skip'
  );
  const startSession = useMutation(api.scenarioLab.startSession);

  const [selected, setSelected] = useState<{
    id: string;
    seed: string;
    duration: string;
  } | null>(null);
  const [starting, setStarting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (organisations === undefined || library === undefined || access === undefined) {
    return <Loading label="Loading scenario library…" />;
  }
  if (!organisation) {
    return (
      <Card>
        <EmptyNote>No organisation available — create one first.</EmptyNote>
      </Card>
    );
  }

  const begin = async (scenarioId: string) => {
    if (!selected || selected.id !== scenarioId) return;
    const seed = Number(selected.seed);
    const durationDays = Number(selected.duration);
    if (!Number.isInteger(seed) || !Number.isInteger(durationDays) || durationDays < 1 || durationDays > 120) {
      setError('Seed must be an integer and duration must be an integer from 1 to 120 days.');
      return;
    }
    setError(null);
    setStarting(scenarioId);
    try {
      const scenario = library.find((entry) => entry.scenarioId === scenarioId);
      const sessionId = await startSession({
        organisationId: organisation._id,
        scenarioId,
        scenarioVersion: scenario?.scenarioVersion,
        seed,
        durationDays,
      });
      router.push(`/scenarios/sessions/${sessionId}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not start scenario session.');
    } finally {
      setStarting(null);
    }
  };

  return (
    <div className="space-y-6">
      {error ? <ErrorNote message={error} /> : null}

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-zinc-950">Scenario library</h2>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-zinc-600">
            Each scenario is a frozen configuration. Starting a session creates a steppable,
            replayable trace with its own action and decision log.
          </p>
        </div>
        <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
          {library.length} available definitions
        </span>
      </div>

      {!access.canRun ? (
        <Card className="border-amber-400/30">
          <p className="text-sm text-amber-200">
            Your {access.role} role can review Scenario Lab sessions but cannot start simulations.
          </p>
        </Card>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-2">
        {library.map((scenario) => {
          const isSelected = selected?.id === scenario.scenarioId;
          return (
            <Card key={scenario.scenarioId} className="flex min-h-56 flex-col border-zinc-200/80">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-cyan-700">
                    {scenario.scenarioId}
                  </p>
                  <h3 className="mt-2 text-base font-semibold text-zinc-950">{scenario.name}</h3>
                </div>
                <div className="flex items-center gap-2">
                  {scenario.source === 'authored' ? <Badge tone="purple">Authored</Badge> : null}
                  <Badge tone="blue">Ready</Badge>
                </div>
              </div>
              <p className="mt-3 flex-1 text-sm leading-6 text-zinc-600">{scenario.description}</p>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-3">
                <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                  {scenario.type} · {scenario.scenarioVersion} · seed {scenario.seed} ·{' '}
                  {scenario.durationDays} days
                </p>
                <button
                  type="button"
                  disabled={!access.canRun || starting !== null}
                  onClick={() =>
                    setSelected({
                      id: scenario.scenarioId,
                      seed: String(scenario.seed),
                      duration: String(scenario.durationDays),
                    })
                  }
                  className="rounded border border-cyan-400/40 bg-cyan-400/10 px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-200 transition-colors hover:bg-cyan-400/20 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {starting === scenario.scenarioId ? 'Starting…' : access.canRun ? 'Configure session' : 'Run restricted'}
                </button>
              </div>

              {isSelected ? (
                <div className="mt-4 grid gap-3 border-t border-zinc-200 pt-4 sm:grid-cols-[1fr_1fr_auto]">
                  <label className="font-mono text-[10px] uppercase tracking-wider text-zinc-600">
                    Seed
                    <input
                      value={selected.seed}
                      onChange={(event) => setSelected({ ...selected, seed: event.target.value })}
                      inputMode="numeric"
                      className="mt-1 w-full rounded border border-zinc-300 px-2 py-1.5 text-sm normal-case tracking-normal text-zinc-950"
                    />
                  </label>
                  <label className="font-mono text-[10px] uppercase tracking-wider text-zinc-600">
                    Days
                    <input
                      value={selected.duration}
                      onChange={(event) => setSelected({ ...selected, duration: event.target.value })}
                      inputMode="numeric"
                      className="mt-1 w-full rounded border border-zinc-300 px-2 py-1.5 text-sm normal-case tracking-normal text-zinc-950"
                    />
                  </label>
                  <div className="flex items-end gap-2">
                    <button
                      type="button"
                      disabled={starting !== null}
                      onClick={() => begin(scenario.scenarioId)}
                      className="rounded border border-cyan-400/40 bg-cyan-400/10 px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-200 disabled:opacity-50"
                    >
                      Start session
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelected(null)}
                      className="px-2 py-2 text-xs text-zinc-500 hover:text-zinc-800"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : null}
            </Card>
          );
        })}
      </div>

      <Card>
        <CardTitle>What changes after starting</CardTitle>
        <ul className="mt-4 grid gap-3 text-sm leading-6 text-zinc-600 md:grid-cols-3">
          <li className="border-l border-cyan-400/40 pl-3">
            <span className="font-medium text-zinc-800">Evidence first.</span> Each step adds simulated
            sensor evidence before estimation and prediction.
          </li>
          <li className="border-l border-cyan-400/40 pl-3">
            <span className="font-medium text-zinc-800">Decisions are additive.</span> Human selections
            and actions are recorded without rewriting the Aegis assessment snapshot.
          </li>
          <li className="border-l border-cyan-400/40 pl-3">
            <span className="font-medium text-zinc-800">Outcomes are evaluated separately.</span>{' '}
            Evaluation-only ground truth stays behind runner-role access.
          </li>
        </ul>
      </Card>
    </div>
  );
}
