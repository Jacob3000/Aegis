import { QueryCtx, MutationCtx, ActionCtx } from './_generated/server';
import { Id, Doc } from './_generated/dataModel';

/**
 * Authentication/authorisation boundary.
 * Authentication is not authorisation: every data operation must enforce
 * organisation membership (SYSTEM_ARCHITECTURE.md §2).
 */

/** Contexts that carry auth (queries, mutations and actions). */
export type AuthCtx = QueryCtx | MutationCtx | ActionCtx;

/** Contexts that additionally carry db — required by membership lookups. */
export type DbAuthCtx = QueryCtx | MutationCtx;

export async function requireUserIdentity(ctx: AuthCtx): Promise<{ userId: string }> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new Error('Not authenticated');
  }
  return { userId: identity.subject };
}

export async function requireMembership(
  ctx: DbAuthCtx,
  organisationId: Id<'organisations'>
): Promise<{ userId: string; role: 'admin' | 'engineer' | 'operator' | 'decision_owner' | 'researcher' | 'viewer' }> {
  const { userId } = await requireUserIdentity(ctx);
  const membership = await ctx.db
    .query('memberships')
    .withIndex('by_user_org', (q) => q.eq('userId', userId).eq('organisationId', organisationId))
    .first();
  if (!membership || membership.membershipStatus !== 'active') {
    throw new Error('Not a member of this organisation');
  }
  return { userId, role: membership.role };
}

export async function listUserOrganisationIds(ctx: QueryCtx, userId: string): Promise<Id<'organisations'>[]> {
  const memberships = await ctx.db
    .query('memberships')
    .withIndex('by_user', (q) => q.eq('userId', userId))
    .collect();
  return memberships.filter((m) => m.membershipStatus === 'active').map((m) => m.organisationId);
}

export async function requireAssetAccess(
  ctx: QueryCtx | MutationCtx,
  assetId: Id<'assets'>
): Promise<{ userId: string; asset: Doc<'assets'> }> {
  const asset = await ctx.db.get(assetId);
  if (!asset) {
    throw new Error('Asset not found');
  }
  const { userId } = await requireMembership(ctx, asset.organisationId);
  return { userId, asset };
}

export async function requireDecisionAccess(
  ctx: QueryCtx | MutationCtx,
  decisionId: Id<'decisions'>
): Promise<{ userId: string; decision: Doc<'decisions'> }> {
  const decision = await ctx.db.get(decisionId);
  if (!decision) {
    throw new Error('Decision not found');
  }
  const { userId } = await requireMembership(ctx, decision.organisationId);
  return { userId, decision };
}
