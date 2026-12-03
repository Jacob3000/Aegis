import { convexTest } from 'convex-test';
import { describe, it, expect } from 'vitest';
import { api } from './_generated/api';
import * as datasetVersionsModule from './datasetVersions';
import { buildDatasetManifest } from '../../../packages/core/src/learning/manifest';
import schema from './schema';
import { modules } from './test.setup';

function setup() {
  const t = convexTest(schema, modules);
  const alice = t.withIdentity({ subject: 'user_alice' });
  const bob = t.withIdentity({ subject: 'user_bob' });
  return { t, alice, bob };
}

async function aliceOrg() {
  const { t, alice, bob } = setup();
  const organisationId = await alice.mutation(api.organizations.create, { name: 'Org A' });
  return { t, alice, bob, organisationId };
}

const datasetArgs = {
  name: 'Bearing degradation labelled set',
  sourceRecords: ['obs-1', 'obs-2', 'obs-3'],
  schemaVersion: 'dataset-schema-v1',
  labelDefinition: 'Degradation stage at end of observation window: Healthy|Early|Moderate|Severe|Critical',
  dataRole: 'training' as const,
  inclusionCriteria: 'Assets with complete sensor coverage',
  exclusionCriteria: 'GroundTruth simulation records',
  split: { timeSplit: { trainUntilDay: 60, testFromDay: 61 } },
  qualityReport: { missingValues: 0, duplicateRecords: 0 },
};

describe('datasetVersions (immutable snapshots)', () => {
  it('exposes only create/list/get — no update, replace or delete export', () => {
    expect(Object.keys(datasetVersionsModule).sort()).toEqual(['create', 'get', 'listByOrg']);
  });

  it('creates, lists and reads a dataset whose snapshot round-trips unchanged', async () => {
    const { t, alice, organisationId } = await aliceOrg();
    const datasetVersionId = await alice.mutation(api.datasetVersions.create, {
      organisationId,
      ...datasetArgs,
    });

    const first = await alice.query(api.datasetVersions.get, { datasetVersionId });
    const second = await alice.query(api.datasetVersions.get, { datasetVersionId });
    expect(first).toEqual(second);
    expect(first?.labelDefinition).toContain('Degradation stage');
    expect(first?.sourceRecords).toHaveLength(3);
    // AEG-REQ-060: data role is recorded explicitly.
    expect(first?.dataRole).toBe('training');

    const list = await alice.query(api.datasetVersions.listByOrg, { organisationId });
    expect(list).toHaveLength(1);

    const audits = await t.run(async (ctx) => await ctx.db.query('auditEvents').collect());
    expect(audits.filter((a) => a.action === 'datasetVersion.create')).toHaveLength(1);
  });

  it('distinguishes training, validation, test and operational roles (AEG-REQ-060)', async () => {
    const { alice, organisationId } = await aliceOrg();
    const roles = ['training', 'validation', 'test', 'operational'] as const;
    for (const [i, dataRole] of roles.entries()) {
      const id = await alice.mutation(api.datasetVersions.create, {
        organisationId,
        ...datasetArgs,
        name: `Set ${dataRole}`,
        dataRole,
      });
      const read = await alice.query(api.datasetVersions.get, { datasetVersionId: id });
      expect(read?.dataRole).toBe(roles[i]);
    }
    // The validator requires the role — omitting it is rejected. Cast only
    // to prove the runtime validator rejects the missing field.
    const { dataRole: _omitted, ...withoutRole } = datasetArgs;
    void _omitted;
    await expect(
      alice.mutation(api.datasetVersions.create, {
        organisationId,
        ...withoutRole,
        dataRole: undefined as unknown as 'training',
      })
    ).rejects.toThrowError();
  });

  it('honours a pinned manifest generatedAt so offline checksums match (pipeline parity)', async () => {
    const { alice, organisationId } = await aliceOrg();
    const generatedAt = 1_700_000_000_000;
    const manifest = {
      sourceDomain: 'Simulation' as const,
      sourceVersions: ['sim-v1'],
      featureSchema: ['asset_id', 'degradation_now'],
      rowCount: 3,
      generationMethod: 'deterministic-simulation-v1',
      generatedAt,
      splitStrategy: { kind: 'asset' as const, groupBy: 'asset_id', description: 'whole asset holdout' },
      limitations: ['Simulation data is not real-world validation.'],
    };
    const expected = buildDatasetManifest({
      name: datasetArgs.name,
      dataRole: 'training',
      schemaVersion: datasetArgs.schemaVersion,
      labelDefinition: datasetArgs.labelDefinition,
      sourceRecords: datasetArgs.sourceRecords,
      sourceDomain: manifest.sourceDomain,
      sourceVersions: manifest.sourceVersions,
      featureSchema: manifest.featureSchema,
      rowCount: manifest.rowCount,
      generationMethod: manifest.generationMethod,
      generatedAt,
      split: manifest.splitStrategy,
      limitations: manifest.limitations,
    });

    const datasetVersionId = await alice.mutation(api.datasetVersions.create, {
      organisationId,
      ...datasetArgs,
      manifest,
    });
    const stored = await alice.query(api.datasetVersions.get, { datasetVersionId });
    expect(stored?.manifest?.generatedAt).toBe(generatedAt);
    expect(stored?.manifest?.checksum).toBe(expected.checksum);
  });

  it('requires an explicit label definition and non-empty source records (invariant §3.12)', async () => {
    const { alice, organisationId } = await aliceOrg();
    await expect(
      alice.mutation(api.datasetVersions.create, {
        organisationId,
        ...datasetArgs,
        labelDefinition: ' ',
      })
    ).rejects.toThrowError(/labelDefinition must be a non-empty string/);
    await expect(
      alice.mutation(api.datasetVersions.create, {
        organisationId,
        ...datasetArgs,
        sourceRecords: [],
      })
    ).rejects.toThrowError(/sourceRecords must not be empty/);
  });

  it('enforces the tenant boundary', async () => {
    const { alice, bob, organisationId } = await aliceOrg();
    const datasetVersionId = await alice.mutation(api.datasetVersions.create, {
      organisationId,
      ...datasetArgs,
    });
    await bob.mutation(api.organizations.create, { name: 'Org B' });

    await expect(
      bob.query(api.datasetVersions.listByOrg, { organisationId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(
      bob.query(api.datasetVersions.get, { datasetVersionId })
    ).rejects.toThrowError(/Not a member of this organisation/);
  });
});
