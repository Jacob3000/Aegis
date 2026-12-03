import ModelRecordClient from './ModelRecordClient';
import type { Id } from '../../../../convex/_generated/dataModel';

// URL params resolve at request time for this route.
export const instant = false;

export default async function LearningModelPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ModelRecordClient modelVersionId={id as Id<'modelVersions'>} />;
}
