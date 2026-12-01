import AssetDetailClient from './AssetDetailClient';
import type { Id } from '../../../../convex/_generated/dataModel';

// URL params resolve at request time for this route.
export const instant = false;

export default async function AssetDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AssetDetailClient assetId={id as Id<'assets'>} />;
}
