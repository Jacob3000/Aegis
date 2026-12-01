import { ComparativeExperimentRun, DecisionPolicy, PolicyInformationSnapshot, RequestedUrgencyCondition } from '../domain/policy';
import { SimulationEngine } from '../simulation/engine';
import { SimulationDataProvider } from '../simulation/provider';
import { SimulationConfig, defaultSimulationConfig } from '../simulation/models';
import { DecisionRecord } from '../domain/decision';
import { calculateResearchUrgency } from './decisionUrgency';
import { calculateEpistemicReliability } from './epistemicReliability';

export class ComparativeExperimentRunner {
    static async runMatchedGroup(
        experimentGroupId: string,
        config: SimulationConfig,
        policies: DecisionPolicy[],
        maxDays: number = 60,
        experimentalUrgencyContext?: {
            controlledUrgency?: number;
            requestedUrgencyCondition?: RequestedUrgencyCondition;
        }
    ): Promise<ComparativeExperimentRun[]> {
        const results: ComparativeExperimentRun[] = [];

        const safeConfig: SimulationConfig = {
            ...defaultSimulationConfig,
            ...(config || {}),
            noiseLevels: {
                ...defaultSimulationConfig.noiseLevels,
                ...(config?.noiseLevels || {})
            }
        };

        for (const policy of policies) {
            // Allow UI loop to process events
            await new Promise(r => setTimeout(r, 0));
            // Create a completely isolated engine instance for each policy with the SAME config
            const engine = new SimulationEngine(JSON.parse(JSON.stringify(safeConfig)));
            engine.getState().isPaused = false; // Ensure it runs autonomously
            
            const provider = new SimulationDataProvider(engine);

            const experimentRun: ComparativeExperimentRun = {
                experimentId: `exp-${experimentGroupId}-${config.scenarioId}-${policy.id}-s${config.seed}`,
                experimentGroupId,
                scenarioId: config.scenarioId,
                scenarioVersion: '1.0',
                seed: String(config.seed),
                policyId: policy.id,
                policyVersion: policy.version,
                simulationVersion: 'v0.1',
                estimatorVersion: 'v0.1',
                predictorVersion: 'v0.1',
                decisionEngineVersion: 'v0.1',
                interventionVersion: 'v0.1',
                outcomeEvaluationVersion: 'v0.1',
                comparativeDecisionEvaluationVersion: 'baseline-v0.1',
                actionDistribution: { 'Monitor': 0, 'Information Gathering': 0, 'Physical Intervention': 0 },
                decisionCount: 0,
                interventionCount: 0,
                numberOfInformationRequests: 0,
                numberOfInspections: 0,
                numberOfMaintenanceInterventions: 0,
                controlledUrgency: experimentalUrgencyContext?.controlledUrgency,
                requestedUrgencyCondition: experimentalUrgencyContext?.requestedUrgencyCondition,
                requestedReliabilityCondition: experimentalUrgencyContext?.requestedUrgencyCondition?.reliabilityCondition
            };

            let firstDecisionDay: number | undefined;
            let interventionDay: number | undefined;
            let interventionType: string | undefined;
            let failureDay: number | undefined;
            let hasPhysicalIntervention = false;
            let urgencyIndicator: number | undefined;

            for (let day = 1; day <= maxDays; day++) {
                engine.step();
                
                const state = engine.getState();
                const gt = state.groundTruth[day - 1];
                if (gt?.isFailed && failureDay === undefined) {
                    failureDay = day;
                }

                // Check if currently under maintenance to avoid spamming decisions
                const isUnderMaintenance = state.activeInterventions.some(i => i.status === 'Applied' && (i.type as string === 'Physical Intervention'));

                if (!isUnderMaintenance && !hasPhysicalIntervention) {
                    const situation = await (provider as any).getDecisionSituation('ast-sim-001');
                    
                    if (situation) {
                        const snapshot: PolicyInformationSnapshot = {
                            decisionId: `dec-${config.scenarioId}-${policy.id}-d${day}`,
                            simulationDay: day,
                            scenarioId: config.scenarioId,
                            assetId: 'ast-sim-001',
                            decisionSituation: JSON.parse(JSON.stringify(situation)),
                            controlledUrgency: experimentalUrgencyContext?.controlledUrgency,
                            requestedUrgencyCondition: experimentalUrgencyContext?.requestedUrgencyCondition
                        };

                        const recommendation = policy.evaluate(snapshot);
                        experimentRun.decisionCount = (experimentRun.decisionCount || 0) + 1;
                        
                        const actionName = recommendation.actionType === 'Information Gathering' && (recommendation as any).reason?.includes('Inspection') ? 'Inspection' : recommendation.actionType;
                        
                        if (experimentRun.actionDistribution) {
                            experimentRun.actionDistribution[recommendation.actionType] = (experimentRun.actionDistribution[recommendation.actionType] || 0) + 1;
                        }
                        
                        if (firstDecisionDay === undefined) {
                            firstDecisionDay = day;
                            experimentRun.firstDecisionType = recommendation.actionType;
                            urgencyIndicator = calculateResearchUrgency(snapshot);
                            experimentRun.decisionUrgencyIndicator = urgencyIndicator;
                            experimentRun.controlledUrgency = snapshot.controlledUrgency;
                            experimentRun.requestedUrgencyCondition = snapshot.requestedUrgencyCondition;
                            experimentRun.decisionWindow = snapshot.decisionSituation.timeAvailableDays;
                            
                            const trace = (recommendation as any).rationaleTrace 
                                ? { ...(recommendation as any).rationaleTrace }
                                : {};
                            
                            if (snapshot.requestedUrgencyCondition) {
                                trace.requestedUrgencyCondition = snapshot.requestedUrgencyCondition;
                            }
                            if (snapshot.controlledUrgency !== undefined) {
                                trace.controlledUrgency = snapshot.controlledUrgency;
                            }
                            trace.resultingUrgency = urgencyIndicator;
                            if (!trace.resultingUrgencyBand) {
                                let band: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL' = 'LOW';
                                if (urgencyIndicator >= 81) band = 'CRITICAL';
                                else if (urgencyIndicator >= 61) band = 'HIGH';
                                else if (urgencyIndicator >= 31) band = 'MODERATE';
                                trace.resultingUrgencyBand = band;
                            }

                            const isStage4D = policy.id === 'aegis-stage4d-v0.1';
                            const isBaseline = policy.id === 'aegis-baseline';

                            let epistemic = trace.epistemicReliability;
                            if (epistemic === undefined && !isStage4D && !isBaseline) {
                                epistemic = calculateEpistemicReliability(snapshot);
                                trace.epistemicReliability = epistemic;
                            } else if (isStage4D || isBaseline) {
                                epistemic = null;
                                trace.epistemicReliability = null;
                            }

                            experimentRun.rationaleTrace = trace;
                            experimentRun.actionPosture = trace.decisionActionPosture ?? (isStage4D || isBaseline ? null : (trace.actionPosture?.posture ?? trace.actionPosture ?? null));
                            experimentRun.diagnosticActionPosture = trace.diagnosticActionPosture ?? (isStage4D || isBaseline ? null : (trace.actionPosture?.posture ?? trace.actionPosture ?? null));
                            experimentRun.decisionActionPosture = trace.decisionActionPosture ?? (isStage4D || isBaseline ? null : (trace.actionPosture?.posture ?? trace.actionPosture ?? null));
                            
                            experimentRun.epistemicReliabilityLevel = epistemic?.reliabilityLevel ?? null;
                            experimentRun.epistemicReliabilityScore = epistemic?.reliabilityScore ?? null;
                            experimentRun.actualEpistemicReliabilityScore = isStage4D || isBaseline ? null : (epistemic?.reliabilityScore ?? null);
                            experimentRun.actualEpistemicReliabilityBand = isStage4D || isBaseline ? null : (epistemic?.reliabilityLevel ?? null);
                            
                            if (experimentRun.requestedReliabilityCondition && experimentRun.actualEpistemicReliabilityBand) {
                                experimentRun.isReliabilityConditionMet = experimentRun.requestedReliabilityCondition === experimentRun.actualEpistemicReliabilityBand;
                            } else if (isStage4D || isBaseline) {
                                experimentRun.isReliabilityConditionMet = true;
                            }

                            experimentRun.isUrgencyEpistemicConflict = trace.decisionConflict !== undefined ? trace.decisionConflict : (isStage4D || isBaseline ? null : (trace.isUrgencyEpistemicConflict ?? null));
                            experimentRun.diagnosticConflict = trace.diagnosticConflict !== undefined ? trace.diagnosticConflict : (isStage4D || isBaseline ? null : (trace.isUrgencyEpistemicConflict ?? null));
                            experimentRun.decisionConflict = trace.decisionConflict !== undefined ? trace.decisionConflict : (isStage4D || isBaseline ? null : (trace.isUrgencyEpistemicConflict ?? null));
                            
                            experimentRun.urgencyEpistemicEvaluationVersion = trace.urgencyEpistemicEvaluationVersion ?? null;
                            experimentRun.epistemicReliabilityVersion = trace.epistemicReliabilityVersion ?? null;
                            experimentRun.actionPostureVersion = trace.actionPostureVersion ?? null;
                        }

                        if (recommendation.actionType !== 'Monitor') {
                            const hasPending = state.activeInterventions.some(i => i.status === 'Pending' || i.status === 'Scheduled');
                            
                            if (!hasPending) {
                                experimentRun.interventionCount = (experimentRun.interventionCount || 0) + 1;
                                if (recommendation.actionType === 'Information Gathering') {
                                    experimentRun.numberOfInformationRequests = (experimentRun.numberOfInformationRequests || 0) + 1;
                                }
                                if (recommendation.actionType === 'Physical Intervention') {
                                    experimentRun.numberOfMaintenanceInterventions = (experimentRun.numberOfMaintenanceInterventions || 0) + 1;
                                    hasPhysicalIntervention = true;
                                    interventionDay = day;
                                    interventionType = recommendation.actionType;
                                    if (experimentRun.firstInterventionDay === undefined) {
                                        experimentRun.firstInterventionDay = day;
                                        experimentRun.firstInterventionType = recommendation.actionType;
                                    }
                                    
                                    experimentRun.decisionTimeSnapshot = snapshot;
                                    experimentRun.recommendation = recommendation;
                                    if ((recommendation as any).rationaleTrace) {
                                        const trace = { ...(recommendation as any).rationaleTrace };
                                        if (snapshot.requestedUrgencyCondition) trace.requestedUrgencyCondition = snapshot.requestedUrgencyCondition;
                                        if (snapshot.controlledUrgency !== undefined) trace.controlledUrgency = snapshot.controlledUrgency;
                                        trace.resultingUrgency = urgencyIndicator;
                                        experimentRun.rationaleTrace = trace;
                                    }
                                } else if (!hasPhysicalIntervention) {
                                    if (experimentRun.firstInterventionDay === undefined) {
                                        experimentRun.firstInterventionDay = day;
                                        experimentRun.firstInterventionType = recommendation.actionType;
                                    }
                                    if (!experimentRun.decisionTimeSnapshot) {
                                        experimentRun.decisionTimeSnapshot = snapshot;
                                        experimentRun.recommendation = recommendation;
                                        if ((recommendation as any).rationaleTrace) {
                                            const trace = { ...(recommendation as any).rationaleTrace };
                                            if (snapshot.requestedUrgencyCondition) trace.requestedUrgencyCondition = snapshot.requestedUrgencyCondition;
                                            if (snapshot.controlledUrgency !== undefined) trace.controlledUrgency = snapshot.controlledUrgency;
                                            trace.resultingUrgency = urgencyIndicator;
                                            experimentRun.rationaleTrace = trace;
                                        }
                                    }
                                }
                                
                                const record: DecisionRecord = {
                                    recordId: snapshot.decisionId,
                                    timestamp: new Date().toISOString(),
                                    simulationDay: day,
                                    situationSnapshot: snapshot.decisionSituation,
                                    informationRequests: [],
                                    humanDecision: {
                                        decisionId: snapshot.decisionId,
                                        selectedAlternativeId: recommendation.selectedAlternativeId,
                                        decisionMaker: policy.id,
                                        decisionTime: new Date().toISOString(),
                                        reason: recommendation.reason,
                                        differedFromAegis: policy.id !== 'aegis-baseline',
                                        decisionStatus: 'Decided',
                                        selectedAtSimulationDay: day
                                    }
                                };
                                
                                await (provider as any).saveDecisionRecord(record);
                                
                                await (provider as any).saveIntervention({
                                    interventionId: `int-${snapshot.decisionId}`,
                                    decisionId: snapshot.decisionId,
                                    simulationDay: day,
                                    interventionType: recommendation.actionType,
                                    targetAssetId: 'ast-sim-001',
                                    requestedAt: new Date().toISOString(),
                                    status: 'Pending',
                                    sourceAlternativeId: recommendation.selectedAlternativeId
                                });
                            }
                        }
                    }
                }
            }

            // After 60 days, get outcomes
            const outcomes = await (provider as any).getOutcomeRecords('ast-sim-001');
            const outcome = outcomes && outcomes.length > 0 ? (outcomes.find((o: any) => o.classification !== 'Attribution Ambiguous' && o.classification !== 'Stable') || outcomes[outcomes.length - 1]) : undefined;

            experimentRun.firstDecisionDay = firstDecisionDay;
            experimentRun.interventionDay = interventionDay;
            experimentRun.interventionType = interventionType;
            experimentRun.failureDay = failureDay;
            
            if (interventionDay !== undefined && failureDay !== undefined && failureDay > interventionDay) {
                experimentRun.interventionLeadTime = failureDay - interventionDay;
            }

            if (outcome) {
                experimentRun.outcomeId = outcome.outcomeId;
                experimentRun.classification = outcome.classification;
            }
            
            const gtHistory = engine.getState().groundTruth;
            let peakDegradation = 0;
            let failureOccurred = false;
            let overallFailureDay = undefined;
            for (const gt of gtHistory) {
                if (gt.degradation > peakDegradation) peakDegradation = gt.degradation;
                if (gt.isFailed && !failureOccurred) {
                    failureOccurred = true;
                    overallFailureDay = gt.day;
                }
            }
            
            experimentRun.metrics = {
                initialDegradation: gtHistory.length > 0 ? gtHistory[0].degradation : 0,
                finalDegradation: gtHistory.length > 0 ? gtHistory[gtHistory.length - 1].degradation : 0,
                peakDegradation: peakDegradation,
                isFailed: failureOccurred,
                operationalDays: gtHistory.filter(g => !g.isFailed && g.regime !== 'Maintenance').length,
                unavailableDays: gtHistory.filter(g => g.isFailed || g.regime === 'Maintenance').length,
                maintenanceDowntime: gtHistory.filter(g => g.regime === 'Maintenance').length,
                simulatedInterventionEffect: outcome?.simulatedInterventionEffect?.degradationDifference || 0,
                continuityConsequence: outcome?.continuityConsequence || 0,
                counterfactualFailed: outcome?.counterfactualMetrics?.failureOccurred || false,
                counterfactualFinalDegradation: outcome?.counterfactualMetrics?.finalDegradation || 0
            };
            
            if (failureOccurred && !experimentRun.classification) {
                experimentRun.classification = 'Failed';
            } else if (!experimentRun.classification) {
                experimentRun.classification = 'Stable';
            }

            results.push(experimentRun);
        }

        return results;
    }

    static async runMultiSeedGroup(
        experimentGroupId: string,
        baseConfig: SimulationConfig,
        seeds: number[],
        policies: DecisionPolicy[],
        maxDays: number = 60
    ): Promise<ComparativeExperimentRun[]> {
        let allResults: ComparativeExperimentRun[] = [];
        for (const seed of seeds) {
            const config = { ...baseConfig, seed };
            const results = await this.runMatchedGroup(`${experimentGroupId}-seed-${seed}`, config, policies, maxDays);
            allResults = allResults.concat(results);
        }
        return allResults;
    }

    static async runAccelerationSweep(
        experimentGroupId: string,
        baseConfig: SimulationConfig,
        pValues: number[],
        seeds: number[],
        policies: DecisionPolicy[],
        maxDays: number = 60
    ): Promise<ComparativeExperimentRun[]> {
        let allResults: ComparativeExperimentRun[] = [];
        for (const p of pValues) {
            for (const seed of seeds) {
                const config = { ...baseConfig, seed, p };
                const results = await this.runMatchedGroup(`${experimentGroupId}-p${p}-seed${seed}`, config, policies, maxDays);
                allResults = allResults.concat(results);
            }
        }
        return allResults;
    }

    // ==========================================
    // STAGE 4E EXPERIMENT RUNNERS
    // ==========================================

    /**
     * Experiment A: Urgency x Epistemic Reliability Matrix (8 combinations)
     */
    static async runUrgencyEpistemicMatrix(
        experimentGroupId: string,
        baseConfig: SimulationConfig,
        policies: DecisionPolicy[],
        seeds: number[] = [1],
        onProgress?: (info: { current: number; total: number; conditionName: string; percent: number }) => void
    ): Promise<ComparativeExperimentRun[]> {
        const matrixConditions: Array<{
            name: string;
            urgencyBand: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
            targetUrgency: number;
            reliabilityCondition: 'High' | 'Low';
            initialDegradation: number;
            p: number;
            dropout: number;
            conflicting: boolean;
            prolonged: boolean;
        }> = [
            { name: 'LowUrgency-HighReliability', urgencyBand: 'LOW', targetUrgency: 15, reliabilityCondition: 'High', initialDegradation: 0.05, p: 1.0, dropout: 0.0, conflicting: false, prolonged: false },
            { name: 'LowUrgency-LowReliability', urgencyBand: 'LOW', targetUrgency: 15, reliabilityCondition: 'Low', initialDegradation: 0.05, p: 1.0, dropout: 0.8, conflicting: true, prolonged: true },
            { name: 'ModerateUrgency-HighReliability', urgencyBand: 'MODERATE', targetUrgency: 45, reliabilityCondition: 'High', initialDegradation: 0.35, p: 1.5, dropout: 0.0, conflicting: false, prolonged: false },
            { name: 'ModerateUrgency-LowReliability', urgencyBand: 'MODERATE', targetUrgency: 45, reliabilityCondition: 'Low', initialDegradation: 0.35, p: 1.5, dropout: 0.8, conflicting: true, prolonged: true },
            { name: 'HighUrgency-HighReliability', urgencyBand: 'HIGH', targetUrgency: 70, reliabilityCondition: 'High', initialDegradation: 0.60, p: 2.0, dropout: 0.0, conflicting: false, prolonged: false },
            { name: 'HighUrgency-LowReliability', urgencyBand: 'HIGH', targetUrgency: 70, reliabilityCondition: 'Low', initialDegradation: 0.60, p: 2.0, dropout: 0.8, conflicting: true, prolonged: true },
            { name: 'CriticalUrgency-HighReliability', urgencyBand: 'CRITICAL', targetUrgency: 90, reliabilityCondition: 'High', initialDegradation: 0.82, p: 2.4, dropout: 0.0, conflicting: false, prolonged: false },
            { name: 'CriticalUrgency-LowReliability', urgencyBand: 'CRITICAL', targetUrgency: 90, reliabilityCondition: 'Low', initialDegradation: 0.82, p: 2.4, dropout: 0.8, conflicting: true, prolonged: true }
        ];

        let allResults: ComparativeExperimentRun[] = [];
        const total = matrixConditions.length * seeds.length;
        let completed = 0;

        for (const cond of matrixConditions) {
            for (const seed of seeds) {
                completed++;
                if (onProgress) {
                    onProgress({
                        current: completed,
                        total,
                        conditionName: cond.name,
                        percent: Math.round((completed / total) * 100)
                    });
                }
                await new Promise(r => setTimeout(r, 0));

                const isHighReliability = cond.reliabilityCondition === 'High';
                const noiseLevels = isHighReliability
                    ? {
                        vibration: 0.1,
                        temperature: 0.5,
                        speed: 5,
                        load: 1.0,
                        stress: 2.0,
                        power: 5.0
                    }
                    : {
                        ...defaultSimulationConfig.noiseLevels,
                        ...(baseConfig?.noiseLevels || {})
                    };

                const config: SimulationConfig = {
                    ...defaultSimulationConfig,
                    ...baseConfig,
                    seed,
                    initialDegradation: cond.initialDegradation,
                    p: cond.p,
                    conflictingEvidence: cond.conflicting,
                    noiseLevels,
                    sensorAvailability: {
                        dropoutProbability: cond.dropout,
                        prolongedDropoutDay: cond.prolonged ? 1 : undefined,
                        prolongedDropoutDuration: cond.prolonged ? 10 : undefined,
                        targetSensors: cond.prolonged
                            ? ['Vibration', 'Temperature', 'Stress', 'Power']
                            : []
                    }
                };
                const requestedUrgencyCondition: RequestedUrgencyCondition = {
                    conditionName: cond.name,
                    urgencyBand: cond.urgencyBand,
                    targetUrgency: cond.targetUrgency,
                    reliabilityCondition: cond.reliabilityCondition
                };
                const results = await this.runMatchedGroup(
                    `${experimentGroupId}-${cond.name}-seed${seed}`, 
                    config, 
                    policies, 
                    30,
                    {
                        controlledUrgency: cond.targetUrgency,
                        requestedUrgencyCondition
                    }
                );
                for (const r of results) {
                    r.requestedReliabilityCondition = cond.reliabilityCondition;
                    if (r.policyId === 'aegis-stage4d-v0.1' || r.policyId === 'aegis-baseline') {
                        r.actualEpistemicReliabilityScore = null as any;
                        r.actualEpistemicReliabilityBand = null as any;
                        r.isReliabilityConditionMet = true;
                    } else {
                        r.actualEpistemicReliabilityScore = r.epistemicReliabilityScore ?? 0;
                        r.actualEpistemicReliabilityBand = r.epistemicReliabilityLevel ?? 'Low';
                        r.isReliabilityConditionMet = r.actualEpistemicReliabilityBand === cond.reliabilityCondition;
                    }
                }
                allResults = allResults.concat(results);
            }
        }
        return allResults;
    }

    /**
     * Experiment B: Sensor Degradation Sweep (0%, 25%, 50%, 75% dropout)
     */
    static async runSensorDegradationSweep(
        experimentGroupId: string,
        baseConfig: SimulationConfig,
        dropoutRates: number[],
        seeds: number[],
        policies: DecisionPolicy[],
        maxDays: number = 60
    ): Promise<ComparativeExperimentRun[]> {
        let allResults: ComparativeExperimentRun[] = [];
        for (const dropout of dropoutRates) {
            for (const seed of seeds) {
                const config: SimulationConfig = {
                    ...baseConfig,
                    seed,
                    sensorAvailability: {
                        dropoutProbability: dropout,
                        targetSensors: ['Vibration', 'Temperature', 'Stress', 'Power']
                    }
                };
                const results = await this.runMatchedGroup(`${experimentGroupId}-drop${Math.round(dropout * 100)}-seed${seed}`, config, policies, maxDays);
                allResults = allResults.concat(results);
            }
        }
        return allResults;
    }

    /**
     * Experiment C: Prediction Instability Sweep
     */
    static async runPredictionInstabilitySweep(
        experimentGroupId: string,
        baseConfig: SimulationConfig,
        noiseScales: number[],
        seeds: number[],
        policies: DecisionPolicy[],
        maxDays: number = 60
    ): Promise<ComparativeExperimentRun[]> {
        let allResults: ComparativeExperimentRun[] = [];
        for (const scale of noiseScales) {
            for (const seed of seeds) {
                const config: SimulationConfig = {
                    ...baseConfig,
                    seed,
                    conflictingEvidence: scale > 1.5,
                    noiseLevels: {
                        vibration: (baseConfig.noiseLevels?.vibration || 0.05) * scale,
                        temperature: (baseConfig.noiseLevels?.temperature || 0.02) * scale,
                        speed: (baseConfig.noiseLevels?.speed || 0.01) * scale,
                        stress: (baseConfig.noiseLevels?.stress || 0.01) * scale,
                        load: (baseConfig.noiseLevels?.load || 0.01) * scale,
                        power: (baseConfig.noiseLevels?.power || 0.01) * scale
                    }
                };
                const results = await this.runMatchedGroup(`${experimentGroupId}-noise${scale}-seed${seed}`, config, policies, maxDays);
                allResults = allResults.concat(results);
            }
        }
        return allResults;
    }

    /**
     * Experiment D: Decision Window Compression Sweep (14d, 7d, 3d, 1d)
     */
    static async runDecisionWindowSweep(
        experimentGroupId: string,
        baseConfig: SimulationConfig,
        windowDaysList: number[],
        seeds: number[],
        policies: DecisionPolicy[],
        maxDays: number = 60
    ): Promise<ComparativeExperimentRun[]> {
        let allResults: ComparativeExperimentRun[] = [];
        for (const winDays of windowDaysList) {
            for (const seed of seeds) {
                // Approximate decision window compression by scaling initial degradation / acceleration
                const deg = winDays === 1 ? 0.80 : winDays === 3 ? 0.65 : winDays === 7 ? 0.40 : 0.15;
                const config: SimulationConfig = {
                    ...baseConfig,
                    seed,
                    initialDegradation: deg
                };
                const results = await this.runMatchedGroup(`${experimentGroupId}-win${winDays}d-seed${seed}`, config, policies, maxDays);
                allResults = allResults.concat(results);
            }
        }
        return allResults;
    }

    /**
     * Experiment E: Combined Stress Test (Accelerating degradation + Short window + Poor evidence quality)
     */
    static async runCombinedStressTest(
        experimentGroupId: string,
        baseConfig: SimulationConfig,
        seeds: number[],
        policies: DecisionPolicy[],
        maxDays: number = 60
    ): Promise<ComparativeExperimentRun[]> {
        let allResults: ComparativeExperimentRun[] = [];
        for (const seed of seeds) {
            const config: SimulationConfig = {
                ...baseConfig,
                seed,
                degradationProfile: 'Accelerating',
                initialDegradation: 0.55, // Short window
                p: 2.3,                   // Rapid acceleration
                k: 0.08,
                conflictingEvidence: true,
                sensorAvailability: {
                    dropoutProbability: 0.50,
                    targetSensors: ['Vibration', 'Temperature', 'Stress', 'Power']
                },
                noiseLevels: {
                    vibration: 0.12,
                    temperature: 0.08,
                    speed: 0.02,
                    stress: 0.05,
                    load: 0.02,
                    power: 0.02
                }
            };
            const results = await this.runMatchedGroup(`${experimentGroupId}-stress-seed${seed}`, config, policies, maxDays);
            allResults = allResults.concat(results);
        }
        return allResults;
    }
}
