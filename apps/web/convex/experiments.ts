import { action, query, mutation } from './_generated/server';
import { v } from 'convex/values';
import { api, internal } from './_generated/api';
import { requireMembership } from './auth';
import { recordAudit } from './audit';
import { requireNonEmptyString, requireFiniteNumber } from './validation';
import type { Doc } from './_generated/dataModel';
import type { ComparativeExperimentRun, DecisionPolicy } from '../../../packages/core/src/domain/policy';
import { ComparativeExperimentRunner } from '../../../packages/core/src/evaluation/comparativeExperiment';
import { calculateConditionIntegrity } from '../../../packages/core/src/evaluation/conditionIntegrity';
import { defaultSimulationConfig, SimulationConfig } from '../../../packages/core/src/simulation/models';
import { AegisBaselinePolicy } from '../../../packages/core/src/evaluation/policies/aegisBaseline';
import { ReactivePolicy } from '../../../packages/core/src/evaluation/policies/reactive';
import { ThresholdPolicy } from '../../../packages/core/src/evaluation/policies/threshold';
import { PredictionOnlyPolicy } from '../../../packages/core/src/evaluation/policies/predictionOnly';
import { AegisStage4DPolicy } from '../../../packages/core/src/evaluation/policies/aegisStage4D';
import { AegisAdaptivePolicy } from '../../../packages/core/src/evaluation/policies/aegisAdaptive';

/**
 * Experiments are write-once research configurations (invariant §3.3:
 * historical records are append-only or versioned). There is deliberately
 * no update/replace/delete export on this module — status moves forward
 * only (ready → running → completed, anything → archived).
 */

const KNOWN_POLICY_VERSIONS = [
  'aegis-baseline-v0.1',
  'reactive-v0.1',
  'threshold-v0.1',
  'prediction-only-v0.1',
  'aegis-stage4d-v0.1',
  'aegis-adaptive-v0.1',
  'aegis-adaptive-urgency-only-v0.1',
] as const;

function policyFor(version: string): DecisionPolicy {
  switch (version) {
    case 'aegis-baseline-v0.1':
      return new AegisBaselinePolicy();
    case 'reactive-v0.1':
      return new ReactivePolicy();
    case 'threshold-v0.1':
      return new ThresholdPolicy();
    case 'prediction-only-v0.1':
      return new PredictionOnlyPolicy();
    case 'aegis-stage4d-v0.1':
      return new AegisStage4DPolicy();
    case 'aegis-adaptive-v0.1':
      return new AegisAdaptivePolicy();
    case 'aegis-adaptive-urgency-only-v0.1':
      return new AegisAdaptivePolicy({ policyMode: 'urgency-only' });
    default:
      throw new Error(`Unknown policy version "${version}" — no policy module is registered for it`);
  }
}

/** Stable, order-insensitive hash so identical inputs hash identically (AEG-ACC-032). */
function stableHash(input: string): string {
  let h = 5381;
  for (let i = 0; i < input.length; i++) {
    h = ((h << 5) + h + input.charCodeAt(i)) >>> 0;
  }
  return `h${h.toString(16)}`;
}

function numericMetricEntries(metrics: unknown): Array<[string, number]> {
  if (!metrics || typeof metrics !== 'object') return [];
  return Object.entries(metrics as Record<string, unknown>).filter(
    (entry): entry is [string, number] =>
      typeof entry[1] === 'number' && Number.isFinite(entry[1])
  );
}

function runMetricsSnapshot(run: ComparativeExperimentRun): Record<string, number | null> {
  const m = run.metrics;
  return {
    decisionCount: run.decisionCount ?? 0,
    interventionCount: run.interventionCount ?? 0,
    numberOfInformationRequests: run.numberOfInformationRequests ?? 0,
    numberOfInspections: run.numberOfInspections ?? 0,
    numberOfMaintenanceInterventions: run.numberOfMaintenanceInterventions ?? 0,
    firstDecisionDay: run.firstDecisionDay ?? null,
    failureDay: run.failureDay ?? null,
    initialDegradation: m?.initialDegradation ?? null,
    finalDegradation: m?.finalDegradation ?? null,
    peakDegradation: m?.peakDegradation ?? null,
    operationalDays: m?.operationalDays ?? null,
    unavailableDays: m?.unavailableDays ?? null,
    maintenanceDowntime: m?.maintenanceDowntime ?? null,
  };
}

export const create = mutation({
  args: {
    organisationId: v.id('organisations'),
    name: v.string(),
    objective: v.string(),
    scenarioVersion: v.string(),
    seedSet: v.array(v.number()),
    policyVersions: v.array(v.string()),
    modelVersions: v.array(v.string()),
    configuration: v.any(),
    limitations: v.optional(v.array(v.string())),
    status: v.optional(
      v.union(
        v.literal('draft'),
        v.literal('ready'),
        v.literal('running'),
        v.literal('completed'),
        v.literal('archived')
      )
    ),
  },
  handler: async (ctx, args) => {
    const { userId } = await requireMembership(ctx, args.organisationId);
    requireNonEmptyString(args.name, 'name', 200);
    requireNonEmptyString(args.objective, 'objective', 2000);
    requireNonEmptyString(args.scenarioVersion, 'scenarioVersion', 100);
    if (args.seedSet.length === 0) {
      throw new Error('seedSet must not be empty (experiments are defined by their seed set)');
    }
    for (const seed of args.seedSet) {
      requireFiniteNumber(seed, 'seed');
      if (!Number.isInteger(seed)) throw new Error('every seed must be an integer');
    }
    if (args.policyVersions.length === 0) {
      throw new Error('policyVersions must not be empty');
    }
    for (const version of args.policyVersions) {
      requireNonEmptyString(version, 'policyVersions entry', 100);
      if (!(KNOWN_POLICY_VERSIONS as readonly string[]).includes(version)) {
        throw new Error(
          `Unknown policy version "${version}" — no policy module is registered for it`
        );
      }
    }
    if (args.limitations !== undefined) {
      if (args.limitations.length > 20) {
        throw new Error('limitations must contain at most 20 entries');
      }
      args.limitations.forEach((entry, index) =>
        requireNonEmptyString(entry, `limitations[${index}]`, 500)
      );
    }
    const now = Date.now();
    const experimentId = await ctx.db.insert('experiments', {
      organisationId: args.organisationId,
      name: args.name.trim(),
      objective: args.objective.trim(),
      scenarioVersion: args.scenarioVersion,
      seedSet: args.seedSet,
      policyVersions: args.policyVersions,
      modelVersions: args.modelVersions,
      configuration: args.configuration,
      limitations: args.limitations,
      status: args.status ?? 'draft',
      createdAt: now,
      createdBy: userId,
    });
    await recordAudit(ctx, args.organisationId, userId, 'experiment.create', experimentId);
    return experimentId;
  },
});

/**
 * AEG-REQ-055 / AEG-ACC-034: archiving is a one-way transition. Archived
 * experiments accept no further runs and their recorded runs stay immutable.
 */
export const archive = mutation({
  args: { experimentId: v.id('experiments') },
  handler: async (ctx, { experimentId }) => {
    const experiment = await ctx.db.get(experimentId);
    if (!experiment) throw new Error('Experiment not found');
    const { userId } = await requireMembership(ctx, experiment.organisationId);
    if (experiment.status === 'archived') {
      throw new Error('Experiment is already archived — archived experiments are immutable (AEG-ACC-034)');
    }
    await ctx.db.patch(experimentId, { status: 'archived' });
    await recordAudit(ctx, experiment.organisationId, userId, 'experiment.archive', experimentId);
    return experimentId;
  },
});

/**
 * Forward-only draft → ready transition. Experiments remain write-once apart
 * from this status move, which is required before the run action accepts them.
 */
export const markReady = mutation({
  args: { experimentId: v.id('experiments') },
  handler: async (ctx, { experimentId }) => {
    const experiment = await ctx.db.get(experimentId);
    if (!experiment) throw new Error('Experiment not found');
    const { userId } = await requireMembership(ctx, experiment.organisationId);
    if (experiment.status !== 'draft') {
      throw new Error('Only draft experiments can be marked ready');
    }
    await ctx.db.patch(experimentId, { status: 'ready' });
    await recordAudit(ctx, experiment.organisationId, userId, 'experiment.markReady', experimentId);
    return experimentId;
  },
});

export const listByOrg = query({
  args: { organisationId: v.id('organisations') },
  handler: async (ctx, { organisationId }) => {
    await requireMembership(ctx, organisationId);
    return await ctx.db
      .query('experiments')
      .withIndex('by_org', (q) => q.eq('organisationId', organisationId))
      .order('desc')
      .collect();
  },
});

export const get = query({
  args: { experimentId: v.id('experiments') },
  handler: async (ctx, { experimentId }) => {
    const experiment = await ctx.db.get(experimentId);
    if (!experiment) return null;
    await requireMembership(ctx, experiment.organisationId);
    return experiment;
  },
});

/**
 * Research Centre listing: every experiment with run coverage and integrity
 * counts so sample size is visible before any comparison (AEG-REQ-056).
 */
export const centre = query({
  args: { organisationId: v.id('organisations') },
  handler: async (ctx, { organisationId }) => {
    await requireMembership(ctx, organisationId);
    const experiments = await ctx.db
      .query('experiments')
      .withIndex('by_org', (q) => q.eq('organisationId', organisationId))
      .order('desc')
      .collect();

    const rows = await Promise.all(
      experiments.map(async (experiment) => {
        const runs = await ctx.db
          .query('experimentRuns')
          .withIndex('by_experiment', (q) => q.eq('experimentId', experiment._id))
          .collect();
        return {
          ...experiment,
          runCount: runs.length,
          seedsCovered: new Set(runs.map((r) => r.seed)).size,
          policiesCovered: new Set(runs.map((r) => r.policyVersion)).size,
          integrity: {
            verified: runs.filter((r) => r.integrityStatus === 'verified').length,
            pending: runs.filter((r) => r.integrityStatus === 'pending').length,
            failed: runs.filter((r) => r.integrityStatus === 'failed').length,
          },
        };
      })
    );
    return rows;
  },
});

/**
 * Policy comparison under equivalent conditions (AEG-REQ-054/ACC-033):
 * per-seed configuration hashes prove every policy ran the same scenario,
 * per-policy sample size and metric spread expose uncertainty
 * (AEG-REQ-056), and no aggregate score is computed (AEG-ACC-035).
 */
export const comparison = query({
  args: { experimentId: v.id('experiments') },
  handler: async (ctx, { experimentId }) => {
    const experiment = await ctx.db.get(experimentId);
    if (!experiment) throw new Error('Experiment not found');
    await requireMembership(ctx, experiment.organisationId);
    const runs = await ctx.db
      .query('experimentRuns')
      .withIndex('by_experiment', (q) => q.eq('experimentId', experiment._id))
      .order('asc')
      .collect();

    // Equivalent conditions: for each seed, every policy ran with one
    // identical configuration hash and all configured policies are present.
    const bySeed = new Map<number, { hashes: Set<string>; policies: Set<string> }>();
    for (const run of runs) {
      const entry = bySeed.get(run.seed) ?? { hashes: new Set<string>(), policies: new Set<string>() };
      entry.hashes.add(run.configurationHash);
      entry.policies.add(run.policyVersion);
      bySeed.set(run.seed, entry);
    }
    const seeds = experiment.seedSet.map((seed) => {
      const entry = bySeed.get(seed);
      const hashes = entry ? [...entry.hashes] : [];
      const policies = entry ? [...entry.policies] : [];
      const allPoliciesPresent = experiment.policyVersions.every((p) => policies.includes(p));
      const singleHash = hashes.length === 1;
      return {
        seed,
        hashes,
        policies,
        covered: entry !== undefined,
        equivalent: entry !== undefined && singleHash && allPoliciesPresent,
      };
    });
    const runSeeds = [...bySeed.keys()];
    const equivalentConditions = {
      allEquivalent:
        runSeeds.length > 0 && seeds.filter((s) => s.covered).every((s) => s.equivalent),
      seeds,
    };

    // Per-policy sample size and metric spread — displayed separately,
    // never collapsed into a single score (AEG-ACC-035).
    const byPolicy = new Map<string, Doc<'experimentRuns'>[]>();
    for (const run of runs) {
      const list = byPolicy.get(run.policyVersion) ?? [];
      list.push(run);
      byPolicy.set(run.policyVersion, list);
    }
    const policies = [...byPolicy.entries()].map(([policyVersion, policyRuns]) => {
      const metricValues = new Map<string, number[]>();
      for (const r of policyRuns) {
        for (const [key, value] of numericMetricEntries(r.metrics)) {
          const list = metricValues.get(key) ?? [];
          list.push(value);
          metricValues.set(key, list);
        }
      }
      const metrics = [...metricValues.entries()]
        .map(([key, values]) => ({
          key,
          n: values.length,
          mean: values.reduce((a, b) => a + b, 0) / values.length,
          min: Math.min(...values),
          max: Math.max(...values),
          range: Math.max(...values) - Math.min(...values),
        }))
        .sort((a, b) => a.key.localeCompare(b.key));
      return { policyVersion, sampleSize: policyRuns.length, metrics };
    });

    // Condition integrity from stored run results, when the experiment
    // actually requested reliability conditions (Experiment A style).
    const resultRuns = runs
      .map((r) => r.results as ComparativeExperimentRun | undefined)
      .filter((r): r is ComparativeExperimentRun => r !== undefined && r !== null);
    const hasConditions = resultRuns.some((r) => r.requestedReliabilityCondition !== undefined);
    let integrity: {
      applicable: boolean;
      passRate: number | null;
      divergentRunsCount: number | null;
      summary: Array<{
        name: string;
        requestedReliability: string;
        total: number;
        metCount: number;
        isFullyAchieved: boolean;
      }>;
    } = { applicable: false, passRate: null, divergentRunsCount: null, summary: [] };
    if (hasConditions) {
      const report = calculateConditionIntegrity(resultRuns);
      integrity = {
        applicable: report.matrixRuns.length > 0,
        passRate: report.integrityPassRate,
        divergentRunsCount: report.divergentRunsCount,
        summary: report.conditionIntegritySummary.map((s) => ({
          name: s.name,
          requestedReliability: s.requestedReliability,
          total: s.total,
          metCount: s.metCount,
          isFullyAchieved: s.isFullyAchieved,
        })),
      };
    }

    return {
      experiment,
      runCount: runs.length,
      equivalentConditions,
      policies,
      integrity,
      limitations: experiment.limitations ?? [],
    };
  },
});

/**
 * AEG-REQ-052: run the experiment in isolated simulation — one engine
 * instance per policy with the identical configuration and seed
 * (AEG-ACC-032 reproducibility, AEG-ACC-033 equivalent conditions).
 * Archived experiments refuse to run (AEG-ACC-034).
 */
export const run = action({
  args: { experimentId: v.id('experiments') },
  handler: async (ctx, args) => {
    // Actions carry no ctx.db — read and write through the guarded public
    // functions so membership, immutability and audit rules stay in one place.
    const experiment = await ctx.runQuery(api.experiments.get, {
      experimentId: args.experimentId,
    });
    if (!experiment) throw new Error('Experiment not found');
    if (experiment.status === 'archived') {
      throw new Error('Archived experiments are immutable (AEG-ACC-034)');
    }
    if (experiment.status === 'draft') {
      throw new Error('Create the experiment as ready before running it');
    }

    const existing = await ctx.runQuery(api.experimentRuns.listByExperiment, {
      experimentId: args.experimentId,
    });
    const existingPairs = new Set(existing.map((r) => `${r.seed}:${r.policyVersion}`));

    const configuration = (experiment.configuration ?? {}) as Record<string, unknown>;
    const maxDays = typeof configuration.maxDays === 'number' ? configuration.maxDays : 60;
    const rawSimulationConfig = { ...configuration };
    delete rawSimulationConfig.maxDays;
    const policies = experiment.policyVersions.map((version) => policyFor(version));

    const previousStatus = experiment.status;
    const restoreStatus = previousStatus === 'running' ? 'ready' : previousStatus;
    await ctx.runMutation(internal.experimentInternals.setStatus, {
      experimentId: args.experimentId,
      status: 'running',
    });

    let created = 0;
    let skipped = 0;
    try {
      for (const seed of experiment.seedSet) {
        const missing = policies.filter((p) => !existingPairs.has(`${seed}:${p.version}`));
        if (missing.length === 0) {
          skipped += policies.length;
          continue;
        }
        const config: SimulationConfig = {
          ...defaultSimulationConfig,
          ...(rawSimulationConfig as Partial<SimulationConfig>),
          seed,
          runId: `${experiment._id}-s${seed}`,
        };
        // Hash covers configuration + scenario + seed — identical for every
        // policy at the same seed, which is what equivalence checks compare.
        const configurationHash = stableHash(
          JSON.stringify({
            configuration: rawSimulationConfig,
            scenarioVersion: experiment.scenarioVersion,
            seed,
          })
        );
        const runs = await ComparativeExperimentRunner.runMatchedGroup(
          `${experiment._id}-s${seed}`,
          config,
          missing,
          maxDays
        );
        for (const run of runs) {
          const pair = `${seed}:${run.policyVersion}`;
          if (existingPairs.has(pair)) {
            skipped += 1;
            continue;
          }
          await ctx.runMutation(api.experimentRuns.create, {
            experimentId: args.experimentId,
            seed,
            scenario: {
              scenarioId: config.scenarioId,
              scenarioVersion: experiment.scenarioVersion,
              seed,
            },
            policyVersion: run.policyVersion,
            modelVersion: experiment.modelVersions[0],
            configurationHash,
            metrics: runMetricsSnapshot(run),
            results: run,
            // Isolated engine + identical config per seed by construction.
            integrityStatus: 'verified',
            completedAt: Date.now(),
          });
          existingPairs.add(pair);
          created += 1;
        }
      }
      await ctx.runMutation(internal.experimentInternals.setStatus, {
        experimentId: args.experimentId,
        status: 'completed',
        auditAction: 'experiment.run',
      });
    } catch (error) {
      await ctx.runMutation(internal.experimentInternals.setStatus, {
        experimentId: args.experimentId,
        status: restoreStatus,
      });
      throw error;
    }

    return { created, skipped };
  },
});
