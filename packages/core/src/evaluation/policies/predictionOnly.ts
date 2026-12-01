import { DecisionPolicy, PolicyInformationSnapshot, PolicyRecommendation } from '../../domain/policy';
import { InterventionType } from '../../domain/intervention';

export class PredictionOnlyPolicy implements DecisionPolicy {
    id = 'prediction-only';
    version = 'prediction-only-v0.1';

    evaluate(snapshot: PolicyInformationSnapshot): PolicyRecommendation {
        const pred = snapshot.decisionSituation.currentPrediction;
        
        let actionType: InterventionType = 'Monitor';
        
        // Find 14-day prediction
        const horizon14 = pred.horizons.find(h => h.horizonDays === 14);
        
        if (horizon14 && typeof horizon14.centralEstimate === 'number' && horizon14.centralEstimate >= 0.75) {
            actionType = 'Physical Intervention';
        }

        const alt = snapshot.decisionSituation.availableAlternatives.find(a => 
            a.name.toLowerCase().includes(actionType.toLowerCase())
        );

        return {
            policyId: this.id,
            policyVersion: this.version,
            selectedAlternativeId: alt?.id,
            actionType,
            reason: `Prediction-only policy triggered ${actionType} based on 14-day prediction of ${typeof horizon14?.centralEstimate === 'number' ? horizon14.centralEstimate.toFixed(2) : 'N/A'}.`
        };
    }
}
