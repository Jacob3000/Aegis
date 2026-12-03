import { describe, expect, it } from 'vitest';
import { canonicalStringify, contentChecksum } from '../canonical';

/**
 * Cross-language parity vectors. Expected values are produced by the offline
 * Python pipeline (packages/training/aegis_training/canonical.py). If either
 * implementation changes canonicalisation, both must be updated together so a
 * training run can prove the exact dataset snapshot it consumed.
 */
const vectors: Array<{ value: unknown; json: string; checksum: string }> = [
  {
    value: { b: 2, a: 1 },
    json: '{"a":1,"b":2}',
    checksum: 'fnv1a32:5314055b',
  },
  {
    value: { a: { d: 2, c: 3 }, b: [1, 2, 3] },
    json: '{"a":{"c":3,"d":2},"b":[1,2,3]}',
    checksum: 'fnv1a32:a85604e8',
  },
  {
    value: {
      name: 'Bearing labels',
      manifest: {
        sourceDomain: 'Simulation',
        rowCount: 3,
        featureSchema: ['vibration', 'temperature'],
        generatedAt: 1_700_000_000_000,
      },
    },
    json: '{"manifest":{"featureSchema":["vibration","temperature"],"generatedAt":1700000000000,"rowCount":3,"sourceDomain":"Simulation"},"name":"Bearing labels"}',
    checksum: 'fnv1a32:ee2be4b1',
  },
  {
    value: { text: 'café — naïve' },
    json: '{"text":"café — naïve"}',
    checksum: 'fnv1a32:506dd58c',
  },
  {
    value: { empty: '', nil: null, list: [null, 1] },
    json: '{"empty":"","list":[null,1],"nil":null}',
    checksum: 'fnv1a32:a29017ce',
  },
];

describe('Python/TypeScript checksum parity', () => {
  for (const vector of vectors) {
    it(`matches the offline pipeline for ${vector.checksum}`, () => {
      expect(canonicalStringify(vector.value)).toBe(vector.json);
      expect(contentChecksum(vector.value)).toBe(vector.checksum);
    });
  }
});
