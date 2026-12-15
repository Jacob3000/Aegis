import { mutation } from './_generated/server';
import { v } from 'convex/values';
import { requireMembership } from './auth';
import { recordAudit } from './audit';
import { requireNonEmptyString } from './validation';
import { buildDatasetManifest } from '../../../packages/core/src/learning/manifest';

const AUTHORING_ROLES = new Set(['admin', 'engineer', 'researcher']);

/**
 * Promote a completed Scenario Lab session into a governed dataset version.
 *
 * Scenario-derived data is always `sourceDomain: 'Simulation'`, carries the
 * pinned scenario/session/engine/model versions, and explicitly excludes
 * evaluation-only GroundTruth. Human actions are recorded as their own
 * columns and are never silently converted into labels.
 */
export const createFromSession = mutation({
  args: {
    organisationId: v.id('organisations'),
    sessionId: v.id('scenarioSessions'),
    name: v.string(),
    schemaVersion: v.string(),
    labelDefinition: v.string(),
    dataRole: v.union(
      v.literal('training'),
      v.literal('validation'),
      v.literal('test')
    ),
    inclusionCriteria: v.optional(v.string()),
    exclusionCriteria: v.optional(v.string()),
    limitations: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const { userId, role } = await requireMembership(ctx, args.organisationId);
    if (!AUTHORING_ROLES.has(role)) {
      throw new Error(`Your ${role} role cannot export scenario data for learning`);
    }
    const session = await ctx.db.get(args.sessionId);
    if (!session) throw new Error('Scenario session not found');
    if (session.organisationId !== args.organisationId) {
      throw new Error('Scenario session belongs to a different organisation');
    }
    if (session.status !== 'completed') {
      throw new Error('Only completed scenario sessions can be exported as a dataset');
    }
    if (session.currentDay < 1) {
      throw new Error('Scenario session has no simulated records to export');
    }
    requireNonEmptyString(args.name, 'name', 200);
    requireNonEmptyString(args.schemaVersion, 'schemaVersion', 100);
    requireNonEmptyString(args.labelDefinition, 'labelDefinition', 2_000);

    const sourceRecords = Array.from(
      { length: session.currentDay },
      (_, index) => `simulation:${session._id}:day:${index + 1}`
    );
    const now = Date.now();
    const manifest = buildDatasetManifest({
      name: args.name,
      dataRole: args.dataRole,
      schemaVersion: args.schemaVersion,
      labelDefinition: args.labelDefinition,
      sourceRecords,
      sourceDomain: 'Simulation',
      sourceVersions: [
        `scenario:${session.scenarioId}@${session.scenarioVersion}`,
        `session:${session._id}`,
        `engine:${session.engineVersion}`,
        ...session.modelVersions.map((version) => `model:${version}`),
      ],
      featureSchema: [
        'simulatedDay',
        'estimatedCondition',
        'estimatedDegradation',
        'confidence',
        'evidenceCount',
        'appliedActionCount',
      ],
      rowCount: session.currentDay,
      generationMethod:
        'Scenario Lab completed-session export (simulated evidence; human actions are not ground-truth labels)',
      generatedAt: now,
      limitations: [
        'Simulated data only; it cannot be treated as operational ground truth',
        'Evaluation-only GroundTruth is excluded from this dataset',
        ...(args.limitations ?? []),
      ],
    });

    const datasetVersionId = await ctx.db.insert('datasetVersions', {
      organisationId: args.organisationId,
      name: args.name.trim(),
      sourceRecords,
      schemaVersion: args.schemaVersion.trim(),
      labelDefinition: args.labelDefinition.trim(),
      dataRole: args.dataRole,
      inclusionCriteria: args.inclusionCriteria,
      exclusionCriteria: args.exclusionCriteria,
      manifest,
      createdAt: now,
      createdBy: userId,
    });
    await recordAudit(
      ctx,
      args.organisationId,
      userId,
      'scenarioSession.exportDataset',
      datasetVersionId
    );
    return datasetVersionId;
  },
});
