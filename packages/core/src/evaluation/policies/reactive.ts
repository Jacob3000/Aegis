import { DecisionPolicy, PolicyInformationSnapshot, PolicyRecommendation } from '../../domain/policy';
import { InterventionType } from '../../domain/intervention';

export class ReactivePolicy implements DecisionPolicy {
    id = 'reactive';
    version = 'reactive-v0.1';

    evaluate(snapshot: PolicyInformationSnapshot): PolicyRecommendation {
        const est = snapshot.decisionSituation.currentEstimatedState;
        const deg = typeof est.estimatedDegradation === 'number' ? est.estimatedDegradation : 0;

        let actionType: InterventionType = 'Monitor';
        if (deg >= 0.75) {
            actionType = 'Physical Intervention';
        } else if (deg >= 0.50) {
            actionType = 'Information Gathering';
        }

        // Try to match actionType to an available alternative
        const alt = snapshot.decisionSituation.availableAlternatives.find(a => 
            a.name.toLowerCase().includes(actionType.toLowerCase())
        );

        return {
            policyId: this.id,
            policyVersion: this.version,
            selectedAlternativeId: alt?.id,
            actionType,
            reason: `Reactive threshold triggered ${actionType} at estimated degradation ${deg.toFixed(2)}.`
        };
    }
}
