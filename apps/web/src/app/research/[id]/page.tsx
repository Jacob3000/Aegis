import ResearchDetailClient from './ResearchDetailClient';
import type { Id } from '../../../../convex/_generated/dataModel';

// URL params resolve at request time for this route.
export const instant = false;

export default async function ResearchExperimentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ResearchDetailClient experimentId={id as Id<'experiments'>} />;
}
