import { mutation } from './_generated/server';
import { v } from 'convex/values';
import { requireMembership } from './auth';
import { recordAudit } from './audit';

/**
 * One-click demo workspace (Stage 5 acceptance: demo/simulation data is
 * clearly labelled). Creates a [Demo] mission, [Demo] simulation assets and
 * their sensors. Refuses to run when the organisation already holds mission
 * or asset data, so real workspaces are never cluttered.
 */
export const seedWorkspace = mutation({
  args: { organisationId: v.id('organisations') },
  handler: async (ctx, args) => {
    const { userId } = await requireMembership(ctx, args.organisationId);

    const existingMissions = await ctx.db
      .query('missions')
      .withIndex('by_org', (q) => q.eq('organisationId', args.organisationId))
      .first();
    const existingAssets = await ctx.db
      .query('assets')
      .withIndex('by_org', (q) => q.eq('organisationId', args.organisationId))
      .first();
    if (existingMissions || existingAssets) {
      throw new Error('Workspace already has mission or asset data — demo seeding is disabled');
    }

    const now = Date.now();
    const missionId = await ctx.db.insert('missions', {
      organisationId: args.organisationId,
      name: '[Demo] Offshore Alpha availability programme',
      objective:
        'Demo mission: sustain offshore generation above the contract availability floor while deferring non-critical maintenance.',
      priority: 'high',
      status: 'active',
      constraints: [
        '[Demo] No crew transfers in sea state > 4',
        '[Demo] Maximum 48 h planned downtime per quarter',
      ],
      riskAppetite: 'Balanced — accept monitored degradation within inspection validity window',
      decisionWindowDays: 14,
      createdAt: now,
      createdBy: userId,
    });

    const turbineA = await ctx.db.insert('assets', {
      organisationId: args.organisationId,
      missionId,
      name: '[Demo] Wind Turbine A',
      assetType: 'Wind Turbine',
      manufacturer: 'Demo Manufacturer',
      model: 'DT-100',
      criticality: 'critical',
      lifecycleStatus: 'operational',
      sourceType: 'Simulation',
      operatingContext: { regime: 'Baseload offshore', availabilityTarget: 0.97 },
      createdAt: now,
      createdBy: userId,
    });
    const turbineB = await ctx.db.insert('assets', {
      organisationId: args.organisationId,
      missionId,
      name: '[Demo] Wind Turbine B',
      assetType: 'Wind Turbine',
      manufacturer: 'Demo Manufacturer',
      model: 'DT-100',
      criticality: 'high',
      lifecycleStatus: 'maintenance',
      sourceType: 'Simulation',
      operatingContext: { regime: 'Baseload offshore', availabilityTarget: 0.95 },
      createdAt: now,
      createdBy: userId,
    });

    await ctx.db.insert('sensors', {
      organisationId: args.organisationId,
      assetId: turbineA,
      channel: 'Vibration',
      unit: 'mm/s',
      location: 'Bearing housing',
      status: 'active',
      createdAt: now,
      createdBy: userId,
    });
    await ctx.db.insert('sensors', {
      organisationId: args.organisationId,
      assetId: turbineA,
      channel: 'Temperature',
      unit: '°C',
      location: 'Generator winding',
      status: 'active',
      createdAt: now,
      createdBy: userId,
    });
    await ctx.db.insert('sensors', {
      organisationId: args.organisationId,
      assetId: turbineB,
      channel: 'Vibration',
      unit: 'mm/s',
      location: 'Bearing housing',
      status: 'active',
      createdAt: now,
      createdBy: userId,
    });

    // Demo decision alternatives so the Decision Workspace has a comparison
    // ready out of the box (clearly [Demo]-labelled like the rest).
    const scheduleInspectionAlt = await ctx.db.insert('decisionAlternatives', {
      organisationId: args.organisationId,
      assetId: turbineA,
      name: '[Demo] Schedule vibration inspection',
      description: 'Demo option: inspect the bearing housing within the decision window.',
      actionType: 'Information Gathering',
      estimatedCost: 'Low',
      estimatedDowntime: 0,
      safetyImpact: 'Low',
      continuityImpact: 'Minimal Disruption',
      informationImpact: 'High',
      reversibility: 'High',
      timeRequirementDays: 2,
      uncertainties: ['[Demo] Weather may delay crew transfer'],
      assumptions: ['[Demo] Instrument availability'],
      createdAt: now,
      createdBy: userId,
    });
    await ctx.db.insert('decisionAlternatives', {
      organisationId: args.organisationId,
      assetId: turbineA,
      name: '[Demo] Monitor through the window',
      description: 'Demo option: continue monitoring with existing sensors only.',
      actionType: 'Monitor',
      estimatedCost: 'Low',
      estimatedDowntime: 0,
      safetyImpact: 'Low',
      continuityImpact: 'Positive',
      informationImpact: 'Low',
      reversibility: 'High',
      timeRequirementDays: 1,
      uncertainties: ['[Demo] Degradation may progress undetected'],
      assumptions: ['[Demo] Sensor suite remains healthy'],
      createdAt: now,
      createdBy: userId,
    });
    await ctx.db.insert('decisionAlternatives', {
      organisationId: args.organisationId,
      assetId: turbineA,
      name: '[Demo] Major component replacement',
      description: 'Demo option: replaces the gearbox — violates the demo downtime constraint.',
      actionType: 'Physical Intervention',
      estimatedCost: 'Very High',
      estimatedDowntime: 48,
      safetyImpact: 'High',
      continuityImpact: 'High Disruption',
      informationImpact: 'Low',
      reversibility: 'Low',
      timeRequirementDays: 7,
      uncertainties: ['[Demo] Parts lead time'],
      assumptions: ['[Demo] Crane availability'],
      createdAt: now,
      createdBy: userId,
    });
    await ctx.db.insert('decisionAlternatives', {
      organisationId: args.organisationId,
      assetId: turbineB,
      name: '[Demo] Thermography inspection',
      description: 'Demo option: thermal scan of the generator winding.',
      actionType: 'Information Gathering',
      estimatedCost: 'Low',
      estimatedDowntime: 0,
      safetyImpact: 'Low',
      continuityImpact: 'Minimal Disruption',
      informationImpact: 'High',
      reversibility: 'High',
      timeRequirementDays: 3,
      uncertainties: ['[Demo] Ambient temperature affects readings'],
      assumptions: ['[Demo] Access platform available'],
      createdAt: now,
      createdBy: userId,
    });
    await ctx.db.insert('decisionAlternatives', {
      organisationId: args.organisationId,
      assetId: turbineB,
      name: '[Demo] Planned maintenance slot',
      description: 'Demo option: defer to the next planned maintenance window.',
      actionType: 'Physical Intervention',
      estimatedCost: 'Moderate',
      estimatedDowntime: 12,
      safetyImpact: 'Moderate',
      continuityImpact: 'Moderate Disruption',
      informationImpact: 'Moderate',
      reversibility: 'Moderate',
      timeRequirementDays: 10,
      uncertainties: ['[Demo] Slot may be reclaimed'],
      assumptions: ['[Demo] Crew roster confirmed'],
      createdAt: now,
      createdBy: userId,
    });

    // Demo decision + linked Inspect intervention so the Intervention Centre
    // and the decision → intervention → inspection chain are ready to explore.
    const demoDecisionId = await ctx.db.insert('decisions', {
      organisationId: args.organisationId,
      assetId: turbineA,
      missionId,
      disposition: 'Select',
      selectedAlternativeId: scheduleInspectionAlt,
      rationale:
        '[Demo] Bearing vibration trend warrants a physical inspection inside the decision window; monitoring alone leaves the degradation path unverified.',
      contextSnapshot: {
        demo: true,
        capturedAt: now,
        capturedBy: userId,
      },
      actorId: userId,
      decidedAt: now,
      decisionEngineVersion: 'baseline-v0.1',
      createdAt: now,
      createdBy: userId,
    });
    await ctx.db.insert('interventions', {
      organisationId: args.organisationId,
      assetId: turbineA,
      decisionId: demoDecisionId,
      type: 'Inspect',
      status: 'scheduled',
      scheduledAt: now + 2 * 24 * 60 * 60 * 1000,
      informationEffects:
        '[Demo] Ultrasonic + vibration readings of the bearing housing will be published as inspection evidence.',
      createdAt: now,
      createdBy: userId,
    });

    await recordAudit(ctx, args.organisationId, userId, 'demo.seedWorkspace', missionId);
    return missionId;
  },
});
