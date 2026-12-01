import { MutationCtx } from './_generated/server';
import { Id } from './_generated/dataModel';

export async function recordAudit(
  ctx: MutationCtx,
  organisationId: Id<'organisations'>,
  actorId: string,
  action: string,
  target: string
): Promise<void> {
  await ctx.db.insert('auditEvents', {
    organisationId,
    actorId,
    action,
    target,
    at: Date.now(),
  });
}
