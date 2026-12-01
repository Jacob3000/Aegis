import { PolicyInformationSnapshot } from '../domain/policy';

export const decisionUrgencyCharacterisationVersion = 'decisionUrgencyCharacterisation-v0.1';

export function calculateResearchUrgency(snapshot: PolicyInformationSnapshot): number {
    // Transparent controlled urgency input at experiment/policy-context boundary (Stage 4E Experiment A)
    if (typeof snapshot.controlledUrgency === 'number') {
        return Math.min(100, Math.max(0, snapshot.controlledUrgency));
    }

    // Normal derived urgency pathway for other experiments and operational mode:
    // Based on remaining decision window, predicted degradation increase, estimated degradation velocity
    const situation = snapshot.decisionSituation;
    const timeAvailableDays = situation.timeAvailableDays;
    const currentEst = situation.currentEstimatedState.estimatedDegradation;
    
    // Very simple velocity if prediction available
    const prediction = situation.currentPrediction;
    let urgency = 0;
    
    if (timeAvailableDays <= 0) {
        urgency = 100; // Critical
    } else {
        // Assume failure is at degradation = 1.0
        const distanceToFailure = Math.max(0.01, 1.0 - (typeof currentEst === 'number' ? currentEst : 0.5));
        urgency = (1 / timeAvailableDays) * 10 * (1 / distanceToFailure);
        
        if (prediction && prediction.horizons.length > 0) {
            const h14 = prediction.horizons.find(h => h.horizonDays === 14);
            if (h14) {
                const increase = (typeof h14.centralEstimate === 'number' ? h14.centralEstimate : 0) - (typeof currentEst === 'number' ? currentEst : 0.5);
                urgency += increase * 10;
            }
        }
    }
    
    return Math.min(100, Math.max(0, urgency));
}
