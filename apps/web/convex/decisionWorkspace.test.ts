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

async function aliceContext() {
  const { t, alice, bob } = setup();
  const organisationId = await alice.mutation(api.organizations.create, { name: 'Org A' });
  const assetId = await alice.mutation(api.assets.create, {
    organisationId,
    name: 'Wind Turbine A',
    assetType: 'Wind Turbine',
    criticality: 'critical',
    lifecycleStatus: 'operational',
    sourceType: 'Operational',
  });
  return { t, alice, bob, organisationId, assetId };
}

const FEASIBLE_ALT = {
  name: 'Schedule vibration inspection',
  description: 'Inspect bearing housing within the decision window.',
  actionType: 'Information Gathering' as const,
  estimatedCost: 'Low' as const,
  estimatedDowntime: 0,
  safetyImpact: 'Low' as const,
  continuityImpact: 'Minimal Disruption' as const,
  informationImpact: 'High' as const,
  reversibility: 'High' as const,
  timeRequirementDays: 2,
  uncertainties: ['Weather may delay crew transfer'],
  assumptions: ['Instrument availability'],
};

const LONG_ALT = {
  ...FEASIBLE_ALT,
  name: 'Extended overhaul',
  actionType: 'Physical Intervention' as const,
  timeRequirementDays: 30,
  estimatedDowntime: 12,
  safetyImpact: 'High' as const,
  reversibility: 'Low' as const,
};

const DOWNTIME_ALT = {
  ...FEASIBLE_ALT,
  name: 'Major component replacement',
  actionType: 'Physical Intervention' as const,
  estimatedDowntime: 48,
  timeRequirementDays: 5,
};

describe('decisionWorkspace (Explore → Compare → Record)', () => {
  it('analyzes an asset with no alternatives as an empty situation', async () => {
    const { alice, assetId } = await aliceContext();
    const result = await alice.query(api.decisionWorkspace.analyze, { assetId });

    expect(result.alternatives).toEqual([]);
    expect(result.analysis).toEqual([]);
    expect(result.leadingAlternativeId).toBeNull();
    expect(result.timeWindow).toEqual({ days: 14, configured: false });
    expect(result.constraints.map((c) => c.hardOrSoft)).toContain('Hard');
    expect(result.decisionEngineVersion).toBeTruthy();
    expect(result.state.condition).toBe('Unknown');
  });

  it('marks hard-constraint violations infeasible and never recommends them (AEG-REQ-036 / AEG-ACC-022)', async () => {
    const { alice, assetId } = await aliceContext();
    await alice.mutation(api.decisionWorkspace.addAlternative, { assetId, ...FEASIBLE_ALT });
    await alice.mutation(api.decisionWorkspace.addAlternative, { assetId, ...LONG_ALT });
    await alice.mutation(api.decisionWorkspace.addAlternative, { assetId, ...DOWNTIME_ALT });

    const result = await alice.query(api.decisionWorkspace.analyze, { assetId });
    expect(result.analysis).toHaveLength(3);

    const byName = new Map(result.alternatives.map((a) => [a.name, a]));
    const analysisById = new Map(result.analysis.map((a) => [a.alternativeId, a]));

    const feasible = analysisById.get(byName.get(FEASIBLE_ALT.name)!.id)!;
    const long = analysisById.get(byName.get(LONG_ALT.name)!.id)!;
    const downtime = analysisById.get(byName.get(DOWNTIME_ALT.name)!.id)!;

    expect(feasible.isFeasible).toBe(true);
    expect(long.isFeasible).toBe(false);
    expect(long.infeasibilityReason).toMatch(/decision time/);
    expect(long.aggregateScore).toBe(0);
    expect(downtime.isFeasible).toBe(false);
    expect(downtime.infeasibilityReason).toMatch(/Maximum downtime/);
    expect(downtime.aggregateScore).toBe(0);

    expect(result.leadingAlternativeId).toBe(byName.get(FEASIBLE_ALT.name)!.id);
    expect(Object.keys(feasible.dimensions)).toEqual(
      expect.arrayContaining([
        'missionAlignment',
        'safety',
        'continuity',
        'cost',
        'time',
        'information',
        'reversibility',
        'uncertainty',
      ])
    );
    expect(feasible.dimensions.safety.explanation).toBeTruthy();
  });

  it('supports the alternative lifecycle with audit records', async () => {
    const { t, alice, assetId } = await aliceContext();
    const alternativeId = await alice.mutation(api.decisionWorkspace.addAlternative, {
      assetId,
      ...FEASIBLE_ALT,
    });

    const listed = await alice.query(api.decisionWorkspace.listAlternatives, { assetId });
    expect(listed).toHaveLength(1);
    expect(listed[0].name).toBe(FEASIBLE_ALT.name);

    await alice.mutation(api.decisionWorkspace.updateAlternative, {
      alternativeId,
      ...FEASIBLE_ALT,
      name: 'Schedule thermography inspection',
    });
    const updated = await alice.query(api.decisionWorkspace.listAlternatives, { assetId });
    expect(updated[0].name).toBe('Schedule thermography inspection');

    await alice.mutation(api.decisionWorkspace.removeAlternative, { alternativeId });
    expect(await alice.query(api.decisionWorkspace.listAlternatives, { assetId })).toHaveLength(0);

    const audits = await t.run(async (ctx) => await ctx.db.query('auditEvents').collect());
    expect(audits.filter((a) => a.action === 'decisionAlternative.create')).toHaveLength(1);
    expect(audits.filter((a) => a.action === 'decisionAlternative.update')).toHaveLength(1);
    expect(audits.filter((a) => a.action === 'decisionAlternative.delete')).toHaveLength(1);
  });

  it('rejects negative alternative numbers', async () => {
    const { alice, assetId } = await aliceContext();
    await expect(
      alice.mutation(api.decisionWorkspace.addAlternative, {
        assetId,
        ...FEASIBLE_ALT,
        estimatedDowntime: -1,
      })
    ).rejects.toThrow(/estimatedDowntime must be a non-negative number/);
  });

  it('records a Select decision with a frozen decision-time context snapshot (AEG-REQ-039)', async () => {
    const { t, alice, assetId } = await aliceContext();
    const alternativeId = await alice.mutation(api.decisionWorkspace.addAlternative, {
      assetId,
      ...FEASIBLE_ALT,
    });

    const decidedAt = 1_700_000_000_000;
    const decisionId = await alice.mutation(api.decisionWorkspace.record, {
      assetId,
      disposition: 'Select',
      selectedAlternativeId: alternativeId,
      rationale: 'Vibration trend rising with correlated inspection evidence available.',
      decidedAt,
    });

    const decision = await alice.query(api.decisions.get, { decisionId });
    expect(decision).not.toBeNull();
    expect(decision!.actorId).toBe('user_alice');
    expect(decision!.selectedAlternativeId).toBe(alternativeId);
    expect(decision!.decisionEngineVersion).toBe('baseline-v0.1');

    const snapshot = decision!.contextSnapshot;
    expect(snapshot.kind).toBe('decisionContext');
    expect(snapshot.situation.availableAlternatives).toHaveLength(1);
    expect(snapshot.situation.availableAlternatives[0].name).toBe(FEASIBLE_ALT.name);
    expect(snapshot.situation.analysisResults).toHaveLength(1);
    expect(snapshot.situation.humanDecision.decisionMaker).toBe('user_alice');
    expect(snapshot.situation.humanDecision.differedFromAegis).toBe(false);
    expect(snapshot.stateContext).toBeTruthy();
    expect(snapshot.predictionContext).toBeTruthy();
    expect(snapshot.evidenceContext).toBeTruthy();

    const audits = await t.run(async (ctx) => await ctx.db.query('auditEvents').collect());
    expect(audits.filter((a) => a.action === 'decision.create')).toHaveLength(1);
  });

  it('flags a selection that differs from the engine recommendation (AEG-ACC-021)', async () => {
    const { alice, assetId } = await aliceContext();
    await alice.mutation(api.decisionWorkspace.addAlternative, {
      assetId,
      ...FEASIBLE_ALT,
    });
    const altB = await alice.mutation(api.decisionWorkspace.addAlternative, {
      assetId,
      ...FEASIBLE_ALT,
      name: 'Monitor only',
      actionType: 'Monitor' as const,
      safetyImpact: 'Low' as const,
      continuityImpact: 'Moderate Disruption' as const,
      estimatedCost: 'Moderate' as const,
      informationImpact: 'Low' as const,
      reversibility: 'Moderate' as const,
      uncertainties: [],
    });

    const analysis = await alice.query(api.decisionWorkspace.analyze, { assetId });
    expect(analysis.leadingAlternativeId).not.toBe(altB);

    const decisionId = await alice.mutation(api.decisionWorkspace.record, {
      assetId,
      disposition: 'Select',
      selectedAlternativeId: altB,
      rationale: 'Operator judgement: conditions stable enough to monitor through the window.',
      decidedAt: 1_700_000_000_500,
    });
    const decision = await alice.query(api.decisions.get, { decisionId });
    expect(decision!.contextSnapshot.situation.humanDecision.differedFromAegis).toBe(true);
  });

  it('refuses to select an infeasible alternative (AEG-ACC-022)', async () => {
    const { alice, assetId } = await aliceContext();
    const altId = await alice.mutation(api.decisionWorkspace.addAlternative, {
      assetId,
      ...LONG_ALT,
    });
    await expect(
      alice.mutation(api.decisionWorkspace.record, {
        assetId,
        disposition: 'Select',
        selectedAlternativeId: altId,
        rationale: 'Attempting to select an option outside the decision window.',
        decidedAt: 1_700_000_000_000,
      })
    ).rejects.toThrow(/hard constraint/);
  });

  it('validates dispositions and rationale', async () => {
    const { alice, assetId } = await aliceContext();
    const altId = await alice.mutation(api.decisionWorkspace.addAlternative, {
      assetId,
      ...FEASIBLE_ALT,
    });

    await expect(
      alice.mutation(api.decisionWorkspace.record, {
        assetId,
        disposition: 'Select',
        rationale: 'Select without naming which alternative was chosen.',
        decidedAt: 1_700_000_000_000,
      })
    ).rejects.toThrow(/requires a selected alternative/);

    await expect(
      alice.mutation(api.decisionWorkspace.record, {
        assetId,
        disposition: 'Defer',
        selectedAlternativeId: altId,
        rationale: 'Deferring but attaching a selection anyway.',
        decidedAt: 1_700_000_000_000,
      })
    ).rejects.toThrow(/only valid for the Select disposition/);

    await expect(
      alice.mutation(api.decisionWorkspace.record, {
        assetId,
        disposition: 'Defer',
        rationale: '   ',
        decidedAt: 1_700_000_000_000,
      })
    ).rejects.toThrow(/rationale must be a non-empty string/);

    const decisionId = await alice.mutation(api.decisionWorkspace.record, {
      assetId,
      disposition: 'Defer',
      rationale: 'Awaiting the next inspection window before committing crew.',
      decidedAt: 1_700_000_000_000,
    });
    const decision = await alice.query(api.decisions.get, { decisionId });
    expect(decision!.disposition).toBe('Defer');
    expect(decision!.selectedAlternativeId).toBeUndefined();
  });

  it('keeps the snapshot immutable when alternatives change afterwards (AEG-ACC-023)', async () => {
    const { alice, assetId } = await aliceContext();
    const altId = await alice.mutation(api.decisionWorkspace.addAlternative, {
      assetId,
      ...FEASIBLE_ALT,
    });
    const decisionId = await alice.mutation(api.decisionWorkspace.record, {
      assetId,
      disposition: 'Select',
      selectedAlternativeId: altId,
      rationale: 'Recording first, then demonstrating that later edits do not rewrite history.',
      decidedAt: 1_700_000_000_000,
    });

    const before = await alice.query(api.decisions.get, { decisionId });
    await alice.mutation(api.decisionWorkspace.updateAlternative, {
      alternativeId: altId,
      ...FEASIBLE_ALT,
      name: 'Renamed after the decision',
    });
    await alice.mutation(api.decisionWorkspace.addAlternative, {
      assetId,
      ...DOWNTIME_ALT,
    });

    const after = await alice.query(api.decisions.get, { decisionId });
    expect(after!.contextSnapshot).toEqual(before!.contextSnapshot);
    expect(after!.contextSnapshot.situation.availableAlternatives).toHaveLength(1);
    expect(after!.contextSnapshot.situation.availableAlternatives[0].name).toBe(FEASIBLE_ALT.name);
  });

  it('blocks viewers from recording decisions (AEG-ACC-024)', async () => {
    const { t, alice, assetId, organisationId } = await aliceContext();
    await t.run(async (ctx) => {
      await ctx.db.insert('memberships', {
        organisationId,
        userId: 'user_viewer',
        role: 'viewer',
        membershipStatus: 'active',
        createdAt: Date.now(),
      });
    });
    const viewer = t.withIdentity({ subject: 'user_viewer' });
    await expect(
      viewer.mutation(api.decisionWorkspace.record, {
        assetId,
        disposition: 'Defer',
        rationale: 'A viewer must not be able to place a decision on the record.',
        decidedAt: 1_700_000_000_000,
      })
    ).rejects.toThrow(/Viewers cannot record decisions/);
    await alice.query(api.decisionWorkspace.analyze, { assetId });
  });

  it('lists organisation decisions with joined names and disposition counts', async () => {
    const { alice, bob, organisationId, assetId } = await aliceContext();
    const altId = await alice.mutation(api.decisionWorkspace.addAlternative, {
      assetId,
      ...FEASIBLE_ALT,
    });
    await alice.mutation(api.decisionWorkspace.record, {
      assetId,
      disposition: 'Select',
      selectedAlternativeId: altId,
      rationale: 'Selecting the inspection option for the decision centre listing.',
      decidedAt: 1_700_000_000_000,
    });
    await alice.mutation(api.decisionWorkspace.record, {
      assetId,
      disposition: 'Escalate',
      rationale: 'Escalating because the contract availability floor is at risk.',
      decidedAt: 1_700_000_001_000,
    });

    const centre = await alice.query(api.decisionWorkspace.centre, { organisationId });
    expect(centre.total).toBe(2);
    expect(centre.counts).toEqual({ Select: 1, Defer: 0, RequestInformation: 0, Escalate: 1 });
    expect(centre.decisions[0].assetName).toBe('Wind Turbine A');
    expect(centre.decisions.find((d) => d.disposition === 'Select')!.selectedAlternativeName).toBe(
      FEASIBLE_ALT.name
    );
    expect(centre.decisions.find((d) => d.disposition === 'Select')!.actorId).toBe('user_alice');

    await bob.mutation(api.organizations.create, { name: 'Org B' });
    await expect(
      bob.query(api.decisionWorkspace.centre, { organisationId })
    ).rejects.toThrow(/Not a member of this organisation/);
    await expect(
      bob.query(api.decisionWorkspace.analyze, { assetId })
    ).rejects.toThrow(/Not a member of this organisation/);
    await expect(
      bob.mutation(api.decisionWorkspace.addAlternative, { assetId, ...FEASIBLE_ALT })
    ).rejects.toThrow(/Not a member of this organisation/);
  });
});
