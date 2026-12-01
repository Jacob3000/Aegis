import { SimulationEngine } from '../simulation/engine';
import { SimulationState, GroundTruth } from '../simulation/models';
import { OutcomeRecord, OutcomeSnapshot, SimulatedOutcomeMetrics, InterventionOutcome, OutcomeClassification } from '../domain/outcome';

export interface OutcomeEngineConfig {
    version: string;
    observationWindowDays: number;
}

export class OutcomeEngine {
    constructor(private config: OutcomeEngineConfig = { version: 'baseline-v0.1', observationWindowDays: 20 }) {}

    public evaluateInterventionOutcome(interventionId: string, state: SimulationState): OutcomeRecord {
        const inv = state.activeInterventions.find(i => i.interventionId === interventionId);
        if (!inv) {
            throw new Error(`Intervention ${interventionId} not found in SimulationState.`);
        }

        const startDay = inv.startDay;
        const endSimulationDay = startDay + this.config.observationWindowDays;
        const isFollowUpSufficient = state.day > endSimulationDay;

        const outcomeId = `out-${interventionId}`;
        
        const initialGt = state.groundTruth[startDay];
        const initialStateSnapshot: OutcomeSnapshot = {
            day: startDay,
            degradation: initialGt ? initialGt.degradation : 0,
            stage: initialGt ? initialGt.stage : 'Healthy',
            isFailed: initialGt ? initialGt.isFailed : false
        };

        if (!isFollowUpSufficient) {
            return {
                outcomeId,
                decisionId: inv.sourceDecisionId,
                interventionId,
                assetId: inv.targetAssetId,
                startSimulationDay: startDay,
                evaluationEndSimulationDay: endSimulationDay,
                outcomeStatus: 'Insufficient Follow-up',
                classification: 'Insufficient Follow-up',
                initialStateSnapshot,
                finalStateSnapshot: null,
                metrics: null,
                interventionsDuringWindow: [],
                evaluationNotes: ['Insufficient simulation days elapsed to fully evaluate outcome.'],
                evaluationVersion: this.config.version
            };
        }

        // Gather final snapshot
        const finalGt = state.groundTruth[endSimulationDay];
        const finalStateSnapshot: OutcomeSnapshot = {
            day: endSimulationDay,
            degradation: finalGt.degradation,
            stage: finalGt.stage,
            isFailed: finalGt.isFailed
        };

        // Gather metrics over the window
        const windowGt = state.groundTruth.slice(startDay, endSimulationDay + 1);
        const metrics = this.computeMetrics(windowGt);

        // Run Counterfactual (No-intervention baseline)
        // We will instantiate a new engine and run it to endSimulationDay WITHOUT any interventions.
        const counterfactualEngine = new SimulationEngine(state.config);
        for (let d = 0; d <= endSimulationDay; d++) {
            counterfactualEngine.step();
        }
        const counterfactualGtHistory = counterfactualEngine.getState().groundTruth;
        const cfWindowGt = counterfactualGtHistory.slice(startDay, endSimulationDay + 1);
        const counterfactualMetrics = this.computeMetrics(cfWindowGt);

        // Identify other interventions in the window
        const interventionsDuringWindow = state.activeInterventions
            .filter(i => i.startDay >= startDay && i.startDay <= endSimulationDay)
            .map(i => ({
                interventionId: i.interventionId,
                type: i.type,
                durationDays: (i.endDay !== undefined ? i.endDay : i.startDay) - i.startDay,
                startDay: i.startDay,
                endDay: i.endDay ?? null,
                status: i.status
            }));

        const simulatedInterventionEffect = {
            degradationDifference: counterfactualMetrics.finalDegradation - metrics.finalDegradation, // positive = we have less degradation than CF
            downtimeDifference: metrics.maintenanceDowntime - counterfactualMetrics.maintenanceDowntime, // positive = we had more downtime
            failureAvoided: counterfactualMetrics.failureOccurred && !metrics.failureOccurred
        };

        const notes: string[] = [];
        let classification: OutcomeClassification = 'Stable';

        if (interventionsDuringWindow.length > 1) {
            notes.push('Attribution ambiguous: Multiple interventions occurred during the observation window.');
            classification = 'Attribution Ambiguous';
        } else {
            if (metrics.failureOccurred) {
                classification = 'Failed';
                notes.push('Asset failed during the observation window.');
            } else if (inv.type === 'Monitor') {
                classification = 'Stable'; // Monitor doesn't improve anything
                notes.push('Monitoring produced natural physical trajectory.');
            } else if (inv.type === 'Information Gathering') {
                classification = 'Stable';
                notes.push('Inspection completed. No additional evidence generated yet.');
            } else if (inv.type === 'Physical Intervention') {
                if (simulatedInterventionEffect.degradationDifference > 0) {
                    classification = 'Improved';
                    notes.push(`Maintenance improved degradation by ${(simulatedInterventionEffect.degradationDifference * 100).toFixed(1)}% compared to counterfactual.`);
                    if (simulatedInterventionEffect.downtimeDifference > 0) {
                        notes.push(`Continuity cost: ${simulatedInterventionEffect.downtimeDifference} days of downtime.`);
                    }
                } else {
                    classification = 'Deteriorated';
                    notes.push('Maintenance did not yield a positive physical effect compared to baseline.');
                }
            }
        }

        return {
            outcomeId,
            decisionId: inv.sourceDecisionId,
            interventionId,
            assetId: inv.targetAssetId,
            startSimulationDay: startDay,
            evaluationEndSimulationDay: endSimulationDay,
            outcomeStatus: 'Evaluated',
            classification,
            initialStateSnapshot,
            finalStateSnapshot,
            metrics,
            counterfactualMetrics,
            simulatedInterventionEffect,
            interventionsDuringWindow,
            evaluationNotes: notes,
            evaluationVersion: this.config.version
        };
    }

    private computeMetrics(gtSlice: GroundTruth[]): SimulatedOutcomeMetrics {
        if (gtSlice.length === 0) {
            return { initialDegradation: 0, finalDegradation: 0, degradationChange: 0, peakDegradation: 0, failureOccurred: false, failureDay: null, operationalDays: 0, unavailableDays: 0, maintenanceDowntime: 0, availabilityRatio: 0 };
        }
        
        const initialDegradation = gtSlice[0].degradation;
        const finalDegradation = gtSlice[gtSlice.length - 1].degradation;
        let peakDegradation = 0;
        let failureOccurred = false;
        let failureDay: number | null = null;
        let maintenanceDowntime = 0;

        for (const gt of gtSlice) {
            if (gt.degradation > peakDegradation) peakDegradation = gt.degradation;
            if (gt.isFailed && !failureOccurred) {
                failureOccurred = true;
                failureDay = gt.day;
            }
            if (gt.regime === 'Maintenance') {
                maintenanceDowntime++;
            }
        }

        const operationalDays = gtSlice.length - maintenanceDowntime;
        const unavailableDays = maintenanceDowntime + (failureOccurred ? (gtSlice[gtSlice.length - 1].day - failureDay! + 1) : 0); // approx

        return {
            initialDegradation,
            finalDegradation,
            degradationChange: finalDegradation - initialDegradation,
            peakDegradation,
            failureOccurred,
            failureDay,
            operationalDays,
            unavailableDays,
            maintenanceDowntime,
            availabilityRatio: operationalDays / gtSlice.length
        };
    }
}
