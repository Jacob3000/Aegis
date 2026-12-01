import { query, mutation } from './_generated/server';
import { v } from 'convex/values';
import { requireUserIdentity, requireMembership, listUserOrganisationIds } from './auth';

/** Organisations visible to the current user (tenant discovery). */
export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const { userId } = await requireUserIdentity(ctx);
    const orgIds = await listUserOrganisationIds(ctx, userId);
    const orgs = await Promise.all(orgIds.map((id) => ctx.db.get(id)));
    return orgs.filter((o) => o !== null);
  },
});

/** Resolve active organisation context; enforces membership server-side. */
export const getWithContext = query({
  args: { organisationId: v.id('organisations') },
  handler: async (ctx, { organisationId }) => {
    const { role } = await requireMembership(ctx, organisationId);
    const organisation = await ctx.db.get(organisationId);
    if (!organisation) throw new Error('Organisation not found');
    return { organisation, role };
  },
});

export const create = mutation({
  args: { name: v.string() },
  handler: async (ctx, { name }) => {
    const { userId } = await requireUserIdentity(ctx);
    const now = Date.now();
    const organisationId = await ctx.db.insert('organisations', {
      name,
      status: 'active',
      createdAt: now,
    });
    await ctx.db.insert('memberships', {
      organisationId,
      userId,
      role: 'admin',
      membershipStatus: 'active',
      createdAt: now,
    });
    await ctx.db.insert('auditEvents', {
      organisationId,
      actorId: userId,
      action: 'organisation.create',
      target: organisationId,
      at: now,
    });
    return organisationId;
  },
});
