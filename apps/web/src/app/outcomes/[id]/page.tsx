import OutcomeRecordClient from './OutcomeRecordClient';
import type { Id } from '../../../../convex/_generated/dataModel';

// URL params resolve at request time for this route.
export const instant = false;

export default async function OutcomeRecordPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <OutcomeRecordClient outcomeId={id as Id<'outcomes'>} />;
}
