import { mutation } from './_generated/server';
import { v } from 'convex/values';
import { requireMembership } from './auth';
import { recordAudit } from './audit';
import { buildDatasetManifest } from '../../../packages/core/src/learning/manifest';
import { computeReproducibilityHash } from '../../../packages/core/src/learning/trainingRun';
import type { SplitStrategy, TrainingRunConfig } from '../../../packages/core/src/learning/types';
import type { Id } from './_generated/dataModel';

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

    // Demo outcome linked to the decision (AEG-REQ-046) with a counterfactual
    // estimate, prediction comparison and limitations (AEG-REQ-048/049/050).
    await ctx.db.insert('outcomes', {
      organisationId: args.organisationId,
      assetId: turbineA,
      decisionId: demoDecisionId,
      observationWindowStart: now - 7 * 24 * 60 * 60 * 1000,
      observationWindowEnd: now,
      observedCondition:
        '[Demo] Bearing vibration trend held within the expected band through the window; no escalation required.',
      failureEvents: [],
      maintenanceEvents: ['[Demo] No physical maintenance performed in window'],
      evaluationMethod: '[Demo] Post-window review against inspection schedule and sensor trend',
      outcomeQuality: 'medium',
      consequenceMode: 'simulated',
      counterfactual: {
        label: '[Demo] No-intervention baseline',
        estimatedOutcome:
          '[Demo] Estimated: vibration would have drifted 12% higher without the inspection decision',
        method: '[Demo] Judgment-based estimate from the pre-decision trend (estimate, not observed)',
        isEstimate: true,
      },
      limitations: [
        '[Demo] Single observation window on one asset',
        '[Demo] Counterfactual is an estimate, not a controlled comparison',
      ],
      predictionComparison: {
        predictionSummary:
          '[Demo] Frozen prediction: stable-to-early degradation within the 14-day window',
        observedSummary: '[Demo] Observed: stable trend, no new evidence required',
        accuracy: 'as-predicted',
        notes: '[Demo] Prediction horizon fully covered by the observation window',
      },
      recordedAt: now,
      createdAt: now,
      createdBy: userId,
    });

    // A second executed intervention with no outcome yet, so the Outcome
    // Centre shows an explicitly unresolved entry (AEG-ACC-031).
    const demoDecisionB = await ctx.db.insert('decisions', {
      organisationId: args.organisationId,
      assetId: turbineB,
      missionId,
      disposition: 'Defer',
      rationale:
        '[Demo] Generator winding temperature trend warrants monitoring only within this window.',
      contextSnapshot: { demo: true, capturedAt: now, capturedBy: userId },
      actorId: userId,
      decidedAt: now - 6 * 24 * 60 * 60 * 1000,
      decisionEngineVersion: 'baseline-v0.1',
      createdAt: now - 6 * 24 * 60 * 60 * 1000,
      createdBy: userId,
    });
    await ctx.db.insert('interventions', {
      organisationId: args.organisationId,
      assetId: turbineB,
      decisionId: demoDecisionB,
      type: 'Monitor',
      status: 'completed',
      scheduledAt: now - 5 * 24 * 60 * 60 * 1000,
      startedAt: now - 5 * 24 * 60 * 60 * 1000,
      completedAt: now - 4 * 24 * 60 * 60 * 1000,
      informationEffects: '[Demo] Continuous monitoring completed; no physical change.',
      createdAt: now - 6 * 24 * 60 * 60 * 1000,
      createdBy: userId,
    });

    // A ready [Demo] experiment so the Research workspace has a matched
    // group to run out of the box (AEG-REQ-051; limitations recorded
    // up front per AEG-REQ-056).
    await ctx.db.insert('experiments', {
      organisationId: args.organisationId,
      name: '[Demo] Baseline vs reactive vs threshold',
      objective:
        'Demo experiment: run baseline, reactive and threshold policies on identical seeds to compare decision counts and failure timing under equivalent conditions (AEG-REQ-054).',
      scenarioVersion: 'scenario-v0.1',
      seedSet: [7, 13],
      policyVersions: ['aegis-baseline-v0.1', 'reactive-v0.1', 'threshold-v0.1'],
      modelVersions: ['estimator-baseline-v0.1'],
      configuration: { maxDays: 60 },
      limitations: [
        '[Demo] Simulation-only comparison on two seeds — illustrative, not statistically powered',
        '[Demo] Sample size too small for superiority claims (AEG-ACC-035)',
      ],
      status: 'ready',
      createdAt: now,
      createdBy: userId,
    });

    // Learning workspace: one training dataset, one operational dataset, a
    // pending model (evaluate → approve → deploy flow ready to walk) and an
    // approved+deployed model of the same family (rollback target), plus one
    // piece of advisory expert feedback (AEG-REQ-057..062, AEG-ACC-038).
    const demoLabelDefinition =
      '[Demo] Degradation stage: Healthy|Early|Moderate|Severe|Critical';
    const demoSourceVersions = ['[Demo] simulation-v0.1', '[Demo] estimator-v0.3'];
    const demoFeatureSchema = ['vibration', 'temperature', 'load', 'speed'];
    const demoSplit: SplitStrategy = {
      kind: 'asset',
      groupBy: 'assetId',
      description: '[Demo] Hold out complete assets so correlated reads never cross the split',
    };
    const demoTrainManifest = buildDatasetManifest({
      name: '[Demo] Bearing labels (training)',
      dataRole: 'training',
      schemaVersion: 'dataset-schema-v1',
      labelDefinition: demoLabelDefinition,
      sourceRecords: ['[Demo] obs-1', '[Demo] obs-2', '[Demo] obs-3'],
      sourceDomain: 'Simulation',
      sourceVersions: demoSourceVersions,
      featureSchema: demoFeatureSchema,
      rowCount: 3,
      generationMethod: '[Demo] export-simulation-window',
      generatedAt: now,
      split: demoSplit,
      limitations: ['[Demo] Simulation-only data — not real operational validation'],
    });
    const demoValidationManifest = buildDatasetManifest({
      name: '[Demo] Bearing labels (validation)',
      dataRole: 'validation',
      schemaVersion: 'dataset-schema-v1',
      labelDefinition: demoLabelDefinition,
      sourceRecords: ['[Demo] obs-4', '[Demo] obs-5'],
      sourceDomain: 'Simulation',
      sourceVersions: demoSourceVersions,
      featureSchema: demoFeatureSchema,
      rowCount: 2,
      generationMethod: '[Demo] export-simulation-window',
      generatedAt: now,
      split: demoSplit,
      limitations: ['[Demo] Simulation-only data — not real operational validation'],
    });
    const demoTestManifest = buildDatasetManifest({
      name: '[Demo] Bearing labels (test)',
      dataRole: 'test',
      schemaVersion: 'dataset-schema-v1',
      labelDefinition: demoLabelDefinition,
      sourceRecords: ['[Demo] obs-6', '[Demo] obs-7'],
      sourceDomain: 'Simulation',
      sourceVersions: demoSourceVersions,
      featureSchema: demoFeatureSchema,
      rowCount: 2,
      generationMethod: '[Demo] export-simulation-window',
      generatedAt: now,
      split: demoSplit,
      limitations: ['[Demo] Simulation-only data — not real operational validation'],
    });
    const demoTrainSet = await ctx.db.insert('datasetVersions', {
      organisationId: args.organisationId,
      name: '[Demo] Bearing labels (training)',
      sourceRecords: ['[Demo] obs-1', '[Demo] obs-2', '[Demo] obs-3'],
      schemaVersion: 'dataset-schema-v1',
      labelDefinition: demoLabelDefinition,
      dataRole: 'training',
      split: demoSplit,
      qualityReport: { missingValues: 0, duplicateRecords: 0 },
      manifest: demoTrainManifest,
      createdAt: now,
      createdBy: userId,
    });
    const demoValidationSet = await ctx.db.insert('datasetVersions', {
      organisationId: args.organisationId,
      name: '[Demo] Bearing labels (validation)',
      sourceRecords: ['[Demo] obs-4', '[Demo] obs-5'],
      schemaVersion: 'dataset-schema-v1',
      labelDefinition: demoLabelDefinition,
      dataRole: 'validation',
      split: demoSplit,
      manifest: demoValidationManifest,
      createdAt: now,
      createdBy: userId,
    });
    const demoTestSet = await ctx.db.insert('datasetVersions', {
      organisationId: args.organisationId,
      name: '[Demo] Bearing labels (test)',
      sourceRecords: ['[Demo] obs-6', '[Demo] obs-7'],
      schemaVersion: 'dataset-schema-v1',
      labelDefinition: demoLabelDefinition,
      dataRole: 'test',
      split: demoSplit,
      manifest: demoTestManifest,
      createdAt: now,
      createdBy: userId,
    });
    await ctx.db.insert('datasetVersions', {
      organisationId: args.organisationId,
      name: '[Demo] Recent operations (operational)',
      sourceRecords: ['[Demo] ops-1', '[Demo] ops-2'],
      schemaVersion: 'dataset-schema-v1',
      labelDefinition: '[Demo] Operational window labels for drift checking',
      dataRole: 'operational',
      createdAt: now,
      createdBy: userId,
    });
    await ctx.db.insert('datasetQualityReviews', {
      organisationId: args.organisationId,
      datasetVersionId: demoTrainSet,
      checks: [
        { kind: 'schema', status: 'pass', detail: '[Demo] All required columns present' },
        { kind: 'missingness', status: 'pass', detail: '[Demo] No missing values in label window' },
        { kind: 'duplicates', status: 'pass', detail: '[Demo] No duplicate observation ids' },
        { kind: 'leakage', status: 'pass', detail: '[Demo] Asset-level split verified' },
        { kind: 'label', status: 'warn', detail: '[Demo] Labels are simulation-derived' },
      ],
      status: 'warn',
      notes: '[Demo] Simulation labels — review before being treated as operational truth',
      reviewerId: userId,
      reviewedAt: now,
      createdAt: now,
      createdBy: userId,
    });
    // Stage 6 label review (AEG-ACC-038): a proposed relabel stays pending
    // until an explicit decision — expert feedback is never auto-truth.
    await ctx.db.insert('labelReviews', {
      organisationId: args.organisationId,
      datasetVersionId: demoTrainSet,
      recordRef: '[Demo] obs-2',
      previousLabel: 'Early',
      proposedLabel: 'Moderate',
      status: 'pending',
      confidence: 0.8,
      rationale: '[Demo] Inspection found pitting consistent with moderate wear',
      reviewerId: userId,
      createdAt: now,
      createdBy: userId,
    });
    await ctx.db.insert('labelReviews', {
      organisationId: args.organisationId,
      datasetVersionId: demoTrainSet,
      recordRef: '[Demo] obs-6',
      previousLabel: 'Moderate',
      proposedLabel: 'Severe',
      status: 'confirmed',
      confidence: 0.9,
      rationale: '[Demo] Vibration signature and thermal trend confirm severe wear',
      reviewerId: userId,
      decisionNote: '[Demo] Cross-checked against inspection report',
      decidedAt: now - 60 * 60 * 1000,
      decidedBy: userId,
      createdAt: now - 2 * 60 * 60 * 1000,
      createdBy: userId,
    });
    const demoCandidateModel = await ctx.db.insert('modelVersions', {
      organisationId: args.organisationId,
      modelType: 'gradient_boosting_regressor',
      target: 'degradation_at_horizon',
      trainingDatasetVersionId: demoTrainSet,
      featureSchemaVersion: 'features-v1',
      trainingConfig: { learningRate: 0.05, maxDepth: 6 },
      metrics: { mae: 0.041, r2: 0.89 },
      calibrationReport: { binnedReliability: 'acceptable' },
      evaluationStatus: 'not_evaluated',
      approvalStatus: 'pending',
      deploymentStatus: 'not_deployed',
      createdAt: now - 3 * 24 * 60 * 60 * 1000,
      createdBy: userId,
    });
    const demoDeployedModel = await ctx.db.insert('modelVersions', {
      organisationId: args.organisationId,
      modelType: 'gradient_boosting_regressor',
      target: 'degradation_at_horizon',
      trainingDatasetVersionId: demoTrainSet,
      featureSchemaVersion: 'features-v1',
      trainingConfig: { learningRate: 0.08, maxDepth: 5 },
      metrics: { mae: 0.047, r2: 0.87 },
      calibrationReport: { binnedReliability: 'acceptable' },
      driftReport: { psi: 0.05, status: 'stable' },
      failureCases: ['[Demo] Under-predicts rapid degradation after day 40'],
      evaluationStatus: 'passed',
      evaluationGates: [
        { name: 'mae', comparator: 'lte', threshold: 0.05, actual: 0.047, passed: true },
        { name: 'r2', comparator: 'gte', threshold: 0.85, actual: 0.87, passed: true },
      ],
      evaluatedAt: now - 2 * 24 * 60 * 60 * 1000,
      approvalStatus: 'approved',
      approvalDecidedAt: now - 2 * 24 * 60 * 60 * 1000,
      approvalDecidedBy: userId,
      deploymentStatus: 'deployed',
      deployedAt: now - 24 * 60 * 60 * 1000,
      deployedBy: userId,
      createdAt: now - 4 * 24 * 60 * 60 * 1000,
      createdBy: userId,
    });
    await ctx.db.insert('modelFeedback', {
      organisationId: args.organisationId,
      modelVersionId: demoDeployedModel,
      expertId: userId,
      expertRole: 'admin',
      category: 'disagreement',
      rationale:
        '[Demo] The deployed model under-predicts degradation after the inspection window closes — observed on the turbineB monitoring record.',
      isGroundTruth: false,
      createdAt: now - 12 * 60 * 60 * 1000,
      createdBy: userId,
    });

    // Stage 6: a completed, reproducible training run with baseline
    // comparison, subgroup metrics, calibration and artefact provenance.
    // Completion is metadata only — it does not promote or deploy a model.
    const demoRunConfig: TrainingRunConfig = {
      name: '[Demo] Baseline vs gradient boosting',
      modelType: 'gradient_boosting_regressor',
      targetDefinition: '[Demo] Degradation stage at a 14-day horizon',
      featureSchemaVersion: 'features-v1',
      datasetChecksums: [
        demoTrainManifest.checksum,
        demoValidationManifest.checksum,
        demoTestManifest.checksum,
      ],
      datasetRoles: ['training', 'validation', 'test'],
      split: demoSplit,
      seed: 7,
      codeVersion: '[Demo] aegis-training-v0.1',
      hyperparameters: { nEstimators: 120, maxDepth: 5, learningRate: 0.08 },
      libraryVersions: ['aegis-core@0.0.1'],
      limitations: [
        '[Demo] Simulation-only data — no operational validation',
        '[Demo] Small sample size; metrics are illustrative (AEG-ACC-035)',
      ],
    };
    await ctx.db.insert('trainingRuns', {
      organisationId: args.organisationId,
      name: demoRunConfig.name,
      modelType: demoRunConfig.modelType,
      targetDefinition: demoRunConfig.targetDefinition,
      trainingDatasetVersionId: demoTrainSet,
      validationDatasetVersionId: demoValidationSet,
      testDatasetVersionId: demoTestSet,
      datasetChecksums: demoRunConfig.datasetChecksums,
      featureSchemaVersion: demoRunConfig.featureSchemaVersion,
      splitStrategy: demoSplit,
      seed: demoRunConfig.seed,
      codeVersion: demoRunConfig.codeVersion,
      hyperparameters: demoRunConfig.hyperparameters,
      libraryVersions: demoRunConfig.libraryVersions,
      limitations: demoRunConfig.limitations,
      status: 'completed',
      metrics: { mae: 0.041, rmse: 0.062 },
      baselineComparison: {
        name: '[Demo] persistence',
        metrics: { mae: 0.083, rmse: 0.104 },
      },
      subgroupMetrics: {
        '[Demo] turbineA': { n: 2, mae: 0.035, rmse: 0.05, bias: 0.01 },
        '[Demo] turbineB': { n: 2, mae: 0.047, rmse: 0.07, bias: -0.01 },
      },
      calibrationReport: {
        bins: [{ lower: 0.8, upper: 0.9, count: 2, meanPredicted: 0.85, observedRate: 0.5 }],
        brierScore: 0.12,
        expectedCalibrationError: 0.08,
      },
      artefact: {
        location: '[Demo] artefacts/baseline-v0.1/model.json',
        checksum: '[Demo] fnv1a32:demoartefact',
        byteSize: 2048,
      },
      failureCases: ['[Demo] Under-predicts rapid degradation after day 40'],
      reproducibilityHash: computeReproducibilityHash(demoRunConfig),
      completedAt: now - 6 * 60 * 60 * 1000,
      createdAt: now - 8 * 60 * 60 * 1000,
      createdBy: userId,
    });

    // Stage 7 shadow monitoring: the pending candidate and the deployed
    // incumbent were observed on the same asset/time so their errors compare
    // directly. Shadow rows never enter `predictions` and never drive action.
    const shadowProvenance = (modelVersion: string) => ({
      modelId: '[Demo] bearing-degradation',
      modelVersion,
      modelType: 'gradient_boosting_regressor',
      target: 'degradation_at_horizon',
      featureSchemaVersion: 'features-v1',
      source: 'simulation' as const,
      trainingRunId: '[Demo] run-1',
      trainingDatasetChecksum: demoTrainManifest.checksum,
      artefactChecksum: '[Demo] fnv1a32:demoartefact',
    });
    const observedAt1 = now - 5 * 60 * 60 * 1000;
    const observedAt2 = now - 3 * 60 * 60 * 1000;
    type ShadowSeedRow = {
      candidateModelVersionId: Id<'modelVersions'>;
      incumbentModelVersionId?: Id<'modelVersions'>;
      predicted:
        | { kind: 'point'; value: number }
        | { kind: 'distribution'; mean: number; stdDev: number };
      interval?: { lower: number; upper: number; level: number };
      provenance: {
        modelId: string;
        modelVersion: string;
        modelType: string;
        target: string;
        featureSchemaVersion: string;
        source: 'simulation';
        trainingRunId: string;
        trainingDatasetChecksum: string;
        artefactChecksum: string;
      };
      inferredAt: number;
      observation: { value: number; observedAt: number } | null;
    };
    const shadowRows: ShadowSeedRow[] = [
      {
        candidateModelVersionId: demoCandidateModel,
        incumbentModelVersionId: demoDeployedModel,
        predicted: { kind: 'point' as const, value: 0.6 },
        interval: { lower: 0.45, upper: 0.75, level: 0.95 },
        provenance: shadowProvenance('[Demo] candidate-v0.2'),
        inferredAt: observedAt1 - 24 * 60 * 60 * 1000,
        observation: { value: 0.55, observedAt: observedAt1 },
      },
      {
        candidateModelVersionId: demoCandidateModel,
        incumbentModelVersionId: demoDeployedModel,
        predicted: { kind: 'point' as const, value: 0.7 },
        interval: { lower: 0.5, upper: 0.8, level: 0.95 },
        provenance: shadowProvenance('[Demo] candidate-v0.2'),
        inferredAt: observedAt2 - 24 * 60 * 60 * 1000,
        observation: { value: 0.72, observedAt: observedAt2 },
      },
      {
        candidateModelVersionId: demoCandidateModel,
        incumbentModelVersionId: demoDeployedModel,
        predicted: { kind: 'distribution' as const, mean: 0.65, stdDev: 0.06 },
        interval: { lower: 0.5, upper: 0.8, level: 0.95 },
        provenance: shadowProvenance('[Demo] candidate-v0.2'),
        inferredAt: now - 60 * 60 * 1000,
        observation: null,
      },
      {
        candidateModelVersionId: demoDeployedModel,
        predicted: { kind: 'point' as const, value: 0.8 },
        provenance: shadowProvenance('[Demo] incumbent-v0.1'),
        inferredAt: observedAt1 - 24 * 60 * 60 * 1000,
        observation: { value: 0.55, observedAt: observedAt1 },
      },
      {
        candidateModelVersionId: demoDeployedModel,
        predicted: { kind: 'point' as const, value: 0.6 },
        provenance: shadowProvenance('[Demo] incumbent-v0.1'),
        inferredAt: observedAt2 - 24 * 60 * 60 * 1000,
        observation: { value: 0.72, observedAt: observedAt2 },
      },
    ];
    for (const row of shadowRows) {
      let observation = undefined;
      if (row.observation) {
        const central =
          row.predicted.kind === 'point' ? row.predicted.value : row.predicted.mean;
        const { value, observedAt } = row.observation;
        const error = central - value;
        observation = {
          value,
          observedAt,
          error,
          absoluteError: Math.abs(error),
          ...(row.interval
            ? { intervalCovered: value >= row.interval.lower && value <= row.interval.upper }
            : {}),
          leadTime: observedAt - row.inferredAt,
          recordedAt: observedAt + 60 * 60 * 1000,
          recordedBy: userId,
        };
      }
      await ctx.db.insert('shadowEvaluations', {
        organisationId: args.organisationId,
        assetId: turbineA,
        candidateModelVersionId: row.candidateModelVersionId,
        incumbentModelVersionId: row.incumbentModelVersionId,
        target: 'degradation_at_horizon',
        horizon: { value: 14, unit: 'days' },
        predicted: row.predicted,
        interval: row.interval,
        provenance: row.provenance,
        limitations: ['[Demo] Simulation-only shadow observation'],
        inferredAt: row.inferredAt,
        status: observation ? 'observed' : 'pending_outcome',
        observation,
        createdAt: now,
        createdBy: userId,
      });
    }

    await recordAudit(ctx, args.organisationId, userId, 'demo.seedWorkspace', missionId);
    return missionId;
  },
});
