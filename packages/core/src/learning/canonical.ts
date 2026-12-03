/**
 * Deterministic canonicalisation and hashing for dataset manifests and
 * training-run signatures. The same logical record must always produce the
 * same checksum/hash (AI_ML_LEARNING_SPEC §5: reproducible training).
 */

/**
 * JSON.stringify with object keys sorted recursively so property ordering in
 * memory never changes a checksum. Arrays keep their order.
 */
export function canonicalStringify(value: unknown): string {
  return JSON.stringify(canonicalise(value));
}

function canonicalise(value: unknown): unknown {
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'number' && !Number.isFinite(value)) {
      throw new Error('Cannot canonicalise a non-finite number');
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((entry) => canonicalise(entry));
  }
  const record = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(record).sort()) {
    const entry = record[key];
    if (entry === undefined) continue;
    out[key] = canonicalise(entry);
  }
  return out;
}

/**
 * FNV-1a 32-bit hash rendered as 8 lowercase hex characters. Small, stable
 * and dependency-free so it runs in Node, the browser and the edge runtime.
 */
export function fnv1a32(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** Content checksum over a canonically serialised value. */
export function contentChecksum(value: unknown): string {
  return `fnv1a32:${fnv1a32(canonicalStringify(value))}`;
}
