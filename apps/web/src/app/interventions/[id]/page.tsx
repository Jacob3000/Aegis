import InterventionDetailClient from './InterventionDetailClient';
import type { Id } from '../../../../convex/_generated/dataModel';

// URL params resolve at request time for this route.
export const instant = false;

export default async function InterventionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <InterventionDetailClient interventionId={id as Id<'interventions'>} />;
}
