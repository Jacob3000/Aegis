import DecisionWorkspaceClient from './DecisionWorkspaceClient';
import type { Id } from '../../../../convex/_generated/dataModel';

// URL params resolve at request time for this route.
export const instant = false;

export default async function DecisionWorkspacePage({
  params,
}: {
  params: Promise<{ assetId: string }>;
}) {
  const { assetId } = await params;
  return <DecisionWorkspaceClient assetId={assetId as Id<'assets'>} />;
}
