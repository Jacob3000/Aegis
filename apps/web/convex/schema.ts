import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

/**
 * Stage 2 application data model — tenant boundary only.
 * Domain entities (mission, asset, evidence, decision) arrive in Stage 4.
 * Invariants: every tenant-owned record carries organisationId (DOMAIN_MODEL.md §3.1).
 */
export default defineSchema({
  organisations: defineTable({
    name: v.string(),
    status: v.union(v.literal('active'), v.literal('suspended')),
    settings: v.optional(v.any()),
    createdAt: v.number(),
  }),

  memberships: defineTable({
    organisationId: v.id('organisations'),
    userId: v.string(),
    role: v.union(
      v.literal('admin'),
      v.literal('engineer'),
      v.literal('operator'),
      v.literal('decision_owner'),
      v.literal('researcher'),
      v.literal('viewer')
    ),
    membershipStatus: v.union(v.literal('active'), v.literal('invited'), v.literal('revoked')),
    createdAt: v.number(),
  })
    .index('by_org', ['organisationId'])
    .index('by_user', ['userId'])
    .index('by_user_org', ['userId', 'organisationId']),

  auditEvents: defineTable({
    organisationId: v.id('organisations'),
    actorId: v.string(),
    action: v.string(),
    target: v.optional(v.string()),
    at: v.number(),
  }).index('by_org', ['organisationId']),
});
