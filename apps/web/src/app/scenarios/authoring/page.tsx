'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, usePaginatedQuery, useQuery } from 'convex/react';
import { api } from '../../../../convex/_generated/api';
import { Badge, Card, CardTitle, EmptyNote, ErrorNote, Loading } from '@/components/ui';

const AUTHORING_ROLES = new Set(['admin', 'engineer', 'researcher']);

const ACTION_OPTIONS = [
  'continue-operating',
  'inspect',
  'schedule-maintenance',
  'repair-component',
  'replace-component',
  'reduce-load',
  'shut-down',
  'escalate',
] as const;

const DEFAULT_ACTIONS = ['continue-operating', 'inspect', 'schedule-maintenance', 'reduce-load'];

const DEFAULT_NOISE = {
  vibration: 0.5,
  temperature: 2,
  speed: 15,
  load: 3,
  stress: 8,
  power: 20,
};

interface DraftForm {
  scenarioId: string;
  scenarioVersion: string;
  name: string;
  description: string;
  type: string;
  assetId: string;
  category: string;
  tags: string;
  durationDays: string;
  seed: string;
  decisionWindowDays: string;
  initialDegradation: string;
  baseLoad: string;
  k: string;
  p: string;
  degradationProfile: 'Gradual' | 'Accelerating' | 'Sudden';
  suddenDegradationDay: string;
  loadProfile: 'Stable' | 'High';
  dropoutProbability: string;
}

const EMPTY_FORM: DraftForm = {
  scenarioId: '',
  scenarioVersion: '1.0.0',
  name: '',
  description: '',
  type: 'Gradual Degradation',
  assetId: 'ast-sim-001',
  category: 'degradation',
  tags: '',
  durationDays: '30',
  seed: '1001',
  decisionWindowDays: '10',
  initialDegradation: '0.1',
  baseLoad: '75',
  k: '0.005',
  p: '1.5',
  degradationProfile: 'Gradual',
  suddenDegradationDay: '15',
  loadProfile: 'Stable',
  dropoutProbability: '0.01',
};

const inputClass =
  'mt-1 w-full rounded border border-zinc-300 px-2 py-1.5 text-sm normal-case tracking-normal text-zinc-950';

export default function ScenarioAuthoringPage() {
  const organisations = useQuery(api.organizations.listMine);
  const organisation = organisations?.[0];
  const {
    results: definitions,
    status: definitionsStatus,
    loadMore: loadMoreDefinitions,
  } = usePaginatedQuery(
    api.scenarioAuthoring.listDefinitionsPage,
    organisation ? { organisationId: organisation._id } : 'skip',
    { initialNumItems: 20 }
  );
  const access = useQuery(
    api.scenarioLab.access,
    organisation ? { organisationId: organisation._id } : 'skip'
  );
  const createDraft = useMutation(api.scenarioAuthoring.createDraft);
  const publish = useMutation(api.scenarioAuthoring.publish);
  const archive = useMutation(api.scenarioAuthoring.archive);

  const [form, setForm] = useState<DraftForm>(EMPTY_FORM);
  const [actions, setActions] = useState<string[]>(DEFAULT_ACTIONS);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  if (
    organisations === undefined ||
    definitionsStatus === 'LoadingFirstPage' ||
    access === undefined
  ) {
    return <Loading label="Loading scenario authoring…" />;
  }
  if (!organisation) {
    return (
      <Card>
        <EmptyNote>No organisation available — create one first.</EmptyNote>
      </Card>
    );
  }

  const canAuthor = AUTHORING_ROLES.has(access.role);

  const update = (key: keyof DraftForm, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const toggleAction = (action: string) => {
    setActions((current) =>
      current.includes(action) ? current.filter((entry) => entry !== action) : [...current, action]
    );
  };

  const run = async (key: string, operation: () => Promise<unknown>, success?: string) => {
    setError(null);
    setMessage(null);
    setBusy(key);
    try {
      await operation();
      if (success) setMessage(success);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Scenario authoring failed.');
    } finally {
      setBusy(null);
    }
  };

  const saveDraft = async () => {
    if (!canAuthor) return;
    const durationDays = Number(form.durationDays);
    const seed = Number(form.seed);
    const decisionWindowDays = Number(form.decisionWindowDays);
    const suddenDegradationDay = Number(form.suddenDegradationDay);
    await run(
      'create',
      () =>
        createDraft({
          organisationId: organisation._id,
          scenarioId: form.scenarioId.trim(),
          scenarioVersion: form.scenarioVersion.trim(),
          name: form.name.trim(),
          description: form.description.trim(),
          type: form.type.trim(),
          assetId: form.assetId.trim(),
          durationDays,
          seed,
          decisionWindowDays: form.decisionWindowDays ? decisionWindowDays : undefined,
          configuration: {
            scenarioId: form.scenarioId.trim(),
            runId: '',
            seed,
            initialDegradation: Number(form.initialDegradation),
            baseLoad: Number(form.baseLoad),
            k: Number(form.k),
            p: Number(form.p),
            noiseLevels: { ...DEFAULT_NOISE },
            degradationProfile: form.degradationProfile,
            suddenDegradationDay:
              form.degradationProfile === 'Sudden' ? suddenDegradationDay : undefined,
            loadProfile: form.loadProfile,
            sensorAvailability: {
              dropoutProbability: Number(form.dropoutProbability),
            },
            simulationDuration: durationDays,
          },
          supportedActions: actions,
          category: form.category.trim() || undefined,
          tags: form.tags
            .split(',')
            .map((tag) => tag.trim())
            .filter(Boolean),
        }),
      'Draft saved. Publish it when the configuration is ready to run.'
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-zinc-950">Scenario authoring</h2>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-zinc-600">
          Compose a scenario from supported simulator primitives. Drafts are editable; published
          versions are immutable, and publishing a new version archives the previous active one.
          New physical primitives still require an engine extension.
        </p>
      </div>

      {error ? <ErrorNote message={error} /> : null}
      {message ? (
        <div className="border border-emerald-400/30 bg-emerald-400/5 p-3 text-sm text-emerald-200">
          {message}
        </div>
      ) : null}

      {!canAuthor ? (
        <Card className="border-amber-400/30">
          <p className="text-sm text-amber-200">
            Your {access.role} role can review definitions but cannot create, publish or archive
            them.
          </p>
        </Card>
      ) : null}

      <Card>
        <CardTitle>New draft</CardTitle>
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <label className="aegis-label">
            Scenario id
            <input
              value={form.scenarioId}
              onChange={(event) => update('scenarioId', event.target.value)}
              placeholder="AUTHORED_BEARING_02"
              className={inputClass}
            />
          </label>
          <label className="aegis-label">
            Version
            <input
              value={form.scenarioVersion}
              onChange={(event) => update('scenarioVersion', event.target.value)}
              className={inputClass}
            />
          </label>
          <label className="aegis-label">
            Name
            <input
              value={form.name}
              onChange={(event) => update('name', event.target.value)}
              className={inputClass}
            />
          </label>
          <label className="aegis-label md:col-span-2">
            Description
            <textarea
              value={form.description}
              onChange={(event) => update('description', event.target.value)}
              rows={2}
              className={inputClass}
            />
          </label>
          <label className="aegis-label">
            Type
            <input
              value={form.type}
              onChange={(event) => update('type', event.target.value)}
              className={inputClass}
            />
          </label>
          <label className="aegis-label">
            Asset id
            <input
              value={form.assetId}
              onChange={(event) => update('assetId', event.target.value)}
              className={inputClass}
            />
          </label>
          <label className="aegis-label">
            Category
            <input
              value={form.category}
              onChange={(event) => update('category', event.target.value)}
              className={inputClass}
            />
          </label>
          <label className="aegis-label">
            Tags (comma separated)
            <input
              value={form.tags}
              onChange={(event) => update('tags', event.target.value)}
              className={inputClass}
            />
          </label>
          <label className="aegis-label">
            Duration (days)
            <input
              value={form.durationDays}
              onChange={(event) => update('durationDays', event.target.value)}
              inputMode="numeric"
              className={inputClass}
            />
          </label>
          <label className="aegis-label">
            Seed
            <input
              value={form.seed}
              onChange={(event) => update('seed', event.target.value)}
              inputMode="numeric"
              className={inputClass}
            />
          </label>
          <label className="aegis-label">
            Decision window (days)
            <input
              value={form.decisionWindowDays}
              onChange={(event) => update('decisionWindowDays', event.target.value)}
              inputMode="numeric"
              className={inputClass}
            />
          </label>
          <label className="aegis-label">
            Initial degradation
            <input
              value={form.initialDegradation}
              onChange={(event) => update('initialDegradation', event.target.value)}
              className={inputClass}
            />
          </label>
          <label className="aegis-label">
            Base load
            <input
              value={form.baseLoad}
              onChange={(event) => update('baseLoad', event.target.value)}
              className={inputClass}
            />
          </label>
          <label className="aegis-label">
            Degradation k
            <input
              value={form.k}
              onChange={(event) => update('k', event.target.value)}
              className={inputClass}
            />
          </label>
          <label className="aegis-label">
            Degradation p
            <input
              value={form.p}
              onChange={(event) => update('p', event.target.value)}
              className={inputClass}
            />
          </label>
          <label className="aegis-label">
            Degradation profile
            <select
              value={form.degradationProfile}
              onChange={(event) =>
                update('degradationProfile', event.target.value as DraftForm['degradationProfile'])
              }
              className={inputClass}
            >
              <option value="Gradual">Gradual</option>
              <option value="Accelerating">Accelerating</option>
              <option value="Sudden">Sudden</option>
            </select>
          </label>
          {form.degradationProfile === 'Sudden' ? (
            <label className="aegis-label">
              Sudden degradation day
              <input
                value={form.suddenDegradationDay}
                onChange={(event) => update('suddenDegradationDay', event.target.value)}
                inputMode="numeric"
                className={inputClass}
              />
            </label>
          ) : null}
          <label className="aegis-label">
            Load profile
            <select
              value={form.loadProfile}
              onChange={(event) =>
                update('loadProfile', event.target.value as DraftForm['loadProfile'])
              }
              className={inputClass}
            >
              <option value="Stable">Stable</option>
              <option value="High">High</option>
            </select>
          </label>
          <label className="aegis-label">
            Sensor dropout probability
            <input
              value={form.dropoutProbability}
              onChange={(event) => update('dropoutProbability', event.target.value)}
              className={inputClass}
            />
          </label>
        </div>

        <div className="mt-5 border-t border-zinc-200 pt-4">
          <p className="aegis-label">Supported actions</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {ACTION_OPTIONS.map((action) => {
              const checked = actions.includes(action);
              return (
                <label
                  key={action}
                  className={`cursor-pointer rounded border px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider ${
                    checked
                      ? 'border-cyan-400/50 bg-cyan-400/10 text-cyan-200'
                      : 'border-zinc-300 text-zinc-600'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleAction(action)}
                    className="mr-2 h-3 w-3 accent-cyan-400"
                  />
                  {action}
                </label>
              );
            })}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
            Actions marked `other` are never supported.
          </p>
          <button
            type="button"
            disabled={!canAuthor || busy !== null}
            onClick={saveDraft}
            className="rounded border border-cyan-400/40 bg-cyan-400/10 px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-200 disabled:opacity-50"
          >
            {busy === 'create' ? 'Saving…' : 'Save draft'}
          </button>
        </div>
      </Card>

      <Card>
        <div className="flex items-center justify-between gap-3">
          <CardTitle>Definitions</CardTitle>
          <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
            {definitions.length} versions
          </span>
        </div>
        {definitions.length === 0 ? (
          <div className="mt-4">
            <EmptyNote>No authored scenario definitions yet.</EmptyNote>
          </div>
        ) : (
          <div className="mt-4 divide-y divide-zinc-200 border-t border-zinc-200">
            {definitions.map((definition) => (
              <div
                key={definition._id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-zinc-950">{definition.name}</p>
                    <Badge
                      tone={
                        definition.status === 'published'
                          ? 'green'
                          : definition.status === 'draft'
                            ? 'amber'
                            : 'zinc'
                      }
                    >
                      {definition.status}
                    </Badge>
                  </div>
                  <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                    {definition.scenarioId}@{definition.scenarioVersion} ·{' '}
                    {definition.durationDays} days · seed {definition.seed} ·{' '}
                    {definition.supportedActions.length} actions
                  </p>
                  {definition.tags?.length ? (
                    <p className="mt-1 text-xs text-zinc-500">{definition.tags.join(' · ')}</p>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  {definition.status === 'draft' ? (
                    <button
                      type="button"
                      disabled={!canAuthor || busy !== null}
                      onClick={() =>
                        run(
                          `publish-${definition._id}`,
                          () => publish({ definitionId: definition._id }),
                          `Published ${definition.scenarioId}@${definition.scenarioVersion}.`
                        )
                      }
                      className="rounded border border-emerald-400/40 bg-emerald-400/10 px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-200 disabled:opacity-50"
                    >
                      {busy === `publish-${definition._id}` ? 'Publishing…' : 'Publish'}
                    </button>
                  ) : null}
                  {definition.status !== 'archived' ? (
                    <button
                      type="button"
                      disabled={!canAuthor || busy !== null}
                      onClick={() =>
                        run(
                          `archive-${definition._id}`,
                          () => archive({ definitionId: definition._id }),
                          `Archived ${definition.scenarioId}@${definition.scenarioVersion}.`
                        )
                      }
                      className="rounded border border-zinc-300 px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-700 disabled:opacity-50"
                    >
                      {busy === `archive-${definition._id}` ? 'Archiving…' : 'Archive'}
                    </button>
                  ) : null}
                  {definition.status === 'published' ? (
                    <Link
                      href="/scenarios/library"
                      className="rounded border border-cyan-400/40 px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-200"
                    >
                      Run in library
                    </Link>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
        {definitionsStatus === 'CanLoadMore' || definitionsStatus === 'LoadingMore' ? (
          <div className="mt-4 flex justify-center border-t border-zinc-200 pt-4">
            <button
              type="button"
              disabled={definitionsStatus === 'LoadingMore'}
              onClick={() => loadMoreDefinitions(20)}
              className="rounded border border-zinc-300 px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-700 hover:border-zinc-500 disabled:opacity-50"
            >
              {definitionsStatus === 'LoadingMore' ? 'Loading…' : 'Load more definitions'}
            </button>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
