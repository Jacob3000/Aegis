const fs = require('fs');

const code = `import { DecisionPolicy, PolicyInformationSnapshot, PolicyRecommendation } from '../../domain/policy';
import { InterventionType } from '../../domain/intervention';

export class AegisBaselinePolicy implements DecisionPolicy {
    id = 'aegis-baseline';
    version = 'aegis-baseline-v0.1';

    evaluate(snapshot: PolicyInformationSnapshot): PolicyRecommendation {
        // Uses the existing DecisionEngine logic already computed in the snapshot's analysis results
        const situation = snapshot.decisionSituation;
        
        let selectedAlternativeId = situation.leadingAlternativeId;
        
        // Find the chosen alternative
        const alternative = situation.availableAlternatives.find(a => a.id === selectedAlternativeId);
        
        let actionType: InterventionType = 'Monitor';
        if (alternative) {
            actionType = alternative.actionType as InterventionType;
        }

        // Capture rationale trace
        let rationaleTrace = undefined;
        if (selectedAlternativeId) {
            const analysis = situation.analysisResults.find(a => a.alternativeId === selectedAlternativeId);
            if (analysis) {
                rationaleTrace = {
                    alternativeId: selectedAlternativeId,
                    aggregateScore: analysis.aggregateScore,
                    dimensions: analysis.dimensions,
                    hardConstraints: situation.constraints.filter(c => c.hardOrSoft === 'Hard'),
                    softConstraints: situation.constraints.filter(c => c.hardOrSoft === 'Soft')
                };
            }
        }

        return {
            policyId: this.id,
            policyVersion: this.version,
            selectedAlternativeId,
            actionType,
            reason: \`Aegis Decision Engine selected \${alternative?.name || 'Monitor'} based on multi-dimensional analysis.\`,
            rationaleTrace
        } as PolicyRecommendation & { rationaleTrace?: any };
    }
}
`;

fs.writeFileSync('src/evaluation/policies/aegisBaseline.ts', code);
