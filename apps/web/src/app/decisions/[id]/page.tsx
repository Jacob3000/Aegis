import DecisionRecordClient from './DecisionRecordClient';
import type { Id } from '../../../../convex/_generated/dataModel';

// URL params resolve at request time for this route.
export const instant = false;

export default async function DecisionRecordPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DecisionRecordClient decisionId={id as Id<'decisions'>} />;
}
