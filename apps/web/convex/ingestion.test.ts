import { convexTest } from 'convex-test';
import { describe, it, expect } from 'vitest';
import { api } from './_generated/api';
import schema from './schema';
import { modules } from './test.setup';

function setup() {
  const t = convexTest(schema, modules);
  const alice = t.withIdentity({ subject: 'user_alice' });
  const bob = t.withIdentity({ subject: 'user_bob' });
  return { t, alice, bob };
}

const ASSETS = [
  {
    externalId: 'T01',
    name: 'T01',
    assetType: 'Wind Turbine',
    manufacturer: 'Siemens',
    model: 'SWT-2.3-VS-82',
    configuration: { externalId: 'T01', stationId: '2304510' },
    criticality: 'high' as const,
    lifecycleStatus: 'operational' as const,
    sourceType: 'Operational' as const,
  },
  {
    externalId: 'T02',
    name: 'T02',
    assetType: 'Wind Turbine',
    configuration: { externalId: 'T02', stationId: '2304511' },
    criticality: 'high' as const,
    lifecycleStatus: 'operational' as const,
    sourceType: 'Operational' as const,
  },
];

const OBSERVED_AT = 1_704_067_200_000;

const observation = (assetId: any, sensorId: any, value = 125) => ({
  assetId,
  sensorId,
  observedAt: OBSERVED_AT,
  recordedAt: OBSERVED_AT + 90_000,
  value,
  unit: 'kW',
  quality: 'high' as const,
  provenance: {
    sourceType: 'OnlineSensor' as const,
    source: 'Hill of Towie SCADA',
    sourceReference: '2024.zip::tblSCTurGrid_2024_01.csv',
    producer: 'Siemens SCADA',
    independenceGroup: 'tblSCTurGrid:T01',
  },
});

async function importContext() {
  const { t, alice, bob } = setup();
  const organisationId = await alice.mutation(api.organizations.create, {
    name: 'Operational Org',
  });
  const assets = await alice.mutation(api.ingestion.importAssets, {
    organisationId,
    assets: ASSETS,
  });
  const sensors = await alice.mutation(api.ingestion.importSensors, {
    organisationId,
    sensors: assets.map((asset) => ({
      assetId: asset.assetId,
      channel: 'wtc_ActPower_mean',
      unit: 'kW',
    })),
  });
  return { t, alice, bob, organisationId, assets, sensors };
}

describe('ingestion', () => {
  it('imports assets and sensors idempotently by external id and channel', async () => {
    const { t, alice, organisationId, assets } = await importContext();

    const again = await alice.mutation(api.ingestion.importAssets, {
      organisationId,
      assets: ASSETS,
    });
    expect(again.map((a) => a.assetId)).toEqual(assets.map((a) => a.assetId));
    expect(again.every((a) => a.created === false)).toBe(true);

    const sensors = await alice.mutation(api.ingestion.importSensors, {
      organisationId,
      sensors: assets.map((asset) => ({
        assetId: asset.assetId,
        channel: 'wtc_ActPower_mean',
        unit: 'kW',
      })),
    });
    const sensorsAgain = await alice.mutation(api.ingestion.importSensors, {
      organisationId,
      sensors: assets.map((asset) => ({
        assetId: asset.assetId,
        channel: 'wtc_ActPower_mean',
        unit: 'kW',
      })),
    });
    expect(sensorsAgain.map((s) => s.sensorId)).toEqual(sensors.map((s) => s.sensorId));
    expect(sensorsAgain.every((s) => s.created === false)).toBe(true);

    const storedAssets = await t.run(
      async (ctx) => await ctx.db.query('assets').collect()
    );
    expect(storedAssets).toHaveLength(2);
    const storedSensors = await t.run(
      async (ctx) => await ctx.db.query('sensors').collect()
    );
    expect(storedSensors).toHaveLength(2);
  });

  it('imports validated observation batches and audits once per batch', async () => {
    const { t, alice, organisationId, assets, sensors } = await importContext();
    const records = [
      observation(assets[0].assetId, sensors[0].sensorId, 125),
      observation(assets[1].assetId, sensors[1].sensorId, 130),
    ];

    const result = await alice.mutation(api.ingestion.importObservationBatch, {
      organisationId,
      records,
    });
    expect(result.inserted).toBe(2);

    const stored = await t.run(
      async (ctx) => await ctx.db.query('observations').collect()
    );
    expect(stored).toHaveLength(2);
    expect(stored[0].organisationId).toBe(organisationId);

    const audits = await t.run(
      async (ctx) => await ctx.db.query('auditEvents').collect()
    );
    expect(
      audits.filter((event) => event.action === 'observation.bulkImport')
    ).toHaveLength(1);

    const before = await alice.query(api.ingestion.hasObservations, {
      organisationId,
      assetIds: [assets[0].assetId],
    });
    expect(before.hasObservations).toBe(true);
  });

  it('rejects unit mismatches, invalid timestamps and non-members', async () => {
    const { alice, bob, organisationId, assets, sensors } = await importContext();

    await expect(
      alice.mutation(api.ingestion.importObservationBatch, {
        organisationId,
        records: [
          { ...observation(assets[0].assetId, sensors[0].sensorId), unit: 'm/s' },
        ],
      })
    ).rejects.toThrowError(/does not match sensor unit/);

    await expect(
      alice.mutation(api.ingestion.importObservationBatch, {
        organisationId,
        records: [
          {
            ...observation(assets[0].assetId, sensors[0].sensorId),
            recordedAt: OBSERVED_AT - 1,
          },
        ],
      })
    ).rejects.toThrowError(/recordedAt must not be earlier than observedAt/);

    await expect(
      bob.mutation(api.ingestion.importAssets, {
        organisationId,
        assets: ASSETS,
      })
    ).rejects.toThrowError(/Not a member/);
  });

  it('seeds pending label reviews against an immutable dataset version', async () => {
    const { t, alice, organisationId } = await importContext();
    const datasetVersionId = await alice.mutation(api.datasetVersions.create, {
      organisationId,
      name: 'Operational Jan 2024',
      sourceRecords: ['2024.zip::tblSCTurbine_2024_01.csv'],
      schemaVersion: 'hill-of-towie-operational-v1',
      labelDefinition: 'No confirmed labels; shutdown candidates only.',
      dataRole: 'operational',
    });

    const result = await alice.mutation(api.ingestion.importLabelCandidates, {
      organisationId,
      datasetVersionId,
      candidates: [
        {
          recordRef: 'shutdown-abc',
          proposedLabel: 'extended_shutdown',
          confidence: 0.6,
          rationale: '6.4 h shutdown on a single day.',
        },
        {
          recordRef: 'shutdown-def',
          proposedLabel: 'extended_shutdown',
          previousLabel: 'normal',
          confidence: 0.7,
          rationale: '8.4 h shutdown on a single day.',
        },
      ],
    });
    expect(result.inserted).toBe(2);

    const reviews = await alice.query(api.datasetReviews.listLabelReviews, {
      datasetVersionId,
    });
    expect(reviews).toHaveLength(2);
    expect(reviews.every((review) => review.status === 'pending')).toBe(true);

    const audits = await t.run(
      async (ctx) => await ctx.db.query('auditEvents').collect()
    );
    expect(
      audits.filter((event) => event.action === 'labelReview.bulkImport')
    ).toHaveLength(1);
  });
});
