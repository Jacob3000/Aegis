import { mutation, query } from './_generated/server';
import { paginationOptsValidator } from 'convex/server';
import type { MutationCtx, QueryCtx } from './_generated/server';
import { v } from 'convex/values';
import { requireMembership } from './auth';
import { recordAudit } from './audit';
import type { Id } from './_generated/dataModel';
import { PREDEFINED_SCENARIOS } from '../../../packages/core/src/experiment/scenarioLibrary';
import {
  assertArchivable,
  assertDraftIsMutable,
  assertPublishable,
  buildScenarioFromDefinition,
  findVersionConflict,
  validateScenarioDefinition,
  type ScenarioDefinitionInput,
} from '../../../packages/core/src/experiment/authoring';
import type { HumanAction } from '../../../packages/core/src/experiment/actions';
import type { Scenario } from '../../../packages/core/src/experiment/models';
import type { SimulationConfig } from '../../../packages/core/src/simulation/models';

/**
 * Scenario authoring is an explicit draft → published → archived lifecycle.
 * Published versions are immutable; publishing a new version archives the
 * previous active version inside the same audited mutation.
 */
const AUTHORING_ROLES = new Set(['admin', 'engineer', 'researcher']);
const BUILT_IN_IDS = new Set(PREDEFINED_SCENARIOS.map((scenario) => scenario.scenarioId));

function requireAuthor(role: string, operation: string) {
  if (!AUTHORING_ROLES.has(role)) {
    throw new Error(`Your ${role} role cannot ${operation} scenario definitions`);
  }
}

const definitionArgs = {
  scenarioId: v.string(),
  scenarioVersion: v.string(),
  name: v.string(),
  description: v.string(),
  type: v.string(),
  assetId: v.string(),
  durationDays: v.number(),
  seed: v.number(),
  decisionWindowDays: v.optional(v.number()),
  configuration: v.any(),
  supportedActions: v.array(v.string()),
  category: v.optional(v.string()),
  tags: v.optional(v.array(v.string())),
};

function toInput(args: {
  scenarioId: string;
  scenarioVersion: string;
  name: string;
  description: string;
  type: string;
  assetId: string;
  durationDays: number;
  seed: number;
  decisionWindowDays?: number;
  configuration: unknown;
  supportedActions: string[];
  category?: string;
  tags?: string[];
}): ScenarioDefinitionInput {
  const input: ScenarioDefinitionInput = {
    scenarioId: args.scenarioId.trim(),
    scenarioVersion: args.scenarioVersion.trim(),
    name: args.name.trim(),
    description: args.description.trim(),
    type: args.type.trim(),
    assetId: args.assetId.trim(),
    durationDays: args.durationDays,
    seed: args.seed,
    configuration: args.configuration as SimulationConfig,
    decisionWindowDays: args.decisionWindowDays,
    supportedActions: args.supportedActions as HumanAction[],
    category: args.category?.trim(),
    tags: args.tags?.map((tag) => tag.trim()),
  };
  validateScenarioDefinition(input);
  return input;
}

export const createDraft = mutation({
  args: {
    organisationId: v.id('organisations'),
    ...definitionArgs,
  },
  handler: async (ctx, args): Promise<Id<'scenarioDefinitions'>> => {
    const { userId, role } = await requireMembership(ctx, args.organisationId);
    requireAuthor(role, 'author');
    if (BUILT_IN_IDS.has(args.scenarioId.trim())) {
      throw new Error(
        'That scenarioId is reserved by the seeded library; choose a new id for an authored scenario'
      );
    }
    const input = toInput(args);
    const existing = await ctx.db
      .query('scenarioDefinitions')
      .withIndex('by_org_scenario', (q) =>
        q.eq('organisationId', args.organisationId).eq('scenarioId', input.scenarioId)
      )
      .collect();
    const conflict = findVersionConflict(existing, input.scenarioId, input.scenarioVersion);
    if (conflict) {
      throw new Error(
        `Scenario ${input.scenarioId} version ${input.scenarioVersion} already exists — versions are immutable`
      );
    }

    const now = Date.now();
    const definitionId = await ctx.db.insert('scenarioDefinitions', {
      organisationId: args.organisationId,
      scenarioId: input.scenarioId,
      scenarioVersion: input.scenarioVersion,
      name: input.name,
      description: input.description,
      type: input.type,
      assetId: input.assetId,
      durationDays: input.durationDays,
      seed: input.seed,
      decisionWindowDays: input.decisionWindowDays,
      configuration: input.configuration,
      supportedActions: input.supportedActions ?? [],
      category: input.category,
      tags: input.tags,
      status: 'draft',
      createdAt: now,
      updatedAt: now,
      createdBy: userId,
      updatedBy: userId,
    });
    await recordAudit(
      ctx,
      args.organisationId,
      userId,
      'scenarioDefinition.create',
      definitionId
    );
    return definitionId;
  },
});

export const updateDraft = mutation({
  args: {
    definitionId: v.id('scenarioDefinitions'),
    ...definitionArgs,
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.definitionId);
    if (!existing) throw new Error('Scenario definition not found');
    const { userId, role } = await requireMembership(ctx, existing.organisationId);
    requireAuthor(role, 'edit');
    assertDraftIsMutable(existing.status);
    if (existing.scenarioId !== args.scenarioId.trim()) {
      throw new Error('scenarioId cannot change after a draft is created; create a new scenario instead');
    }
    const input = toInput(args);
    const siblings = await ctx.db
      .query('scenarioDefinitions')
      .withIndex('by_org_scenario', (q) =>
        q
          .eq('organisationId', existing.organisationId)
          .eq('scenarioId', input.scenarioId)
      )
      .collect();
    const conflict = findVersionConflict(
      siblings,
      input.scenarioId,
      input.scenarioVersion,
      args.definitionId
    );
    if (conflict) {
      throw new Error(
        `Scenario ${input.scenarioId} version ${input.scenarioVersion} already exists — versions are immutable`
      );
    }
    await ctx.db.patch(args.definitionId, {
      scenarioVersion: input.scenarioVersion,
      name: input.name,
      description: input.description,
      type: input.type,
      assetId: input.assetId,
      durationDays: input.durationDays,
      seed: input.seed,
      decisionWindowDays: input.decisionWindowDays,
      configuration: input.configuration,
      supportedActions: input.supportedActions ?? [],
      category: input.category,
      tags: input.tags,
      updatedAt: Date.now(),
      updatedBy: userId,
    });
    await recordAudit(
      ctx,
      existing.organisationId,
      userId,
      'scenarioDefinition.update',
      args.definitionId
    );
    return args.definitionId;
  },
});

export const publish = mutation({
  args: { definitionId: v.id('scenarioDefinitions') },
  handler: async (ctx, args) => {
    const definition = await ctx.db.get(args.definitionId);
    if (!definition) throw new Error('Scenario definition not found');
    const { userId, role } = await requireMembership(ctx, definition.organisationId);
    requireAuthor(role, 'publish');
    assertPublishable(definition.status);
    // Re-validate at the publish boundary so a legacy/incomplete draft can
    // never become executable.
    buildScenarioFromDefinition(toInput(definition));
    if (BUILT_IN_IDS.has(definition.scenarioId)) {
      throw new Error('Seeded scenario ids cannot be published from authoring');
    }
    const now = Date.now();
    const siblings = await ctx.db
      .query('scenarioDefinitions')
      .withIndex('by_org_scenario', (q) =>
        q
          .eq('organisationId', definition.organisationId)
          .eq('scenarioId', definition.scenarioId)
      )
      .collect();
    for (const sibling of siblings) {
      if (sibling._id !== definition._id && sibling.status === 'published') {
        await ctx.db.patch(sibling._id, {
          status: 'archived',
          archivedAt: now,
          updatedAt: now,
          updatedBy: userId,
        });
        await recordAudit(
          ctx,
          definition.organisationId,
          userId,
          'scenarioDefinition.archive.superseded',
          sibling._id
        );
      }
    }
    await ctx.db.patch(args.definitionId, {
      status: 'published',
      publishedAt: now,
      updatedAt: now,
      updatedBy: userId,
    });
    await recordAudit(
      ctx,
      definition.organisationId,
      userId,
      'scenarioDefinition.publish',
      args.definitionId
    );
    return args.definitionId;
  },
});

export const archive = mutation({
  args: { definitionId: v.id('scenarioDefinitions') },
  handler: async (ctx, args) => {
    const definition = await ctx.db.get(args.definitionId);
    if (!definition) throw new Error('Scenario definition not found');
    const { userId, role } = await requireMembership(ctx, definition.organisationId);
    requireAuthor(role, 'archive');
    assertArchivable(definition.status);
    const now = Date.now();
    await ctx.db.patch(args.definitionId, {
      status: 'archived',
      archivedAt: now,
      updatedAt: now,
      updatedBy: userId,
    });
    await recordAudit(
      ctx,
      definition.organisationId,
      userId,
      'scenarioDefinition.archive',
      args.definitionId
    );
    return args.definitionId;
  },
});

export const listDefinitions = query({
  args: { organisationId: v.id('organisations') },
  handler: async (ctx, args) => {
    await requireMembership(ctx, args.organisationId);
    return await ctx.db
      .query('scenarioDefinitions')
      .withIndex('by_org', (q) => q.eq('organisationId', args.organisationId))
      .order('desc')
      .collect();
  },
});

export const listDefinitionsPage = query({
  args: {
    organisationId: v.id('organisations'),
    status: v.optional(
      v.union(v.literal('draft'), v.literal('published'), v.literal('archived'))
    ),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    await requireMembership(ctx, args.organisationId);
    if (args.status !== undefined) {
      return await ctx.db
        .query('scenarioDefinitions')
        .withIndex('by_org_status', (q) =>
          q.eq('organisationId', args.organisationId).eq('status', args.status!)
        )
        .order('desc')
        .paginate(args.paginationOpts);
    }
    return await ctx.db
      .query('scenarioDefinitions')
      .withIndex('by_org', (q) => q.eq('organisationId', args.organisationId))
      .order('desc')
      .paginate(args.paginationOpts);
  },
});

export const getDefinition = query({
  args: { definitionId: v.id('scenarioDefinitions') },
  handler: async (ctx, args) => {
    const definition = await ctx.db.get(args.definitionId);
    if (!definition) return null;
    await requireMembership(ctx, definition.organisationId);
    return definition;
  },
});

/**
 * Resolve an organisation-authored published scenario into an immutable
 * engine snapshot. Never returns drafts or archives.
 */
export async function resolvePublishedScenario(
  ctx: QueryCtx | MutationCtx,
  organisationId: Id<'organisations'>,
  scenarioId: string,
  scenarioVersion?: string
): Promise<{ scenario: Scenario; definitionId: Id<'scenarioDefinitions'> } | null> {
  const rows = await ctx.db
    .query('scenarioDefinitions')
    .withIndex('by_org_scenario', (q) =>
      q.eq('organisationId', organisationId).eq('scenarioId', scenarioId)
    )
    .collect();
  const published = rows.filter(
    (row) =>
      row.status === 'published' &&
      (scenarioVersion === undefined || row.scenarioVersion === scenarioVersion)
  );
  if (published.length === 0) return null;
  if (published.length > 1) {
    throw new Error('Scenario has multiple published versions; provide an explicit scenarioVersion');
  }
  const [definition] = published;
  const scenario = buildScenarioFromDefinition(
    {
      scenarioId: definition.scenarioId,
      scenarioVersion: definition.scenarioVersion,
      name: definition.name,
      description: definition.description,
      type: definition.type,
      assetId: definition.assetId,
      durationDays: definition.durationDays,
      seed: definition.seed,
      configuration: definition.configuration as SimulationConfig,
      decisionWindowDays: definition.decisionWindowDays,
      supportedActions: definition.supportedActions as HumanAction[],
      category: definition.category,
      tags: definition.tags,
    },
    new Date(definition.createdAt).toISOString()
  );
  return { scenario, definitionId: definition._id };
}
