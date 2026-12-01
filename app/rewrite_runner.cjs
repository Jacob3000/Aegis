const fs = require('fs');

const code = `import { ComparativeExperimentRun, DecisionPolicy, PolicyInformationSnapshot } from '../domain/policy';
import { SimulationEngine } from '../simulation/engine';
import { SimulationDataProvider } from '../simulation/provider';
import { SimulationConfig } from '../simulation/models';
import { DecisionRecord } from '../domain/decision';
import { calculateResearchUrgency } from './decisionUrgency';

export class ComparativeExperimentRunner {
    static async runMatchedGroup(
        experimentGroupId: string,
        config: SimulationConfig,
        policies: DecisionPolicy[],
        maxDays: number = 60
    ): Promise<ComparativeExperimentRun[]> {
        const results: ComparativeExperimentRun[] = [];

        for (const policy of policies) {
            // Create a completely isolated engine instance for each policy with the SAME config
            const engine = new SimulationEngine(JSON.parse(JSON.stringify(config)));
            engine.getState().isPaused = false; // Ensure it runs autonomously
            
            const provider = new SimulationDataProvider(engine);

            const experimentRun: ComparativeExperimentRun = {
                experimentId: \`exp-\${Date.now()}-\${Math.random().toString(36).substr(2, 5)}\`,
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
                numberOfMaintenanceInterventions: 0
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
                const isUnderMaintenance = state.activeInterventions.some(i => i.status === 'Applied' && (i.type === 'Physical Intervention' || i.interventionType === 'Physical Intervention'));

                if (!isUnderMaintenance && !hasPhysicalIntervention) {
                    const situation = await (provider as any).getDecisionSituation('ast-sim-001');
                    
                    if (situation) {
                        const snapshot: PolicyInformationSnapshot = {
                            decisionId: \`dec-\${Date.now()}\`,
                            simulationDay: day,
                            scenarioId: config.scenarioId,
                            assetId: 'ast-sim-001',
                            decisionSituation: JSON.parse(JSON.stringify(situation)) 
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
                            experimentRun.decisionWindow = snapshot.decisionSituation.timeAvailableDays;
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
                                        experimentRun.rationaleTrace = (recommendation as any).rationaleTrace;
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
                                            experimentRun.rationaleTrace = (recommendation as any).rationaleTrace;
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
                                    interventionId: \`int-\${Date.now()}-\${Math.random().toString(36).substr(2,5)}\`,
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
            const results = await this.runMatchedGroup(\`\${experimentGroupId}-seed-\${seed}\`, config, policies, maxDays);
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
                const results = await this.runMatchedGroup(\`\${experimentGroupId}-p\${p}-seed\${seed}\`, config, policies, maxDays);
                allResults = allResults.concat(results);
            }
        }
        return allResults;
    }
}
`;

fs.writeFileSync('src/evaluation/comparativeExperiment.ts', code);
